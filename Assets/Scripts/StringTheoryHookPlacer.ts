import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { InteractionManager } from "InteractionKit.lspkg/Core/InteractionManager/InteractionManager";
import { Interactor } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { HOOK_PROBE, HookHit, LAYOUT, LOG_TAG } from "./StringTheorySceneContracts";

// Walls can be more than 5 m away when the user stands back to judge the whole string.
const MAX_RAY_CM = LAYOUT.maxRayCm;

@component
export class StringTheoryHookPlacer extends BaseScriptComponent {
  @input("bool") useWorldQuery: boolean = true;
  @input("float") probeIntervalSec: number = 0.25;
  @input("float") probeTimeoutSec: number = 2;

  private _onHookRequested = new Event<HookHit>();
  readonly onHookRequested: PublicApi<HookHit> = this._onHookRequested.publicApi();

  private _onAvailabilityChanged = new Event<boolean>();
  readonly onAvailabilityChanged: PublicApi<boolean> = this._onAvailabilityChanged.publicApi();

  private _onProbeTimedOut = new Event<void>();
  readonly onProbeTimedOut: PublicApi<void> = this._onProbeTimedOut.publicApi();

  private _onFloorFound = new Event<number>();
  readonly onFloorFound: PublicApi<number> = this._onFloorFound.publicApi();
  private _onFloorProbeFailed = new Event<void>();
  readonly onFloorProbeFailed: PublicApi<void> = this._onFloorProbeFailed.publicApi();
  private _floorY: number | null = null;
  private _floorDone = false;
  private floorElapsed = 0;
  private floorSince = 1; // probe on the first frame

  private cameraObj: SceneObject | null = null;
  private firstHit: vec3 | null = null;
  private _available = false;
  private _timedOut = false;
  private session: HitTestSession | null = null;
  private elapsed = 0;
  private sinceProbe = 0;
  private trigInteractor: Interactor | null = null;
  private trigRay: { a: vec3; b: vec3 } | null = null;
  private touchedInteractable = false;
  // What each interactor was hovering on the frames before a pinch: a one-frame mouse tap can start with
  // currentInteractable already empty, but a pinch that began over a button/handle is a UI press, not a hook.
  private hoverBefore = new Map<Interactor, boolean>();
  private started = false;
  private pressGuard: (() => boolean) | null = null;

  /** Main passes a callback that is true while a press that began on a bulb drag handle is down (or just ended). */
  setPressGuard(g: () => boolean): void {
    this.pressGuard = g;
  }

  get hitTestAvailable(): boolean {
    return this._available;
  }

  /** True once the 2 s probe ended without a single hit (stand-in room should be shown). */
  get probeTimedOut(): boolean {
    return this._timedOut && !this._available;
  }

  /** Measured floor height (world y) or null. */
  get floorHeightY(): number | null {
    return this._floorY;
  }

  get floorProbeFinished(): boolean {
    return this._floorDone;
  }

  private failFloor(): void {
    if (this._floorDone) {
      return;
    }
    this._floorDone = true;
    print(LOG_TAG + " floor probe: no floor hit after 2 s (keeping the 160 cm guess)");
    this._onFloorProbeFailed.invoke();
  }

  private floorTick(dt: number): void {
    if (this._floorDone || !this.session || !this.cameraObj) {
      return;
    }
    this.floorElapsed += dt;
    if (this.floorElapsed >= HOOK_PROBE.timeoutSec) {
      this.failFloor();
      return;
    }
    this.floorSince += dt;
    if (this.floorSince < HOOK_PROBE.intervalSec) {
      return;
    }
    this.floorSince = 0;
    const o = this.cameraObj.getTransform().getWorldPosition();
    this.session.hitTest(o, o.sub(new vec3(0, MAX_RAY_CM, 0)), (r: WorldQueryHitTestResult | null) => {
      if (!r || this._floorDone) {
        return;
      }
      const nl = r.normal ? r.normal.length : 0;
      const okNormal = nl < 1e-4 || r.normal.normalize().y > 0.7;
      if (!okNormal || r.position.y >= o.y) {
        return;
      }
      this._floorDone = true;
      this._floorY = r.position.y;
      print(
        LOG_TAG + " floor probe: floor at y=" + r.position.y.toFixed(1) +
          " (eye height " + (o.y - r.position.y).toFixed(1) + " cm; the old guess was 160 cm)",
      );
      this._onFloorFound.invoke(r.position.y);
    });
  }

