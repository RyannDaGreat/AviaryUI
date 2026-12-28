// Pal work checks that need no browser (owner msg 253): the pure rules of buddies/work.js, then the real creature step (mobs.js) running a Buddy through
// haul, guard, farm and fetch in a stand-in world (flat stone, a map of cells, drops and crates as plain lists), the save round trip, and the
// edge cases (crate destroyed, land not loaded, a post too far to resume, a full crate).
// Usage: node apps/voxel/tests/palwork.mjs   (exit code 1 when a check fails)
import * as THREE from "three";
import {ID} from "../src/game/blocks.js";
import {ITEM, items} from "../src/game/items.js";
import {blocks} from "../src/game/blocks.js";
import {Mobs} from "../src/game/mobs.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {buddyStep} from "../src/game/buddies/ai.js";
import {JOBS, jobOf, workFor, normWork, resumable, outward, pickDrop, ripeTable, cropYield, leftOver, putInSlots, jobLine} from "../src/game/buddies/work.js";
import {tendWork, findChest, cellCentre} from "../src/game/buddies/workjobs.js";
import {orderJob, resumeWork, releaseWork, cardJob, aimChest, startAim, palClick} from "../src/game/buddies/workorders.js";
import {mountOf} from "../src/game/buddies/workgear.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- the pure rules (the examples of work.js) ---------- */
check("jobOf: follow, stay, a job", jobOf({stay: false}) === "follow" && jobOf({stay: true}) === "stay" && jobOf({stay: false, work: {job: "haul"}}) === "haul");
check("workFor: follow is no order, fetch has no post", workFor("follow") === null && workFor("fetch", {post: [1, 2, 3]}).post === null && same(workFor("haul", {post: [1, 2, 3], chest: [4, 2, 3]}).post, [1, 2, 3]));
check("normWork: keeps a good order", normWork({job: "guard", post: [1, 2, 3], face: 1}).face === 1);
check("normWork: guard without a post, unknown job", normWork({job: "guard", post: null}) === null && normWork({job: "digging", post: [1, 2, 3]}) === null && normWork(null) === null);
check("normWork: bad stacks and cells are dropped", normWork({job: "fetch", bag: [{id: 3, n: 2}, {id: 4}]}).bag.length === 1 && normWork({job: "haul", post: [1, 2, 3], chest: [NaN, 1, 1]}).chest === null);
check("resumable: near and far", resumable([10, 64, 10], {x: 12, z: 10}) && !resumable([100, 64, 0], {x: 0, z: 0}));
check("outward: faces away", outward({x: 0, z: 0}, {x: 0, z: -5}) === 0 && outward({x: 0, z: 0}, {x: 5, z: 0}).toFixed(3) === "-1.571");
const dropAt = (x, age = 2) => ({body: {x, z: 0}, age});
const around = {center: [0, 0], radius: 5, from: {x: 0, z: 0}, minAge: 1};
check("pickDrop: the nearest", pickDrop([dropAt(3), dropAt(1)], around).body.x === 1);
check("pickDrop: too far, too fresh, given up on", pickDrop([dropAt(9)], around) === null && pickDrop([dropAt(1, 0.2)], around) === null && pickDrop([dropAt(1)], {...around, skipped: [dropAt(1)]}) !== null);
{ const d = dropAt(1); check("pickDrop: a skipped drop is skipped by identity", pickDrop([d], {...around, skipped: [d]}) === null); }
check("pickDrop: not what the player is about to pick up", pickDrop([dropAt(1)], {...around, avoid: [1, 0], avoidRadius: 2}) === null);
{
  const t = ripeTable([null, {key: "crop_oat"}, {key: "crop_oat_sprout", ripens: "crop_oat_young"}, {key: "crop_cabbage"}], {crop_oat: 1, crop_oat_sprout: 2, crop_cabbage: 3});
  check("ripeTable: only a ripe crop with a sprout stage", t[1] === 2 && t[2] === 0 && t[3] === 0);
  const real = ripeTable(blocks, ID);
  check("ripeTable: wheat, carrots and potatoes are ripe crops; the young stage and cabbage are not", real[ID.crop_wheat] === ID.crop_wheat_sprout && real[ID.crop_carrot] === ID.crop_carrot_sprout && real[ID.crop_potato] === ID.crop_potato_sprout && !real[ID.crop_wheat_young] && !real[ID.crop_cabbage]);
}
check("cropYield: a main drop and a seed by chance", same(cropYield({drop: "wheat", dropMin: 1, dropMax: 2}, () => 0.99), [{key: "wheat", n: 2}]) && cropYield({drop: "wheat", bonusDrop: ["wheat_seeds", 0.9]}, () => 0.5).length === 2 && cropYield({drop: "wheat", bonusDrop: ["wheat_seeds", 0.9]}, () => 0.95).length === 1);
check("cropYield: real wheat gives wheat", cropYield(blocks[ID.crop_wheat], () => 0).some(y => y.key === "wheat" && ITEM[y.key] !== undefined));
check("leftOver and putInSlots", leftOver([null, {id: 1, n: 60}], {id: 1, n: 10}, 64) === 0 && leftOver([{id: 2, n: 1}], {id: 1, n: 3}, 64) === 3 && leftOver([{id: 1, n: 64}, null], {id: 1, n: 70}, 64) === 6);
{ const s = [{id: 1, n: 60}, null]; const left = putInSlots(s, {id: 1, n: 10}, 64); check("putInSlots merges first, then fills", left === 0 && s[0].n === 64 && s[1].n === 6); }
{ const s = [null]; putInSlots(s, {id: 7, n: 1, dur: 9}, 1); check("putInSlots keeps durability, and does not merge unlike stacks", s[0].dur === 9 && leftOver([{id: 7, n: 1, dur: 3}, {id: 7, n: 1, dur: 3}], {id: 7, n: 1, dur: 9}, 2) === 1); }
check("jobLine", jobLine("follow", "") === "" && jobLine("haul", "carrying Wheat to the crate") === "Haul: carrying Wheat to the crate" && jobLine("guard", "") === "Guard: at its post");
check("mountOf: a dog's gear sits on its back, a gnome's against its back", mountOf(0.5, 0.7, false).back[1].toFixed(2) === "0.49" && mountOf(0.6, 1.8, true).back[2] > 0.3 && mountOf(1, 1, false).s === 0.32 && mountOf(0.8, 0.95, false, 1.03).back[1].toFixed(2) === "0.97");
check("every job has a label, an icon and a blurb", Object.values(JOBS).every(j => j.label && j.icon.startsWith("mdi:") && j.blurb.endsWith(".")));

