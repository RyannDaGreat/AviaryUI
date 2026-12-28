// The plague: the zombie mix, the five more zombies, the rotted animals, infection (rare, decaying), the turn, and the cure. Runs on a small block world, no browser.
// Usage: node apps/voxel/tests/plague.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {PLAGUE, TURNS, ZOMBIE_MIX, infectChance, reproduction, zombieKind, canCatch, sickSeconds} from "../src/game/plague/rules.js";
import {SERUM_ITEM} from "../src/game/plague/infection.js";
import {infect, plagueUse, plagueFrame, CURE_ITEM, puppetCurable, cureOwned} from "../src/game/plague/infection.js";
import {protection, HAZMAT_SHARES, SAMPLE_KINDS, sampleKey} from "../src/game/plague/gear.js";
import {PLAYER} from "../src/game/plague/rules.js";
import {MOB, mobBits} from "../src/game/net/online.js";
import {allows} from "../src/game/universe/profiles.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** A test world: stone below y = 0, air above, full sky light. */
class FlatWorld {
  constructor() { Object.assign(this, {minY: -64, seed: "penguin"}); }
  getBlock(x, y) { return y < 0 ? ID.stone : 0; }
  getLight() { return {sky: 15, block: 0}; }
  raycast() { return null; }
}

/** Command. A creature manager on the flat world; hooks record hits, shots, drops, words, and how many items were used up. */
function arena() {
  const log = {hits: [], shots: [], drops: [], said: [], used: 0, bursts: 0, sick: 0};
  const mobs = new Mobs(new THREE.Scene(), new FlatWorld(), {
    sound: () => {}, drop: (key, n) => log.drops.push([key, n]), particles: {add: () => {}, burst: () => { log.bursts++; }}, shoot: s => log.shots.push(s),
    hurtPlayer: (amount, fx, fz, knock, tag) => log.hits.push({amount, tag}), say: t => log.said.push(t), consumeHeld: () => { log.used++; }, plagueGuard: () => log.guard ?? 0, sicken: () => { log.sick++; },
  });
  return {mobs, log};
}
const MIDNIGHT = {timeOfDay: 0.75, day: 0, lamp: 0, heldKey: null, spawning: false};
const NOON = {timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: false};
const player = (x, z) => ({x, y: 0, z, w: 0.6, h: 1.8, yaw: 0, dead: false});
const FAR = player(30, 0);
function run(mobs, base, who, seconds, each = () => {}, dt = 0.05) { for (let t = 0; t < seconds; t += dt) { mobs.update(dt, {...base, player: who}); each(t); } }

/* ---------- rules ---------- */
check("a wild zombie infects at 0.4 percent a second, a plague zombie at 35 percent of that", infectChance(0) === 0.004 && Math.abs(infectChance(1) - 0.0014) < 1e-9);
check("the chain is cut at the third generation", infectChance(PLAGUE.maxGeneration) === 0 && infectChance(PLAGUE.maxGeneration + 5) === 0);
check("a quiet pass (3 gnomes, 10 s each) infects 0.12 on average", Math.abs(reproduction(0, 3, 10) - 0.12) < 1e-9);
check("each generation of a crowded village is weaker than the one before", [0, 1, 2].every(g => reproduction(g + 1, 10, 30) < reproduction(g, 10, 30)));
check("the sickness lasts 75 to 150 s", sickSeconds(0) === 75 && sickSeconds(1) === 150);
check("every creature the plague turns has a rotted kind or the zombie", Object.values(TURNS).every(k => KINDS[k]));
{
  const total = ZOMBIE_MIX.reduce((s, [, w]) => s + w, 0), count = {};
  for (let i = 0; i < 100000; i++) { const k = zombieKind((i + 0.5) / 100000); count[k] = (count[k] ?? 0) + 1; }
  check("the plain zombie stays the commonest, 70 percent of zombies", Math.abs(count.zombie / 100000 - 0.7) < 0.01 && ZOMBIE_MIX.every(([k]) => k === "zombie" || count[k] / 100000 < 0.11), JSON.stringify(count));
  check("every kind of the mix exists", ZOMBIE_MIX.every(([k]) => KINDS[k]) && total === 100);
}
check("shopkeepers, friends and cured creatures cannot catch it", !canCatch({kind: "gnome", shop: "potion"}, 0) && !canCatch({kind: "pig", friend: true}, 0) && !canCatch({kind: "pig", immuneUntil: 9}, 1));

