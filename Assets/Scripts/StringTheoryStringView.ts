/**
 * StringTheoryStringView: renders the string run (wires, bulbs, hook markers, rings, dashed walk-under lines, lights glow).
 * Pooled objects, runtime meshes from StringTheoryGeometry. Main calls render() after every mutation.
 * Red bulbs pulse at 1 Hz by swapping between cached pre-built brightness variants (the vertex-colour shader has no
 * tint uniform, so there is no material property to animate); no mesh is rebuilt per frame.
 */
import { RunPlan, samplePolyline } from "./Core/StringTheoryCore";
import { DASH, HookVisual, LOG_TAG, MESH_SIZES, PULSE } from "./StringTheorySceneContracts";
import { RGBA, tubeMesh, bulbMesh, hookMarkerMesh, ringMesh, glowMesh, polylineTubesMesh } from "./StringTheoryGeometry";

export interface StringViewFrame {
  plan: RunPlan;
  typeId: string;
  hooks: HookVisual[];
  lines: { a: vec3; b: vec3 }[]; // dashed walk-under segments, one per span with red bulbs
}

const LIGHTS_BOOST = 1.3; // lights mode pushes the amber past 1 where the display allows
const LIGHTS_AMBER: RGBA = [1.0, 0.62, 0.0, 1]; // fully saturated amber, Lights mode only
const GLOW_SIZE_MULT = 4; // halo about 4x the bulb
const DASH_OPACITY = 0.6;
const WIRE_DIM = 0.3;

@component
export class StringTheoryStringView extends BaseScriptComponent {
  @input vertexMaterial!: Material;
  @input clearColor: vec4 = new vec4(1, 0.72, 0.25, 1);
  @input alarmColor: vec4 = new vec4(1, 0.08, 0.06, 1);
  @input dashColor: vec4 = new vec4(0.9, 0.95, 1, 0.6);
  @input planRingColor: vec4 = new vec4(1, 0.95, 0.82, 1);
  @input wireColor: vec4 = new vec4(0.7, 0.8, 0.72, 1);
  @input grabRingColor: vec4 = new vec4(1, 0.95, 0.82, 0.55);
  @input ringColor: vec4 = new vec4(0.6, 0.95, 1, 1);
  @input markerColor: vec4 = new vec4(0.85, 0.9, 0.95, 1);
  @input("float") wireSamples: number = 48;

  private ok = false;
  private lightsMode = false;
  private ringsCyanWanted = false;
  private wires: SceneObject[] = [];
  private bulbs: SceneObject[] = [];
  private glows: SceneObject[] = [];
  private markers: SceneObject[] = [];
  private rings: SceneObject[] = [];
  private dashObjs: SceneObject[] = [];
  private markerMesh: RenderMesh | null = null;
  private ringPlanMesh: RenderMesh | null = null;
  private ringCyanMesh: RenderMesh | null = null;
  private glowMeshCache: RenderMesh | null = null;
  private bulbCache: { [key: string]: RenderMesh } = {};
  private lowestBySpan: { [span: number]: SceneObject } = {};
  private redObjs: SceneObject[] = [];
  private redTypeId = "bistro";
  private pulseLevel = -1;
  private pulseClock = 0;
  private glowCenters: vec3[] = [];
  private alphaMat: Material | null = null;
  private glowMat: Material | null = null;
  private cameraObj: SceneObject | null = null;
  private grabRing: SceneObject | null = null;
  private grabCenter: vec3 | null = null;
  private lastFrame: StringViewFrame | null = null;
  private nBulbs = 0;
  private nRed = 0;
  private nWires = 0;
  private nMarkers = 0;
  private nRings = 0;
  private nDashLines = 0;
  private nGlows = 0;