/* ---------- a stand-in world and game ---------- */
const DT = 1 / 30, SKY = {day: 1};
/** Command. A world of flat stone with cells set on top (a Map "x,y,z" -> id); `loaded` false makes every cell read -1 (land not loaded). */
function makeWorld() {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, w = {
    loaded: true, cells, minY: -64, seed: "penguin", terrain: {},
    getBlock: (x, y, z) => (!w.loaded ? -1 : cells.get(key(x, y, z)) ?? (y < 0 ? ID.stone : 0)),
    setBlock: (x, y, z, id) => { const old = w.getBlock(x, y, z); cells.set(key(x, y, z), id); return old; },
    getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null,
  };
  return w;
}

/**
 * Command. A scene: a Buddy `kind` with a record, in the real creature step, with fake drops, crates, sounds and a player. `step(seconds)` runs it.
 * @param {{kind?: string, work?: object, at?: number[], player?: number[]}} o
 */
function scene({kind = "dog", work = null, at = [0.5, 0, 0.5], player = [-3, 0, 0]} = {}) {
  const world = makeWorld(), said = [], sounds = [], bursts = [];
  const body = {x: player[0], y: player[1], z: player[2], w: 0.6, h: 1.8, yaw: 0, dead: false};
  const hooks = {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, say: () => {}, hurtPlayer: () => {}};
  const mobs = new Mobs(new THREE.Scene(), world, hooks);
  const drops = {list: [], spawn(stack, p) { this.list.push({stack: {...stack}, body: {x: p[0], y: p[1], z: p[2]}, age: 0}); }, remove(d) { this.list.splice(this.list.indexOf(d), 1); }};
  const containers = new Map();
  const g = {
    world, mobs, drops, containers, player: {body, yaw: 0, sneaking: false}, say: t => said.push(t), sound: n => sounds.push(n), emit: (type, d) => said.push(`${type}`), hand: {swingNow() {}},
    particles: {burst: (...a) => bursts.push(a)}, sim: {set: (x, y, z, id) => world.setBlock(x, y, z, id)},
    crateSlots: (x, y, z) => { const k = `${x},${y},${z}`; if (!containers.has(k)) containers.set(k, Array(27).fill(null)); return containers.get(k); },
  };
  const rt = {g, active: null, palAim: null, strike: (stand, amount) => { blows.push(stand.mob); stand.mob.health -= amount; return true; }};
  const blows = [];
  hooks.stand = m => (m.buddy && m.buddyTarget ? {x: m.buddyTarget.body.x, y: m.buddyTarget.body.y, z: m.buddyTarget.body.z, w: m.buddyTarget.body.w, h: m.buddyTarget.body.h, yaw: 0, dead: false, mob: m.buddyTarget, by: m} : null);
  hooks.buddyStep = (m, dt) => buddyStep(rt, m, dt);
  hooks.hurtPlayer = amount => { const s = mobs.ctx.player; if (s.mob) rt.strike(s, amount); };
  const pal = mobs.spawn(kind, at[0], at[1], at[2]);
  const rec = {kind, name: "Mochi", level: 1, stay: false, work};
  pal.buddy = rec; pal.friend = true; pal.name = "Mochi";
  rt.active = {id: 1, mob: pal, pop: 1};
  const s = {world, mobs, g, rt, pal, rec, said, sounds, blows, drops, containers, body, time: 0};
  s.step = seconds => { for (let i = 0; i < seconds / DT; i++) { s.time += DT; mobs.update(DT, {player: body, timeOfDay: 0.3, day: SKY.day, lamp: 0, heldKey: null, spawning: false}); tendWork(rt, rt.active, DT); } };
  return s;
}
const put = (world, [x, y, z], id) => world.cells.set(`${x},${y},${z}`, id);
const crateCount = (s, cell, key) => (s.containers.get(cell.join(",")) ?? []).reduce((n, st) => n + (st && st.id === ITEM[key] ? st.n : 0), 0);
const near = (b, [x, z], r) => Math.hypot(b.x - x, b.z - z) < r;

