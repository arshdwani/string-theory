import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type P3,
  STRING_TYPES,
  solveSinhRatio,
  solveSpan,
  yAt,
  arcLengthAt,
  xAtArcLength,
  pointAtArc,
  lowestPoint,
  samplePolyline,
  lengthForLowestY,
  defaultLength,
  defaultDipCm,
  planRun,
  liftSpan,
  dist,
} from "../Assets/Scripts/Core/StringTheoryCore.ts";

const close = (a: number, b: number, tol: number, msg?: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} expected ${b}, got ${a} (tol ${tol})`);

/** Length of a finely sampled polyline: an independent check on the closed-form arc length. */
function polyLength(pts: P3[]): number {
  let t = 0;
  for (let i = 1; i < pts.length; i++) t += dist(pts[i - 1], pts[i]);
  return t;
}
function densePoints(span: ReturnType<typeof solveSpan>, n = 4000): P3[] {
  const pts: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const x = (span.h * i) / n;
    pts.push({ x: span.a.x + span.dirX * x, y: yAt(span, x), z: span.a.z + span.dirZ * x });
  }
  return pts;
}

test("sinh(z)/z = r solver round-trips across the whole range", () => {
  for (const r of [1 + 1e-10, 1.0001, 1.01, 1.05, 1.2, 2, 5, 50, 5000]) {
    const z = solveSinhRatio(r);
    close(Math.sinh(z) / z, r, 1e-9 * r, `r=${r}`);
  }
  assert.equal(solveSinhRatio(1), 0);
});

test("symmetric span: ends on both hooks, lowest point in the middle, length matches", () => {
  const a = { x: 0, y: 250, z: 0 };
  const b = { x: 400, y: 250, z: 0 };
  const s = solveSpan(a, b, 420);
  assert.equal(s.kind, "catenary");
  close(yAt(s, 0), 250, 1e-9);
  close(yAt(s, 400), 250, 1e-9);
  close(s.x0, 200, 1e-9);
  close(arcLengthAt(s, s.h), 420, 1e-7);
  close(polyLength(densePoints(s)), 420, 1e-3);
  // Classic catenary: sag = a(cosh(h/2a) − 1).
  const low = lowestPoint(s);
  close(250 - low.y, s.param * (Math.cosh(200 / s.param) - 1), 1e-7);
  assert.ok(250 - low.y > 50 && 250 - low.y < 60, "5% slack on 4 m sags about 55 cm, got " + (250 - low.y));
});

test("uneven hooks in 3D: curve passes through both hooks and has the right length", () => {
  const a = { x: 10, y: 240, z: -30 };
  const b = { x: 310, y: 180, z: 370 };
  const L = dist(a, b) * 1.07;
  const s = solveSpan(a, b, L);
  const end = pointAtArc(s, L);
  close(end.x, b.x, 1e-5);
  close(end.y, b.y, 1e-5);
  close(end.z, b.z, 1e-5);
  close(polyLength(densePoints(s)), L, 1e-3);
});

test("nearly taut and very slack strings stay accurate", () => {
  const a = { x: 0, y: 220, z: 0 };
  const b = { x: 600, y: 230, z: 0 };
  for (const f of [1.000001, 1.0005, 1.3, 2.5]) {
    const L = dist(a, b) * f;
    const s = solveSpan(a, b, L);
    close(yAt(s, s.h), 230, 1e-6, `end height f=${f}`);
    close(arcLengthAt(s, s.h), L, 1e-6 * L, `length f=${f}`);
    close(polyLength(densePoints(s, 8000)), L, 2e-3, `polyline f=${f}`);
  }
});

test("a string shorter than the gap is reported, not drawn", () => {
  const s = solveSpan({ x: 0, y: 200, z: 0 }, { x: 300, y: 200, z: 0 }, 280);
  assert.equal(s.feasible, false);
  close(s.shortBy, 20, 1e-9);
});

test("hooks one above the other: the string folds and hangs straight down", () => {
  const s = solveSpan({ x: 0, y: 250, z: 0 }, { x: 0, y: 200, z: 0 }, 150);
  assert.equal(s.kind, "vertical");
  close(lowestPoint(s).y, 200 - 50, 1e-9);
  close(pointAtArc(s, 150).y, 200, 1e-9);
});

test("arc-length inverse is exact", () => {
  const s = solveSpan({ x: 0, y: 260, z: 0 }, { x: 0, y: 210, z: 500 }, 560);
  for (let k = 0; k <= 10; k++) {
    const target = (560 * k) / 10;
    close(arcLengthAt(s, xAtArcLength(s, target)), target, 1e-6);
  }
});

test("lengthForLowestY puts the lowest point exactly where asked", () => {
  const a = { x: 0, y: 240, z: 0 };
  const b = { x: 450, y: 225, z: 80 };
  for (const target of [220, 200, 150, 60]) {
    const L = lengthForLowestY(a, b, target);
    close(lowestPoint(solveSpan(a, b, L)).y, target, 1e-4, `target ${target}`);
  }
  // Asking for a point above the lower hook pulls the string nearly taut.
  close(lengthForLowestY(a, b, 230), dist(a, b) * 1.005, 1e-9);
});

test("default slack dips 8% of the span below the lower hook (5 to 60 cm)", () => {
  const a = { x: 0, y: 240, z: 0 };
  const b = { x: 400, y: 240, z: 0 };
  close(defaultDipCm(a, b), 32, 1e-9);
  close(lowestPoint(solveSpan(a, b, defaultLength(a, b))).y, 208, 1e-4);
  close(defaultDipCm(a, { x: 30, y: 240, z: 0 }), 5, 1e-9);
  close(defaultDipCm(a, { x: 2000, y: 240, z: 0 }), 60, 1e-9);
});

test("bulbs sit at the string's socket spacing along the wire, across hooks", () => {
  const type = STRING_TYPES[0]; // bistro, 30.5 cm
  const hooks = [
    { x: 0, y: 240, z: 0 },
    { x: 380, y: 245, z: 0 },
    { x: 380, y: 235, z: 420 },
  ];
  const spanLengths = [defaultLength(hooks[0], hooks[1]), defaultLength(hooks[1], hooks[2])];
  const plan = planRun({ hooks, spanLengths, type, floorY: 0, clearanceCm: 200 });
  const total = spanLengths[0] + spanLengths[1];
  const expected = Math.floor((total - type.firstBulbCm) / type.bulbSpacingCm) + 1;
  assert.equal(plan.bulbs.length, expected);
  plan.bulbs.forEach((bl, i) => close(bl.sAlongRun, type.firstBulbCm + i * type.bulbSpacingCm, 1e-9));
  // Neighbours are never further apart in space than along the wire.
  for (let i = 1; i < plan.bulbs.length; i++) {
    assert.ok(dist(plan.bulbs[i - 1].position, plan.bulbs[i].position) <= type.bulbSpacingCm + 1e-6);
  }
  assert.equal(new Set(plan.bulbs.map((b) => b.sAlongRun)).size, plan.bulbs.length, "no duplicate bulb at a hook");
});

test("clearance: bulbs under the walk-under line are flagged and the fix lifts them clear", () => {
  const type = STRING_TYPES[0];
  const a = { x: 0, y: 230, z: 0 };
  const b = { x: 500, y: 230, z: 0 };
  const L = lengthForLowestY(a, b, 180); // wire 50 cm below the hooks
  const plan = planRun({ hooks: [a, b], spanLengths: [L], type, floorY: 0, clearanceCm: 200 });
  assert.ok(plan.tooLowCount > 0);
  assert.equal(plan.lowestSpanIndex, 0);
  assert.ok(plan.shortfallCm > 25 && plan.shortfallCm <= 29 + 1e-6, "shortfall " + plan.shortfallCm);
  assert.match(plan.messages.join(" "), /below the 2\.00 m line/);
  assert.ok(plan.spanLifts[0] >= plan.shortfallCm);
  const fixed = liftSpan(a, b, L, plan.spanLifts[0]);
  const plan2 = planRun({ hooks: [a, b], spanLengths: [fixed], type, floorY: 0, clearanceCm: 200 });
  assert.equal(plan2.tooLowCount, 0);
  close(plan2.shortfallCm, 0, 1e-9);
});

test("shopping list: strings, spare and hooks", () => {
  const type = STRING_TYPES[0]; // 7.62 m
  const hooks = [
    { x: 0, y: 240, z: 0 },
    { x: 450, y: 240, z: 0 },
    { x: 900, y: 240, z: 0 },
  ];
  const spanLengths = [470, 470];
  const plan = planRun({ hooks, spanLengths, type, floorY: 0, clearanceCm: 200 });
  assert.equal(plan.stringsNeeded, 2);
  close(plan.spareCm, 2 * 762 - 940, 1e-9);
  assert.equal(plan.hooksNeeded, 3);
  assert.equal(plan.overMaxConnected, false);
});

test("too many strings end to end asks for a second outlet", () => {
  const type = STRING_TYPES[2]; // fairy lights, max 1 connected
  const hooks = [
    { x: 0, y: 220, z: 0 },
    { x: 600, y: 220, z: 0 },
    { x: 1200, y: 220, z: 0 },
  ];
  const plan = planRun({ hooks, spanLengths: [640, 640], type, floorY: 0, clearanceCm: 200 });
  assert.equal(plan.stringsNeeded, 2);
  assert.equal(plan.overMaxConnected, true);
  assert.match(plan.messages.join(" "), /second outlet/);
});

test("an exact multiple of string length needs no extra string", () => {
  const type = STRING_TYPES[0];
  const plan = planRun({
    hooks: [
      { x: 0, y: 240, z: 0 },
      { x: 700, y: 240, z: 0 },
    ],
    spanLengths: [762],
    type,
    floorY: 0,
    clearanceCm: 200,
  });
  assert.equal(plan.stringsNeeded, 1);
  close(plan.spareCm, 0, 1e-6);
});

test("samplePolyline returns evenly spaced points from hook to hook", () => {
  const a = { x: 0, y: 240, z: 0 };
  const b = { x: 300, y: 250, z: 100 };
  const s = solveSpan(a, b, 360);
  const pts = samplePolyline(s, 24);
  assert.equal(pts.length, 25);
  close(dist(pts[0], a), 0, 1e-6);
  close(dist(pts[24], b), 0, 1e-5);
});
