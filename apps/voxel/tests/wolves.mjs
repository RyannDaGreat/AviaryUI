// Tame wolves (owner msg 286): the taming chance, the state machine of a fed wolf, that a tamed wolf never targets the player, the pack, the
// companion jobs (follow, sit, guard, heal), the save round trip and the Field Guide line. No browser.
// Usage: node apps/voxel/tests/wolves.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {petAction} from "../src/game/pets/actions.js";
import {isDogFood, tameChance, COMPANION, DOG_NAMES, SOOTHE_SECONDS} from "../src/game/animals.js";
import {creatureEntry} from "../src/game/sundries/fieldguide.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** A flat world: stone below y 0, air above, full sky light. */
const flat = {minY: -64, seed: "penguin", terrain: {}, getBlock: (x, y) => (y < 0 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null};

/** Command. A manager on the flat world whose hooks record what the player would see and hear. */
function arena() {
  const log = {hits: [], says: [], sounds: [], bursts: 0, eaten: 0, menus: 0};
  const mobs = new Mobs(new THREE.Scene(), flat, {
    sound: name => log.sounds.push(name), drop: () => {}, particles: {add: () => {}, burst: () => log.bursts++}, shoot: () => {},
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}), say: text => log.says.push(text), consumeHeld: () => log.eaten++, petMenu: () => log.menus++, drops: {list: [], spawn: () => {}, remove: () => {}},
  });
  return {mobs, log};
}
const player = (x = 0.5, z = 0.5) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const ctxFor = (p, timeOfDay = 0.25, heldKey = null) => ({player: p, timeOfDay, day: timeOfDay === 0.25 ? 1 : 0, lamp: 0, heldKey, spawning: false});
/** Command. Runs the creatures for `seconds`; `each` sees every step. */
function run(mobs, ctx, seconds, each = () => {}, dt = 0.05) { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, ctx); each(t); } }
/** Command. Runs `body` with Math.random fixed to a value (restored after). */
function withRandom(value, body) { const real = Math.random; Math.random = () => value; try { return body(); } finally { Math.random = real; } }
const wolfAt = (mobs, x, z, hue = "g") => mobs.spawn("wolf", x, 0, z, {variant: {hue}});

/* ---------- pure rules ---------- */
check("a bone is food for a dog or wolf", isDogFood("bone"));
check("raw chop and grilled chop are food", isDogFood("chop") && isDogFood("grilled_chop"));
check("a stick is not", !isDogFood("stick"));
check("a dog is won by the first feeding", tameChance("dog", 1) === 1);
check("a wolf is not won by the first feeding", tameChance("wolf", 1) > 0 && tameChance("wolf", 1) < 0.5, `${tameChance("wolf", 1)}`);
{
  const chances = [1, 2, 3, 4, 5, 6, 7, 8].map(n => tameChance("wolf", n));
  check("each feeding makes the next more likely", chances.every((c, i) => i === 0 || c > chances[i - 1] || c === 1), chances.join(" "));
  check("a wolf is always won by the last of a few feedings", chances.at(-1) === 1 && chances.findIndex(c => c === 1) <= 6, `${chances.findIndex(c => c === 1) + 1} feedings`);
}
{
  let wins = 0; const N = 20000;
  for (let i = 0; i < N; i++) { let fed = 0; while (Math.random() >= tameChance("wolf", ++fed)); wins += fed; }
  check("a wolf takes a few feedings on average (2 to 5)", wins / N > 2 && wins / N < 5, `${(wins / N).toFixed(2)}`);
}

/* ---------- feeding: the state machine ---------- */
{
  const {mobs, log} = arena(), p = player();
  const w = wolfAt(mobs, 2.5, 0.5);
  run(mobs, ctxFor(p), 0.1);
  check("a wild wolf is not a friend and the dog list of kinds has it", !w.friend && !!COMPANION.wolf);
  w.state = "alert"; w.timer = 1;
  check("no food in hand: the click is not used", mobs.interact(w, undefined) === false && !w.friend);
  check("a stick is not used", mobs.interact(w, "stick") === false && log.eaten === 0);
  w.state = "charge";
  check("food during its lunge is refused (nothing eaten)", mobs.interact(w, "bone") === false && log.eaten === 0 && w.fed === 0);
  w.state = "alert";
  const far = wolfAt(mobs, 9.5, 0.5);
  check("food from too far away is refused", mobs.interact(far, "bone") === false && log.eaten === 0);
  const sounds = log.sounds.length, bursts = log.bursts;
  withRandom(0.99, () => check("a feeding in the warn phase is used and eaten", mobs.interact(w, "bone") === true && log.eaten === 1 && w.fed === 1));
  check("a failed feeding: still wild, calm, no growl state, smoke and a whine", !w.friend && w.state === "idle" && w.soothed === SOOTHE_SECONDS && !(w.provoked > 0) && log.bursts > bursts && log.sounds.slice(sounds).includes("mob_dog_whine"), `${w.state}`);
  check("a failed feeding tells the player in plain words", /calms down/.test(log.says.at(-1)), log.says.at(-1));
  log.hits.length = 0;
  run(mobs, ctxFor(p), SOOTHE_SECONDS - 1);
  check("a calmed wolf near you does not growl or attack for the calm time", log.hits.length === 0 && w.state !== "alert" && w.state !== "charge" && w.state !== "pounce", `${w.state}, hits ${log.hits.length}`);
  withRandom(0.0, () => check("a feeding with luck wins it", mobs.interact(w, "chop") === true && w.friend && log.eaten === 2));
  check("a tamed wolf has a name from the dog name list", DOG_NAMES.includes(w.name), w.name);
  check("a tamed wolf says so", /Wolf befriended/.test(log.says.at(-1)), log.says.at(-1));
  check("a tamed wolf is not wild any more (no despawn on a roof)", !w.wild);
  const second = wolfAt(mobs, 1.5, 1.5);
  withRandom(0.0, () => mobs.interact(second, "bone"));
  check("a second friend takes the next name", second.friend && second.name !== w.name && DOG_NAMES.includes(second.name), `${w.name} ${second.name}`);
}

