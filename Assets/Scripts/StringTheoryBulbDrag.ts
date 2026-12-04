import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider";
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { DragHandle, DragMove, LOG_TAG } from "./StringTheorySceneContracts";

interface HandleSlot {
  obj: SceneObject;
  collider: ColliderComponent;
  interactable: Interactable;
  size: vec2; // current collider width/height in cm
  ikHover: boolean;
}

/** The grab target is at least this wide as seen from where you stand (degrees, full width). */
const GRAB_ACROSS_DEG = 4;
const HALF_GRAB_TAN = Math.tan((GRAB_ACROSS_DEG * 0.5 * Math.PI) / 180);
/** Press/hover cone half-angle for the mouse path (a touch of extra slack over the collider). */
const GRAB_CONE_DEG = 2.4;
type DragSource = "none" | "touch" | "ik";

@component
export class StringTheoryBulbDrag extends BaseScriptComponent {
  @input("vec3")
  colliderSize: vec3 = new vec3(12, 16, 12);

  private _begin = new Event<number>();
  private _move = new Event<DragMove>();
  private _end = new Event<void>();

  get onBeginDrag(): PublicApi<number> {
    return this._begin.publicApi();
  }
  get onDragMove(): PublicApi<DragMove> {
    return this._move.publicApi();
  }
  get onEndDrag(): PublicApi<void> {
    return this._end.publicApi();
  }

  private slots: HandleSlot[] = [];
  private handles: DragHandle[] = [];
  private activeIndex = -1; // pooled slot index being dragged
  private activeSpan = -1;
  private grabY = 0;
  private lastDeltaY = 0;
  private fallbackAccum = 0;
  private source: DragSource = "none";
  private cursor: vec2 | null = null;
  private touchGrab = false; // the current press began on a handle (mouse path)
  private frame = 0;
  private pressEndFrame = -100;
  private hoverIndex = -1;
  private camera: WorldCameraFinderProvider | null = null;

