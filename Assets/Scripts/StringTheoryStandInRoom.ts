/**
 * StringTheoryStandInRoom: preview/fallback stand-in room (back wall, left wall, floor).
 * Draws faint outline tubes and hosts invisible collider planes with Interactables;
 * a pinch on a plane is reported as a SurfacePinch.
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { polylineTubesMesh, RGBA } from "./StringTheoryGeometry";
import { LAYOUT, LOG_TAG, MESH_SIZES, STAND_IN, SurfacePinch } from "./StringTheorySceneContracts";

type StandInSurface = "backWall" | "leftWall" | "floor";

@component
export class StringTheoryStandInRoom extends BaseScriptComponent {
  @input vertexMaterial!: Material;
  @input showStandIn: boolean = true;
  @input outlineColor: vec4 = new vec4(0.8, 0.9, 1, 1);
  @input outlineAlpha: number = 0.35;
  @input eyeHeightCm: number = 160;

  private _e = new Event<SurfacePinch>();
  get onSurfacePinched(): PublicApi<SurfacePinch> {
    return this._e.publicApi();
  }

  // colliders: active until the hit-test probe resolves (pending), then only if the stand-in is needed.
  // outline: hidden until Main decides the stand-in is needed (setActive(true)).
  private _active: boolean = true;
  private _outlineOn: boolean = false;
  private outlineObj: SceneObject | null = null;
  private surfaceObjs: { [k: string]: SceneObject } = {};
  private interactables: { [k: string]: Interactable } = {};

  get floorY(): number {
    return -this.eyeHeightCm;
  }

  /** Wall/floor colliders are live (pre-resolution or stand-in in use). */
  get isActive(): boolean {
    return this._active;
  }

  /** The outline is drawn only when the stand-in room is in use (hit test unavailable). */
  get outlineVisible(): boolean {
    return this._outlineOn && this.showStandIn;
  }

  onAwake(): void {
    if (!this.vertexMaterial) {
      print(LOG_TAG + " StandInRoom: vertexMaterial input missing");
      return;
    }
    this.buildOutline();
    this.buildSurface("backWall", new vec3(50, this.floorY + STAND_IN.wallHeightCm / 2, STAND_IN.backZ), new vec3(STAND_IN.wallWidthCm, STAND_IN.wallHeightCm, STAND_IN.colliderThicknessCm), quat.quatIdentity());
    this.buildSurface("leftWall", new vec3(STAND_IN.cornerX, this.floorY + STAND_IN.wallHeightCm / 2, -100), new vec3(STAND_IN.wallWidthCm, STAND_IN.wallHeightCm, STAND_IN.colliderThicknessCm), quat.angleAxis(Math.PI / 2, vec3.up()));
    this.buildSurface("floor", new vec3(50, this.floorY, -100), new vec3(STAND_IN.wallWidthCm, STAND_IN.wallWidthCm, STAND_IN.colliderThicknessCm), quat.angleAxis(-Math.PI / 2, vec3.right()));
    this.applyActive();
    this.createEvent("OnStartEvent").bind(() => this.onStart());
  }

  private onStart(): void {
    const names: StandInSurface[] = ["backWall", "leftWall", "floor"];
    for (const name of names) {
      const it = this.interactables[name];
      if (!it) continue;
      it.onTriggerEnd.add((e: InteractorEvent) => this.handleTriggerEnd(name, e));
    }
  }

  /** true: stand-in room in use (outline shown, colliders live). false: real hit test works, both off. */
  setActive(on: boolean): void {
    this._active = on;
    this._outlineOn = on;
    this.applyActive();
  }

  simulatePinch(surface: StandInSurface, position: vec3): void {
    this._e.invoke({
      position: position,
      normal: this.normalFor(surface),
      surface: surface,
      rayStart: null,
      rayEnd: null,
    });
  }

  // ---- internals ----

  private applyActive(): void {
    if (this.outlineObj) this.outlineObj.enabled = this._outlineOn && this.showStandIn;
    for (const k in this.surfaceObjs) {
      this.surfaceObjs[k].enabled = this._active;
    }
  }

  private normalFor(surface: StandInSurface): vec3 {
    if (surface === "backWall") return new vec3(0, 0, 1);
    if (surface === "leftWall") return new vec3(1, 0, 0);
    return new vec3(0, 1, 0);
  }

  private buildOutline(): void {
    const f = this.floorY;
    const top = f + STAND_IN.wallHeightCm;
    const x0 = STAND_IN.cornerX;
    const x1 = STAND_IN.cornerX + STAND_IN.wallWidthCm;
    const z0 = STAND_IN.backZ;
    const z1 = STAND_IN.backZ + STAND_IN.wallWidthCm;
    const n = 0.3;
    const bz = z0 + n;
    const lx = x0 + n;
    const wx0 = STAND_IN.windowCenterX - STAND_IN.windowWidthCm / 2;
    const wx1 = STAND_IN.windowCenterX + STAND_IN.windowWidthCm / 2;
    const wy0 = f + STAND_IN.windowSillAboveFloorCm;
    const wy1 = f + STAND_IN.windowTopAboveFloorCm;
    const fy = f + n;

    const lines: vec3[][] = [
      // back wall rectangle
      [new vec3(x0, f, bz), new vec3(x1, f, bz), new vec3(x1, top, bz), new vec3(x0, top, bz), new vec3(x0, f, bz)],
      // window
      [new vec3(wx0, wy0, bz), new vec3(wx1, wy0, bz), new vec3(wx1, wy1, bz), new vec3(wx0, wy1, bz), new vec3(wx0, wy0, bz)],
      // left wall rectangle
      [new vec3(lx, f, z0), new vec3(lx, f, z1), new vec3(lx, top, z1), new vec3(lx, top, z0), new vec3(lx, f, z0)],
      // floor rectangle
      [new vec3(x0, fy, z0), new vec3(x1, fy, z0), new vec3(x1, fy, z1), new vec3(x0, fy, z1), new vec3(x0, fy, z0)],
    ];

    const a = this.outlineAlpha;
    const c = this.outlineColor;
    const color: RGBA = [c.r * a, c.g * a, c.b * a, c.a * a];
    const obj = global.scene.createSceneObject("RoomOutline");
    obj.setParent(this.sceneObject);
    const rmv = obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    rmv.mesh = polylineTubesMesh(lines, MESH_SIZES.outlineRadiusCm, 4, color);
    rmv.mainMaterial = this.vertexMaterial;
    this.outlineObj = obj;
  }

  private buildSurface(name: StandInSurface, center: vec3, size: vec3, rot: quat): void {
    const obj = global.scene.createSceneObject(name === "backWall" ? "BackWall" : name === "leftWall" ? "LeftWall" : "Floor");
    obj.setParent(this.sceneObject);
    obj.getTransform().setWorldPosition(center);
    obj.getTransform().setWorldRotation(rot);
    const collider = obj.createComponent("Component.ColliderComponent") as ColliderComponent;
    const shape = Shape.createBoxShape();
    shape.size = size;
    collider.shape = shape;
    const it = obj.createComponent(Interactable.getTypeName()) as Interactable;
    this.surfaceObjs[name] = obj;
    this.interactables[name] = it;
  }

  private handleTriggerEnd(surface: StandInSurface, e: InteractorEvent): void {
    const interactor = e.interactor;
    if (!interactor) return;
    const start = interactor.startPoint;
    const dir = interactor.direction;
    const end = interactor.endPoint;
    let hit: vec3 | null = null;

    let d: vec3 | null = null;
    if (start && dir) d = dir;
    else if (start && end) d = end.sub(start);
    if (start && d) hit = this.intersect(surface, start, d);
    if (!hit) {
      const th = interactor.targetHitPosition;
      if (th) hit = th;
    }
    if (!hit) return;
    if (!this.insideRect(surface, hit)) return;

    let rayStart: vec3 | null = null;
    let rayEnd: vec3 | null = null;
    if (start && d && d.length > 1e-6) {
      rayStart = start;
      rayEnd = start.add(d.normalize().uniformScale(LAYOUT.maxRayCm));
    }
    this._e.invoke({
      position: hit,
      normal: this.normalFor(surface),
      surface: surface,
      rayStart: rayStart,
      rayEnd: rayEnd,
    });
  }

  private intersect(surface: StandInSurface, o: vec3, d: vec3): vec3 | null {
    let o1: number, d1: number, plane: number;
    if (surface === "backWall") {
      o1 = o.z; d1 = d.z; plane = STAND_IN.backZ;
    } else if (surface === "leftWall") {
      o1 = o.x; d1 = d.x; plane = STAND_IN.cornerX;
    } else {
      o1 = o.y; d1 = d.y; plane = this.floorY;
    }
    if (Math.abs(d1) < 1e-6) return null;
    const t = (plane - o1) / d1;
    if (t < 0) return null;
    return o.add(d.uniformScale(t));
  }

  private insideRect(surface: StandInSurface, p: vec3): boolean {
    const m = 5;
    const f = this.floorY;
    const x0 = STAND_IN.cornerX - m;
    const x1 = STAND_IN.cornerX + STAND_IN.wallWidthCm + m;
    const z0 = STAND_IN.backZ - m;
    const z1 = STAND_IN.backZ + STAND_IN.wallWidthCm + m;
    const y0 = f - m;
    const y1 = f + STAND_IN.wallHeightCm + m;
    if (surface === "backWall") return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    if (surface === "leftWall") return p.z >= z0 && p.z <= z1 && p.y >= y0 && p.y <= y1;
    return p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1;
  }
}