  onAwake(): void {
    if (!this.vertexMaterial) {
      print(LOG_TAG + " StringView: vertexMaterial is not assigned");
      return;
    }
    this.ok = true;
    try {
      this.alphaMat = this.vertexMaterial.clone();
      this.alphaMat.mainPass.blendMode = BlendMode.Normal;
      this.alphaMat.mainPass.depthWrite = false;
      this.glowMat = this.vertexMaterial.clone();
      this.glowMat.mainPass.blendMode = BlendMode.Add;
      this.glowMat.mainPass.depthWrite = false;
      this.glowMat.mainPass.twoSided = true;
    } catch (e) {
      print(LOG_TAG + " StringView: could not clone blend materials, using opaque: " + e);
      this.alphaMat = null;
      this.glowMat = null;
    }
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  /** Main passes the camera (billboards for the lights-mode glow). */
  setCamera(cam: SceneObject): void {
    this.cameraObj = cam;
  }

  private rgba(v: vec4): RGBA {
    return [v.r, v.g, v.b, v.a];
  }

  private makeObj(name: string, mat?: Material | null): SceneObject {
    const o = global.scene.createSceneObject(name);
    o.setParent(this.sceneObject);
    const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.mainMaterial = mat || this.vertexMaterial;
    return o;
  }

  private setMesh(o: SceneObject, m: RenderMesh): void {
    const rmv = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.mesh = m;
  }

  private ensure(pool: SceneObject[], n: number, prefix: string, mat?: Material | null): void {
    while (pool.length < n) {
      pool.push(this.makeObj(prefix + "_" + pool.length, mat));
    }
  }

  private pulseBrightness(level: number): number {
    const k = Math.max(0, Math.min(PULSE.levels - 1, level));
    return PULSE.minBrightness + (1 - PULSE.minBrightness) * (k / (PULSE.levels - 1));
  }

  /** Cached bulb mesh: clear (amber), lights (boosted amber), or alarm at a pulse level. */
  private bulbMeshFor(typeId: string, kind: "clear" | "lights" | "red", level: number): RenderMesh {
    const key = typeId + ":" + kind + (kind === "red" ? ":" + level : "");
    let m = this.bulbCache[key];
    if (!m) {
      let c: RGBA;
      if (kind === "red") {
        const b = this.pulseBrightness(level);
        const a = this.alarmColor;
        c = [a.r * b, a.g * b, a.b * b, 1];
      } else if (kind === "lights") {
        c = [LIGHTS_AMBER[0] * LIGHTS_BOOST, LIGHTS_AMBER[1] * LIGHTS_BOOST, LIGHTS_AMBER[2] * LIGHTS_BOOST, 1];
      } else {
        const a = this.clearColor;
        c = [a.r, a.g, a.b, 1];
      }
      m = bulbMesh(typeId, c);
      this.bulbCache[key] = m;
    }
    return m;
  }

  private orient(o: SceneObject, pos: vec3, normal: vec3): void {
    const t = o.getTransform();
    t.setWorldPosition(pos);
    const n = normal.length > 1e-5 ? normal.normalize() : new vec3(0, 0, 1);
    const up = Math.abs(n.y) > 0.95 ? new vec3(1, 0, 0) : new vec3(0, 1, 0);
    t.setWorldRotation(quat.lookAt(n, up));
  }

  private dashMesh(a: vec3, b: vec3): RenderMesh | null {
    const d = b.sub(a);
    const len = d.length;
    if (len < 0.5) {
      return null;
    }
    const dir = d.uniformScale(1 / len);
    const step = DASH.dashCm + DASH.gapCm;
    const pls: vec3[][] = [];
    for (let s = 0; s < len; s += step) {
      const e = Math.min(len, s + DASH.dashCm);
      if (e - s < 0.5) {
        continue;
      }
      pls.push([a.add(dir.uniformScale(s)), a.add(dir.uniformScale(e))]);
    }
    return polylineTubesMesh(pls, MESH_SIZES.walkUnderRadiusCm, 4, [this.dashColor.r, this.dashColor.g, this.dashColor.b, DASH_OPACITY]);
  }

  render(frame: StringViewFrame): void {
    if (!this.ok) {
      return;
    }
    this.lastFrame = frame;
    const plan = frame.plan;
    const lights = this.lightsMode;

    // Wires (dim to 30% in lights mode)
    const spans = plan.spans;
    this.ensure(this.wires, spans.length, "Wire");
    const samples = Math.max(2, Math.round(this.wireSamples));
    const wc = this.wireColor;
    const wk = lights ? WIRE_DIM : 1;
    const wireRgba: RGBA = [wc.r * wk, wc.g * wk, wc.b * wk, wc.a * wk];
    for (let i = 0; i < this.wires.length; i++) {
      const o = this.wires[i];
      if (i < spans.length) {
        const pts = samplePolyline(spans[i], samples).map((p) => new vec3(p.x, p.y, p.z));
        const t = o.getTransform();
        t.setWorldPosition(vec3.zero());
        t.setWorldRotation(quat.quatIdentity());
        t.setWorldScale(vec3.one());
        this.setMesh(o, tubeMesh(pts, MESH_SIZES.wireRadiusCm, 6, wireRgba));
        o.enabled = true;
      } else {
        o.enabled = false;
      }
    }
    this.nWires = spans.length;

    // Bulbs
    const bl = plan.bulbs;
    this.ensure(this.bulbs, bl.length, "Bulb");
    this.ensure(this.glows, bl.length, "Glow", this.glowMat);
    if (!this.glowMeshCache) {
      this.glowMeshCache = glowMesh([1, 0.7, 0.1, 1]);
    }
    const bulbSize = frame.typeId === "cafe" ? MESH_SIZES.cafe : frame.typeId === "fairy" ? MESH_SIZES.fairy : MESH_SIZES.bistro;
    this.lowestBySpan = {};
    const lowestVal: { [span: number]: number } = {};
    this.nRed = 0;
    this.redObjs = [];
    this.redTypeId = frame.typeId;
    this.glowCenters = [];
    this.nGlows = 0;
    if (this.pulseLevel < 0) {
      this.pulseLevel = PULSE.levels - 1;
    }
    for (let i = 0; i < this.bulbs.length; i++) {
      const o = this.bulbs[i];
      const g = this.glows[i];
      if (i < bl.length) {
        const b = bl[i];
        const red = b.tooLow && !lights;
        this.setMesh(
          o,
          red
            ? this.bulbMeshFor(frame.typeId, "red", this.pulseLevel)
            : this.bulbMeshFor(frame.typeId, lights ? "lights" : "clear", 0),
        );
        const t = o.getTransform();
        t.setWorldPosition(new vec3(b.position.x, b.position.y, b.position.z));
        t.setWorldRotation(quat.quatIdentity());
        t.setWorldScale(vec3.one());
        o.enabled = true;
        if (b.tooLow) {
          this.nRed++;
        }
        if (red) {
          this.redObjs.push(o);
        }
        const cur = lowestVal[b.spanIndex];
        if (cur === undefined || b.bulbBottom < cur) {
          lowestVal[b.spanIndex] = b.bulbBottom;
          this.lowestBySpan[b.spanIndex] = o;
        }
        // glow: ~3x the bulb's size, only in lights mode
        const centre = new vec3(b.position.x, b.bulbBottom + bulbSize.y * 0.35, b.position.z);
        this.glowCenters.push(centre);
        this.setMesh(g, this.glowMeshCache);
        g.getTransform().setWorldScale(vec3.one().uniformScale(bulbSize.x * GLOW_SIZE_MULT * 0.5));
        g.enabled = lights;
        if (lights) {
          this.nGlows++;
        }
      } else {
        o.enabled = false;
        g.enabled = false;
      }
    }
    this.nBulbs = bl.length;
    if (lights) {
      this.billboardGlows();
    }

    // Markers and rings (rings around every hook in plan; cyan after Done; hidden in lights)
    const hooks = frame.hooks;
    this.ensure(this.markers, hooks.length, "Hook");
    this.ensure(this.rings, hooks.length, "Ring");
    if (!this.markerMesh) {
      this.markerMesh = hookMarkerMesh(this.rgba(this.markerColor));
    }
    if (!this.ringPlanMesh) {
      this.ringPlanMesh = ringMesh(this.rgba(this.planRingColor));
    }
    if (!this.ringCyanMesh) {
      this.ringCyanMesh = ringMesh(this.rgba(this.ringColor));
    }
    for (let i = 0; i < this.markers.length; i++) {
      const m = this.markers[i];
      const r = this.rings[i];
      if (i < hooks.length) {
        const h = hooks[i];
        this.setMesh(m, this.markerMesh);
        this.orient(m, h.position, h.normal);
        this.setMesh(r, this.ringCyanWanted() ? this.ringCyanMesh : this.ringPlanMesh);
        const n = h.normal.length > 1e-5 ? h.normal.normalize() : new vec3(0, 0, 1);
        this.orient(r, h.position.add(n.uniformScale(0.5)), h.normal);
        m.enabled = !lights;
        r.enabled = !lights;
      } else {
        m.enabled = false;
        r.enabled = false;
      }
    }
    this.nMarkers = hooks.length;
    this.nRings = hooks.length;

    // Dashed walk-under lines (one per span with red bulbs)
    const lines = frame.lines;
    this.ensure(this.dashObjs, lines.length, "WalkUnderDashes", this.alphaMat);
    this.nDashLines = 0;
    for (let i = 0; i < this.dashObjs.length; i++) {
      const o = this.dashObjs[i];
      const ln = i < lines.length ? lines[i] : null;
      const mesh = ln ? this.dashMesh(ln.a, ln.b) : null;
      if (ln && mesh) {
        const t = o.getTransform();
        t.setWorldPosition(vec3.zero());
        t.setWorldRotation(quat.quatIdentity());
        t.setWorldScale(vec3.one());
        this.setMesh(o, mesh);
        o.enabled = !lights;
        this.nDashLines++;
      } else {
        o.enabled = false;
      }
    }
  }

  private ringCyanWanted(): boolean {
    return this.ringsCyanWanted;
  }

  private billboardGlows(): void {
    if (!this.cameraObj) {
      return;
    }
    const cp = this.cameraObj.getTransform().getWorldPosition();
    for (let i = 0; i < this.glowCenters.length && i < this.glows.length; i++) {
      const g = this.glows[i];
      if (!g.enabled) {
        continue;
      }
      const c = this.glowCenters[i];
      const toCam = cp.sub(c);
      if (toCam.length < 1e-3) {
        continue;
      }
      const n = toCam.normalize();
      const t = g.getTransform();
      t.setWorldPosition(c.add(n.uniformScale(3))); // just in front of the bulb so the bulb does not clip the halo
      t.setWorldRotation(quat.lookAt(n, new vec3(0, 1, 0)));
    }
  }

  private onUpdate(): void {
    if (!this.ok) {
      return;
    }
    this.updateGrabRing();
    if (this.lightsMode) {
      this.billboardGlows();
      return;
    }
    if (this.redObjs.length === 0) {
      return;
    }
    this.pulseClock += getDeltaTime();
    const s = 0.5 + 0.5 * Math.sin(this.pulseClock * PULSE.hz * Math.PI * 2);
    const level = Math.round(s * (PULSE.levels - 1));
    if (level !== this.pulseLevel) {
      this.pulseLevel = level;
      const m = this.bulbMeshFor(this.redTypeId, "red", level);
      for (const o of this.redObjs) {
        this.setMesh(o, m);
      }
    }
  }

  /**
   * Soft ring round the bulb that a press would grab (null hides it). It faces the viewer and grows with distance so it
   * always reads at least as wide as the grab target (about 4 degrees across).
   */
  setGrabRing(center: vec3 | null): void {
    this.grabCenter = center;
    if (!this.ok) {
      return;
    }
    if (center && !this.grabRing) {
      this.grabRing = this.makeObj("GrabRing", this.alphaMat);
      this.setMesh(this.grabRing, ringMesh(this.rgba(this.grabRingColor)));
    }
    this.updateGrabRing();
  }

  get grabRingVisible(): boolean {
    return !!this.grabRing && this.grabRing.enabled;
  }

  private updateGrabRing(): void {
    const r = this.grabRing;
    if (!r) {
      return;
    }
    const c = this.grabCenter;
    if (!c || this.lightsMode) {
      r.enabled = false;
      return;
    }
    r.enabled = true;
    const cp = this.cameraObj ? this.cameraObj.getTransform().getWorldPosition() : c.add(new vec3(0, 0, 100));
    const toCam = cp.sub(c);
    const d = toCam.length;
    const n = d > 1e-3 ? toCam.uniformScale(1 / d) : new vec3(0, 0, 1);
    const t = r.getTransform();
    t.setWorldPosition(c.add(n.uniformScale(2)));
    t.setWorldRotation(quat.lookAt(n, new vec3(0, 1, 0)));
    const s = Math.max(2, 0.01 * d); // ring diameter is 7 cm x scale: 1% of the distance = 4 degrees across
    t.setWorldScale(new vec3(s, s, s));
  }

  setLightsMode(on: boolean): void {
    if (this.lightsMode === on) {
      return;
    }
    this.lightsMode = on;
    if (this.ok && this.lastFrame) {
      this.render(this.lastFrame);
    }
  }

  /** Rings are always present in plan; Done turns them cyan (labelled by the UI half). */
  setRingsCyan(v: boolean): void {
    if (this.ringsCyanWanted === v) {
      return;
    }
    this.ringsCyanWanted = v;
    if (this.ok && this.lastFrame) {
      this.render(this.lastFrame);
    }
  }

  lowestBulbObject(spanIndex: number): SceneObject | null {
    return this.lowestBySpan[spanIndex] || null;
  }

  get bulbCount(): number {
    return this.nBulbs;
  }
  /** Bulbs flagged too low by the plan (regardless of lights mode). */
  get redBulbCount(): number {
    return this.nRed;
  }
  /** Red bulbs currently drawn red and pulsing (false in lights mode). */
  get pulsing(): boolean {
    return this.redObjs.length > 0 && !this.lightsMode;
  }
  get lineVisible(): boolean {
    return this.nDashLines > 0 && !this.lightsMode;
  }
  get dashOpacity(): number {
    return DASH_OPACITY;
  }
  get dashRadiusCm(): number {
    return MESH_SIZES.walkUnderRadiusCm;
  }
  get lineCount(): number {
    return this.lightsMode ? 0 : this.nDashLines;
  }
  get ringsCount(): number {
    return this.nRings;
  }
  get markersCount(): number {
    return this.nMarkers;
  }
  /** Rings currently shown (plan or done; false in lights mode). */
  get ringsVisible(): boolean {
    return this.nRings > 0 && !this.lightsMode;
  }
  get ringsCyan(): boolean {
    return this.nRings > 0 && this.ringsCyanWanted && !this.lightsMode;
  }
  get wireCount(): number {
    return this.nWires;
  }
  get glowCount(): number {
    return this.lightsMode ? this.nGlows : 0;
  }
  get lightsOn(): boolean {
    return this.lightsMode;
  }
}
