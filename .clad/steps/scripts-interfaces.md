# String Theory: frozen cross-file interfaces (scripts step)

Project: .. Lens Studio 5.25 TypeScript. Units cm, +Y up.
Read first: Assets/Scripts/Core/StringTheoryCore.ts (engine, read-only) and Assets/Scripts/StringTheorySceneContracts.ts (shared types/constants, read-only for you).
IK import paths: `import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";`
`import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";` Source for verification: Cache/TypeScript/Src/Packages/InteractionKit.lspkg/ (read only, never edit).
Create IK components in code with `obj.createComponent(Interactable.getTypeName()) as Interactable`.
Rules for every file: `@component export class X extends BaseScriptComponent`; onAwake touches ONLY own fields, createSceneObject/createComponent/setParent and createEvent binds. Anything that subscribes to an IK Event (`interactable.onTriggerEnd.add`) or calls a sibling ScriptComponent happens inside `this.createEvent("OnStartEvent").bind(...)` bound from onAwake. Own `Event` fields are created as field initialisers so siblings can `.add` them in their OnStart. No Component.Text, no UIKit imports. Do not touch the scene graph beyond creating child objects under this.sceneObject. Additive display: no dark fills; all colours light. Use `LOG_TAG` from contracts for logs. No `any` where avoidable; strict null checks on. Use `@input` with `!:` definite assignment for required refs and a ref-validation guard in onAwake (log error + return if missing).
@input syntax: `@input vertexMaterial!: Material`, `@input warmColor: vec4 = new vec4(1, 0.82, 0.5, 1)`, `@input("float") x: number = 1`.
Meshes: runtime MeshBuilder only. Layout `[{name:"position",components:3},{name:"normal",components:3,normalized:true},{name:"color",components:4}]`, topology Triangles, indexType UInt16, CCW winding from outside, per-face duplicated verts for flat solids; `builder.getMesh()` then `builder.updateMesh()`. Visuals: `obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual; rmv.mesh = ...; rmv.mainMaterial = this.vertexMaterial` (vertex-colour unlit material wired by bootstrap). Keep meshes <= 65000 verts. Before writing, `grep -n "class MeshBuilder" -A60 Support/StudioLib.d.ts` to confirm signatures.

## StringTheoryState.ts  (pure TS, no Lens APIs)
```ts
import { P3, RunPlan, StringType } from "./Core/StringTheoryCore";
import { StringTheoryMode } from "./StringTheorySceneContracts";
export class StringTheoryState {
  hooks: P3[] = []; spanLengths: number[] = []; typeIndex = 0; walkUnderCm: number; floorY: number; mode: StringTheoryMode = "plan";
  tautEpsilon: number;
  constructor(floorY: number, walkUnderCm: number, tautEpsilon?: number /*default 0.002*/);
  get type(): StringType;                       // STRING_TYPES[typeIndex]
  addHook(p: P3): void;                         // pushSnapshot(); push p (copy); if hooks.length>=2 push defaultLength(prev,p) to spanLengths
  beginGesture(): void;                         // pushSnapshot() (called at drag start so a whole drag is one undo step)
  setSpanLowestY(i: number, y: number): void;   // no snapshot. L = lengthForLowestY(a,b,y); clamp L >= chord*(1+tautEpsilon); ignore bad index
  cycleType(): void;                            // pushSnapshot(); typeIndex=(typeIndex+1)%STRING_TYPES.length
  setWalkUnder(cm: number): void;               // clamp 180..240 (WALK_UNDER), no snapshot
  setFloorY(y: number): void;
  setMode(m: StringTheoryMode): void;
  undo(): boolean;                              // restore last snapshot (hooks, spanLengths, typeIndex); false if stack empty
  canUndo(): boolean;
  computePlan(): RunPlan;                       // planRun({hooks, spanLengths, type, floorY, clearanceCm: walkUnderCm})
  spanChordCm(i: number): number;               // dist(hooks[i], hooks[i+1])
}
```
Snapshots deep-copy; cap stack at 64.

