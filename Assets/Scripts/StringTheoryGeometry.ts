/**
 * StringTheoryGeometry: pure MeshBuilder helpers for tubes, bulbs, hook markers and rings.
 * No component, no scene access. Every function returns a RenderMesh (exported alias `Mesh`).
 * Vertex layout: position(3) normal(3) color(4). Triangles are auto-oriented CCW from outside
 * using the supplied outward vertex normals.
 */
import { MESH_SIZES } from "./StringTheorySceneContracts";
import { STRING_TYPES } from "./Core/StringTheoryCore";

export type Mesh = RenderMesh;
export type RGBA = [number, number, number, number];

export const WARM: RGBA = [1, 0.82, 0.5, 1];
export const RED: RGBA = [1, 0.25, 0.22, 1];
export const WIRE: RGBA = [0.7, 0.8, 0.72, 1];

const EPS = 1e-6;

class Acc {
  pos: number[] = [];
  nor: number[] = [];
  col: RGBA[] = [];
  idx: number[] = [];

  vert(p: vec3, n: vec3, c: RGBA): number {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c);
    return this.col.length - 1;
  }

  tri(a: number, b: number, c: number): void {
    const p = this.pos;
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const e1x = p[b * 3] - ax, e1y = p[b * 3 + 1] - ay, e1z = p[b * 3 + 2] - az;
    const e2x = p[c * 3] - ax, e2y = p[c * 3 + 1] - ay, e2z = p[c * 3 + 2] - az;
    const fx = e1y * e2z - e1z * e2y;
    const fy = e1z * e2x - e1x * e2z;
    const fz = e1x * e2y - e1y * e2x;
    if (fx * fx + fy * fy + fz * fz < 1e-14) {
      return; // degenerate
    }
    const n = this.nor;
    const nx = n[a * 3] + n[b * 3] + n[c * 3];
    const ny = n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1];
    const nz = n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2];
    if (fx * nx + fy * ny + fz * nz >= 0) {
      this.idx.push(a, b, c);
    } else {
      this.idx.push(a, c, b);
    }
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  build(): Mesh {
    const builder = new MeshBuilder([
      { name: "position", components: 3 },
      { name: "normal", components: 3, normalized: true },
      { name: "color", components: 4 },
    ]);
    builder.topology = MeshTopology.Triangles;
    builder.indexType = MeshIndexType.UInt16;
    const data: number[] = [];
    for (let i = 0; i < this.col.length; i++) {
      const c = this.col[i];
      data.push(
        this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2],
        this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2],
        c[0], c[1], c[2], c[3]
      );
    }
    if (this.col.length > 0 && this.idx.length > 0) {
      builder.appendVerticesInterleaved(data);
      builder.appendIndices(this.idx);
    }
    const mesh = builder.getMesh();
    builder.updateMesh();
    return mesh;
  }
}

function perpTo(t: vec3): vec3 {
  const ref = Math.abs(t.y) < 0.9 ? new vec3(0, 1, 0) : new vec3(1, 0, 0);
  return t.cross(ref).cross(t).normalize().uniformScale(1);
}

/** Add one swept tube to the accumulator (parallel-transport frames). */
function addTube(acc: Acc, pts: vec3[], radius: number, sides: number, color: RGBA): void {
  const p: vec3[] = [];
  for (const q of pts) {
    if (p.length === 0 || q.distance(p[p.length - 1]) > 1e-4) {
      p.push(q);
    }
  }
  if (p.length < 2 || sides < 3) {
    return;
  }
  const n = p.length;
  const tang: vec3[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[Math.min(n - 1, i + 1)];
    let t = b.sub(a);
    if (t.length < EPS) {
      t = new vec3(0, 1, 0);
    }
    tang.push(t.normalize());
  }
  let nrm = perpTo(tang[0]);
  const rings: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      // transport previous normal onto the new tangent plane
      let r = nrm.sub(tang[i].uniformScale(nrm.dot(tang[i])));
      if (r.length < EPS) {
        r = perpTo(tang[i]);
      }
      nrm = r.normalize();
    }
    const bin = tang[i].cross(nrm).normalize();
    const ring: number[] = [];
    for (let s = 0; s <= sides; s++) {
      const ang = (s % sides) / sides * Math.PI * 2;
      const dir = nrm.uniformScale(Math.cos(ang)).add(bin.uniformScale(Math.sin(ang)));
      ring.push(acc.vert(p[i].add(dir.uniformScale(radius)), dir, color));
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < sides; s++) {
      acc.quad(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]);
    }
  }
}

