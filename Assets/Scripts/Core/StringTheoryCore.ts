/**
 * StringTheoryCore: the maths behind the String Theory Lens.
 *
 * Pure TypeScript with no Lens Studio APIs, so the same file runs inside the Lens and in Node tests.
 * Units are centimetres (Lens Studio world units). +Y is up.
 *
 * A light string hung between two hooks is a flexible cable of uniform weight, so between hooks it takes the
 * shape of a catenary, y = a·cosh((x − x0)/a) + c, in the vertical plane through both hooks. Given the two hooks
 * and the length of string between them, the shape is fixed. This module solves for it, places bulbs along it
 * by arc length, checks head clearance, and turns a run of spans into a shopping list.
 */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** One hanging span between two hooks. */
export interface Span {
  a: P3; // start hook
  b: P3; // end hook
  length: number; // string length between the hooks (cm)
  chord: number; // straight-line distance between the hooks (cm)
  h: number; // horizontal distance between the hooks (cm)
  v: number; // b.y − a.y (cm)
  dirX: number; // unit horizontal direction from a to b (x component)
  dirZ: number; // unit horizontal direction from a to b (z component)
  feasible: boolean; // false when the string is shorter than the straight line between hooks
  shortBy: number; // how much string is missing when infeasible (cm), else 0
  kind: "catenary" | "straight" | "vertical";
  param: number; // catenary parameter a (cm); Infinity when straight
  x0: number; // horizontal position of the curve's vertex, measured from a (cm); may lie outside [0, h]
}

export interface StringType {
  id: string;
  name: string;
  lengthCm: number; // lit length of one string, plug to end cap (cm)
  bulbSpacingCm: number; // distance between sockets along the string (cm)
  firstBulbCm: number; // distance from the plug end to the first socket (cm)
  bulbDropCm: number; // how far a bulb hangs below the wire (cm)
  maxConnected: number; // typical number of strings that may be joined end to end (check the box)
}

/**
 * Typical string types. These are generic examples, not a particular brand; real strings vary, so the Lens says
 * "check your box" next to the end-to-end limit.
 */
export const STRING_TYPES: StringType[] = [
  {
    id: "bistro",
    name: "Bistro string, 7.6 m, 25 bulbs",
    lengthCm: 762,
    bulbSpacingCm: 30.5,
    firstBulbCm: 15,
    bulbDropCm: 9,
    maxConnected: 3,
  },
  {
    id: "cafe",
    name: "Cafe string, 14.6 m, 15 bulbs",
    lengthCm: 1463,
    bulbSpacingCm: 91.4,
    firstBulbCm: 61,
    bulbDropCm: 14,
    maxConnected: 4,
  },
  {
    id: "fairy",
    name: "Fairy lights, 10 m, 100 LEDs",
    lengthCm: 1000,
    bulbSpacingCm: 10,
    firstBulbCm: 5,
    bulbDropCm: 0.5,
    maxConnected: 1,
  },
];

const EPS = 1e-9;
/** Below this horizontal distance (cm) a span is treated as hanging straight down. */
export const VERTICAL_LIMIT_CM = 0.5;