/* ---------- haul ---------- */
{
  const s = scene({work: workFor("haul", {post: [0, 0, 0], chest: [5, 0, 0]})});
  put(s.world, [5, 0, 0], ID.crate);
  s.drops.list.push({stack: {id: ITEM.stick, n: 3}, body: {x: -4, y: 0.2, z: 3}, age: 5}, {stack: {id: ITEM.torch, n: 2}, body: {x: 2, y: 0.2, z: -6}, age: 5}, {stack: {id: ITEM.stick, n: 1}, body: {x: 30, y: 0.2, z: 0}, age: 5});
  s.step(1.5);
  check("haul: it shows a satchel and its card says what it does", s.pal.palGear?.job === "haul" && cardJob(s.rt, s.rec).startsWith("Haul: "), cardJob(s.rt, s.rec));
  let sawCarry = false;
  for (let i = 0; i < 50; i++) { s.step(1); if (s.rec.work.bag.length && s.pal.palGear.carry.visible) sawCarry = true; }
  check("haul: a carried box showed while it carried", sawCarry);
  check("haul: both near stacks are in the crate", crateCount(s, [5, 0, 0], "stick") === 3 && crateCount(s, [5, 0, 0], "torch") === 2, JSON.stringify([...s.containers]).slice(0, 120));
  check("haul: the far stack (30 blocks from the post) stays where it was", s.drops.list.length === 1 && s.drops.list[0].body.x === 30);
  check("haul: it is back at its post and waiting", near(s.pal.body, cellCentre([0, 0, 0]), 1.6) && s.pal.pal.phase === "idle" && s.pal.pal.line === "waiting for items", `${s.pal.pal.phase} ${s.pal.pal.line}`);
  check("haul: the card shows no carried box when the bag is empty", s.pal.palGear.carry.visible === false);
}

{ // gear on a four-legged body with a tall wool coat sits above the wool, not inside it
  const s = scene({kind: "sheep", work: workFor("farm", {post: [0, 0, 0]})});
  s.step(0.5);
  const basket = s.pal.palGear.root.children[0], wool = s.pal.model.parts.body.children[0].geometry.boundingBox.max.y + s.pal.model.parts.body.position.y;
  check("sheep: the basket sits on top of the body, not buried in the wool", basket.position.y > wool, `${basket.position.y.toFixed(2)} vs top ${wool.toFixed(2)}`);
}