  private _hover = new Event<vec3 | null>();
  /** Centre of the bulb a press would grab right now (mouse hover or hand hover), or null. */
  get onGrabHover(): PublicApi<vec3 | null> {
    return this._hover.publicApi();
  }

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => {
      try {
        this.camera = WorldCameraFinderProvider.getInstance();
      } catch (e) {
        this.camera = null;
      }
    });
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    this.createEvent("HoverEvent").bind((ev: HoverEvent) => {
      this.cursor = ev.getHoverPosition();
      this.updateHover();
    });
    this.createEvent("TouchStartEvent").bind((ev: TouchStartEvent) => this.onTouchStart(ev.getTouchPosition()));
    this.createEvent("TouchMoveEvent").bind((ev: TouchMoveEvent) => this.onTouchMove(ev.getTouchPosition()));
    this.createEvent("TouchEndEvent").bind((ev: TouchEndEvent) => this.onTouchEnd(ev.getTouchPosition()));
  }

  /**
   * True while a press that began on a drag handle is down, and for two frames after it ends, so the hook placer
   * (which decides on the release frame) never turns that press into a hook.
   */
  get pressOnHandle(): boolean {
    return this.touchGrab || this.source !== "none" || this.frame - this.pressEndFrame <= 2;
  }

  /** The handle a press at the current cursor would grab (index into the pooled slots), or -1. */
  get hoveredSlot(): number {
    return this.hoverIndex;
  }

  /** World centre of handle i (the lowest bulb of its span), or null. */
  handleCenter(i: number): vec3 | null {
    return i >= 0 && i < this.handles.length ? this.handles[i].center : null;
  }

  /** Screen-space cursor of the bulb (for tests): 0..1 coordinates of handle i, or null. */
  handleScreenPos(i: number): vec2 | null {
    if (!this.camera || i < 0 || i >= this.handles.length) return null;
    const c = this.handles[i].center;
    return this.camera.worldSpaceToScreenSpace(c.x, c.y, c.z);
  }

  private camPos(): vec3 {
    return this.camera ? this.camera.getTransform().getWorldPosition() : vec3.zero();
  }

  private cursorRay(p: vec2): { o: vec3; d: vec3 } | null {
    if (!this.camera) return null;
    const o = this.camera.screenSpaceToWorldSpace(p.x, p.y, 0);
    const d = this.camera.screenSpaceToWorldSpace(p.x, p.y, 1000).sub(o);
    if (d.length < 1e-4) return null;
    return { o, d: d.normalize() };
  }

  /** Handle whose centre is within the grab cone of the ray, nearest to the ray's axis; -1 if none. */
  private pick(ray: { o: vec3; d: vec3 }): number {
    let best = -1;
    let bestAng = GRAB_CONE_DEG;
    for (let i = 0; i < this.handles.length; i++) {
      if (!this.slots[i] || !this.slots[i].obj.enabled) continue;
      const to = this.handles[i].center.sub(ray.o);
      const len = to.length;
      if (len < 1e-3) continue;
      const ang = (Math.acos(Math.max(-1, Math.min(1, to.dot(ray.d) / len))) * 180) / Math.PI;
      if (ang < bestAng) {
        bestAng = ang;
        best = i;
      }
    }
    return best;
  }

  private updateHover(): void {
    let idx = -1;
    if (this.source === "touch") {
      idx = this.activeIndex;
    } else if (this.cursor) {
      const ray = this.cursorRay(this.cursor);
      if (ray) idx = this.pick(ray);
    }
    if (idx < 0) {
      for (let i = 0; i < this.slots.length && i < this.handles.length; i++) {
        if (this.slots[i].ikHover) {
          idx = i;
          break;
        }
      }
    }
    if (idx === this.hoverIndex) return;
    this.hoverIndex = idx;
    this._hover.invoke(idx >= 0 && this.handles[idx] ? this.handles[idx].center : null);
  }

  private onTouchStart(pos: vec2): void {
    this.cursor = pos;
    if (this.source !== "none") return;
    const ray = this.cursorRay(pos);
    if (!ray) return;
    const i = this.pick(ray);
    if (i < 0) return;
    const h = this.handles[i];
    const y = this.rayPlaneY(ray.o, ray.d, h.planePoint, h.planeNormal);
    this.source = "touch";
    this.touchGrab = true;
    this.activeIndex = i;
    this.activeSpan = h.spanIndex;
    this.grabY = y !== null ? y : h.center.y;
    this.lastDeltaY = 0;
    this._begin.invoke(this.activeSpan);
    this.updateHover();
  }

  private onTouchMove(pos: vec2): void {
    this.cursor = pos;
    if (this.source !== "touch") {
      this.updateHover();
      return;
    }
    const ray = this.cursorRay(pos);
    const h = this.handles[this.activeIndex];
    if (!ray || !h) return;
    const y = this.rayPlaneY(ray.o, ray.d, h.planePoint, h.planeNormal);
    if (y === null || !isFinite(y)) return;
    this.lastDeltaY = y - this.grabY;
    this._move.invoke({ spanIndex: this.activeSpan, deltaY: this.lastDeltaY });
  }

  private onTouchEnd(pos: vec2): void {
    this.cursor = pos;
    if (this.touchGrab) this.pressEndFrame = this.frame;
    this.touchGrab = false;
    if (this.source === "touch") {
      this.source = "none";
      this.activeIndex = -1;
      this.activeSpan = -1;
      this._end.invoke();
      for (let k = this.handles.length; k < this.slots.length; k++) this.slots[k].obj.enabled = false;
    }
    this.updateHover();
  }

  /** Runs the mouse-press code path (cone pick, plane drag) with a screen position; used by LEAF c2. */
  simulateMouse(phase: "press" | "move" | "release", pos: vec2): void {
    if (phase === "press") this.onTouchStart(pos);
    else if (phase === "move") this.onTouchMove(pos);
    else this.onTouchEnd(pos);
  }

  /** Screen position (0..1) of a world point, or null when no camera. */
  screenPosOf(p: vec3): vec2 | null {
    return this.camera ? this.camera.worldSpaceToScreenSpace(p.x, p.y, p.z) : null;
  }

  /** Keep every grab box at least GRAB_ACROSS_DEG wide as seen from the viewer (grows with distance). */
  private onUpdate(): void {
    this.frame++;
    if (!this.camera) return;
    const cp = this.camPos();
    for (let i = 0; i < this.handles.length && i < this.slots.length; i++) {
      const slot = this.slots[i];
      const d = this.handles[i].center.sub(cp).length;
      const w = Math.max(this.colliderSize.x, 2 * d * HALF_GRAB_TAN * 1.05);
      const hgt = Math.max(this.colliderSize.y, 2 * d * HALF_GRAB_TAN * 1.05);
      if (Math.abs(w - slot.size.x) > 1 || Math.abs(hgt - slot.size.y) > 1) this.applySize(slot, w, hgt);
    }
    if (this.source !== "touch") this.updateHover(); // keeps the ring right while the viewer walks
  }

  private applySize(slot: HandleSlot, w: number, h: number): void {
    const shape = Shape.createBoxShape();
    shape.size = new vec3(w, h, this.colliderSize.z);
    slot.collider.shape = shape;
    slot.size = new vec2(w, h);
  }

  get handleCount(): number {
    return this.handles.length;
  }

  setHandles(handles: DragHandle[]): void {
    this.handles = handles.slice();
    for (let i = 0; i < handles.length; i++) {
      if (i >= this.slots.length) {
        this.slots.push(this.createSlot(i));
      }
      const slot = this.slots[i];
      slot.obj.enabled = true;
      slot.obj.getTransform().setWorldPosition(handles[i].center);
    }
    for (let i = handles.length; i < this.slots.length; i++) {
      // Never disable the one being dragged.
      if (i === this.activeIndex) continue;
      this.slots[i].obj.enabled = false;
    }
    // The ring follows the bulb while it moves (or goes away if its handle is gone).
    if (this.hoverIndex >= handles.length) {
      this.hoverIndex = -1;
      this._hover.invoke(null);
    } else if (this.hoverIndex >= 0) {
      this._hover.invoke(handles[this.hoverIndex].center);
    }
  }

  simulateDrag(spanIndex: number, deltaY: number): void {
    this._begin.invoke(spanIndex);
    this._move.invoke({ spanIndex: spanIndex, deltaY: deltaY });
    this._end.invoke();
  }

  private createSlot(i: number): HandleSlot {
    const obj = global.scene.createSceneObject("DragHandle_" + i);
    obj.setParent(this.sceneObject);
    const collider = obj.createComponent("Component.ColliderComponent") as ColliderComponent;
    const shape = Shape.createBoxShape();
    shape.size = this.colliderSize;
    collider.shape = shape;
    const interactable = obj.createComponent(Interactable.getTypeName()) as Interactable;

    const slot: HandleSlot = { obj: obj, collider: collider, interactable: interactable, size: new vec2(this.colliderSize.x, this.colliderSize.y), ikHover: false };
    interactable.onHoverEnter.add(() => { slot.ikHover = true; this.updateHover(); });
    interactable.onHoverExit.add(() => { slot.ikHover = false; this.updateHover(); });
    interactable.onDragStart.add((e) => this.handleStart(i, e.interactor));
    interactable.onDragUpdate.add((e) => this.handleUpdate(i, e.interactor, e.planecastDragVector, e.dragVector));
    interactable.onDragEnd.add(() => this.handleEnd(i));
    return slot;
  }

  private rayPlaneY(
    start: vec3 | null,
    dir: vec3 | null,
    planePoint: vec3,
    planeNormal: vec3
  ): number | null {
    if (!start || !dir) return null;
    const denom = dir.dot(planeNormal);
    if (Math.abs(denom) < 1e-4) return null;
    const t = planePoint.sub(start).dot(planeNormal) / denom;
    if (t < 0 || !isFinite(t)) return null;
    return start.y + dir.y * t;
  }

  private hitY(i: number, interactor: { startPoint: vec3 | null; direction: vec3 | null }): number | null {
    const h = this.handles[i];
    if (!h) return null;
    return this.rayPlaneY(interactor.startPoint, interactor.direction, h.planePoint, h.planeNormal);
  }

  private handleStart(i: number, interactor: { startPoint: vec3 | null; direction: vec3 | null; targetHitPosition: vec3 | null }): void {
    const h = this.handles[i];
    if (!h || this.source !== "none") return; // a mouse press already claimed this drag
    this.source = "ik";
    this.activeIndex = i;
    this.activeSpan = h.spanIndex;
    this.lastDeltaY = 0;
    this.fallbackAccum = 0;
    const y = this.hitY(i, interactor);
    if (y !== null) {
      this.grabY = y;
    } else if (interactor.targetHitPosition) {
      this.grabY = interactor.targetHitPosition.y;
    } else {
      this.grabY = h.center.y;
    }
    this._begin.invoke(this.activeSpan);
  }

  private handleUpdate(
    i: number,
    interactor: { startPoint: vec3 | null; direction: vec3 | null; targetHitPosition: vec3 | null },
    planecast: vec3 | null,
    dragVector: vec3 | null
  ): void {
    if (this.source !== "ik" || this.activeIndex !== i) return;
    let delta: number;
    const y = this.hitY(i, interactor);
    if (y !== null) {
      delta = y - this.grabY;
      this.fallbackAccum = delta;
    } else if (planecast) {
      this.fallbackAccum += planecast.y;
      delta = this.fallbackAccum;
    } else if (dragVector) {
      this.fallbackAccum += dragVector.y;
      delta = this.fallbackAccum;
    } else {
      return;
    }
    if (!isFinite(delta)) {
      print(LOG_TAG + " BulbDrag: non-finite delta ignored");
      return;
    }
    this.lastDeltaY = delta;
    this._move.invoke({ spanIndex: this.activeSpan, deltaY: delta });
  }

  private handleEnd(i: number): void {
    if (this.source !== "ik" || this.activeIndex !== i) return;
    this.source = "none";
    this.activeIndex = -1;
    this.activeSpan = -1;
    this._end.invoke();
    // Release any pooled slot that was kept alive during the drag but is now surplus.
    for (let k = this.handles.length; k < this.slots.length; k++) {
      this.slots[k].obj.enabled = false;
    }
  }
}