/** Lathe around local Y. profile = [radius, y] points; outward normal for top-to-bottom profiles. */
function addLathe(acc: Acc, profile: [number, number][], sides: number, colors: RGBA[], smooth: boolean): void {
  const m = profile.length;
  if (m < 2) {
    return;
  }
  const segN: [number, number][] = [];
  for (let i = 0; i < m - 1; i++) {
    const dr = profile[i + 1][0] - profile[i][0];
    const dy = profile[i + 1][1] - profile[i][1];
    const l = Math.sqrt(dr * dr + dy * dy) || 1;
    segN.push([-dy / l, dr / l]);
  }
  const ptN = (i: number): [number, number] => {
    if (!smooth) {
      return segN[Math.min(i, m - 2)];
    }
    const a = segN[Math.max(0, i - 1)];
    const b = segN[Math.min(m - 2, i)];
    const x = a[0] + b[0], y = a[1] + b[1];
    const l = Math.sqrt(x * x + y * y) || 1;
    return [x / l, y / l];
  };
  const build = (i: number, nn: [number, number]): number[] => {
    const ring: number[] = [];
    for (let s = 0; s <= sides; s++) {
      const ang = (s % sides) / sides * Math.PI * 2;
      const c = Math.cos(ang), sn = Math.sin(ang);
      ring.push(
        acc.vert(
          new vec3(profile[i][0] * c, profile[i][1], profile[i][0] * sn),
          new vec3(nn[0] * c, nn[1], nn[0] * sn),
          colors[Math.min(i, colors.length - 1)]
        )
      );
    }
    return ring;
  };
  if (smooth) {
    const rings: number[][] = [];
    for (let i = 0; i < m; i++) {
      rings.push(build(i, ptN(i)));
    }
    for (let i = 0; i < m - 1; i++) {
      for (let s = 0; s < sides; s++) {
        acc.quad(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]);
      }
    }
  } else {
    for (let i = 0; i < m - 1; i++) {
      const r0 = build(i, segN[i]);
      const r1 = build(i + 1, segN[i]);
      for (let s = 0; s < sides; s++) {
        acc.quad(r0[s], r0[s + 1], r1[s + 1], r1[s]);
      }
    }
  }
}

export function tubeMesh(points: vec3[], radius: number, sides: number, color: RGBA): Mesh {
  const acc = new Acc();
  addTube(acc, points, radius, sides, color);
  return acc.build();
}

export function polylineTubesMesh(polylines: vec3[][], radius: number, sides: number, color: RGBA): Mesh {
  const acc = new Acc();
  for (const pl of polylines) {
    addTube(acc, pl, radius, sides, color);
  }
  return acc.build();
}

export function bulbMesh(typeId: string, color: RGBA): Mesh {
  const type = STRING_TYPES.find((t) => t.id === typeId);
  const drop = type ? type.bulbDropCm : 9;
  let size = MESH_SIZES.bistro;
  if (typeId === "cafe") {
    size = MESH_SIZES.cafe;
  } else if (typeId === "fairy") {
    size = MESH_SIZES.fairy;
  }
  const width = size.x;
  const height = size.y;
  const bottom = -drop;
  const top = bottom + height;
  const socketH = typeId === "fairy" ? height * 0.25 : height * (typeId === "cafe" ? 0.3 : 0.27);
  const socketR = width * 0.5 * 0.62;
  const glassTop = top - socketH;
  const glassH = glassTop - bottom;
  const glassR = width * 0.5;
  const sides = 14;
  const rings = 10;
  const acc = new Acc();

  // Glass: ellipsoid-like profile from top (r=0) down to bottom (r=0)
  const cy = bottom + glassH * 0.5;
  const profile: [number, number][] = [];
  for (let k = 0; k <= rings; k++) {
    const th = Math.PI * 0.5 - (k / rings) * Math.PI;
    profile.push([glassR * Math.cos(th), cy + glassH * 0.5 * Math.sin(th)]);
  }
  addLathe(acc, profile, sides, [color], true);

  // Socket: lighter greyer tone
  const sock: RGBA = [
    color[0] * 0.35 + 0.55 * 0.65,
    color[1] * 0.35 + 0.55 * 0.65,
    color[2] * 0.35 + 0.55 * 0.65,
    color[3],
  ];
  addLathe(acc, [[socketR, top], [socketR, glassTop]], sides, [sock], false);
  addLathe(acc, [[0, top], [socketR, top]], sides, [sock], false);

  // Cord from the wire point down to the socket top when the socket hangs below it
  if (top < 0) {
    addTube(acc, [new vec3(0, 0, 0), new vec3(0, top, 0)], 0.15, 6, sock);
  }
  return acc.build();
}