/* ---------- haul: a full crate, a destroyed crate, a second crate ---------- */
{
  const s = scene({work: workFor("haul", {post: [0, 0, 0], chest: [4, 0, 0]})});
  put(s.world, [4, 0, 0], ID.crate);
  s.containers.set("4,0,0", Array.from({length: 27}, () => ({id: ITEM.stick, n: items[ITEM.stick].stack})));
  s.drops.list.push({stack: {id: ITEM.stick, n: 5}, body: {x: -2, y: 0.2, z: 2}, age: 5});
  s.step(20);
  check("haul: a full crate keeps what it carries and says so", s.rec.work.bag.length === 1 && s.pal.pal.phase === "full" && s.pal.pal.line === "the crate is full", `${s.pal.pal.phase} ${s.rec.work.bag.length}`);
  s.containers.get("4,0,0")[3] = null;
  s.step(4);
  check("haul: when the crate has room again it puts the load in", s.rec.work.bag.length === 0 && crateCount(s, [4, 0, 0], "stick") === 26 * items[ITEM.stick].stack + 5);
}
{
  const s = scene({work: workFor("haul", {post: [0, 0, 0], chest: [4, 0, 0]})});
  put(s.world, [4, 0, 0], ID.crate); put(s.world, [-4, 0, 0], ID.crate);
  s.drops.list.push({stack: {id: ITEM.stick, n: 2}, body: {x: 1, y: 0.2, z: 3}, age: 5});
  while (s.pal.pal?.phase !== "bring") s.step(0.1); // it has the load and walks to the crate
  put(s.world, [4, 0, 0], 0); // the crate is broken while it carries
  s.step(25);
  check("haul: a destroyed crate sends it to the nearest other crate", same(s.rec.work.chest, [-4, 0, 0]) && crateCount(s, [-4, 0, 0], "stick") === 2, JSON.stringify(s.rec.work.chest));
}
{
  const s = scene({work: workFor("haul", {post: [0, 0, 0], chest: [4, 0, 0]})});
  put(s.world, [4, 0, 0], ID.crate);
  s.drops.list.push({stack: {id: ITEM.stick, n: 2}, body: {x: 1, y: 0.2, z: 3}, age: 5});
  while (s.pal.pal?.phase !== "bring") s.step(0.1); // it has the load and walks to the crate
  put(s.world, [4, 0, 0], 0);
  s.step(25);
  check("haul: with no crate left it piles the load at its post and says so", s.rec.work.chest === null && s.rec.work.bag.length === 0 && s.said.some(t => t.includes("lost its crate")), JSON.stringify(s.said));
  s.drops.list.length = 0;
  s.step(3);
  check("haul: with no crate it takes nothing more", s.rec.work.bag.length === 0 && s.pal.pal.line === "needs a crate near its post", s.pal.pal.line);
}

/* ---------- guard ---------- */
{
  const s = scene({kind: "dog", work: workFor("guard", {post: [0, 0, 0], face: 1}), at: [0.5, 0, 0.5]});
  s.step(2);
  check("guard: on watch with a banner, its card says so", s.pal.palGear?.job === "guard" && s.pal.pal.line === "on watch", s.pal.pal.line);
  const heading0 = s.pal.yaw; s.step(2);
  check("guard: it turns to scan", Math.abs(Math.atan2(Math.sin(s.pal.yaw - heading0), Math.cos(s.pal.yaw - heading0))) > 0.05);
  const zombie = s.mobs.spawn("zombie", 6.5, 0, 0.5);
  zombie.health = 1000;
  s.step(3);
  check("guard: a zombie within 10 blocks of the post becomes its target and is hit", s.pal.buddyTarget === zombie && s.blows.length > 0, `target ${s.pal.buddyTarget?.kind}, ${s.blows.length} blows`);
  check("guard: its card says it is fighting", s.pal.pal.line === "fighting a Zombie", s.pal.pal.line);
  s.pal.body.x = 9; s.pal.body.z = 3; // a chase that took it away from its post
  s.mobs.remove(zombie);
  s.step(15);
  check("guard: after the fight it returns to the post", near(s.pal.body, cellCentre([0, 0, 0]), 1.6) && s.pal.pal.phase === "watch", `${s.pal.body.x.toFixed(1)}, ${s.pal.body.z.toFixed(1)} ${s.pal.pal.phase}`);
  const far = s.mobs.spawn("zombie", 14.5, 0, 0.5);
  s.step(3);
  check("guard: a zombie beyond 10 blocks is left alone", s.pal.buddyTarget !== far);
  const friend = s.mobs.spawn("pig", 3.5, 0, 0.5);
  s.step(2);
  check("guard: peaceful creatures are not attacked", s.pal.buddyTarget === null || s.pal.buddyTarget === far ? s.pal.buddyTarget !== friend : false);
}

