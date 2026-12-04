/**
 * StringTheoryMain: entry/orchestrator for the String Theory Lens.
 *
 * Owns: wiring between the UI modules, hook placement, bulb dragging and the renderer. All domain state lives in
 * StringTheoryState; all numbers come from StringTheoryCore via state.computePlan().
 * Expects @inputs wired by bootstrap (see below). Must not create UI or touch UIKit.
 * Lifecycle: onAwake only validates inputs and binds OnStart; everything cross-component happens in OnStart.
 */
import {
  P3,
  RunPlan,
  STRING_TYPES,
  cmText,
  lowestPoint,
  shoppingList,
} from "./Core/StringTheoryCore";
import {
  DragHandle,
  DragLimit,
  FLOOR_CLEARANCE_CM,
  HookHit,
  HookSource,
  HookVisual,
  LAYOUT,
  LOG_TAG,
  STAND_IN,
  StringTheoryMode,
  SurfacePinch,
  WALK_UNDER,
  toP3,
  toVec3,
} from "./StringTheorySceneContracts";
import { StringTheoryState } from "./StringTheoryState";
import { StringTheoryStringView } from "./StringTheoryStringView";
import { StringTheoryStandInRoom } from "./StringTheoryStandInRoom";
import { StringTheoryHookPlacer } from "./StringTheoryHookPlacer";
import { StringTheoryBulbDrag } from "./StringTheoryBulbDrag";
import { StringTheoryAudioController } from "./StringTheoryAudioController";
import { StringTheoryControlsUI } from "./StringTheoryControlsUI";
import { StringTheoryShoppingCardUI } from "./StringTheoryShoppingCardUI";
import { StringTheoryWorldLabelsUI } from "./StringTheoryWorldLabelsUI";

const READOUT_FADE_OUT_SEC = 0.5;
const TYPE_SHORT: { [id: string]: string } = { bistro: "Bistro", cafe: "Cafe", fairy: "Fairy lights" };

@component
export class StringTheoryMain extends BaseScriptComponent {
  @input controlsUI!: StringTheoryControlsUI;
  @input cardUI!: StringTheoryShoppingCardUI;
  @input labelsUI!: StringTheoryWorldLabelsUI;
  @input stringView!: StringTheoryStringView;
  @input standIn!: StringTheoryStandInRoom;
  @input hookPlacer!: StringTheoryHookPlacer;
  @input bulbDrag!: StringTheoryBulbDrag;
  @input audio!: StringTheoryAudioController;
  @input cameraObj!: SceneObject;
  @input walkUnderDefaultCm: number = WALK_UNDER.defaultCm;
  @input readoutFadeSec: number = 1.5;
  @input tautEpsilon: number = 0.002;

  private state!: StringTheoryState;
  private started = false;
  private _plan: RunPlan | null = null;
  private hookNormals: vec3[] = [];
  private dragSpan = -1;
  private dragStartLowestY = 0;
  private lastTooLow = 0;
  private _hitTestAvailable = false;
  private _hookSource: HookSource = "none";
  private _undoEnabled = false;
  private _doneEnabled = false;
  private dragLimit: DragLimit = "ok";
  private _measuredFloorY: number | null = null;
  private _floorAssumed = false;
  private cardPos: vec3 | null = null;
  private lineSpans: number[] = [];
  private eyeOverride: vec3 | null = null;
  private headState: "none" | "clear" | "hit" = "none";
  private headText = "";

