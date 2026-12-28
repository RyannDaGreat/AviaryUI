/**
 * The gate switch (zones.js GATES): a lever post in a guarded sandbag ring, a little way off the road. It is a creature (`fr_gateswitch`, not hostile, it cannot be hurt in practice),
 * the way the prisoners' cages are (hostage.js): a right click on it pulls the lever and tells the runtime (events.js `switch`), which opens the gate that stands nearest. It stays pulled.
 */
import {blk} from "../enemies/kit.js";
import {entry} from "../bestiary/kit.js";
import {ALLY_ROWS, kindOf} from "./loadouts.js";
import {centreZ} from "./route.js";
import {GATES} from "./zones.js";
import {SPAWN_RADIUS} from "./pieces.js";
import {frontEvents} from "./events.js";

const ROW = ALLY_ROWS.find(r => r.id === "gateswitch");
export const SWITCH_KIND = kindOf(ROW);
/** Lever angle (radians) before and after the pull. */
const LEVER = {up: 0.9, down: -0.9};

/**
 * Command. The player's right click on the switch: pulls the lever once and reports it. Mutates the creature's state.
 * @param {object} mobs @param {object} m @returns {boolean} true: the click was used
 */
function pull(mobs, m) {
  m.bst ??= {};
  if (m.bst.pulled) { mobs.hooks.say("The lever is already down."); return true; }
  m.bst.pulled = true;
  mobs.hooks.sound("mil_metal_hit", m.body.x, m.body.y + 1, m.body.z);
  frontEvents.emit({type: "switch", x: m.body.x, z: m.body.z});
  return true;
}

const lever = entry(SWITCH_KIND, {
  def: {name: ROW.name, note: ROW.note, size: [0.9, 1.5], health: ROW.health, speed: 0, cap: 8, danger: 0, hostile: false, leash: 0, keepNear: 400, weight: 0, blood: [0.4, 0.4, 0.4], drops: [], snd: {hurt: "mil_metal_hit", die: "mil_metal_hit"}, interact: pull},
  model: () => [
    blk("base", "root", [0.8, 0.5, 0.8], [0, 0.25, 0], "#3a3e42"), blk("post", "base", [0.3, 0.9, 0.3], [0, 0.7, 0], "#5a5e62"), blk("handle", "post", [0.12, 0.7, 0.12], [0, 0.6, 0], "#d83a2a", {glow: true}),
    blk("plate", "base", [0.6, 0.3, 0.1], [0, 0.4, 0.3], "#e4e4dc"),
  ],
  ai(a) { a.m.state = a.m.bst.pulled ? "pulled" : "idle"; return true; },
  anim(m, {set}) { set("handle", m.bst.pulled ? LEVER.down : LEVER.up, 0, 0); },
});

export const SWITCH_ENTRIES = {[SWITCH_KIND]: lever};

/**
 * Pure function. The spawn rows of the gate switches: one at the middle of each switch post, standing on the ground there.
 * @param {(x: number, z: number) => number} groundAt
 * @returns {{kind: string, x: number, y: number, z: number, radius: number}[]}
 * @example switchRows(() => 44).length // 4
 * @example switchRows(() => 44)[0].kind // "fr_gateswitch"
 */
export const switchRows = groundAt => GATES.map(({switchAt: {x, dz}}) => { const z = Math.round(centreZ(x)) + dz; return {kind: SWITCH_KIND, x, y: groundAt(x, z) + 1, z, radius: SPAWN_RADIUS}; });
