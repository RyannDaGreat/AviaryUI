// The vet (pets/vet.js, the Vet shop kind): the visit heals the pets near you and only those, the fee, the kind is in every large town, one to a settlement.
// Run: node tests/pets_vet.mjs     Exit code 1 when a check fails.
import {arena, pet, BoxWorld, PLAYER, check, done} from "./pets_arena.mjs";
import {hurtPetsNear, vetVisitOffer} from "../src/game/pets/vet.js";
import {curePet} from "../src/game/pets/down.js";
import {withAlways, picker} from "../src/game/shops/placement.js";
import {KINDS, KIND} from "../src/game/shops/kinds.js";

check("the vet is a shop kind, in every large town and city", KIND.vet.always && KIND.vet.tier === 3 && KINDS.includes(KIND.vet));
check("a missing always-kind takes the place of one that is not, keeping the length", withAlways([{key: "a"}, {key: "b"}, {key: "c"}], [{key: "a"}, {key: "v", always: true}]).map(k => k.key).join() === "a,v,b");
check("an always-kind is handed out once, however many shops the settlement builds", (() => { const p = picker([{key: "v", always: true}, {key: "b"}]); return Array.from({length: 6}, () => p.next().key).join() === "v,b,b,b,b,b"; })());

/* ---------- the vet ---------- */
{
  const {mobs} = arena(new BoxWorld());
  mobs.ctx = {player: PLAYER};
  const hurt = pet(mobs, "dog", 1.5, 0, 0.5, "Maple"), far = pet(mobs, "dog", 80, 0, 0, "Far");
  hurt.health = 0; mobs.kill(hurt); far.health = 0; mobs.kill(far);
  const offer = vetVisitOffer({mobs, player: {body: PLAYER}}, 1);
  check("the vet's offer is open while a pet is down within reach", offer.blocked() === "" && hurtPetsNear(mobs, PLAYER).length === 1);
  offer.done();
  check("the visit heals the pet near you, not the one far away", !hurt.injured && hurt.health === hurt.def.health && far.injured);
  check("and then there is nobody to heal", offer.blocked() === "No hurt pet with you");
  check("the fee is in coins and the patient gets a pet treat", offer.give[0] === "gnome_coin" && offer.give[1] >= 1 && offer.get[0] === "pet_treat");
  curePet(mobs, far);
  check("curePet makes a down pet whole anywhere", !far.injured && far.health === far.def.health);
}

done();