## StringTheoryGeometry.ts  (pure helpers, no @component; all return `Mesh`)
```ts
export type RGBA = [number, number, number, number];
export function tubeMesh(points: vec3[], radius: number, sides: number, color: RGBA): Mesh;   // swept tube along polyline, points in the object's LOCAL space, end caps not needed; handle degenerate (zero-length) segments by skipping; use parallel-transport or a stable up vector
export function polylineTubesMesh(polylines: vec3[][], radius: number, sides: number, color: RGBA): Mesh; // several polylines merged into ONE mesh (for room outlines)
export function bulbMesh(typeId: string, color: RGBA): Mesh;        // typeId "bistro"|"cafe"|"fairy". Hangs from local origin (the wire point): glass BOTTOM at local y = -STRING_TYPES drop (bistro 9, cafe 14, fairy 0.5). Glass+socket sizes from MESH_SIZES (bistro 5x11x5 incl socket; cafe 4.5x7x4.5; fairy 1x1x1 rice-grain capsule). Socket cap on top (slightly lighter/greyer vertex colour), rounded glass body below (lathe, >=12 sides, >=8 rings). If socket top < 0 (cafe) add a thin 0.15 cm cord from y=0 down to the socket top. Look up drop by STRING_TYPES.find(t=>t.id===typeId).
export function hookMarkerMesh(color: RGBA): Mesh;   // local +Z = out of wall. Shank along -Z into the wall (~2 cm) plus an open J curl facing out (~3x4x3 cm, MESH_SIZES.hookMarker). origin at the wall contact point.
export function ringMesh(color: RGBA): Mesh;         // flat torus in local XY plane facing +Z, outer diameter 12 cm (MESH_SIZES.hookRing), tube radius ~0.4, 24 segments x 8 sides
export const WARM: RGBA, RED: RGBA, WIRE: RGBA;      // default light colours: warm amber-white (1,0.82,0.5,1), soft red (1,0.25,0.22,1), light grey-green (0.7,0.8,0.72,1)
```
Use MESH_SIZES from contracts. Vertex normals present (use outward normals).

## StringTheoryStringView.ts  (@component)
Inputs: `vertexMaterial!: Material; warmColor: vec4 (1,0.82,0.5,1); redColor: vec4 (1,0.25,0.22,1); wireColor: vec4 (0.7,0.8,0.72,1); lineColor: vec4 (1,0.35,0.3,0.6); ringColor: vec4 (0.6,0.95,1,1); markerColor: vec4 (0.85,0.9,0.95,1); wireSamples: number = 48`.
```ts
export interface StringViewFrame {
  plan: RunPlan; typeId: string; hooks: HookVisual[];       // HookVisual from contracts: position already offset 1cm off the surface, normal unit
  line: { a: vec3; b: vec3 } | null;                         // walk-under line segment (world); null = nothing too low
}
render(frame: StringViewFrame): void;     // rebuild everything; safe to call every frame during a drag (pool objects, never leak). Called by Main after every mutation, only after OnStart.
setLightsMode(on: boolean): void;         // on: hide markers, rings, walk-under line; wire + bulbs stay lit
setRingsVisible(v: boolean): void;        // rings default hidden; forced hidden in lights mode
lowestBulbObject(spanIndex: number): SceneObject | null;
// getters for tests:
get bulbCount(): number; get redBulbCount(): number; get lineVisible(): boolean /* line object enabled and not lights mode */;
get ringsCount(): number; get markersCount(): number; get ringsVisible(): boolean; get wireCount(): number;
```
Rendering: per feasible-or-not span a wire object (world-space tube from `samplePolyline(span, wireSamples)`, radius MESH_SIZES.wireRadiusCm, 6 sides, WIRE colour; wire object world pos = origin, identity rotation, scale 1 so vertices are world coordinates, set via setWorldPosition/Rotation). Bulbs: pooled objects at `bulb.position` (world, upright), mesh = cached `bulbMesh(typeId, warm|red)` chosen by `bulb.tooLow`; cache meshes by `typeId+color`. Bulb count must equal `plan.bulbs.length`; extra pooled objects disabled. Lowest bulb per span = bulb with min bulbBottom in that span. Hook markers at hooks[i].position oriented so local +Z = normal (use quat.lookAt(normal, up) with up fallback to right when normal is vertical). Rings at position + normal*0.5 same orientation. Walk-under line = thin tube (MESH_SIZES.walkUnderRadiusCm, 4 sides, lineColor) from line.a to line.b. Create child holder objects under this.sceneObject in onAwake. Bulb objects named `Bulb_<n>`, wires `Wire_<i>`, markers `Hook_<i>`, rings `Ring_<i>`, line `WalkUnderLine`.

## StringTheoryStandInRoom.ts  (@component)
Inputs: `vertexMaterial!: Material; showStandIn: boolean = true; outlineColor: vec4 (0.8,0.9,1,1); outlineAlpha: number = 0.35; eyeHeightCm: number = 160`.
World frame (contracts STAND_IN): floor y = -eyeHeightCm; back wall plane z = backZ(-300) spanning x -150..250 (outward normal +Z); left wall plane x = cornerX(-150) spanning z -300..100 (outward normal +X); floor plane y = floorY spanning the same footprint (normal +Y). Window 120 wide on the back wall centred x=50, sill floorY+90, top floorY+210. Ceiling line at floorY+260. Faint outline tubes (radius MESH_SIZES.outlineRadiusCm, colour outlineColor with alpha*outlineAlpha folded into rgb brightness/alpha) via `polylineTubesMesh`, drawn at wall planes (nudge 0.3 cm toward the room). Invisible collider planes: child SceneObjects `BackWall`, `LeftWall`, `Floor` each with a ColliderComponent (`Component.ColliderComponent`, `collider.shape = BoxShape.create()` size 400x260xthickness(1)), and an IK Interactable. Colliders are NOT rendered.
```ts
readonly onSurfacePinched: Event<SurfacePinch>;     // `private _e = new Event<SurfacePinch>(); get onSurfacePinched(): PublicApi<SurfacePinch>` so Main can .add
get floorY(): number;                               // -eyeHeightCm
setActive(on: boolean): void;                       // show/hide outlines AND enable/disable the wall+floor colliders (used when WorldQuery works); respects showStandIn for visuals
simulatePinch(surface: "backWall"|"leftWall"|"floor", position: vec3): void;  // emits SurfacePinch (normal from surface) - for tests
get isActive(): boolean;
```
On each Interactable's `onTriggerEnd` (subscribe in OnStart): compute the hit point as the intersection of the interactor ray (`interactor.startPoint`, `interactor.direction` / or `endPoint`) with that wall's plane; if that fails use `interactor.targetHitInfo?.hit.position` (world); if both null ignore. Reject points outside the wall rectangle (+/- 5 cm). Emit SurfacePinch {position, normal, surface, rayStart, rayEnd}.