  onAwake(): void {
    if (!this.controlsUI || !this.cardUI || !this.labelsUI || !this.stringView || !this.standIn ||
        !this.hookPlacer || !this.bulbDrag || !this.audio) {
      print(LOG_TAG + " StringTheoryMain: required @input missing (controlsUI/cardUI/labelsUI/stringView/standIn/hookPlacer/bulbDrag/audio)");
      return;
    }
    this.state = new StringTheoryState(-160, this.walkUnderDefaultCm, this.tautEpsilon);
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.updateHead());
  }

  private onStart(): void {
    this.state.setFloorY(this.standIn.floorY);
    if (this.cameraObj) {
      this.hookPlacer.setCamera(this.cameraObj);
      this.stringView.setCamera(this.cameraObj);
    }
    this.hookPlacer.onProbeTimedOut.add(() => this.onProbeTimedOut());
    this.hookPlacer.onFloorFound.add((y: number) => this.onFloorFound(y));
    this.hookPlacer.onFloorProbeFailed.add(() => this.onFloorFailed());
    this.standIn.onSurfacePinched.add((p: SurfacePinch) => this.onSurfacePinched(p));
    this.hookPlacer.onHookRequested.add((h: HookHit) => this.onWorldHook(h));
    this.hookPlacer.onAvailabilityChanged.add((a: boolean) => this.onHitTestAvailability(a));
    this.hookPlacer.setPressGuard(() => this.bulbDrag.pressOnHandle);
    this.bulbDrag.onGrabHover.add((c: vec3 | null) => this.stringView.setGrabRing(c));
    this.bulbDrag.onBeginDrag.add((i: number) => this.beginDrag(i));
    this.bulbDrag.onDragMove.add((m) => this.dragSpanLowestTo(m.spanIndex, this.dragStartLowestY + m.deltaY));
    this.bulbDrag.onEndDrag.add(() => this.endDrag());
    this.controlsUI.onCycleType.add(() => { this.audio.playTap(); this.cycleType(); });
    this.controlsUI.onUndo.add(() => { this.audio.playTap(); this.undo(); });
    this.controlsUI.onLights.add(() => { this.audio.playTap(); this.pressLights(); });
    this.controlsUI.onDone.add(() => { this.audio.playTap(); this.pressDone(); });
    this.controlsUI.onPlan.add(() => { this.audio.playTap(); this.pressPlan(); });
    this.controlsUI.onWalkUnderChanged.add((cm: number) => this.setWalkUnder(cm));
    this.cardUI.onEdit.add(() => { this.audio.playTap(); this.pressEdit(); });
    this.started = true;
    if (this.hookPlacer.hitTestAvailable) this.onHitTestAvailability(true);
    else if (this.hookPlacer.probeTimedOut) this.onProbeTimedOut();
    if (this.hookPlacer.floorHeightY !== null) this.onFloorFound(this.hookPlacer.floorHeightY);
    else if (this.hookPlacer.floorProbeFinished) this._floorAssumed = true;
    this.controlsUI.setWalkUnderCm(this.state.walkUnderCm);
    this.refresh();
    this.applyMode();
  }

  // ---------------------------------------------------------------- public API (LEAF)

  get hooks(): P3[] { return this.state ? this.state.hooks : []; }
  get spanLengths(): number[] { return this.state ? this.state.spanLengths : []; }
  get plan(): RunPlan | null { return this._plan; }
  get tooLowCount(): number { return this._plan ? this._plan.tooLowCount : 0; }
  get lineVisible(): boolean { return this.stringView ? this.stringView.lineVisible : false; }
  get mode(): StringTheoryMode { return this.state ? this.state.mode : "plan"; }
  get cardVisible(): boolean { return this.cardUI ? this.cardUI.isCardVisible() : false; }
  get ringsCount(): number { return this.stringView ? this.stringView.ringsCount : 0; }
  get readoutText(): string { return this.labelsUI ? this.labelsUI.getReadoutText() : ""; }
  get readoutVisible(): boolean { return this.labelsUI ? this.labelsUI.isReadoutVisible() : false; }
  get typeId(): string { return this.state ? this.state.type.id : ""; }
  get walkUnderCm(): number { return this.state ? this.state.walkUnderCm : this.walkUnderDefaultCm; }
  get floorY(): number { return this.state ? this.state.floorY : -160; }
  get floorAssumed(): boolean { return this._floorAssumed; }
  get measuredFloorY(): number | null { return this._measuredFloorY; }
  get hitTestAvailable(): boolean { return this._hitTestAvailable; }
  get statusText(): string { return this.controlsUI ? this.controlsUI.getStatusText() : ""; }
  get outlineVisible(): boolean { return this.standIn ? this.standIn.outlineVisible : false; }
  get hookSource(): HookSource { return this._hookSource; }
  get lineLabelText(): string { return this.labelsUI ? this.labelsUI.getLineLabelText() : ""; }
  get undoEnabled(): boolean { return this._undoEnabled; }
  get doneEnabled(): boolean { return this._doneEnabled; }
  get redBulbCount(): number { return this.stringView ? this.stringView.redBulbCount : 0; }
  get ringsCyan(): boolean { return this.stringView ? this.stringView.ringsCyan : false; }
  get pulsing(): boolean { return this.stringView ? this.stringView.pulsing : false; }

  /** Live head-clearance label state (round 4): text shown under the bulb nearest your head, or "" when hidden. */
  get headLabelText(): string { return this.labelsUI ? this.labelsUI.getHeadLabelText() : ""; }
  get headLabelVisible(): boolean { return this.labelsUI ? this.labelsUI.isHeadLabelVisible() : false; }
  get headLabelRed(): boolean { return this.labelsUI ? this.labelsUI.isHeadLabelRed() : false; }

  /** Test seam: measure the head label from this eye position instead of the camera (null = the camera). */
  setEyeOverride(p: vec3 | null): void {
    this.eyeOverride = p;
    this.updateHead();
  }

  /** Place a hook at world point p. Normal defaults to the nearest stand-in wall. */
  placeHookAt(p: vec3, normal?: vec3, source?: HookSource): void {
    if (!this.state) return;
    this._hookSource = source || "api";
    const n = normal ? normal.normalize() : this.defaultNormal(p);
    this.state.addHook(toP3(p.add(n.uniformScale(LAYOUT.hookSurfaceOffsetCm))));
    this.hookNormals.push(n);
    print(LOG_TAG + " hook " + this.state.hooks.length + " placed via " + this._hookSource + " at " +
      p.x.toFixed(1) + "," + p.y.toFixed(1) + "," + p.z.toFixed(1));
    this.audio.playHookClick();
    this.refresh();
  }

  beginDrag(spanIndex: number): void {
    if (!this.state || !this._plan || spanIndex < 0 || spanIndex >= this._plan.spans.length) return;
    this.state.beginGesture();
    this.dragSpan = spanIndex;
    this.dragStartLowestY = lowestPoint(this._plan.spans[spanIndex]).y;
    this.dragLimit = "ok";
    this.controlsUI.setUndoEnabled(true);
  }

  dragSpanLowestTo(spanIndex: number, y: number): void {
    if (!this.state) return;
    this.dragLimit = this.state.setSpanLowestY(spanIndex, y);
    this.refresh();
    this.showReadout(spanIndex);
  }

  endDrag(): void {
    if (this.dragSpan >= 0 && this.labelsUI) this.labelsUI.releaseReadout(this.readoutFadeSec, READOUT_FADE_OUT_SEC);
    this.dragSpan = -1;
    this.refresh();
  }

  pressDone(): void {
    if (!this.state || this.state.hooks.length < 2) return;
    this.setMode("done");
    this.showCard();
  }
  pressEdit(): void { this.setMode("plan"); }
  pressLights(): void { this.setMode("lights"); }
  pressPlan(): void { this.setMode("plan"); }

  undo(): void {
    if (!this.state) return;
    if (this.state.undo()) {
      this.hookNormals.length = this.state.hooks.length;
      this.refresh();
    }
  }

  cycleType(): void {
    if (!this.state) return;
    this.state.cycleType();
    this.refresh();
  }

  setWalkUnder(cm: number): void {
    if (!this.state) return;
    if (Math.abs(cm - this.state.walkUnderCm) < 1e-6) return;
    this.state.setWalkUnder(cm);
    if (this.started) this.controlsUI.setWalkUnderCm(this.state.walkUnderCm);
    this.refresh();
  }

  // ---------------------------------------------------------------- internals

  private setMode(m: StringTheoryMode): void {
    if (!this.state) return;
    if (m !== "done") this.cardPos = null;
    this.state.setMode(m);
    this.applyMode();
    if (m !== "done" && this.started) this.cardUI.hideCard();
  }

  private applyMode(): void {
    if (!this.started) return;
    const m = this.state.mode;
    this.controlsUI.setMode(m);
    this.stringView.setLightsMode(m === "lights");
    this.stringView.setRingsCyan(m === "done");
    this.labelsUI.setHookLabelsVisible(m === "done");
    if (m !== "done") this.cardUI.hideCard();
    if (m === "lights") {
      this.labelsUI.hideReadout();
      this.labelsUI.setLineLabel("", null);
    }
    this.refresh();
  }

  private camRightHoriz(): vec3 {
    const t = this.cameraObj ? this.cameraObj.getTransform() : null;
    const r = t ? t.right : new vec3(1, 0, 0);
    const h = new vec3(r.x, 0, r.z);
    return h.length > 1e-4 ? h.normalize() : new vec3(1, 0, 0);
  }

  private camPos(): vec3 {
    return this.cameraObj ? this.cameraObj.getTransform().getWorldPosition() : vec3.zero();
  }

  /** "1 × Bistro string, 7.6 m, 25 bulbs" -> "1 × Bistro string (7.6 m, 25 bulbs)": only the first comma moves. */
  private itemLine(raw: string): string {
    const i = raw.indexOf(",");
    if (i < 0) return raw;
    return raw.substring(0, i) + " (" + raw.substring(i + 1).trim() + ")";
  }

  private showCard(): void {
    if (!this.started || !this._plan || this.state.hooks.length < 1) return;
    const plan = this._plan;
    const lines = shoppingList(plan, this.state.type);
    const camPos = this.camPos();
    // Placed ONCE (world-anchored): ~100 cm ahead of the camera along its horizontal forward, eye level - 4 cm,
    // 12 cm to the camera's left. Later refreshes reuse the same spot; the UI billboards it to the camera.
    if (!this.cardPos) {
      const t = this.cameraObj ? this.cameraObj.getTransform() : null;
      const look = t ? t.back : new vec3(0, 0, -1);
      let fwd = new vec3(look.x, 0, look.z);
      fwd = fwd.length > 1e-4 ? fwd.normalize() : new vec3(0, 0, -1);
      const right = this.camRightHoriz();
      this.cardPos = new vec3(camPos.x, camPos.y - LAYOUT.cardBelowEyeCm, camPos.z)
        .add(fwd.uniformScale(LAYOUT.cardDistanceCm))
        .add(right.uniformScale(-LAYOUT.cardLeftCm));
    }
    const pos = this.cardPos;
    this.cardUI.showCard(
      {
        title: "What to buy",
        itemText: this.itemLine(lines[0]),
        hooksText: lines[2],
        spareText: "Spare " + cmText(plan.spareCm) + ": wrap it at the last hook",
      },
      pos,
      camPos,
    );
  }

  /**
   * Live head check. When the eye is within LAYOUT.headSideCm (sideways) of a span's line, the bulb of that span nearest
   * to the eye gets a label under it: clearance from the top of the head (eye height + 11 cm, so no floor is needed).
   */
  private updateHead(): void {
    if (!this.started || !this._plan || !this.labelsUI) return;
    const plan = this._plan;
    const eye = this.eyeOverride ? this.eyeOverride : this.camPos();
    let best: { position: P3; bulbBottom: number } | null = null;
    let bestD = Infinity;
    if (this.state.mode !== "lights") {
      for (let i = 0; i < plan.spans.length; i++) {
        const ha = this.state.hooks[i];
        const hb = this.state.hooks[i + 1];
        if (!ha || !hb || !plan.spans[i].feasible) continue;
        const dx = hb.x - ha.x;
        const dz = hb.z - ha.z;
        const len2 = dx * dx + dz * dz;
        let t = len2 > 1e-6 ? ((eye.x - ha.x) * dx + (eye.z - ha.z) * dz) / len2 : 0;
        t = Math.max(0, Math.min(1, t));
        const side = Math.hypot(eye.x - (ha.x + dx * t), eye.z - (ha.z + dz * t));
        if (side > LAYOUT.headSideCm) continue;
        for (const b of plan.bulbs) {
          if (b.spanIndex !== i) continue;
          const d = Math.hypot(b.position.x - eye.x, b.position.z - eye.z);
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
      }
    }
    if (!best) {
      this.headState = "none";
      this.headText = "";
      this.labelsUI.setHeadLabel("", null, false);
      return;
    }
    const clear = best.bulbBottom - (eye.y + LAYOUT.headTopAboveEyeCm);
    const hit = clear <= 0;
    const text = hit ? "hits your head" : "clears your head by " + cmText(clear);
    const toEye = eye.sub(new vec3(best.position.x, 0, best.position.z));
    toEye.y = 0;
    const tv = toEye.length > 1e-3 ? toEye.normalize() : new vec3(0, 0, 1);
    const pos = new vec3(best.position.x, best.bulbBottom - LAYOUT.headLabelDropCm, best.position.z).add(tv.uniformScale(LAYOUT.readoutTowardViewerCm));
    if (hit && this.headState !== "hit" && this.state.mode !== "lights") this.audio.playChime();
    this.headState = hit ? "hit" : "clear";
    this.headText = text;
    this.labelsUI.setHeadLabel(text, pos, hit);
  }

  private lowestBulb(plan: RunPlan, spanIndex: number): { position: P3; bulbBottom: number } | null {
    let best: { position: P3; bulbBottom: number } | null = null;
    for (const b of plan.bulbs) {
      if (b.spanIndex === spanIndex && (!best || b.bulbBottom < best.bulbBottom)) best = b;
    }
    return best;
  }

  private showReadout(spanIndex: number): void {
    if (!this.started || !this._plan || spanIndex < 0 || spanIndex >= this._plan.spans.length) return;
    const span = this._plan.spans[spanIndex];
    const best = this.lowestBulb(this._plan, spanIndex);
    const lowest = lowestPoint(span);
    const p = best ? new vec3(best.position.x, best.bulbBottom, best.position.z) : toVec3(lowest.point);
    const toViewer = this.camPos().sub(p);
    toViewer.y = 0;
    const tv = toViewer.length > 1e-3 ? toViewer.normalize() : new vec3(0, 0, 1);
    const pos = p.add(this.camRightHoriz().uniformScale(LAYOUT.readoutRightCm)).add(tv.uniformScale(LAYOUT.readoutTowardViewerCm));
    let text = "Span " + (spanIndex + 1) + ": " + cmText(span.length);
    if (this.dragLimit === "floor") text += " · stopped " + FLOOR_CLEARANCE_CM + " cm above the floor";
    else if (this.dragLimit === "taut") text += " · can't pull tighter than straight";
    this.labelsUI.showReadout(text, pos);
  }

  private defaultNormal(p: vec3): vec3 {
    const dBack = Math.abs(p.z - STAND_IN.backZ);
    const dLeft = Math.abs(p.x - STAND_IN.cornerX);
    return dBack <= dLeft ? new vec3(0, 0, 1) : new vec3(1, 0, 0);
  }

  private onSurfacePinched(p: SurfacePinch): void {
    if (p.surface === "floor" || p.normal.y > 0.9) return; // floor pinches do not place hooks
    this.placeHookAt(p.position, p.normal, "standin");
  }

  private onWorldHook(h: HookHit): void {
    if (h.normal.y > 0.9) {
      this.state.setFloorY(h.position.y);
      this.refresh();
      return;
    }
    this.placeHookAt(h.position, h.normal, "worldquery");
  }

  private onHitTestAvailability(a: boolean): void {
    this._hitTestAvailable = a;
    if (a) this.standIn.setActive(false); // real surfaces work: stand-in colliders and outline stay off
  }

  private onFloorFound(y: number): void {
    this._measuredFloorY = y;
    this._floorAssumed = false;
    if (!this.state) return;
    this.state.setFloorY(y);
    this.refresh();
  }

  private onFloorFailed(): void {
    if (this._measuredFloorY !== null) return;
    this._floorAssumed = true;
    this.refresh();
  }

  private onProbeTimedOut(): void {
    if (this._hitTestAvailable) return;
    this.standIn.setActive(true); // outline visible, stand-in planes are the hook surfaces
  }

  private hookVisuals(): HookVisual[] {
    const out: HookVisual[] = [];
    this.state.hooks.forEach((h, i) => {
      out.push({ position: toVec3(h), normal: this.hookNormals[i] || new vec3(0, 0, 1) });
    });
    return out;
  }

  /** One dashed segment per span that has red bulbs: hook a -> hook b at floor + walk-under, 4 cm off the wall. */
  private walkLines(plan: RunPlan): { a: vec3; b: vec3 }[] {
    const out: { a: vec3; b: vec3 }[] = [];
    this.lineSpans = [];
    if (plan.tooLowCount <= 0) return out;
    const y = this.state.floorY + this.state.walkUnderCm;
    const off = LAYOUT.lineWallOffsetCm - LAYOUT.hookSurfaceOffsetCm;
    plan.spans.forEach((span, i) => {
      if (!plan.bulbs.some((b) => b.spanIndex === i && b.tooLow)) return;
      const ha = this.state.hooks[i];
      const hb = this.state.hooks[i + 1];
      const a = new vec3(ha.x, y, ha.z).add((this.hookNormals[i] || new vec3(0, 0, 1)).uniformScale(off));
      const b = new vec3(hb.x, y, hb.z).add((this.hookNormals[i + 1] || new vec3(0, 0, 1)).uniformScale(off));
      out.push({ a, b });
      this.lineSpans.push(i);
    });
    return out;
  }

  private statusFor(plan: RunPlan): { text: string; tone: "info" | "warn" | "ok"; arrow: vec3 | null } {
    const n = this.state.hooks.length;
    if (n === 0) return { text: "Pinch high on a wall to place the first hook", tone: "info", arrow: null };
    if (n === 1) return { text: "Now pinch where the string ends", tone: "info", arrow: null };
    const walk = cmText(this.state.walkUnderCm);
    if (plan.tooLowCount > 0 && plan.lowestSpanIndex >= 0) {
      let target: vec3 | null = null;
      let bestY = Infinity;
      for (const b of plan.bulbs) {
        if (b.tooLow && b.bulbBottom < bestY) {
          bestY = b.bulbBottom;
          target = toVec3(b.position);
        }
      }
      const k = plan.lowestSpanIndex;
      const c = plan.tooLowCount;
      return {
        text: c + (c === 1 ? " bulb" : " bulbs") + " under " + walk + " on span " + (k + 1) + ": pull it up " + cmText(plan.spanLifts[k]),
        tone: "warn",
        arrow: target,
      };
    }
    return { text: "All bulbs clear " + walk, tone: "ok", arrow: null };
  }

  private refresh(): void {
    if (!this.state) return;
    const plan = this.state.computePlan();
    this._plan = plan;
    if (!this.started) return;
    const type = this.state.type;
    const lights = this.state.mode === "lights";
    const lines = this.walkLines(plan);
    this.stringView.render({ plan, typeId: type.id, hooks: this.hookVisuals(), lines });

    // drag handles: lowest bulb of every feasible span
    const handles: DragHandle[] = [];
    plan.spans.forEach((span, i) => {
      if (!span.feasible) return;
      const best = this.lowestBulb(plan, i);
      if (!best) return;
      const dirLen = Math.sqrt(span.dirX * span.dirX + span.dirZ * span.dirZ);
      const dir = dirLen > 1e-6 ? new vec3(span.dirX, 0, span.dirZ) : new vec3(1, 0, 0);
      const nrm = vec3.up().cross(dir).normalize();
      handles.push({
        spanIndex: i,
        center: new vec3(best.position.x, best.position.y - type.bulbDropCm * 0.5, best.position.z),
        planePoint: toVec3(span.a),
        planeNormal: nrm,
      });
    });
    this.bulbDrag.setHandles(handles);

    // controls + status line
    this._undoEnabled = this.state.hooks.length >= 1 || this.state.canUndo();
    this._doneEnabled = this.state.hooks.length >= 2;
    this.controlsUI.setTypeLabel((TYPE_SHORT[type.id] || type.id) + " " + cmText(type.lengthCm));
    this.controlsUI.setUndoEnabled(this._undoEnabled);
    this.controlsUI.setDoneEnabled(this._doneEnabled);
    const st = this.statusFor(plan);
    if (this._floorAssumed) st.text += " (floor assumed)";
    this.controlsUI.setStatus(st.text, st.tone, st.arrow);
    if (this.lastTooLow === 0 && plan.tooLowCount > 0 && !lights) this.audio.playChime();
    this.lastTooLow = plan.tooLowCount;

    // walk-under line label: right end of the lowest-red span's line + 3 cm
    if (lines.length > 0 && !lights) {
      let li = this.lineSpans.indexOf(plan.lowestSpanIndex);
      if (li < 0) li = 0;
      const seg = lines[li];
      const r = this.camRightHoriz();
      const end = seg.a.dot(r) >= seg.b.dot(r) ? seg.a : seg.b;
      this.labelsUI.setLineLabel(cmText(this.state.walkUnderCm), end.sub(r.uniformScale(LAYOUT.lineLabelRightCm)).add(new vec3(0, LAYOUT.lineLabelLiftCm, 0)));
    } else {
      this.labelsUI.setLineLabel("", null);
    }

    // hook labels (shown after Done only)
    this.labelsUI.setHookLabels(
      this.state.hooks.map((h, i) => {
        const n = this.hookNormals[i] || new vec3(0, 0, 1);
        return {
          text: "hook " + (i + 1) + " · " + cmText(h.y - this.state.floorY) + " up",
          worldPos: new vec3(h.x, h.y + LAYOUT.ringLabelRiseCm, h.z).add(n.uniformScale(1.5)),
        };
      }),
    );
    // keep the card numbers live while it is open
    if (this.state.mode === "done" && this.cardUI.isCardVisible()) this.showCard();
    this.updateHead();
  }
}
