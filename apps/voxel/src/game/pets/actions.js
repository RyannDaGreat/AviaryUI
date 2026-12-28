/**
 * What the pet menu does (ui/PetMenu.svelte, opened by the right click on a friend: pets/down.js `petClick`). `game.petAction(mob, action)` calls
 * `petAction`. Items come out of the pack (a creative player keeps them, as everywhere: game.js `consumeHeld`).
 */
import {items} from "../items.js";
import {COMPANION, isDogFood, heartsOver} from "../animals.js";
import {PET_MEDICINE, treatPet, sayGoodbye} from "./down.js";

/** Query. The key of the first item in the pack that passes a test, or null. @param {object} inventory @param {(key: string) => boolean} test */
const firstKey = (inventory, test) => {
  for (const s of inventory.slots) if (s && test(items[s.id].key)) return items[s.id].key;
  return null;
};

/**
 * Command. Does one pet menu action to a pet.
 *
 * @param {object} g - the game (mobs, inventory, player, say)
 * @param {object} m - the pet
 * @param {"sit"|"feed"|"heal"|"goodbye"} action - Sit or Follow, Feed (food from the pack), Heal (a bandage or a Healing Draught from the pack), Say goodbye (the menu has asked "are you sure" already)
 * @throws {Error} for an action the menu does not have
 */
export function petAction(g, m, action) {
  const name = m.name ?? "Your pet", take = key => { if (g.player.mode === "survival") g.inventory.remove(key, 1); };
  if (action === "sit") {
    m.sit = !m.sit; if (m.sit) m.task = null;
    g.say(m.sit ? `${name} sits` : `${name} follows you`);
  } else if (action === "feed") {
    const robot = COMPANION[m.kind].robot, key = firstKey(g.inventory, COMPANION[m.kind].food ?? isDogFood);
    if (!key) { g.say(robot ? `No iron or copper ingot to repair ${name}` : `No food for ${name}`); return; }
    take(key);
    if (!treatPet(g.mobs, m, key)) { heartsOver(g.mobs, m); g.say(robot ? `${name} is in good order` : `${name} eats`); } // a pet that is whole just enjoys it
    else if (robot) g.say(`${name} is repaired`);
  } else if (action === "heal") {
    const key = firstKey(g.inventory, k => PET_MEDICINE.has(k));
    if (!key) { g.say(`No bandage. A vet sells them`); return; }
    if (!treatPet(g.mobs, m, key)) { g.say(`${name} is fine`); return; }
    take(key);
  } else if (action === "goodbye") sayGoodbye(g.mobs, m, g.mobs.ctx.player);
  else throw new Error(`pet menu: no action "${action}"`);
}
