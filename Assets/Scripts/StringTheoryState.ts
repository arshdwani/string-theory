/**
 * StringTheoryState: the editable run (hooks, span lengths, string type) with a capped undo stack.
 * Pure TypeScript, no Lens Studio APIs.
 */
import {
  P3,
  RunPlan,
  STRING_TYPES,
  StringType,
  defaultLength,
  dist,
  lengthForLowestY,
  planRun,
} from "./Core/StringTheoryCore";
import { DragLimit, FLOOR_CLEARANCE_CM, StringTheoryMode, WALK_UNDER } from "./StringTheorySceneContracts";

interface Snapshot {
  hooks: P3[];
  spanLengths: number[];
  typeIndex: number;
}

const MAX_SNAPSHOTS = 64;

export class StringTheoryState {
  hooks: P3[] = [];
  spanLengths: number[] = [];
  typeIndex = 0;
  walkUnderCm: number;
  floorY: number;
  mode: StringTheoryMode = "plan";
  tautEpsilon: number;
  private stack: Snapshot[] = [];

  constructor(floorY: number, walkUnderCm: number, tautEpsilon: number = 0.002) {
    this.floorY = floorY;
    this.walkUnderCm = walkUnderCm;
    this.tautEpsilon = tautEpsilon;
  }

  get type(): StringType {
    return STRING_TYPES[this.typeIndex];
  }

  addHook(p: P3): void {
    this.pushSnapshot();
    const copy: P3 = { x: p.x, y: p.y, z: p.z };
    if (this.hooks.length >= 1) {
      const prev = this.hooks[this.hooks.length - 1];
      this.hooks.push(copy);
      this.spanLengths.push(defaultLength(prev, copy));
    } else {
      this.hooks.push(copy);
    }
  }

  beginGesture(): void {
    this.pushSnapshot();
  }

  /**
   * Set the lowest wire point of span i. y is clamped to floorY + FLOOR_CLEARANCE_CM and the length never drops
   * below chord * (1 + tautEpsilon). Returns which limit (if any) stopped the drag.
   */
  setSpanLowestY(i: number, y: number): DragLimit {
    if (!Number.isInteger(i) || i < 0 || i + 1 >= this.hooks.length || i >= this.spanLengths.length) return "ok";
    const a = this.hooks[i];
    const b = this.hooks[i + 1];
    const minLen = dist(a, b) * (1 + this.tautEpsilon);
    const floorLimit = this.floorY + FLOOR_CLEARANCE_CM;
    let limit: DragLimit = "ok";
    let target = y;
    if (target < floorLimit) {
      target = floorLimit;
      limit = "floor";
    }
    const len = lengthForLowestY(a, b, target);
    if (target >= Math.min(a.y, b.y) - 1e-6 || len <= minLen) limit = "taut";
    this.spanLengths[i] = Math.max(len, minLen);
    return limit;
  }

  cycleType(): void {
    this.pushSnapshot();
    this.typeIndex = (this.typeIndex + 1) % STRING_TYPES.length;
  }

  setWalkUnder(cm: number): void {
    this.walkUnderCm = Math.min(WALK_UNDER.maxCm, Math.max(WALK_UNDER.minCm, cm));
  }

  setFloorY(y: number): void {
    this.floorY = y;
  }

  setMode(m: StringTheoryMode): void {
    this.mode = m;
  }

  undo(): boolean {
    const snap = this.stack.pop();
    if (!snap) return false;
    this.hooks = snap.hooks;
    this.spanLengths = snap.spanLengths;
    this.typeIndex = snap.typeIndex;
    return true;
  }

  canUndo(): boolean {
    return this.stack.length > 0;
  }

  computePlan(): RunPlan {
    return planRun({
      hooks: this.hooks,
      spanLengths: this.spanLengths,
      type: this.type,
      floorY: this.floorY,
      clearanceCm: this.walkUnderCm,
    });
  }

  spanChordCm(i: number): number {
    if (i < 0 || i + 1 >= this.hooks.length) return 0;
    return dist(this.hooks[i], this.hooks[i + 1]);
  }

  private pushSnapshot(): void {
    this.stack.push({
      hooks: this.hooks.map((h) => ({ x: h.x, y: h.y, z: h.z })),
      spanLengths: this.spanLengths.slice(),
      typeIndex: this.typeIndex,
    });
    if (this.stack.length > MAX_SNAPSHOTS) this.stack.shift();
  }
}