/* ---------- a tamed wolf never targets the player ---------- */
for (const [label, tod] of [["day", 0.25], ["night", 0.75]]) {
  const {mobs, log} = arena(), p = player();
  const wolves = [wolfAt(mobs, 1.5, 0.5), wolfAt(mobs, -1.5, 0.5, "d"), wolfAt(mobs, 0.5, 2, "w")];
  run(mobs, ctxFor(p, tod), 0.1);
  for (const w of wolves) withRandom(0.0, () => mobs.interact(w, "bone"));
  const ctx = ctxFor(p, tod);
  let dangerous = 0;
  run(mobs, ctx, 90, () => { for (const w of wolves) if (["alert", "charge", "pounce"].includes(w.state)) dangerous++; });
  check(`three tamed wolves stay with you for 90 s at ${label}: no growl, no lunge, no hit`, wolves.every(w => w.friend) && dangerous === 0 && log.hits.length === 0, `states ${dangerous}, hits ${log.hits.length}`);
  for (const w of wolves) { w.provoked = 10; w.fleeTimer = 0; }
  run(mobs, ctx, 10);
  check(`even "provoked" does nothing to a friend (${label})`, log.hits.length === 0 && wolves.every(w => w.friend));
}

/* ---------- the pack ---------- */
{
  const {mobs, log} = arena(), p = player(30.5, 0.5);
  const group = mobs.nextGroup++;
  const pack = [0, 1, 2].map(i => mobs.spawn("wolf", 1.5 + i * 0.5, 0, 0.5, {group, variant: {hue: "g"}}));
  run(mobs, ctxFor(p), 0.1);
  p.x = 0.5;
  const [tamed, a, b] = pack;
  withRandom(0.0, () => mobs.interact(tamed, "bone"));
  mobs.hurt(a, 1, 10, 0);
  check("a hit wild wolf rouses its wild pack mate", b.provoked > 0 && a.provoked > 0, `${b.provoked}`);
  check("the rousing does not reach the tamed member", !(tamed.provoked > 0) && tamed.friend);
  tamed.provoked = 0;
  mobs.hurt(tamed, 1, 10, 0);
  check("a tamed wolf you hit leaves: wild again, no name, running, pack not roused by it", !tamed.friend && tamed.name === null && tamed.fleeTimer > 0 && /runs off/.test(log.says.at(-1)), log.says.at(-1));
  const before = Math.hypot(tamed.body.x - p.x, tamed.body.z - p.z);
  run(mobs, ctxFor(p), 4);
  const after = Math.hypot(tamed.body.x - p.x, tamed.body.z - p.z);
  check("the wolf you hit runs away from you", after > before + 3, `${before.toFixed(1)} -> ${after.toFixed(1)}`);
}