export function dist(p: P3, q: P3): number {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const dz = q.z - p.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Solve sinh(z)/z = r for z > 0, given r >= 1. */
export function solveSinhRatio(r: number): number {
  if (!(r >= 1)) throw new Error("ratio must be >= 1, got " + r);
  if (r - 1 < 1e-12) return 0;
  const f = (z: number) => Math.sinh(z) / z - r;
  // Bracket the root. sinh(z)/z grows monotonically from 1.
  let lo = 0;
  let hi = Math.max(1e-6, Math.sqrt(6 * (r - 1)));
  while (f(hi) < 0) {
    lo = hi;
    hi *= 2;
    if (hi > 700) throw new Error("ratio too large: " + r);
  }
  // Newton steps kept inside the bracket, bisection otherwise.
  let z = Math.min(hi, Math.max(lo, r < 1.5 ? Math.sqrt(6 * (r - 1)) : Math.log(2 * r) + Math.log(Math.log(2 * r) + 1)));
  for (let i = 0; i < 200; i++) {
    const fz = f(z);
    if (Math.abs(fz) < 1e-14 * r) return z;
    if (fz > 0) hi = z;
    else lo = z;
    const d = (z * Math.cosh(z) - Math.sinh(z)) / (z * z);
    let next = z - fz / d;
    if (!(next > lo && next < hi) || !isFinite(next)) next = 0.5 * (lo + hi);
    if (Math.abs(next - z) < 1e-15 * Math.max(1, z)) return next;
    z = next;
  }
  return z;
}

/** Solve the hanging shape of `length` cm of string between hooks a and b. */
export function solveSpan(a: P3, b: P3, length: number): Span {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const h = Math.sqrt(dx * dx + dz * dz);
  const v = b.y - a.y;
  const chord = Math.sqrt(h * h + v * v);
  const dirX = h > EPS ? dx / h : 1;
  const dirZ = h > EPS ? dz / h : 0;
  const base = { a, b, length, chord, h, v, dirX, dirZ };

  if (length < chord - 1e-6) {
    return { ...base, feasible: false, shortBy: chord - length, kind: "straight", param: Infinity, x0: 0 };
  }
  if (h < VERTICAL_LIMIT_CM) {
    return { ...base, feasible: true, shortBy: 0, kind: "vertical", param: Infinity, x0: 0 };
  }
  if (length <= chord * (1 + 1e-12)) {
    return { ...base, feasible: true, shortBy: 0, kind: "straight", param: Infinity, x0: 0 };
  }
  const r = Math.sqrt(length * length - v * v) / h;
  const zz = solveSinhRatio(r);
  if (zz === 0) {
    return { ...base, feasible: true, shortBy: 0, kind: "straight", param: Infinity, x0: 0 };
  }
  const param = h / (2 * zz);
  const x0 = h / 2 - param * Math.atanh(v / length);
  return { ...base, feasible: true, shortBy: 0, kind: "catenary", param, x0 };
}

/**
 * Height of the wire at horizontal distance x from hook a (0 <= x <= h).
 * Uses cosh p − cosh q = 2·sinh((p+q)/2)·sinh((p−q)/2), which stays accurate when the string is nearly taut
 * and the catenary parameter is huge.
 */
export function yAt(span: Span, x: number): number {
  if (span.kind === "straight") return span.a.y + (span.h > EPS ? (span.v * x) / span.h : 0);
  if (span.kind === "vertical") return span.a.y; // not meaningful; use pointAtArc for vertical spans
  const A = span.param;
  return span.a.y + 2 * A * Math.sinh((x - 2 * span.x0) / (2 * A)) * Math.sinh(x / (2 * A));
}

/** Arc length of wire from hook a to horizontal distance x. */
export function arcLengthAt(span: Span, x: number): number {
  if (span.kind === "straight") return span.h > EPS ? (span.chord * x) / span.h : 0;
  if (span.kind === "vertical") return 0;
  const A = span.param;
  return 2 * A * Math.cosh((x - 2 * span.x0) / (2 * A)) * Math.sinh(x / (2 * A));
}

/** Horizontal distance x at which the arc length from hook a equals s (0 <= s <= length). */
export function xAtArcLength(span: Span, s: number): number {
  if (span.kind === "vertical") return 0;
  if (span.kind === "straight") return span.chord > EPS ? (span.h * s) / span.chord : 0;
  const total = arcLengthAt(span, span.h);
  if (s <= 0) return 0;
  if (s >= total) return span.h;
  let lo = 0;
  let hi = span.h;
  let x = (span.h * s) / total;
  for (let i = 0; i < 100; i++) {
    const f = arcLengthAt(span, x) - s;
    if (Math.abs(f) < 1e-9) return x;
    if (f > 0) hi = x;
    else lo = x;
    const d = Math.cosh((x - span.x0) / span.param); // ds/dx
    let next = x - f / d;
    if (!(next > lo && next < hi) || !isFinite(next)) next = 0.5 * (lo + hi);
    x = next;
  }
  return x;
}

/** World point on the wire at horizontal distance x from hook a. */
export function pointAt(span: Span, x: number): P3 {
  return { x: span.a.x + span.dirX * x, y: yAt(span, x), z: span.a.z + span.dirZ * x };
}

/** World point on the wire at arc length s from hook a. */
export function pointAtArc(span: Span, s: number): P3 {
  if (span.kind === "vertical") {
    // String hangs down from the higher hook, folds, and comes back up to the lower one.
    const top = span.a.y >= span.b.y ? span.a : span.b;
    const low = Math.min(span.a.y, span.b.y);
    const fold = low - (span.length - Math.abs(span.v)) / 2;
    const downFromA = span.a.y - fold;
    const y = s <= downFromA ? span.a.y - s : fold + (s - downFromA);
    return { x: top.x, y, z: top.z };
  }
  return pointAt(span, xAtArcLength(span, s));
}

/** Lowest point of the wire. */
export function lowestPoint(span: Span): { x: number; y: number; point: P3 } {
  if (span.kind === "vertical") {
    const low = Math.min(span.a.y, span.b.y);
    const y = low - (span.length - Math.abs(span.v)) / 2;
    return { x: 0, y, point: { x: span.a.x, y, z: span.a.z } };
  }
  if (span.kind === "catenary" && span.x0 > 0 && span.x0 < span.h) {
    const A = span.param;
    const s = Math.sinh(span.x0 / (2 * A));
    const y = span.a.y - 2 * A * s * s;
    return { x: span.x0, y, point: pointAt(span, span.x0) };
  }
  return span.a.y <= span.b.y ? { x: 0, y: span.a.y, point: span.a } : { x: span.h, y: span.b.y, point: span.b };
}

/** Polyline of n+1 points along the wire, evenly spaced by arc length, for drawing. */
export function samplePolyline(span: Span, n: number): P3[] {
  const pts: P3[] = [];
  for (let i = 0; i <= n; i++) pts.push(pointAtArc(span, (span.length * i) / n));
  return pts;
}

/**
 * The string length that makes the lowest point of the wire sit at targetY.
 * targetY must be below the lower hook; otherwise the string is pulled nearly taut (0.5% slack).
 */
export function lengthForLowestY(a: P3, b: P3, targetY: number): number {
  const chord = dist(a, b);
  const lowHook = Math.min(a.y, b.y);
  const minLen = chord * 1.005;
  if (targetY >= lowHook - 1e-6) return minLen;
  const lowAt = (L: number) => lowestPoint(solveSpan(a, b, L)).y;
  let lo = chord * (1 + 1e-9);
  let hi = Math.max(minLen * 1.5, chord + 2 * (lowHook - targetY) + 1);
  for (let i = 0; i < 60 && lowAt(hi) > targetY; i++) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (lo + hi);
    if (lowAt(mid) > targetY) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-7) break;
  }
  return 0.5 * (lo + hi);
}