/* ---------- farm ---------- */
{
  const s = scene({work: workFor("farm", {post: [0, 0, 0], chest: [6, 0, 0]})});
  put(s.world, [6, 0, 0], ID.crate);
  const plot = [[2, 0, 1], [3, 0, 1], [2, 0, -2], [-2, 0, 2]];
  for (const [x, y, z] of plot) { put(s.world, [x, y - 1, z], ID.tilled); put(s.world, [x, y, z], ID.crop_wheat); }
  put(s.world, [-3, -1, -3], ID.tilled); put(s.world, [-3, 0, -3], ID.crop_wheat_young);
  put(s.world, [1, -1, 6], ID.tilled); put(s.world, [1, 0, 6], ID.crop_wheat); // 6 blocks from the post: in range (8)
  put(s.world, [12, -1, 0], ID.tilled); put(s.world, [12, 0, 0], ID.crop_wheat); // 12 blocks away: out of range
  s.step(1.5);
  check("farm: a basket and a hoe", s.pal.palGear?.job === "farm" && !!s.pal.palGear.hoe);
  let dug = false;
  for (let i = 0; i < 60; i++) { s.step(1); if (s.pal.pal.phase === "dig") dug = true; }
  check("farm: it dug (the stooping phase ran)", dug);
  const sprouts = [...plot, [1, 0, 6]].filter(([x, y, z]) => s.world.getBlock(x, y, z) === ID.crop_wheat_sprout).length;
  check("farm: every ripe crop in range is replanted as a sprout", sprouts === plot.length + 1, `${sprouts} of ${plot.length + 1}`);
  check("farm: the soil stays", plot.every(([x, y, z]) => s.world.getBlock(x, y - 1, z) === ID.tilled));
  check("farm: the young crop and the far crop are left", s.world.getBlock(-3, 0, -3) === ID.crop_wheat_young && s.world.getBlock(12, 0, 0) === ID.crop_wheat);
  check("farm: the harvest is in the crate", crateCount(s, [6, 0, 0], "wheat") >= plot.length + 1, `wheat ${crateCount(s, [6, 0, 0], "wheat")}`);
}
{
  const s = scene({work: workFor("farm", {post: [0, 0, 0]})});
  put(s.world, [2, -1, 1], ID.tilled); put(s.world, [2, 0, 1], ID.crop_carrot);
  s.step(25);
  check("farm: with no crate the harvest lies at its post", s.world.getBlock(2, 0, 1) === ID.crop_carrot_sprout && s.drops.list.some(d => d.stack.id === ITEM.carrot && near(d.body, [0.5, 0.5], 0.3)), JSON.stringify(s.drops.list.map(d => [d.stack, d.body.x, d.body.z])));
}

/* ---------- fetch ---------- */
{
  const s = scene({work: workFor("fetch"), at: [8, 0, 0], player: [10, 0, 0]});
  s.drops.list.push({stack: {id: ITEM.stick, n: 4}, body: {x: 18, y: 0.2, z: 5}, age: 5});
  s.step(1);
  check("fetch: it carries nothing and has no tool", s.pal.palGear?.job === "fetch" && s.pal.palGear.carry.visible === false);
  let carried = false;
  for (let i = 0; i < 20; i++) { s.step(1); if (s.rec.work.bag.length && s.pal.palGear.carry.visible) carried = true; }
  const back = s.drops.list.find(d => d.stack.id === ITEM.stick);
  check("fetch: it picks the item up and shows it", carried);
  check("fetch: the item lies near the player now", !!back && Math.hypot(back.body.x - 10, back.body.z) < 4, back ? `${back.body.x.toFixed(1)}, ${back.body.z.toFixed(1)}` : "gone");
  check("fetch: it is back to following (near the player)", Math.hypot(s.pal.body.x - 10, s.pal.body.z) < 8);
}

