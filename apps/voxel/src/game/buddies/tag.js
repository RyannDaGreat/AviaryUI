/**
 * What a full ball's slot shows: the Buddy's short name, its kind colour and how healthy it is. The runtime points this module at the current
 * roster (`showRoster`); the Slot component asks `buddyTag(stack)` for each stack it draws.
 */
import {items} from "../items.js";
import {buddyMaxHealth} from "./rules.js";
import {KINDS} from "../mobs.js";

/** Letters of the name shown on a slot. */
const TAG_LETTERS = 3;
/** Saturation and lightness (percent) of the kind colours. */
const TAG_SAT = 55, TAG_LIGHT = 52;

/** @type {{records: Record<number, object>}|null} the roster of the running game */
let roster = null;

/** Command. Points the slot tags at a roster (null when no world runs). */
export const showRoster = r => { roster = r; };

/**
 * Pure function. A colour for a kind name: a hue from the name's letters, so each kind keeps its own colour.
 * @example kindColour("zombie") // "hsl(166 55% 52%)"
 */
export function kindColour(kind) {
  let h = 0;
  for (const ch of kind) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} ${TAG_SAT}% ${TAG_LIGHT}%)`;
}

/**
 * Query (reads the roster set by showRoster). The tag of a full ball's stack, or null for any other stack.
 * @param {{id: number, dur?: number}|null} stack
 * @returns {{short: string, name: string, level: number, share: number, faint: boolean, out: boolean, colour: string}|null}
 */
export function buddyTag(stack) {
  if (!stack || !roster || !items[stack.id]?.fullBall) return null;
  const r = roster.records[stack.dur];
  if (!r) return null;
  return {short: r.name.slice(0, TAG_LETTERS), name: r.name, level: r.level, share: Math.max(0, r.health / buddyMaxHealth(KINDS[r.kind].health, r.level)), faint: !!r.faint, out: roster.out === stack.dur, colour: kindColour(r.kind)};
}