/* ---------- kinds ---------- */
const NEW_KINDS = [...ZOMBIE_MIX.map(([k]) => k).filter(k => k !== "zombie"), "rot_pig", "rot_cow", "rot_sheep", "rot_wolf"];
for (const k of NEW_KINDS) {
  const d = KINDS[k];
  check(`${k}: hostile undead carrier with a Field Guide line of at most ${MAX_DESC_WORDS} words`, d.hostile && d.carrier && d.note && d.note.split(/\s+/).length <= MAX_DESC_WORDS, d.name);
  check(`${k}: drops items that exist`, d.drops.every(([key]) => ITEM[key] !== undefined));
  check(`${k}: home world only`, allows("home", `creature:${k}`) && !allows("moon", `creature:${k}`));
}
check("the Antidote exists and is craftable", ITEM[CURE_ITEM] !== undefined && items[ITEM[CURE_ITEM]].name === "Plague Cure");

/* ---------- every kind lives, thinks and animates for a while ---------- */
for (const k of NEW_KINDS.filter(k => k !== "spitter")) { // (the spitter keeps its distance: tested below)
  const {mobs} = arena();
  const m = mobs.spawn(k, 0.5, 0, 0.5);
  run(mobs, MIDNIGHT, player(0.5, -7), 6);
  check(`${k}: walks toward the player at night`, mobs.list.includes(m) && Math.hypot(m.body.x - 0.5, m.body.z + 7) < 7, `now at ${m.body.x.toFixed(1)}, ${m.body.z.toFixed(1)}`);
}
{ // the sun burns each of them
  for (const k of NEW_KINDS.filter(k => k !== "armored")) {
    const {mobs} = arena();
    const m = mobs.spawn(k, 0.5, 0, 0.5, k.startsWith("rot_") ? {} : {variant: {hue: "1"}}); // a zombie look without a pail: a pail keeps the sun off
    for (let t = 0; t < 90 && mobs.list.includes(m); t += 1) run(mobs, NOON, FAR, 1); // a loaded machine skips steps (mobs.js MOB_BUDGET_MS): wait for the death, up to 90 s
    check(`${k}: burns in noon sun`, !mobs.list.includes(m));
  }
  const {mobs} = arena();
  const m = mobs.spawn("armored", 0.5, 0, 0.5);
  run(mobs, NOON, FAR, 6);
  check("armored: plates and helm keep the sun off", mobs.list.includes(m) && m.health === KINDS.armored.health);
}
{ // runner is faster than a zombie; brute is slower and hits harder
  check("runner is at least twice as fast as a zombie, brute slower", KINDS.runner.speed >= 2 * KINDS.zombie.speed && KINDS.brute.speed < KINDS.zombie.speed);
  const {mobs, log} = arena();
  const brute = mobs.spawn("brute", 0.5, 0, 0.5);
  run(mobs, MIDNIGHT, player(0.5, -1.5), 8);
  check("brute strikes hard", log.hits.some(h => h.tag === "brute" && h.amount >= 5) && mobs.list.includes(brute));
}
{ // spitter: keeps its distance and shoots acid
  const {mobs, log} = arena();
  const s = mobs.spawn("spitter", 0.5, 0, 0.5);
  let closest = 99;
  run(mobs, MIDNIGHT, player(0.5, -4), 14, () => { closest = Math.min(closest, Math.hypot(s.body.x - 0.5, s.body.z + 4)); });
  check("spitter spits acid and does not close in", log.shots.length >= 2 && log.shots.every(x => x.kind === "acid") && closest > 2.5, `${log.shots.length} shots, closest ${closest.toFixed(1)}`);
}
{ // bloater: bursts when it reaches the player and hurts nearby
  const {mobs, log} = arena();
  const b = mobs.spawn("bloater", 0.5, 0, 0.5);
  run(mobs, MIDNIGHT, player(0.5, -1.5), 8);
  check("bloater bursts at the player and the cloud hurts", !mobs.list.includes(b) && log.hits.some(h => h.tag === "bloater"));
}
{ // armored: plates soak most of the blows, then break
  const {mobs} = arena();
  const a = mobs.spawn("armored", 0.5, 0, 0.5);
  run(mobs, MIDNIGHT, FAR, 0.1);
  mobs.hurt(a, 4, 5, 5);
  check("armored: the plates are not the farm name plate (m.plate is a three.js object there)", a.plate === undefined);
  check("armored: plates take most of a blow", a.health > KINDS.armored.health - 4 + 1.5 && a.armorHp < 10, `health ${a.health}, plates ${a.armorHp}`);
  for (let i = 0; i < 6; i++) mobs.hurt(a, 4, 5, 5);
  check("armored: once the plates break the blows land whole or it dies", !mobs.list.includes(a) || a.armorHp <= 0);
}