/* ---------- the orders and the menu's rules ---------- */
{
  const s = scene();
  const refused = orderJob(s.rt, "haul");
  check("order: haul with no crate near is refused with a reason", !refused.ok && refused.text.includes("No crate within 12") && !s.rec.work, refused.text);
  put(s.world, [5, 0, 0], ID.crate);
  check("findChest: finds the nearest plain crate", same(findChest(s.world, [0, 0, 0]), [5, 0, 0]) && findChest(s.world, [0, 0, 0], 3) === null);
  put(s.world, [2, 0, 0], ID.vault_chest);
  check("findChest: a vault chest (a loot table) is not a crate", same(findChest(s.world, [0, 0, 0]), [5, 0, 0]));
  const ok = orderJob(s.rt, "haul");
  check("order: haul saves the post where the Buddy stands, the crate, and says where it carries", ok.ok && same(s.rec.work.post, [0, 0, 0]) && same(s.rec.work.chest, [5, 0, 0]) && ok.text.includes("crate at 5 0 0"), ok.text);
  check("order: it faces away from the player", Math.abs(s.rec.work.face - outward(s.g.player.body, s.pal.body)) < 1e-9);
  orderJob(s.rt, "guard");
  check("order: guard replaces it and has no crate", s.rec.work.job === "guard" && s.rec.work.chest === null);
  orderJob(s.rt, "stay");
  check("order: stay is the old flag and no order", s.rec.stay === true && s.rec.work === null);
  orderJob(s.rt, "farm");
  check("order: farm with a crate near names it", s.rec.work.job === "farm" && same(s.rec.work.chest, [5, 0, 0]) && s.rec.stay === false);
  s.rec.work.bag = [{id: ITEM.stick, n: 2}];
  orderJob(s.rt, "follow");
  check("order: follow drops the bag and ends the job", s.rec.work === null && s.drops.list.length === 1 && jobOf(s.rec) === "follow");
  // aiming a crate
  orderJob(s.rt, "haul"); put(s.world, [-5, 0, 2], ID.crate);
  check("aim: a job without a crate does not aim", !startAim({...s.rt, active: {id: 1, mob: {buddy: {work: {job: "guard"}}}}}).ok);
  check("aim: starts for haul", startAim(s.rt).ok && s.rt.palAim.id === 1 && cardJob(s.rt, s.rec).includes("Right click a crate"));
  check("aim: a click on a non-crate or with an item in hand is not used", !aimChest(s.rt, {target: {x: 1, y: 0, z: 1, id: ID.stone}}, null) && s.rt.palAim !== null && !aimChest(s.rt, {target: {x: -5, y: 0, z: 2, id: ID.crate}}, {key: "stick"}) && s.rt.palAim !== null);
  check("aim: a click on a crate with an empty hand sets it", aimChest(s.rt, {target: {x: -5, y: 0, z: 2, id: ID.crate}}, null) && same(s.rec.work.chest, [-5, 0, 2]) && s.rt.palAim === null);
  // the click on the Buddy
  palClick(s.rt, s.pal, false);
  check("click: an empty hand opens the menu", s.said.at(-1) === "pal-work");
  palClick(s.rt, s.pal, true);
  check("click: Sneak ends the job and follows", s.rec.work === null && s.rec.stay === false && s.said.at(-1).includes("stops working"));
  palClick(s.rt, s.pal, true);
  check("click: Sneak again toggles wait", s.rec.stay === true);
}

