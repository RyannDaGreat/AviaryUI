// Pets never die by accident (owner msg 348, D4): a tamed dog, wolf or cat that runs out of health goes down (pets/down.js), through every way a creature can die
// (damage over time, lava, a blast, a vehicle, a fall, a plain kill call), and gets up by rest, food, medicine or the vet. With the Hardcore pets setting it dies.
// Run: node tests/pets_down.mjs     Exit code 1 when a check fails.
import {arena, run, pet, alive, down, BoxWorld, PLAYER, check, done} from "./pets_arena.mjs";
import {ID} from "../src/game/blocks.js";
import {friendsToJson} from "../src/game/animals.js";
import {isPet, goesDown, restHealth, standsUp, compassWord, vetLine, DOWN_HEALTH, REST_SECONDS, STAND_SHARE, MEDICINE_SHARE, FEED_SHARE} from "../src/game/pets/rules.js";
import {treatPet, curePet} from "../src/game/pets/down.js";
import {petAction} from "../src/game/pets/actions.js";


/* ---------- the rules ---------- */
check("a friend is a pet, a Buddy and a wild animal are not", isPet({friend: true}) && !isPet({friend: true, buddy: true}) && !isPet({friend: false}));
check("a pet goes down, unless Hardcore pets is on", goesDown({friend: true}, false) && !goesDown({friend: true}, true) && !goesDown({friend: false}, false));
check("rest takes the whole REST_SECONDS to reach the standing health", Math.abs(restHealth(DOWN_HEALTH, 14, REST_SECONDS) - 14 * STAND_SHARE) < 1e-9 && standsUp(7, 14) && !standsUp(6.9, 14));
check("compass words: -z is north, +x is east", compassWord(0, -30) === "north" && compassWord(20, 0) === "east" && compassWord(20, 20) === "south-east");
check("the villager's line names the way", vetLine({dx: 0, dz: -40}) === "Hey, there's a vet over here! 40 blocks north." && vetLine(null).includes("Large towns"));

/* ---------- every way to die ends down ---------- */
for (const kind of ["dog", "wolf", "cat"]) {
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs, kind);
  m.health -= 1000; mobs.kill(m); // damage over time ends in `kill`
  check(`${kind}: damage over time to zero health: down, not dead`, down(mobs, m), `health ${m.health}`);
}
{
  const {mobs} = arena(new BoxWorld({lavas: [[-3, 0, -3, 3, 2, 3]]}));
  const m = pet(mobs, "dog", 0.5, 0, 0.5);
  run(mobs, 8);
  const b = m.body, inLava = mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.1), Math.floor(b.z)) === ID.lava_8;
  check("lava: the dog is down, not dead", down(mobs, m), `health ${m.health.toFixed(2)}`);
  check("lava: the player carries it out of the lava", !inLava, `at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}`);
}
{
  const {mobs} = arena(new BoxWorld({lavas: [[-3, 0, -3, 3, 2, 3]]}));
  const cat = pet(mobs, "cat", 0.5, 0, 0.5, "Mittens");
  run(mobs, 8);
  check("lava: a cat is down, not dead", down(mobs, cat));
}
{
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs);
  const first = mobs.hurt(m, 999, 0, 0, 9, "blast");
  check("a blast: down, not dead", down(mobs, m) && first === true, `health ${m.health}`);
}
{
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs);
  mobs.hurt(m, 999, 0, 0, 5, "vehicle");
  check("a vehicle: down, not dead", down(mobs, m));
}
{
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs, "wolf", 0.5, 40, 0.5, "Ash");
  run(mobs, 5);
  check("a fall from 40 blocks: the pet is alive and whole (friends take no fall damage)", alive(mobs, m) && !m.injured && m.health === m.def.health, `health ${m.health}`);
}
{
  const {mobs} = arena(new BoxWorld({waters: [[-5, -1, -5, 5, 6, 5]]}));
  const m = pet(mobs);
  run(mobs, 30);
  check("drowning: a pet in deep water for 30 s is alive and whole (no creature drowns but mites)", alive(mobs, m) && !m.injured, `health ${m.health}`);
  m.health = 0; mobs.kill(m); // a drowning rule (hazards that call kill) ends the same way
  check("drowning: a drowning hazard that kills it puts it down", down(mobs, m));
}
{
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs, "dog");
  const before = m.health;
  mobs.hurt(m, 5, 9, 9);
  check("a plain blow does not hurt a dog (unchanged)", alive(mobs, m) && m.friend && m.health === before && !m.injured);
}