/* ---------- infection is rare ---------- */
{
  const {mobs} = arena();
  const z = mobs.spawn("zombie", 0.5, 0, 0.5);
  const crowd = Array.from({length: 600}, () => mobs.spawn("pig", 0.5, 0, 0.5));
  for (let i = 0; i < 20; i++) plagueFrame(mobs, 1, {player: FAR});
  const sick = crowd.filter(p => p.plague).length, expected = 600 * (1 - (1 - 0.004) ** 20);
  check("20 s of contact infects about 7.7 percent of a crowd", Math.abs(sick - expected) < 4 * Math.sqrt(expected), `${sick} sick, expected ${expected.toFixed(1)}`);
  check("a victim of a wild zombie is generation 1", crowd.filter(p => p.plague).every(p => p.plague.gen === 1));
}
{
  const {mobs} = arena();
  const z = mobs.spawn("zombie", 0.5, 0, 0.5);
  z.gen = PLAGUE.maxGeneration;
  const fresh = Array.from({length: 300}, () => mobs.spawn("sheep", 0.5, 0, 0.5));
  for (let i = 0; i < 100; i++) plagueFrame(mobs, 1, {player: FAR});
  check("a zombie of the last generation infects nobody", fresh.every(p => !p.plague));
}
{ // far from a carrier nobody catches it
  const {mobs} = arena();
  mobs.spawn("zombie", 0.5, 0, 0.5);
  const far = Array.from({length: 300}, () => mobs.spawn("cow", 5, 0, 5));
  for (let i = 0; i < 100; i++) plagueFrame(mobs, 1, {player: FAR});
  check("creatures out of contact are never infected", far.every(p => !p.plague));
}

/* ---------- the turn and the cure ---------- */
for (const kind of Object.keys(TURNS)) {
  const {mobs, log} = arena();
  const v = mobs.spawn(kind, 0.5, 0, 0.5), tunic = v.variant.tunic;
  if (kind === "gnome") v.gnomeName = "Pip";
  infect(mobs, v, 1);
  check(`${kind}: a sick one is in the sick set with a timer in range`, mobs.plagued.has(v) && v.plague.left >= PLAGUE.incubation[0] && v.plague.left <= PLAGUE.incubation[1]);
  v.plague.left = 0.05;
  plagueFrame(mobs, 0.1, {player: FAR});
  const z = mobs.list.find(m => m.kind === TURNS[kind]);
  check(`${kind}: it turns into a ${TURNS[kind]} in the same place, one generation on, remembering what it was`, !mobs.list.includes(v) && z && z.gen === 1 && z.was.kind === kind && Math.hypot(z.body.x - 0.5, z.body.z - 0.5) < 0.01);
  if (kind === "gnome") check("a turned gnome keeps its tunic and hat", z.variant.shirt === tunic && z.variant.cone === true && z.was.name === "Pip", `${z.variant.shirt} vs ${tunic}`);
  // the cure of the turned
  check(`${kind}: the antidote starts the cure of the turned one and is used up`, plagueUse(mobs, z, CURE_ITEM) && log.used === 1 && z.curing && z.held);
  check(`${kind}: other items do nothing`, !plagueUse(mobs, mobs.list.find(m => m !== z) ?? z, "stick"));
  for (let i = 0; i < 80; i++) plagueFrame(mobs, 0.05, {player: FAR});
  const well = mobs.list.find(m => m.kind === kind);
  check(`${kind}: the cure brings back the ${kind}, immune for a good while`, well && !mobs.list.includes(z) && well.immuneUntil > mobs.time + 800 && !well.plague, `${mobs.list.map(m => m.kind)}`);
  if (kind === "gnome") check("a cured gnome keeps its name and drops coins", well.gnomeName === "Pip" && log.drops.some(([k, n]) => k === "gnome_coin" && n >= 2), JSON.stringify(log.drops));
  check(`${kind}: a cured one cannot be infected at once`, !canCatch(well, mobs.time));
}
{ // the cure of one still sick
  const {mobs, log} = arena();
  const p = mobs.spawn("pig", 0.5, 0, 0.5);
  infect(mobs, p, 1);
  check("an antidote on a sick pig cures it", plagueUse(mobs, p, CURE_ITEM) && !p.plague && !mobs.plagued.has(p));
  for (let i = 0; i < 80; i++) plagueFrame(mobs, 0.05, {player: FAR});
  check("the cured pig is the same pig, freed and well", mobs.list.includes(p) && !p.held && !p.curing && p.immuneUntil > mobs.time && log.said.some(t => /well/.test(t)), log.said.join(" | "));
}
{ // a plain zombie cannot be cured
  const {mobs} = arena();
  const z = mobs.spawn("zombie", 0.5, 0, 0.5);
  check("a plain zombie has nothing to come back to", !plagueUse(mobs, z, CURE_ITEM));
}

