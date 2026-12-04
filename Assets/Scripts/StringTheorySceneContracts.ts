/**
 * StringTheorySceneContracts: shared constants and cross-file types for the String Theory Lens.
 *
 * Owns: root names, asset paths (documentation only: requireAsset needs literals at the call site),
 * stand-in room dimensions, mesh build sizes (frozen target_size_cm from the plan), layout offsets,
 * and the small data types exchanged between Main and its controllers.
 * No @input, no scene access, no string-type numbers (those live in StringTheoryCore.STRING_TYPES).
 */
import { P3 } from "./Core/StringTheoryCore";

export const LOG_TAG = "[StringTheory]";

export type StringTheoryMode = "plan" | "done" | "lights";

/** Which surface a pinch landed on. "world" = WorldQuery hit test on a real/simulated surface. */
export type SurfaceKind = "backWall" | "leftWall" | "floor" | "world";

/** Emitted by StandInRoom when a stand-in surface Interactable is pinched (trigger end). */
export interface SurfacePinch {
  position: vec3; // world hit point on the surface plane
  normal: vec3; // outward surface normal (unit)
  surface: SurfaceKind;
  rayStart: vec3 | null; // interactor ray origin, when known
  rayEnd: vec3 | null; // rayStart + direction * maxRay, when known
}

/** A resolved hook location (before the 1 cm surface offset is applied by Main). */
export interface HookHit {
  position: vec3;
  normal: vec3;
  source: "world" | "standin";
}

/** What StringView needs to draw a hook marker / ring. position already includes the surface offset. */
export interface HookVisual {
  position: vec3;
  normal: vec3;
}

/** One draggable handle on the lowest bulb of a span. */
export interface DragHandle {
  spanIndex: number;
  center: vec3; // world centre of the collider box
  planePoint: vec3; // a point on the span's vertical plane (hook a)
  planeNormal: vec3; // unit horizontal normal of that vertical plane
}

/** Drag progress: vertical displacement of the pinch point on the span plane since drag start. */
export interface DragMove {
  spanIndex: number;
  deltaY: number; // cm, + = up
}

export const ROOT_NAMES = {
  main: "StringTheoryRoot",
  standIn: "StandInRoomRoot",
  stringView: "StringViewRoot",
  bulbDrag: "BulbDragRoot",
  hookPlacer: "HookPlacerRoot",
  audio: "AudioRoot",
  controlsStrip: "ControlsStripRoot",
  planButton: "PlanButtonRoot",
  shoppingCard: "ShoppingCardRoot",
  worldLabels: "WorldLabelsRoot",
};

export const SFX_PATHS = {
  chime: "Assets/GeneratedSFX/RedChime.wav",
  hookClick: "Assets/GeneratedSFX/HookClick.wav",
  tap: "Assets/GeneratedSFX/ButtonTap.wav",
};

/** Camera starts at world origin at eye height; the stand-in floor is eyeHeight below it. */
export const EYE_HEIGHT_CM = 160;

/** Stand-in room corner (world cm). Heights are relative to the floor. */
export const STAND_IN = {
  cornerX: -150, // left wall plane x
  backZ: -300, // back wall plane z
  wallWidthCm: 400, // back wall spans x -150..250, left wall spans z -300..100
  wallHeightCm: 260, // floor..ceiling line
  windowCenterX: 50,
  windowWidthCm: 120,
  windowSillAboveFloorCm: 90, // sill y = floor + 90 (-70 for floor -160)
  windowTopAboveFloorCm: 210, // top y = floor + 210 (+50)
  colliderThicknessCm: 1,
};

/** Frozen mesh build sizes (cm) from plan.assets target_size_cm. */
export const MESH_SIZES = {
  bistro: { x: 5, y: 11, z: 5 },
  cafe: { x: 4.5, y: 7, z: 4.5 },
  fairy: { x: 1, y: 1, z: 1 },
  hookMarker: { x: 3, y: 4, z: 3 },
  hookRing: { x: 8, y: 8, z: 1 }, // 4 cm radius, 8 cm outer diameter
  hookRingTubeCm: 0.5,
  wireRadiusCm: 0.3, // StringWire 0.6 cm diameter
  walkUnderRadiusCm: 1.0, // dashed walk-under line: 2 cm thick
  outlineRadiusCm: 0.25,
  dragCollider: { x: 12, y: 16, z: 12 },
};

export const LAYOUT = {
  hookSurfaceOffsetCm: 1, // hook point sits 1 cm off the surface
  ringExtraOffsetCm: 0.5, // ring 1.5 cm off surface (hook already 1 cm)
  ringLabelRiseCm: 7, // hook label bottom-centre 7 cm above the ring centre (ring radius 4 cm; round 4 note 2)
  headLabelDropCm: 2, // head label top-centre 2 cm under the bulb bottom
  headSideCm: 40, // the head label shows when the eye is within this sideways distance of the span line
  headTopAboveEyeCm: 11, // top of the head = eye height + 11 cm
  readoutRightCm: 8, // readout 8 cm to the viewer's right of the dragged bulb
  readoutTowardViewerCm: 2,
  lineLabelLiftCm: 7, // label sits just above the dashed line so the dashes never strike through the text
  lineLabelRightCm: 3, // walk-under label's right edge sits 3 cm inside the right end of the line (so it never runs off the view)
  cardBelowEyeCm: 4, // card centre y = camera y - 4 cm
  cardLeftCm: 12, // card shifted 12 cm to the camera's left
  lineWallOffsetCm: 4, // walk-under line 4 cm off the wall
  cardDistanceCm: 100,
  cardMaxYawDeg: 20,
  maxRayCm: 1000,
};

/** Drag floor limit: the wire's lowest point never goes below floor + this (independent of walk-under). */
export const FLOOR_CLEARANCE_CM = 30;
export type DragLimit = "ok" | "floor" | "taut";
/** Where the last hook came from: a World Query hit, a stand-in plane pinch, a direct API call (tests), or none yet. */
export type HookSource = "worldquery" | "standin" | "api" | "none";

/** Walk-under dashes and bulb pulse (round 2). */
export const DASH = { dashCm: 5, gapCm: 5 };
export const PULSE = { hz: 1, minBrightness: 0.75, levels: 6 };
export const HOOK_PROBE = { timeoutSec: 2, intervalSec: 0.25, fanDeg: 25 };

export const WALK_UNDER = { minCm: 180, maxCm: 240, defaultCm: 200 };

export function toP3(v: vec3): P3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function toVec3(p: P3): vec3 {
  return new vec3(p.x, p.y, p.z);
}
