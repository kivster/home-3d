// How an energy cable shows its power: the light dots run faster and the cable grows thicker with the watts (#28).
// Square roots, so 2 kW is not 20 times 100 W; both stop growing where a car charges.

import type { Source } from "../energy.ts";
import type { SourceMix } from "../power-tree.ts";

/** Stripe speed (m/s): still at 0 W, faster with more power. */
export function flowSpeed(power: number): number {
  return power > 0.5 ? Math.min(2.4, 0.3 + Math.sqrt(power) / 28) : 0;
}

/** Below this a cable rests (W): thin, faint and still. */
export const CABLE_IDLE = 5;
/** The grid, the sun and the batteries stand still up to here (W), as the key says. */
const REST = 20;
/** Whether a cable is in the picture: one that carries nothing is not. `key`: a cable of a source or a feed. */
export const carries = (s: { key?: string; power: number }): boolean => (s.key && !s.key.startsWith("feed:") ? s.power > REST : s.power >= CABLE_IDLE);
/** Where the thickness stops growing (W): a car charges with that much. */
const FULL_W = 7400;

/** How thick a cable is drawn, 0 (nothing runs) to 1. */
export const cableLevel = (watts: number): number => (watts < CABLE_IDLE ? 0 : Math.sqrt(Math.min(1, watts / FULL_W)));

/** A cable's colours come round again after so many drops of light. */
export const MIX_PARTS = 4;

/**
 * Whether the 3D view must keep drawing for the flow: a module's line above 0.5 W, or a power-flow cable that is
 * not at rest, unless the device asked for reduced motion (then the cables stand still).
 */
export function flowNeedsFrames(flows: readonly { power: number; mix?: unknown }[], reduced: boolean): boolean {
  return flows.some((f) => f.power > 0.5 && !(f.mix && (f.power < CABLE_IDLE || reduced)));
}

/** One line for `?fp3d_flow`: why the 3D cables are moving or standing still. */
export function flowDebugLine(s: { reduced: boolean; flow: boolean; cables: number; time: number; low: boolean; rest: boolean; hidden: boolean }): string {
  return `flow ${s.flow ? "on" : "off"}, reduced ${s.reduced ? "yes" : "no"}, cables ${s.cables}, t ${s.time.toFixed(1)}, low ${s.low ? "yes" : "no"}, rest ${s.rest ? "yes" : "no"}, hidden ${s.hidden ? "yes" : "no"}`;
}

const SOURCES = ["solar", "battery", "grid"] as const;
/**
 * The source of each drop of the round, in the shares they give: one that gives a little has one drop at least, and the
 * drops of one source stand apart where they can, so that the cable reads as one striped one.
 */
export function mixDrops(mix: SourceMix): Source[] {
  const from = SOURCES.filter((s) => mix[s] > 0.02).sort((p, q) => mix[p] - mix[q]);
  if (!from.length) return [];
  let left = MIX_PARTS;
  const counts = from.map((s, i) => {
    const n = i === from.length - 1 ? left : Math.max(1, Math.round(mix[s] * MIX_PARTS));
    left -= n;
    return { s, n };
  });
  // the one with most drops takes every second place, the others what is between
  const all = counts.reverse().flatMap(({ s, n }) => Array.from({ length: n }, () => s));
  const out: Source[] = [];
  for (const [i, s] of all.entries()) out[(i * 2) % MIX_PARTS + (i * 2 >= MIX_PARTS ? 1 : 0)] = s;
  return out;
}

/** Thickness on the screen (px): at no power, and what the full power adds; at rest; the dark edge on either side; a feed's light rim, and the dark line round that. */
const THIN = 3;
const THICKER = 6.6;
const IDLE_PX = 1.4;
const EDGE_PX = 2;
const RIM_PX = 2;
const OUT_PX = 1.2;
/** So much stays free between two cables on one way (px). */
const APART_PX = 7;
export const CABLE_PX = { thin: THIN, thicker: THICKER, idle: IDLE_PX, edge: EDGE_PX, rim: RIM_PX, out: OUT_PX };

/** Half of what a cable covers, its edge and a feed's rim with it (px, at size 1). */
const halfAt = (level: number, feed: boolean) => (THIN + THICKER * level) / 2 + EDGE_PX + (feed ? RIM_PX + OUT_PX : 0);
export const cableHalf = (watts: number, feed = false): number => halfAt(cableLevel(watts), feed);
/** The room it takes beside another one: its thickness in a few steps, or the lanes would move at every reading. */
export const laneHalf = (watts: number, feed = false): number => (APART_PX / 2) + halfAt(Math.ceil(cableLevel(watts) * 4) / 4, feed);

/** How large cables are drawn, by the size of the house on the screen: thinner where a small screen has no room for them side by side, thicker from close up. */
export const cableSize = (pxPerMetre: number): number => (pxPerMetre < 38 ? Math.max(0.58, pxPerMetre / 38) : Math.max(1, Math.min(2, pxPerMetre / 100)));

/**
 * What a px beside its way is in the house (m, along the plan's x and z), for a camera that looks down at `phi` from
 * upright and stands at `theta`: a picture seen at a slant is flat, so lanes that lie behind each other need more metres.
 */
export function laneMetres(pxPerMetre: number, theta = 0, phi = 0): [number, number] {
  const flat = Math.max(0.5, Math.cos(phi));
  const [s, c] = [Math.sin(theta), Math.cos(theta)];
  const k = cableSize(pxPerMetre) / pxPerMetre / flat;
  return [k * Math.hypot(s, c * flat), k * Math.hypot(c, s * flat)];
}

/** From these watts on a cable is one of the ways of the house. */
export const MAIN_W = 900;

/** Where a cable runs on the picture (px): labels keep off it. */
export interface CableLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Half its width with its edge. */
  half: number;
  /** One of the ways of the house: a label never lies on it; on a thin one only if there is no other place. */
  main: boolean;
  /** It joins two boards: no label's line crosses it. */
  feed?: boolean;
}