/* ---------- companion jobs ---------- */
{
  const {mobs, log} = arena(), p = player();
  const w = wolfAt(mobs, 1.5, 0.5);
  run(mobs, ctxFor(p), 0.1);
  withRandom(0.0, () => mobs.interact(w, "bone"));
  const game = {mobs, say: t => log.says.push(t), player: {mode: "creative"}, inventory: {}}; // the empty-hand click opens the pet menu; its Sit button is petAction
  check("an empty hand opens the pet menu, and Sit sits a friend wolf", mobs.interact(w, undefined) === true && log.menus === 1 && (petAction(game, w, "sit"), w.sit) && /sits/.test(log.says.at(-1)));
  p.x = 14.5; run(mobs, ctxFor(p), 3);
  check("a sitting wolf stays", Math.hypot(w.body.x - 0.5, w.body.z - 0.5) < 3);
  check("the menu's Follow makes it follow", (petAction(game, w, "sit"), !w.sit) && /follows/.test(log.says.at(-1)));
  run(mobs, ctxFor(p), 12);
  check("a following wolf catches up to a player 14 blocks off", Math.hypot(w.body.x - p.x, w.body.z - p.z) < 6, `${Math.hypot(w.body.x - p.x, w.body.z - p.z).toFixed(1)}`);
  p.x = 200.5; run(mobs, ctxFor(p), 3);
  check("a friend wolf far away teleports to you (it is not despawned)", mobs.list.includes(w) && Math.hypot(w.body.x - p.x, w.body.z - p.z) < 12, `${Math.hypot(w.body.x - p.x, w.body.z - p.z).toFixed(1)}`);
  w.health = 3;
  const eaten = log.eaten;
  mobs.interact(w, "grilled_chop");
  check("food heals a hurt friend wolf", w.health === KINDS.wolf.health && log.eaten === eaten + 1);
}
{
  const {mobs} = arena(), p = player();
  const w = wolfAt(mobs, 1.5, 0.5);
  run(mobs, ctxFor(p), 0.1);
  withRandom(0.0, () => mobs.interact(w, "bone"));
  const z = mobs.spawn("zombie", 4.5, 0, 0.5, {variant: {hue: "1"}});
  const hp = z.health;
  run(mobs, ctxFor(p, 0.75), 8, () => { z.provoked = 0; });
  check("a friend wolf fights a hostile creature near you, with its own bite", z.health < hp || !mobs.list.includes(z), `${z.health}/${hp}`);
  check("the wolf bites harder than the dog", COMPANION.wolf.bite > COMPANION.dog.bite);
}

/* ---------- the dog is unchanged ---------- */
{
  const {mobs, log} = arena(), p = player();
  const d = mobs.spawn("dog", 2.5, 0, 0.5, {variant: {look: "ginger"}});
  run(mobs, ctxFor(p), 0.1);
  withRandom(0.99, () => check("a dog is a friend at the first feeding even with bad luck", mobs.interact(d, "berries") === true && d.friend && /Dog befriended/.test(log.says.at(-1)), log.says.at(-1)));
  check("a dog you hit stays a friend", (mobs.hurt(d, 1, 5, 0), d.friend));
}

/* ---------- saving ---------- */
{
  const {mobs} = arena(), p = player();
  const w = wolfAt(mobs, 1.5, 0.5, "w"), d = mobs.spawn("dog", 2.5, 0, 0.5, {variant: {look: "ginger"}}), wild = wolfAt(mobs, 6.5, 0.5);
  run(mobs, ctxFor(p), 0.1);
  withRandom(0.0, () => { mobs.interact(w, "bone"); mobs.interact(d, "bone"); });
  w.sit = true;
  const json = JSON.parse(JSON.stringify(mobs.friendsJson()));
  check("only friends are saved, wolf and dog, with kind, name, look and sit", json.length === 2 && json.some(f => f.kind === "wolf" && f.name === w.name && f.color === "w" && f.sit === true) && json.some(f => f.kind === "dog" && f.color === "ginger"), JSON.stringify(json));
  const again = arena();
  again.mobs.restoreFriends(json, p);
  const back = again.mobs.list.find(m => m.kind === "wolf");
  check("a saved wolf comes back a friend with its name, look (white) and sitting", back?.friend && back.name === w.name && back.variant.hue === "w" && back.sit === true && !back.wild);
  run(again.mobs, ctxFor(p), 5);
  check("the restored wolf is still a friend after running", back.friend && again.log.hits.length === 0);
  void wild;
}

/* ---------- Field Guide ---------- */
{
  const wolf = creatureEntry("wolf"), dog = creatureEntry("dog");
  check("the wolf entry says how to tame it", wolf.facts.some(f => /Tame it: hold a bone or meat/.test(f)), wolf.facts.join(" | "));
  check("the dog entry says it can be tamed with food", dog.facts.some(f => /Tame it/.test(f)), dog.note);
  check("the wolf entry is not Peaceful: it warns, then lunges", /^Wary/.test(wolf.facts[0]) && !wolf.facts.includes("Peaceful"), wolf.facts.join(" | "));
  const WARNERS = ["wolf", "bear", "boar", "moose", "elephant", "lion", "hippo", "rhino", "cragling"]; // every kind whose AI is bestiary/kit.js guardian
  for (const k of WARNERS) check(`${k}: warns then charges, so its entry says Wary`, /^Wary/.test(creatureEntry(k).facts[0]), creatureEntry(k).facts[0]);
  check("a rabbit still reads Peaceful", creatureEntry("rabbit").facts[0] === "Peaceful");
}

console.log(failed ? `${failed} check(s) FAILED` : "all wolf checks passed");
process.exit(failed ? 1 : 0);
