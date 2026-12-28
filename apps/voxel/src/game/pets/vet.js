/**
 * The vet's visit (the Vet shop kind, shops/kinds.js `vet`): one offer in the keeper's trade window, "Heal pets", for coins; the vet looks at every pet of
 * yours within VET_REACH blocks and makes the hurt and the down ones whole. It gives a pet treat for the patient.
 */
import {isPet, VET_REACH, VET_VISIT_VALUE} from "./rules.js";
import {curePet} from "./down.js";
import {COIN} from "../shops/offers.js";
import {askFor} from "../shops/value.js";

/** Query. The pets of the player within VET_REACH blocks that are hurt or down. @param {object} mobs @param {{x: number, z: number}} player */
export const hurtPetsNear = (mobs, player) => mobs.list.filter(m => isPet(m) && (m.injured || m.health < m.def.health) && Math.hypot(m.body.x - player.x, m.body.z - player.z) <= VET_REACH);

/**
 * Query. The vet's visit as a trade offer (the trade window's {give, get, blocked, done, tag}).
 *
 * @param {object} g - the game (mobs, player)
 * @param {number} [mood] - price mood of the town (shops/standing.js ask factor), 1 = neutral
 */
export function vetVisitOffer(g, mood = 1) {
  const player = () => g.mobs.ctx?.player ?? g.player.body;
  return {
    give: [COIN, askFor(VET_VISIT_VALUE, 1, mood)], get: ["pet_treat", 1], tag: "Heals your pets",
    blocked: () => hurtPetsNear(g.mobs, player()).length ? "" : "No hurt pet with you",
    done: () => { for (const m of hurtPetsNear(g.mobs, player())) curePet(g.mobs, m); },
  };
}