/* ---------- the down pet: lying, quiet AI, whimper, marker, getting up ---------- */
{
  const {mobs, said, sounds} = arena(new BoxWorld());
  const m = pet(mobs);
  m.health = 0; mobs.kill(m);
  check("going down says so, in words", said.some(t => t.includes("needs a vet")), said.join("|"));
  check("it has a marker over it", !!m.marker && mobs.group.children.includes(m.marker));
  const at = {x: m.body.x, z: m.body.z};
  run(mobs, 10);
  check("it stays where it lies, whole player away", Math.hypot(m.body.x - at.x, m.body.z - at.z) < 0.01);
  check("it whimpers now and then", sounds.filter(n => n === m.def.snd.hurt).length >= 1);
  check("it is lying on its side after a frame", Math.abs(m.model.group.rotation.z) > 1.5);
  run(mobs, 120);
  check("half the rest time later it is still down", down(mobs, m) && m.health > DOWN_HEALTH);
  run(mobs, REST_SECONDS);
  check("after the rest it gets up, the marker is gone", alive(mobs, m) && !m.injured && !m.marker && !mobs.downPets.has(m) && m.friend && m.health >= m.def.health * STAND_SHARE, `health ${m.health.toFixed(2)}`);
  check("and the toy world says it is up", said.some(t => t.includes("is up again")));
}
{
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs);
  m.health = 0; mobs.kill(m);
  check("a bandage in hand: medicine gives it its feet", treatPet(mobs, m, "bandage") && !m.injured && m.health >= m.def.health * MEDICINE_SHARE - 1e-9);
  m.health = 0; mobs.kill(m);
  check("food helps a pet that is down a little (FEED_SHARE), twice gets it up", treatPet(mobs, m, "chop") && m.injured && m.health > DOWN_HEALTH && treatPet(mobs, m, "chop") && !m.injured, `share ${FEED_SHARE}`);
  const full = pet(mobs, "dog", 2.5, 0, 0.5, "Pickle");
  check("a pet that is whole takes no medicine", !treatPet(mobs, full, "bandage") && !treatPet(mobs, full, "chop"));
}
{
  const {mobs, said, held} = arena(new BoxWorld());
  mobs.ctx = {player: PLAYER};
  const m = pet(mobs);
  m.health = 0; mobs.kill(m);
  check("right click with an empty hand opens the pet menu", mobs.interact(m, undefined) === true && said.includes("menu:Biscuit"));
  check("right click with a bandage treats it and uses the bandage up", mobs.interact(m, "bandage") === true && held.n === 1 && !m.injured);
  check("right click with a stick does nothing for a pet", mobs.interact(m, "stick") === false);
}

/* ---------- the pet menu's actions ---------- */
{
  const {mobs, said} = arena(new BoxWorld());
  const slots = [{id: 0, n: 1}];
  const items = {inventory: {slots: [], remove: () => {}}, player: {mode: "survival"}, mobs, say: t => said.push(t)};
  const m = pet(mobs);
  petAction(items, m, "sit");
  check("Sit toggles sitting", m.sit === true);
  petAction(items, m, "sit");
  check("Follow toggles it back", m.sit === false);
  petAction(items, m, "heal");
  check("Heal without a bandage says where to get one", said.at(-1).includes("vet sells"), said.at(-1));
  petAction(items, m, "feed");
  check("Feed without food says so", said.at(-1).startsWith("No food"), said.at(-1));
  let threw = false;
  try { petAction(items, m, "kill"); } catch { threw = true; }
  check("an action the menu does not have is an error", threw);
  mobs.ctx = {player: PLAYER};
  m.health = 0; mobs.kill(m);
  petAction(items, m, "goodbye");
  check("Say goodbye: the pet is whole, no longer a friend, and still alive (it trots off)", alive(mobs, m) && !m.friend && !m.injured && !m.marker && m.health === m.def.health && m.fleeTimer > 0 && said.at(-1).includes("new home"), said.at(-1));
  check("a pet that said goodbye is no longer in the save", friendsToJson(mobs).length === 0);
  void slots;
}

/* ---------- a villager points to the vet ---------- */
{
  const {mobs, said} = arena(new BoxWorld());
  const m = pet(mobs, "dog", 2.5, 0, 0.5);
  const gnome = mobs.spawn("gnome", 6, 0, 3);
  m.health = 0; mobs.kill(m);
  said.length = 0;
  run(mobs, 2);
  check("a villager who sees a pet that is down says where a vet is", said.some(t => t.toLowerCase().includes("vet")), said.join("|"));
  void gnome;
}

/* ---------- saving ---------- */
{
  const {mobs} = arena(new BoxWorld());
  const m = pet(mobs);
  m.health = 0; mobs.kill(m); run(mobs, 30);
  const saved = mobs.friendsJson();
  check("a pet that is down is saved as down, with its health", saved.length === 1 && saved[0].injured === true && saved[0].health > DOWN_HEALTH, JSON.stringify(saved));
  const {mobs: again} = arena(new BoxWorld());
  again.restoreFriends(saved, PLAYER);
  const back = again.list.find(x => x.friend);
  check("a pet that was down is down when the world loads, with the same health", !!back && down(again, back) && Math.abs(back.health - saved[0].health) < 1e-9, back && `${back.health}`);
}

/* ---------- Hardcore pets ---------- */
{
  const {mobs} = arena(new BoxWorld({lavas: [[-3, 0, -3, 3, 2, 3]]}), true);
  const m = pet(mobs);
  run(mobs, 8);
  check("hardcore: lava kills a pet", !alive(mobs, m));
}
{
  const {mobs} = arena(new BoxWorld(), true);
  const m = pet(mobs, "cat", 0.5, 0, 0.5, "Soot");
  mobs.hurt(m, 999, 0, 0, 9, "blast");
  check("hardcore: a blast kills a pet", !alive(mobs, m));
  const w = pet(mobs, "wolf", 0.5, 40, 0.5, "Ash");
  run(mobs, 5);
  check("hardcore: a long fall kills a pet", !alive(mobs, w));
  const d = pet(mobs, "dog", 1.5, 0, 0.5);
  d.health = 0; mobs.kill(d);
  check("hardcore: a plain kill call kills a pet", !alive(mobs, d));
}
{
  const {mobs} = arena(new BoxWorld());
  const w = mobs.spawn("zombie", 2, 0, 2); // a creature that is not a pet dies as before
  w.health = 0; mobs.kill(w);
  check("a creature that is not a pet still dies normally", !alive(mobs, w));
}
done();
