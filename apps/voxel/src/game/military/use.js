/**
 * Right-click uses of the military items and blocks: bandages and medkits heal, the Armoury Key opens a locked crate (it swaps in the open twin),
 * a fuel can fills a vehicle, and a vehicle's door seat takes the driver.
 */
import {blocks, ID} from "../blocks.js";
import {PLAYER} from "../player.js";
import {HEAL} from "./items.js";
import {items} from "../items.js";
import {repairGun} from "../weapons/bench.js";

/**
 * Command. Heals the player with a bandage or medkit from the pack.
 *
 * @returns {boolean} true when it was used up (false at full health, so nothing is wasted)
 */
function heal(g, held) {
  const p = g.player, amount = HEAL[held.key];
  if (p.health >= PLAYER.maxHealth) { g.say("Already healthy"); return true; }
  p.health = Math.min(PLAYER.maxHealth, p.health + amount);
  if (p.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  g.sound("pickup", undefined, undefined, undefined, {volume: 0.5});
  g.say(`Healed ${amount}`);
  return true;
}

/**
 * Command. A locked crate: opens with an Armoury Key (the key is used up and the open twin replaces the block); otherwise a note.
 *
 * @returns {boolean} true when the click ends here (locked and no key)
 */
function openLocked(g, t, held) {
  const def = blocks[t.id];
  if (!def.locked) return false;
  if (held?.key !== def.locked) { g.sound("mil_metal_hit", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.6}); g.say(`Locked. Needs an ${def.locked.replace(/_/g, " ")} or a blast`); return true; }
  g.sim.set(t.x, t.y, t.z, ID[`${def.key}_open`]);
  if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  g.sound("mil_crate_open", t.x + 0.5, t.y + 0.5, t.z + 0.5);
  t.id = ID[`${def.key}_open`]; // the ordinary container code then opens the crate that was opened with the key
  return false;
}

/**
 * Command. Right button. Returns true when the click was used.
 *
 * @param {object} g - the Game
 * @param {object} military - the Military module
 * @param {object|null} t - the aimed world block ({id, x, y, z, ...}) or null
 * @param {object|null} held - held item definition
 */
export function useMilitary(g, military, t, held) {
  if (military.vehicles.use(g.interact.asmTarget, held)) return true;
  if (held && (held.key === "bandage" || held.key === "medkit")) return heal(g, held);
  if (held?.grapple) return military.grapple.fire(); // the Grapple Hook (weapons/grapple.js)
  if (held?.skinKit) return military.guns.paintLast(held); // a camo skin kit paints the gun held last (weapons/skins.js)
  if (held?.repair) return repairGun(g, items); // the Repair Kit mends the most worn gun (weapons/bench.js)
  if (t && openLocked(g, t, held)) return true;
  return false;
}