## StringTheoryHookPlacer.ts  (@component)
Inputs: `useWorldQuery: boolean = true; probeIntervalSec: number = 0.5; probeTimeoutSec: number = 4`.
```ts
readonly onHookRequested: PublicApi<HookHit>;   // HookHit from contracts, source "world"; position/normal from the WorldQuery result
get hitTestAvailable(): boolean;                // true once ANY hit test returned a non-null result; false until then (and always false when useWorldQuery false or module unavailable)
get probeFinished(): boolean;                   // true when available OR timeout elapsed with no hit
readonly onAvailabilityChanged: PublicApi<boolean>;
```
In OnStart: `const WorldQueryModule = require("LensStudio:WorldQueryModule")` inside try/catch (module may not exist in preview -> stay unavailable, log once); `HitTestSessionOptions.create(); options.filter = true; session = WorldQueryModule.createHitTestSessionWithOptions(options)`. Use `InteractionManager.getInstance().getTargetingInteractors()` (path `InteractionKit.lspkg/Core/InteractionManager/InteractionManager`; verify) to get the primary interactor with startPoint/endPoint. UpdateEvent: every probeIntervalSec while !hitTestAvailable and elapsed < probeTimeoutSec, hitTest along the ray (extend endPoint to maxRayCm); non-null result -> available (emit onAvailabilityChanged). Once available: detect pinch = interactor `isTriggering` falling edge (wasTriggering true, isTriggering false) with `currentInteractable`/`previousInteractable` null (ignore pinches that targeted UI/bulbs); run a hit test at that moment and emit onHookRequested with the result. Guard every call (interactor/points may be null).

## StringTheoryBulbDrag.ts  (@component)
Inputs: none required (optional `colliderSize: vec3 = (12,16,12)`).
```ts
readonly onBeginDrag: PublicApi<number>;                 // spanIndex
readonly onDragMove: PublicApi<DragMove>;                // DragMove from contracts: deltaY in cm since drag start (+ = up)
readonly onEndDrag: PublicApi<void>;
setHandles(handles: DragHandle[]): void;                 // DragHandle from contracts. Main calls after every plan change. Pool one child SceneObject per handle (`DragHandle_<i>`) each with BoxShape collider (colliderSize) + IK Interactable; position at handle.center; extra pooled objects disabled. Must be safe to call during a drag (move colliders, never destroy the one being dragged).
get handleCount(): number;
simulateDrag(spanIndex: number, deltaY: number): void;  // emits begin, move, end - for tests
```
Subscribe each pooled Interactable's onDragStart/onDragUpdate/onDragEnd (or onTriggerStart/Update/End) once, when the pooled object is created (creation happens in setHandles, which Main only calls after OnStart). On drag start: intersect the interactor ray (startPoint + direction) with the handle's vertical plane (planePoint, planeNormal), remember grab y; on update compute hit y again -> deltaY = y - grabY, emit onDragMove; fall back to `interactor.targetHitPosition`/`planecastDragVector.y` when the ray/plane test fails. On end emit onEndDrag.

## StringTheoryAudioController.ts  (@component)
Inputs: `chimeTrack!: AudioTrackAsset; hookClickTrack!: AudioTrackAsset; tapTrack!: AudioTrackAsset; chimeVolume: number = 0.6; hookClickVolume: number = 0.5; tapVolume: number = 0.4`.
```ts
playChime(): void; playHookClick(): void; playTap(): void;  // each uses its own AudioComponent (created in onAwake as children, playbackMode LowLatency, volume set, play(1)); safe no-ops if a track is missing
```
Create AudioComponents via `obj.createComponent("Component.AudioComponent") as AudioComponent; ac.audioTrack = track; ac.playbackMode = Audio.PlaybackMode.LowLatency`. Verify enum names with `grep -n "PlaybackMode" Support/StudioLib.d.ts`.