/** Default slack for a new span: the lowest point dips 8% of the horizontal distance below the lower hook. */
export function defaultDipCm(a: P3, b: P3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const h = Math.sqrt(dx * dx + dz * dz);
  return Math.min(60, Math.max(5, 0.08 * h));
}

export function defaultLength(a: P3, b: P3): number {
  return lengthForLowestY(a, b, Math.min(a.y, b.y) - defaultDipCm(a, b));
}

export interface Bulb {
  position: P3; // socket position on the wire
  bulbBottom: number; // y of the bottom of the bulb (cm)
  spanIndex: number;
  sAlongRun: number; // distance from the plug end along the string (cm)
  tooLow: boolean;
}

export interface RunInput {
  hooks: P3[]; // in hanging order; the plug end is at hooks[0]
  spanLengths: number[]; // string length for each span (hooks.length − 1 entries)
  type: StringType;
  floorY: number; // floor height in world space (cm)
  clearanceCm: number; // walk-under line above the floor (cm); bulbs below it are flagged
}

export interface RunPlan {
  spans: Span[];
  feasible: boolean;
  totalLengthCm: number;
  stringsNeeded: number;
  spareCm: number;
  hooksNeeded: number;
  bulbs: Bulb[];
  tooLowCount: number;
  lowestBulbBottom: number; // y (cm); +Infinity when there are no bulbs
  lowestSpanIndex: number;
  shortfallCm: number; // how far the lowest bulb is under the clearance line (0 when clear)
  spanLifts: number[]; // per span: how far to lift its lowest wire point so every bulb clears the line (0 = clear)
  overMaxConnected: boolean;
  messages: string[];
}

export function cmText(cm: number): string {
  return cm >= 100 ? (cm / 100).toFixed(2) + " m" : Math.round(cm) + " cm";
}

