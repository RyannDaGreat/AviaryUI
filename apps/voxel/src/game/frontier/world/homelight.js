/**
 * The household's lantern as a real item. It is kept in the crate by the door (a container: game.containers), carried in the pack of the person who lights it, set down at the lantern cell as a real lantern
 * BLOCK with the player's place verb (actor/actor.js placeBlock), and taken up with the player's break verb (breakBlock: it drops as a real item, pickUp gathers it) and put back in the crate (put).
 * No lantern in the house (nothing in the crate, nowhere else) means no light by the door. evening.js decides WHEN (the plan's hand events); this file only does the verbs and tells which of the three
 * places the lantern should be in at a time.
 *
 * Glossary: crate = the container block at the house's tool place; lamp = the ground cell the lantern is set on (homekit.js); want = where the lantern should be: "crate", "hand" (in the pack of the one who
 * lights it) or "lamp" (a block); endow = give a house that has never had a crate its first lantern (the sim has no lantern goods yet: the sim lead is to make them; not approved by owner).
 */
import {ID} from "../../blocks.js";
import {ITEM} from "../../items.js";
import {CONTAINER_SLOTS} from "../../blockwork.js";
import {inventoryOver, newStack} from "../../inventory.js";

/** The item and the block of the household lantern. */
export const LANTERN_ITEM = "lantern", LANTERN_BLOCK = ID.lantern;
/** How many lanterns a house is endowed with when its crate is first opened (not approved by owner). */
export const ENDOWED_LANTERNS = 1;

/** Pure function. The key of a container in game.containers. @example crateKey({x: 3.5, y: 41, z: 9.5}) // "3,41,9" */
export const crateKey = tool => `${Math.floor(tool.x)},${tool.y},${Math.floor(tool.z)}`;

/** Pure function. The [x, y, z] cell of a block place given as a centre. @example cellOf({x: 3.5, y: 41, z: 9.5}) // [3, 41, 9] */
export const cellOf = p => [Math.floor(p.x), p.y, Math.floor(p.z)];

/**
 * Command. Gives a house its first lantern, once for each crate in `endowed` (a session's record): the crate, when empty, gets ENDOWED_LANTERNS (a crate that was emptied after that stays empty: no lantern, no light). The world
 * makes an empty record for every crate block it paints, so "no record" cannot say "never endowed" (found in a browser: most houses read as having no lantern). A crate that already holds anything is left as it is.
 * Mutates `containers` and `endowed`. Not saved: a loaded game endows an empty crate again once.
 * @param {Map<string, Array>} containers - game.containers @param {{x: number, y: number, z: number}} tool @param {Set<string>} endowed - crate keys already endowed
 * @example const c = new Map(), done = new Set(); endow(c, {x: 3.5, y: 41, z: 9.5}, done); c.get("3,41,9")[0].n // 1 (the stack's count: one lantern); a second call changes nothing
 */
export function endow(containers, tool, endowed) {
  const key = crateKey(tool);
  if (endowed.has(key)) return;
  endowed.add(key);
  const slots = containers.get(key) ?? Array(CONTAINER_SLOTS).fill(null);
  if (slots.some(Boolean)) return;
  slots[0] = newStack(ITEM[LANTERN_ITEM], ENDOWED_LANTERNS);
  containers.set(key, slots);
}

/**
 * Query. How many lanterns the crate holds. @param {Map<string, Array>} containers @param {{x: number, y: number, z: number}} tool @returns {number}
 * @example crateLanterns(new Map(), {x: 3.5, y: 41, z: 9.5}) // 0
 */
export const crateLanterns = (containers, tool) => (containers.has(crateKey(tool)) ? inventoryOver(containers.get(crateKey(tool))).count(LANTERN_ITEM) : 0);

/**
 * Query. Whether the house has a lantern anywhere it can be lit from: in the crate, standing at the lamp cell, or in the pack of the one who carries it.
 * @param {{world: {getBlock: Function}, containers: Map}} realm @param {{x: number, y: number, z: number}} tool @param {{x: number, y: number, z: number}} lamp @param {{count: (spec: string) => number}} actor
 * @returns {boolean}
 */