export function hookMarkerMesh(color: RGBA): Mesh {
  const acc = new Acc();
  const r = 0.25;
  // Shank into the wall then out
  addTube(acc, [new vec3(0, 0, -2), new vec3(0, 0, -1), new vec3(0, 0, 0), new vec3(0, 0, 1)], r, 8, color);
  // J curl facing out: arc in the YZ plane, centre (0, 1.5, 1)
  const curl: vec3[] = [];
  const cR = 1.5;
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 1.2;
    curl.push(new vec3(0, 1.5 - cR * Math.cos(t), 1 + cR * Math.sin(t)));
  }
  addTube(acc, curl, r, 8, color);
  // Small wall plate at the contact point
  addLathe(acc, [[0, 0.05], [1.0, 0.05]], 12, [color], false);
  return acc.build();
}

export function ringMesh(color: RGBA): Mesh {
  const acc = new Acc();
  const tubeR = MESH_SIZES.hookRingTubeCm;
  const R = MESH_SIZES.hookRing.x * 0.5 - tubeR;
  const major = 24;
  const minor = 8;
  const grid: number[][] = [];
  for (let i = 0; i <= major; i++) {
    const a = (i % major) / major * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const row: number[] = [];
    for (let j = 0; j <= minor; j++) {
      const b = (j % minor) / minor * Math.PI * 2;
      const cb = Math.cos(b), sb = Math.sin(b);
      const n = new vec3(ca * cb, sa * cb, sb);
      const p = new vec3(ca * R + n.x * tubeR, sa * R + n.y * tubeR, n.z * tubeR);
      row.push(acc.vert(p, n, color));
    }
    grid.push(row);
  }
  for (let i = 0; i < major; i++) {
    for (let j = 0; j < minor; j++) {
      acc.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
    }
  }
  return acc.build();
}

/** Soft round glow disc in local XY (faces +Z). Fully bright core out to 0.6 radius, then a wide falloff to 0 at the rim (radius 1). */
export function glowMesh(color: RGBA): Mesh {
  const acc = new Acc();
  const n = new vec3(0, 0, 1);
  const seg = 20;
  const c0: RGBA = [color[0], color[1], color[2], 1];
  const c1: RGBA = [color[0], color[1], color[2], 1.0];
  const c1b: RGBA = [color[0], color[1], color[2], 0.75];
  const c2: RGBA = [color[0], color[1], color[2], 0];
  const centre = acc.vert(new vec3(0, 0, 0), n, c0);
  const mid: number[] = [];
  const mid2: number[] = [];
  const rim: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = ((i % seg) / seg) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    mid.push(acc.vert(new vec3(ca * 0.6, sa * 0.6, 0), n, c1));
    mid2.push(acc.vert(new vec3(ca * 0.85, sa * 0.85, 0), n, c1b));
    rim.push(acc.vert(new vec3(ca, sa, 0), n, c2));
  }
  for (let i = 0; i < seg; i++) {
    acc.tri(centre, mid[i], mid[i + 1]);
    acc.quad(mid[i], mid2[i], mid2[i + 1], mid[i + 1]);
    acc.quad(mid2[i], rim[i], rim[i + 1], mid2[i + 1]);
  }
  return acc.build();
}