/* ---------- save, resume, recall ---------- */
{
  const s = scene({work: workFor("haul", {post: [10, 64, -3], chest: [12, 64, -3], face: 0.5, bag: [{id: ITEM.stick, n: 2, dur: 7}]})});
  const saved = JSON.parse(JSON.stringify(s.rec)); // the pack is saved as JSON
  check("save: the order survives a JSON round trip", same(normWork(saved.work), s.rec.work) && saved.work.bag[0].dur === 7);
  const near = scene({work: saved.work, at: [11.5, 64, -3.5]});
  resumeWork(near.rt, near.pal);
  check("resume: it keeps its job when the post is near where it comes out", near.rec.work?.job === "haul");
  const far = scene({work: saved.work, at: [500.5, 64, 500.5]});
  resumeWork(far.rt, far.pal);
  check("resume: it follows when the post is too far, and says so", far.rec.work === null && far.said.some(t => t.includes("too far from its post")));
  const damaged = scene({work: {job: "guard", post: "nowhere"}});
  resumeWork(damaged.rt, damaged.pal);
  check("resume: a damaged order is dropped", damaged.rec.work === null);
  releaseWork(s.rt, s.pal);
  check("recall: what it carries falls at its feet, the order stays", s.drops.list.length === 1 && s.drops.list[0].stack.dur === 7 && s.rec.work.bag.length === 0 && s.rec.work.job === "haul" && s.pal.palGear === null && s.pal.pal === null);
}

/* ---------- land not loaded: it waits as it is ---------- */
{
  const s = scene({work: workFor("guard", {post: [20, 0, 20]})});
  s.world.loaded = false;
  const before = [s.pal.body.x, s.pal.body.y, s.pal.body.z];
  s.step(3);
  check("unloaded land: it does not move, fall or scan", same(before, [s.pal.body.x, s.pal.body.y, s.pal.body.z]));
  s.world.loaded = true;
  s.step(10);
  check("loaded again: it walks to its post", Math.hypot(s.pal.body.x - 20.5, s.pal.body.z - 20.5) < Math.hypot(before[0] - 20.5, before[2] - 20.5) - 2);
}

/* ---------- a post inside a wall: it hops there instead of walking for ever ---------- */
{
  const s = scene({work: workFor("guard", {post: [10, 0, 0]})});
  for (let y = 0; y < 3; y++) for (let z = -6; z <= 6; z++) put(s.world, [5, y, z], ID.stone); // a wall five blocks long on each side
  s.step(20);
  check("unreachable post: a stuck walk ends in a hop to the post", near(s.pal.body, [10.5, 0.5], 2), `${s.pal.body.x.toFixed(1)}, ${s.pal.body.z.toFixed(1)}`);
}

/* ---------- cost (node palwork.mjs perf): ms per creature step + Buddy tend, a following Buddy against each job, in the stand-in world ---------- */
if (process.argv.includes("perf")) {
  const STEPS = 600, RUNS = 3, CHEST_AT = 6, FIELD = 5;
  const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const jobs = {
    follow: s => s,
    stay: s => { s.rec.stay = true; return s; },
    haul: s => { put(s.world, [CHEST_AT, 0, 0], ID.crate); return s; },
    guard: s => s,
    farm: s => { put(s.world, [CHEST_AT, 0, 0], ID.crate); for (let x = 1; x <= FIELD; x++) for (let z = 1; z <= FIELD; z++) { put(s.world, [x, -1, z], ID.tilled); put(s.world, [x, 0, z], ID.crop_wheat); } return s; },
    fetch: s => s,
  };
  const rows = {};
  for (const [job, setup] of Object.entries(jobs)) {
    const work = job === "follow" || job === "stay" ? null : workFor(job, {post: [0, 0, 0], chest: job === "haul" || job === "farm" ? [CHEST_AT, 0, 0] : null});
    const runs = [];
    for (let r = 0; r < RUNS; r++) {
      const s = setup(scene({work, player: job === "follow" || job === "stay" ? [-5, 0, 0] : [-3, 0, 0]}));
      s.step(1);
      let ms = 0;
      for (let i = 0; i < STEPS; i++) {
        if (i % 30 === 0 && (job === "haul" || job === "fetch")) s.drops.list.push({stack: {id: ITEM.stick, n: 1}, body: {x: job === "haul" ? 4 : -9, y: 0.2, z: 3}, age: 5});
        const t0 = performance.now(); s.step(DT); ms += performance.now() - t0;
      }
      runs.push(ms / STEPS);
    }
    rows[job] = median(runs);
  }
  console.log("ms per step (median of 3 runs of 600 steps):", Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, +v.toFixed(4)])));
  check("cost: every job's step is within 10% (or 0.05 ms) of a following Buddy's", Object.entries(rows).every(([k, v]) => v <= rows.follow * 1.1 + 0.05), JSON.stringify(rows));
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