export const hasLantern = (realm, tool, lamp, actor) => crateLanterns(realm.containers, tool) > 0 || realm.world.getBlock(...cellOf(lamp)) === LANTERN_BLOCK || actor.count(LANTERN_ITEM) > 0 || lanternDropsAt(realm, lamp).length > 0; // a lantern lying near the lamp is still the house's (it is gathered when the keeper is by)

/**
 * Pure function. Where the lantern should be at u seconds into the evening: in the crate before the hand takes it, in the hand until the hand lets go at the lamp, standing at the lamp while lit, in the hand
 * from the moment the hand closes on it until it lets go at the crate, in the crate after.
 * @param {{takeAt: number, setAt: number, takeLampAt: number, hangAt: number}} t - the plan's hand times (evening.js)
 * @param {number} u @returns {"crate"|"hand"|"lamp"}
 * @example wantAt({takeAt: 3, setAt: 7, takeLampAt: 80, hangAt: 84}, 5) // "hand"
 * @example wantAt({takeAt: 3, setAt: 7, takeLampAt: 80, hangAt: 84}, 50) // "lamp"
 */
export function wantAt(t, u) {
  if (u < t.takeAt) return "crate";
  if (u < t.setAt) return "hand";
  if (u < t.takeLampAt) return "lamp";
  return u < t.hangAt ? "hand" : "crate";
}

/** Blocks around the lamp cell's middle within which a lantern lying on the ground still counts as the house's. Not approved by owner. */
const LAMP_DROP_RADIUS = 2;

/** Query. The lantern drops lying within LAMP_DROP_RADIUS of the lamp. @param {{drops: {list: Array}}} realm @param {{x: number, y: number, z: number}} lamp @returns {Array} */
const lanternDropsAt = (realm, lamp) => realm.drops.list.filter(d => d.stack.id === ITEM[LANTERN_ITEM] && Math.hypot(d.body.x - lamp.x, d.body.z - lamp.z) <= LAMP_DROP_RADIUS);

/**
 * Command. One step of the verbs towards where the lantern should be: each call does at most the verbs that are possible now and reports the first refusal (the caller tries again next frame: the body may be out
 * of reach, the dropped lantern may be too fresh to pick up). Idempotent: it reads the real state (crate, pack, block) each time. Mutates the world, the crate and the actor's pack.
 *
 * @param {import("../../actor/actor.js").Actor} actor @param {{x: number, y: number, z: number}} tool - the crate @param {{x: number, y: number, z: number}} lamp - the lantern cell
 * @param {"crate"|"hand"|"lamp"} want
 * @returns {{ok: boolean, why?: string}} ok: the lantern is where it should be; why: the player's refusal
 */
export function tend(actor, tool, lamp, want) {
  const crate = cellOf(tool), lampCell = cellOf(lamp), world = actor.realm.world, hand = () => actor.count(LANTERN_ITEM) > 0, inCrate = () => crateLanterns(actor.realm.containers, tool) > 0;
  const done = {ok: true}, refused = r => ({ok: false, why: r.why});
  if (want === "lamp") {
    if (world.getBlock(...lampCell) === LANTERN_BLOCK) return done;
    if (!hand()) { const took = actor.take(crate, LANTERN_ITEM, 1); if (!took.ok) return refused(took); }
    const set = actor.placeBlock(lampCell, LANTERN_ITEM);
    return set.ok ? done : refused(set);
  }
  if (world.getBlock(...lampCell) === LANTERN_BLOCK) { const broke = actor.breakBlock(lampCell); if (!broke.ok) return refused(broke); } // takes the lantern up: it drops where it stood
  if (!hand()) {
    const fetched = want === "hand" && inCrate() ? actor.take(crate, LANTERN_ITEM, 1) : want === "hand" || !inCrate() ? actor.pickUp() : done; // the drop is too fresh to gather for a moment (actor.js): the caller tries again
    if (!fetched.ok) return refused(fetched);
  }
  if (want === "crate" && hand()) { const put = actor.put(crate, LANTERN_ITEM, 1); if (!put.ok) return refused(put); }
  return done;
}