  get firstHitPosition(): vec3 | null {
    return this.firstHit;
  }

  /** Main passes the camera object so the probe can fire forward rays without needing an interactor. */
  setCamera(cam: SceneObject): void {
    this.cameraObj = cam;
  }

  get probeFinished(): boolean {
    return this._available || this._timedOut || !this.useWorldQuery;
  }

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private onStart(): void {
    this.started = true;
    if (!this.useWorldQuery) {
      this.markTimedOut();
      this.failFloor();
      return;
    }
    try {
      const mod = require("LensStudio:WorldQueryModule") as WorldQueryModule;
      const options = HitTestSessionOptions.create();
      options.filter = true;
      this.session = mod.createHitTestSessionWithOptions(options);
      this.session.start();
    } catch (e) {
      print(LOG_TAG + " WorldQueryModule unavailable: " + e);
      this.session = null;
      this.markTimedOut();
      this.failFloor();
    }
  }

  private getInteractor(): Interactor | null {
    try {
      const list = InteractionManager.getInstance().getTargetingInteractors();
      if (!list || list.length === 0) {
        return null;
      }
      for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].isTriggering) {
          return list[i];
        }
      }
      return list[0] ?? null;
    } catch (e) {
      return null;
    }
  }

  private getRay(it: Interactor): { a: vec3; b: vec3 } | null {
    const s = it.startPoint;
    if (!s) {
      return null;
    }
    let dir: vec3 | null = it.direction;
    if (!dir && it.endPoint) {
      dir = it.endPoint.sub(s);
    }
    if (!dir || dir.length < 1e-4) {
      return null;
    }
    return { a: s, b: s.add(dir.normalize().uniformScale(MAX_RAY_CM)) };
  }

  private markTimedOut(): void {
    if (this._timedOut || this._available) {
      return;
    }
    this._timedOut = true;
    print(LOG_TAG + " hit test: unavailable after " + HOOK_PROBE.timeoutSec + " s -> stand-in room shown");
    this._onProbeTimedOut.invoke();
  }

  private probeRays(it: Interactor | null): { a: vec3; b: vec3 }[] {
    const rays: { a: vec3; b: vec3 }[] = [];
    if (this.cameraObj) {
      const t = this.cameraObj.getTransform();
      const o = t.getWorldPosition();
      const look = t.back; // camera looks along its local -Z
      const right = t.right;
      const up = t.up;
      const fan = (HOOK_PROBE.fanDeg * Math.PI) / 180;
      const dirs: vec3[] = [
        look,
        quat.angleAxis(fan, right).multiplyVec3(look),
        quat.angleAxis(-fan, right).multiplyVec3(look),
        quat.angleAxis(fan, up).multiplyVec3(look),
        quat.angleAxis(-fan, up).multiplyVec3(look),
      ];
      for (const d of dirs) {
        rays.push({ a: o, b: o.add(d.normalize().uniformScale(MAX_RAY_CM)) });
      }
    }
    if (it) {
      const r = this.getRay(it);
      if (r) {
        rays.push(r);
      }
    }
    return rays;
  }

  private setAvailable(at: vec3 | null): void {
    if (this._available) {
      return;
    }
    this._available = true;
    this.firstHit = at;
    const p = at ? at.x.toFixed(1) + "," + at.y.toFixed(1) + "," + at.z.toFixed(1) : "?";
    print(LOG_TAG + " hit test: available (first hit at " + p + ")");
    this._onAvailabilityChanged.invoke(true);
  }

  private onUpdate(): void {
    if (!this.session) {
      return;
    }
    const dt = getDeltaTime();
    this.floorTick(dt);
    const it = this.getInteractor();

    if (!this._available) {
      if (this._timedOut) {
        return;
      }
      this.elapsed += dt;
      this.sinceProbe += dt;
      if (this.elapsed >= Math.min(this.probeTimeoutSec, HOOK_PROBE.timeoutSec)) {
        this.markTimedOut();
        return;
      }
      if (this.sinceProbe >= Math.min(this.probeIntervalSec, HOOK_PROBE.intervalSec)) {
        this.sinceProbe = 0;
        for (const ray of this.probeRays(it)) {
          this.session.hitTest(ray.a, ray.b, (r: WorldQueryHitTestResult | null) => {
            if (r && !this._timedOut) {
              this.setAvailable(r.position);
            }
          });
        }
      }
      return;
    }

    // Pinch detection. The interactor that is triggering NOW is tracked together with its last valid ray, because on
    // the release frame no interactor is triggering any more and getInteractor() would fall back to list[0], a different
    // interactor whose ray points straight ahead (hook landed at the centre of the view instead of under the cursor).
    const trigNow = this.getTriggeringInteractor();
    if (trigNow) {
      if (trigNow !== this.trigInteractor) {
        this.trigInteractor = trigNow;
        this.trigRay = null;
        this.touchedInteractable = !!this.hoverBefore.get(trigNow) || this.guarded();
      }
      if (this.guarded()) {
        this.touchedInteractable = true;
      }
      if (trigNow.currentInteractable) {
        this.touchedInteractable = true;
      }
      const ray = this.getRay(trigNow);
      if (ray) {
        this.trigRay = ray;
      }
    } else {
      this.rememberHover();
    }
    if (!trigNow && this.trigInteractor) {
      // Release frame: hit-test with the remembered ray of the interactor that was pinching.
      const ignore = this.touchedInteractable || this.guarded() || !!this.trigInteractor.currentInteractable;
      const ray = this.trigRay;
      this.trigInteractor = null;
      this.trigRay = null;
      this.touchedInteractable = false;
      if (!ignore && ray) {
        this.session.hitTest(ray.a, ray.b, (r: WorldQueryHitTestResult | null) => {
          if (r) {
            const n = r.normal.length > 1e-4 ? r.normal.normalize() : vec3.up();
            const at = this.onRayPlane(ray, r.position, n);
            print(LOG_TAG + " pinch hit: world query " + this.fmt(r.position) + ", on the pinch ray " + this.fmt(at));
            this._onHookRequested.invoke({ position: at, normal: n, source: "world" });
          }
        });
      }
    }
  }

  /**
   * The point where the pinch ray meets the surface plane (position + normal) that the hit test found. The preview's
   * hit test returns the right surface and depth but pulls the lateral position toward the centre of the view, so the
   * exact ray is intersected with that plane; on a device the hit is already on the ray and this returns it unchanged.
   */
  private onRayPlane(ray: { a: vec3; b: vec3 }, p: vec3, n: vec3): vec3 {
    const d = ray.b.sub(ray.a);
    const len = d.length;
    if (len < 1e-4) {
      return p;
    }
    const dir = d.uniformScale(1 / len);
    const denom = dir.dot(n);
    if (Math.abs(denom) < 0.05) {
      return p; // ray nearly parallel to the surface: keep the hit test's own answer
    }
    const t = p.sub(ray.a).dot(n) / denom;
    if (!(t > 0) || t > len * 1.5) {
      return p;
    }
    return ray.a.add(dir.uniformScale(t));
  }

  private guarded(): boolean {
    return !!this.pressGuard && this.pressGuard();
  }

  private fmt(v: vec3): string {
    return v.x.toFixed(1) + "," + v.y.toFixed(1) + "," + v.z.toFixed(1);
  }

  /** Record, for every interactor that is not pinching, whether it is hovering an interactable right now. */
  private rememberHover(): void {
    try {
      const list = InteractionManager.getInstance().getTargetingInteractors();
      for (let i = 0; i < list.length; i++) {
        if (list[i] && !list[i].isTriggering) {
          this.hoverBefore.set(list[i], !!list[i].currentInteractable);
        }
      }
    } catch (e) {
      // interaction manager not ready yet
    }
  }

  /** The interactor that is pinching right now, or null (never falls back to another interactor). */
  private getTriggeringInteractor(): Interactor | null {
    try {
      const list = InteractionManager.getInstance().getTargetingInteractors();
      for (let i = 0; i < list.length; i++) {
        if (list[i] && list[i].isTriggering) {
          return list[i];
        }
      }
    } catch (e) {
      return null;
    }
    return null;
  }
}