/** Plan a whole run: shapes, bulbs, clearance and the shopping list. */
export function planRun(input: RunInput): RunPlan {
  const { hooks, spanLengths, type, floorY, clearanceCm } = input;
  const spans: Span[] = [];
  for (let i = 0; i + 1 < hooks.length; i++) spans.push(solveSpan(hooks[i], hooks[i + 1], spanLengths[i]));
  const feasible = spans.every((s) => s.feasible);
  const totalLengthCm = spans.reduce((t, s) => t + s.length, 0);
  const stringsNeeded = totalLengthCm > 0 ? Math.ceil((totalLengthCm - 1e-6) / type.lengthCm) : 0;
  const spareCm = stringsNeeded * type.lengthCm - totalLengthCm;
  const lineY = floorY + clearanceCm;

  const bulbs: Bulb[] = [];
  let start = 0;
  spans.forEach((span, i) => {
    if (!span.feasible) {
      start += span.length;
      return;
    }
    const last = i === spans.length - 1;
    const end = start + span.length;
    let k = Math.max(0, Math.ceil((start - type.firstBulbCm) / type.bulbSpacingCm - 1e-9));
    for (; ; k++) {
      const s = type.firstBulbCm + k * type.bulbSpacingCm;
      // Each span owns [start, end); the last span also owns its end point.
      if (last ? s > end + 1e-9 : s >= end - 1e-9) break;
      if (s < start - 1e-9) continue;
      const position = pointAtArc(span, s - start);
      const bulbBottom = position.y - type.bulbDropCm;
      bulbs.push({ position, bulbBottom, spanIndex: i, sAlongRun: s, tooLow: bulbBottom < lineY - 1e-6 });
    }
    start += span.length;
  });

  let lowestBulbBottom = Infinity;
  let lowestSpanIndex = -1;
  for (const bl of bulbs) {
    if (bl.bulbBottom < lowestBulbBottom) {
      lowestBulbBottom = bl.bulbBottom;
      lowestSpanIndex = bl.spanIndex;
    }
  }
  const tooLowCount = bulbs.filter((bl) => bl.tooLow).length;
  const shortfallCm = isFinite(lowestBulbBottom) ? Math.max(0, lineY - lowestBulbBottom) : 0;
  // Lifting the wire's lowest point to the line plus one bulb drop clears every bulb on that span.
  const spanLifts = spans.map((s, i) =>
    s.feasible && bulbs.some((bl) => bl.spanIndex === i && bl.tooLow)
      ? Math.max(0, lineY + type.bulbDropCm - lowestPoint(s).y)
      : 0,
  );
  const overMaxConnected = stringsNeeded > type.maxConnected;

  const messages: string[] = [];
  spans.forEach((s, i) => {
    if (!s.feasible) messages.push(`Span ${i + 1} is ${cmText(s.shortBy)} too short to reach the next hook.`);
  });
  if (tooLowCount > 0) {
    messages.push(
      `${tooLowCount} bulb${tooLowCount === 1 ? "" : "s"} below the ${cmText(clearanceCm)} line. ` +
        `Lift span ${lowestSpanIndex + 1} by ${cmText(spanLifts[lowestSpanIndex])}.`,
    );
  }
  if (overMaxConnected) {
    messages.push(`${stringsNeeded} strings end to end is more than ${type.maxConnected}: use a second outlet (check your box).`);
  }
  return {
    spans,
    feasible,
    totalLengthCm,
    stringsNeeded,
    spareCm,
    hooksNeeded: hooks.length,
    bulbs,
    tooLowCount,
    lowestBulbBottom,
    lowestSpanIndex,
    shortfallCm,
    spanLifts,
    overMaxConnected,
    messages,
  };
}

/** Lift a span's lowest point by liftCm (tightening it); returns the new span length. */
export function liftSpan(a: P3, b: P3, currentLength: number, liftCm: number): number {
  const low = lowestPoint(solveSpan(a, b, currentLength)).y;
  return lengthForLowestY(a, b, low + liftCm);
}

/** One-line shopping list for the Done card. */
export function shoppingList(plan: RunPlan, type: StringType): string[] {
  const lines = [
    `${plan.stringsNeeded} × ${type.name}`,
    `Uses ${cmText(plan.totalLengthCm)}, ${cmText(plan.spareCm)} spare: wrap it at the last hook`,
    `${plan.hooksNeeded} hooks`,
  ];
  return lines;
}