/* ---------- online: the cure given to a puppet is carried out by the owner ---------- */
{
  const {mobs, log} = arena();
  const sick = mobs.spawn("sheep", 0.5, 0, 0.5), turned = mobs.spawn("gnome", 3, 0, 3), well = mobs.spawn("cow", 5, 0, 5);
  infect(mobs, sick, 1);
  turned.def = {...turned.def, carrier: true}; turned.was = {kind: "gnome"};
  check("the sick and the turned show in the flags sent to other players", (mobBits(sick) & MOB.sick) && (mobBits(turned) & MOB.turned) && !(mobBits(well) & (MOB.sick | MOB.turned)));
  const puppet = (m, plague, was) => ({puppet: true, plague, was, def: {carrier: true}});
  check("a click with the antidote on a sick or turned puppet asks the owner", puppetCurable(puppet(0, {puppet: true}, null), CURE_ITEM) && puppetCurable(puppet(0, null, {puppet: true}), CURE_ITEM));
  check("not with another item, not on a well puppet, not on a creature of mine", !puppetCurable(puppet(0, {puppet: true}, null), "stick") && !puppetCurable(puppet(0, null, null), CURE_ITEM) && !puppetCurable({...puppet(0, {}, null), puppet: false}, CURE_ITEM));
  cureOwned(mobs, sick);
  check("the owner starts the cure when asked, without using up an item of its own", sick.curing && log.used === 0);
  cureOwned(mobs, well);
  check("a request for a creature that is no longer sick does nothing", !well.curing);
}

{ // the serum
  const {mobs, log} = arena();
  const p = mobs.spawn("pig", 0.5, 0, 0.5), z = mobs.spawn("zombie", 3, 0, 3);
  check("the serum on a pig makes it immune for ten days and is used up", plagueUse(mobs, p, SERUM_ITEM) && log.used === 1 && p.immuneUntil >= mobs.time + PLAGUE.serumSeconds - 1 && !canCatch(p, mobs.time));
  check("a protected creature is not given a second dose", !plagueUse(mobs, p, SERUM_ITEM) && log.used === 1);
  check("the serum does nothing on a zombie", !plagueUse(mobs, z, SERUM_ITEM));
}

/* ---------- the player: contact, hazmat, the cure on oneself ---------- */
{
  const catches = (guard, seconds) => {
    const {mobs, log} = arena(); log.guard = guard;
    const z = mobs.spawn("zombie", 0.5, 0, 0.5); z.gen = 0;
    for (let i = 0; i < seconds; i++) mobs.update(1, {...MIDNIGHT, player: {...player(0.6, 0.6), y: 0}});
    return log.sick;
  };
  const trials = 400, bare = Array.from({length: trials}, () => catches(0, 20)).filter(n => n > 0).length, covered = Array.from({length: trials}, () => catches(0.9, 20)).filter(n => n > 0).length;
  const expected = 1 - Math.exp(-infectChance(0) * PLAYER.factor * 20);
  check("a player next to a wild zombie catches the plague at about the stated chance", Math.abs(bare / trials - expected) < 0.09, `${bare / trials} vs ${expected.toFixed(3)}`);
  check("a full hazmat set (90 percent) cuts that by about nine tenths", covered / trials < expected * 0.25, `${covered / trials}`);
  check("far from any carrier the player never catches it", catches(0, 20) >= 0 && (() => { const {mobs, log} = arena(); mobs.spawn("zombie", 0.5, 0, 0.5); for (let i = 0; i < 100; i++) mobs.update(1, {...MIDNIGHT, player: player(20, 20)}); return log.sick === 0; })());
  check("the four hazmat pieces share 90 percent and the sum is capped at 1", Math.abs(HAZMAT_SHARES.reduce((a, b) => a + b, 0) - 0.9) < 1e-9 && protection([{plague: 0.8}, {plague: 0.8}]) === 1 && protection([null]) === 0);
  check("the hazmat pieces, samples, serum and barricade exist", ["hazmat_mask", "hazmat_suit", "hazmat_legs", "hazmat_boots", "plague_serum", "pl_barricade", ...SAMPLE_KINDS.map(sampleKey)].every(k => ITEM[k] !== undefined));
  check("each of the six zombie kinds can leave its own sample", SAMPLE_KINDS.every(k => KINDS[k].drops.some(d => d[0] === sampleKey(k))));
}

console.log(failed ? `${failed} failed` : "plague: ok");
process.exit(failed ? 1 : 0);
