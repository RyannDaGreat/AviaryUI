// People: the appearance model, the character designer and the outfit sets (src/game/people/).
//   1. every humanoid kind (people/index.js HUMANOID_KINDS) sampled 1000 times: feminine and masculine each 45 to 55 percent; also inside the soldiers;
//   2. a real creature spawn (mobs.js) keeps the split, builds ten meshes (eleven with a hat), and gives its look back when it is removed;
//   3. every outfit set has a written reason, and every outfit renders (no missing part, no broken box) for both presentations and its ages;
//   4. the record is saveable (JSON round trip), the same seed gives the same person, a trade keeps the person and changes the clothes;
//   5. variety and memory: a village of 200 shows many distinct looks, and the look cache stays under its byte budget.
// Run: node tests/people.mjs     Exit code 1 on a failure.
import * as THREE from "three";
import {LOOKS} from "../src/game/vignettes/models.js";
import {randomPerson, personLook, person} from "../src/game/bestiary/outlaws.js";
import {Mobs} from "../src/game/mobs.js";
import {ID} from "../src/game/blocks.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import {HUMANOID_KINDS, crewAppearance, makeAppearance, redress, appearanceOfJob, OUTFITS, gnomeAppearance, roleOfGnome} from "../src/game/people/index.js";
import {missingParts, clanOfBiome, CLANS} from "../src/game/people/appearance.js";
import {designParts, acquireLook, releaseLook, lookStats, IDLE_LOOK_BYTES} from "../src/game/people/designer.js";
import {galleryPair, ageOfOutfit} from "../src/game/people/gallery.js";
import {drawCalls, setHat, settleJoints} from "../src/game/people/joints.js";

/** Meshes of a person without a hat: legs, torso, arms and head, and the lower halves of both arms and both legs (people/designer.js). A hat is one more. */
const BODY_MESHES = 10, BODY_CALLS = 6; // meshes of the parts, and draw calls of a person at rest
import {isSoldier} from "../src/game/alive/soldiers.js";
import {BIOME} from "../src/game/biomes.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** The share limits of either presentation, in percent (owner msg: half women, half men). */
const SHARE_LOW = 45, SHARE_HIGH = 55, SAMPLES = 1000;
const share = (list, p) => 100 * list.filter(a => a.presentation === p).length / list.length;

/* ---------- 1. the split, for every kind of person ---------- */
for (const [kind, make] of Object.entries(HUMANOID_KINDS)) {
  const people = Array.from({length: SAMPLES}, (_, i) => make(i)), f = share(people, "feminine"), m = share(people, "masculine");
  check(`${kind}: ${SAMPLES} people, feminine and masculine both within ${SHARE_LOW}..${SHARE_HIGH} percent`, f >= SHARE_LOW && f <= SHARE_HIGH && m >= SHARE_LOW && m <= SHARE_HIGH, `${f.toFixed(1)} / ${m.toFixed(1)}`);
}
{ // the very soldiers the owner counted: the village soldiers picked by the real hash
  const keys = Array.from({length: 8000}, (_, i) => `gnome:${i * 3},64,${i * 5 % 997}`).filter(k => isSoldier({spawnKey: k})).slice(0, SAMPLES);
  const soldiers = keys.map(k => gnomeAppearance({spawnKey: k}, true)), f = share(soldiers, "feminine");
  check(`soldiers picked by alive/soldiers.js isSoldier: ${soldiers.length} of them, feminine ${f.toFixed(1)} percent`, soldiers.length === SAMPLES && f >= SHARE_LOW && f <= SHARE_HIGH);
  check("every soldier wears the soldier outfit", soldiers.every(a => a.outfit === "soldier"));
}

/* ---------- 2. a real creature ---------- */
{
  const flat = {minY: -64, seed: "penguin", terrain: {biomeAt: () => BIOME.FROST}, getBlock: (x, y) => (y < 0 ? ID.stone : 0), getLight: () => ({sky: 15, block: 0}), topY: () => -1, column: () => null, raycast: () => null};
  const mobs = new Mobs(new THREE.Scene(), flat, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, say: () => {}});
  const before = lookStats().inUse, made = [];
  for (let i = 0; i < 300; i++) made.push(mobs.spawn("gnome", i, 0, 0, {spawnKey: `gnome:${i},0,${i * 7}`, home: [i, 0]}));
  const f = share(made.map(m => m.appearance), "feminine");
  check("300 real village gnomes: both presentations in 40..60 percent", f >= 40 && f <= 60, f.toFixed(1));
  check("a gnome keeps its record (saveable) and its look key is in the variant", made.every(m => m.appearance && m.variant.look === m.appearance.key && m.variant.appearance === m.appearance));
  check("a gnome in a frost biome is a snow gnome", made.every(m => m.appearance.clan === "snow"));
  const meshes = m => drawCalls(m.model.group); // draw calls: a straight limb and a head with its hat are one mesh each (people/joints.js)
  const glow = m => m.appearance.look.tool === "torch" || m.appearance.look.tool === "fire_staff" || m.appearance.look.tool === "lantern";
  check("a gnome at rest is six draw calls, as before the elbows (seven more only with a flame)", made.every(m => meshes(m) >= BODY_CALLS && (meshes(m) === BODY_CALLS || glow(m))), `max ${Math.max(...made.map(meshes))}`);
  const bent = made.find(m => m.model.parts.foreL && !glow(m)); bent.model.parts.foreL.rotation.x = 1; settleJoints(bent.model.parts);
  check("a bent elbow costs one more draw call, a straight one goes back", meshes(bent) === BODY_CALLS + 1 && (bent.model.parts.foreL.rotation.x = 0, settleJoints(bent.model.parts), meshes(bent) === BODY_CALLS));
  const hatted = made.find(m => m.model.parts.hat && !glow(m)); setHat(hatted.model.parts, false);
  check("a hidden hat shows the bare head (still six draw calls), shown again it is one mesh with the head", meshes(hatted) === BODY_CALLS && (setHat(hatted.model.parts, true), meshes(hatted) === BODY_CALLS));
  const soldier = made.find(m => m.soldier), child = made.find(m => m.appearance.age === "child");
  check("a soldier wears the soldier outfit and carries a spear or sword", soldier && soldier.appearance.outfit === "soldier" && ["spear", "sword"].includes(soldier.appearance.look.tool));
  check("a child has a smaller body", child && child.body.h < soldier.body.h);
  const smith = made.find(m => !m.soldier && m.appearance.outfit !== "blacksmith"), was = smith.appearance;
  mobs.restyle(smith, {job: "smith"});
  check("a gnome taking a trade keeps face and presentation and puts on the trade's outfit", smith.appearance.outfit === "blacksmith" && smith.appearance.presentation === was.presentation && smith.appearance.skin === was.skin && smith.appearance.face.nose === was.face.nose);
  check("a gnome with a job has no hand tool of its own (the job's gear is the tool)", smith.variant.tool === false);
  for (const m of [...made]) mobs.remove(m);
  check("every look is given back when the creatures are removed", lookStats().inUse === before, JSON.stringify(lookStats()));
}

/* ---------- 3. outfits ---------- */
check(`there are at least 40 outfit sets (${OUTFITS.length})`, OUTFITS.length >= 40);
check("outfit ids are unique", new Set(OUTFITS.map(o => o.id)).size === OUTFITS.length);
const WHY_LOW = 120;
check(`every outfit has a written why of at least ${WHY_LOW} characters, a name and role words`, OUTFITS.every(o => o.why.length >= WHY_LOW && o.name && o.roles.length), OUTFITS.filter(o => o.why.length < WHY_LOW).map(o => o.id).join(" "));
const NEEDED = ["legL", "legR", "body", "armL", "armR", "head"];
let rendered = 0;
for (const o of OUTFITS) {
  const bad = [];
  for (const presentation of ["feminine", "masculine"]) for (const age of o.ages ?? ["adult", "elder"]) for (let s = 0; s < 6; s++) {
    const a = makeAppearance({seed: `outfit|${o.id}|${s}`, outfit: o.id, presentation, age, clan: o.clans?.[s % o.clans.length] ?? CLANS[s % CLANS.length]});
    const missing = missingParts(a);
    if (missing.length) bad.push(`${presentation} ${age}: missing ${missing.join(",")}`);
    const parts = designParts(a), base = parts.filter(p => !p.deco && !p.glow).map(p => p.name);
    if (NEEDED.some(n => !base.includes(n))) bad.push("base parts");
    if (parts.some(p => !p.bare && p.size.some(v => !(v > 0)) || p.pivot.some(v => !Number.isFinite(v)))) bad.push("a box has no size");
    const baked = acquireLook(a, {tool: true});
    for (const p of baked) if (!p.glow || p.geometry) { const pos = p.geometry.getAttribute("position").array; if (pos.some(v => !Number.isFinite(v))) bad.push("NaN in geometry"); }
    if (baked.filter(p => !p.glow).length !== BODY_MESHES + (baked.some(p => p.name === "hat") ? 1 : 0)) bad.push("not ten meshes (eleven with a hat)");
    releaseLook(a, {tool: true});
    rendered++;
  }
  check(`outfit ${o.id} renders for both presentations and its ages`, bad.length === 0, bad.slice(0, 3).join("; "));
}
check(`${rendered} outfit renders in all`, rendered > 0);
check("every clan has a hat list and every biome maps to a clan", CLANS.every(c => makeAppearance({seed: c, clan: c, outfit: "townsfolk"}).look.hat !== undefined) && clanOfBiome(BIOME.PEAKS) === "rock" && clanOfBiome(undefined) === "hill");
check("the gallery pairs are one of each presentation per outfit", OUTFITS.every((o, i) => { const [f, m] = galleryPair(o, i); return f.presentation === "feminine" && m.presentation === "masculine" && f.age === ageOfOutfit(o); }));

/* ---------- 4. saving and trades ---------- */
{
  const a = makeAppearance({seed: "save me", role: "baker", ages: ["child", "adult", "elder"]}), back = JSON.parse(JSON.stringify(a));
  check("an appearance survives JSON (a saveable record)", JSON.stringify(back) === JSON.stringify(a) && missingParts(back).length === 0);
  check("the same seed is the same person", JSON.stringify(makeAppearance({seed: "save me", role: "baker", ages: ["child", "adult", "elder"]})) === JSON.stringify(a));
  const b = redress(a, "wizard");
  check("redress keeps the person's genes and presentation", b.presentation === a.presentation && b.skin === a.skin && b.build === a.build && b.face.nose === a.face.nose && b.outfit === "wizard");
  check("a job maps to an outfit", ["scribe", "gardener", "baker", "smith", "fisher", "shopkeeper"].every(j => appearanceOfJob(a, j).outfit.length > 0) && roleOfGnome({shop: "bakery"}, false) === "baker");
}

/* ---------- 5. variety and memory ---------- */
{
  const village = Array.from({length: 200}, (_, i) => gnomeAppearance({spawnKey: `gnome:${i},64,${i * 13}`, biome: BIOME.FLATS}, false));
  const counts = new Map(); for (const a of village) counts.set(a.key, (counts.get(a.key) ?? 0) + 1);
  const MIN_DISTINCT = 80, MAX_SAME = 5;
  check(`200 villagers show at least ${MIN_DISTINCT} distinct looks, none more than ${MAX_SAME} times`, counts.size >= MIN_DISTINCT && Math.max(...counts.values()) <= MAX_SAME, `${counts.size} distinct, most common ${Math.max(...counts.values())}`);
  const outfitCount = new Set(village.map(a => a.outfit)).size;
  check("a village wears many outfits (at least 10 of 200 villagers' outfits)", outfitCount >= 10, `${outfitCount}`);
  const everyone = Array.from({length: 3000}, (_, i) => makeAppearance({seed: `walk${i}`, ages: ["child", "adult", "elder"]}));
  for (const a of everyone) { acquireLook(a); releaseLook(a); }
  const st = lookStats();
  const ONE_LOOK = 200 * 1024; // a look is about 60 KB; the budget may be passed by the look that was being released
  check(`3000 looks met and given back leave at most ${IDLE_LOOK_BYTES >> 20} MB cached`, st.bytes <= IDLE_LOOK_BYTES + ONE_LOOK && st.inUse === 0, `${(st.bytes / 2 ** 20).toFixed(1)} MB, ${st.looks} looks`);
  let threw = false; try { releaseLook(everyone[0]); } catch { threw = true; }
  check("giving back a look that is not in use is an error, not silent", threw);
}

// 6. the people that do not go through the designer: story people (nine and nine) and outlaws (fair coin)
{
  const looks = Object.values(LOOKS), fem = looks.filter(l => l.presentation === "feminine").length;
  check("story people are half feminine, half masculine", looks.every(l => l.presentation) && fem === looks.length - fem, `${fem} of ${looks.length}`);
  const SAMPLES = 1000, outlaws = Array.from({length: SAMPLES}, () => personLook(randomPerson(4)).presentation === "feminine").filter(Boolean).length / SAMPLES;
  check("1000 outlaws are 45 to 55 percent feminine", outlaws >= 0.45 && outlaws <= 0.55, `${(outlaws * 100).toFixed(1)}%`);
  const parts = person({skin: "#fff", shirt: "#f00", pants: "#00f", boots: "#000", presentation: "feminine"});
  check("a feminine outlaw has long hair and lashes, a masculine one a short crop", parts.some(p => p.name === "lashes") && parts.find(p => p.name === "hairBack").size[1] > person({skin: "#fff", shirt: "#f00", pants: "#00f", boots: "#000"}).find(p => p.name === "hairBack").size[1]);
}

{ // the crew hook for crewvis295: seat by seat the same person, and a crew is not one face
  const crew = Array.from({length: 6}, (_, i) => crewAppearance("soldier", "tank3", i));
  check("a crew member is the same person every time, and the seats differ", crewAppearance("soldier", "tank3", 2).key === crew[2].key && new Set(crew.map(a => a.key)).size > 3, `${new Set(crew.map(a => a.key)).size} looks in 6 seats`);
}

console.log(failed ? `${failed} FAILED` : "people: ok");
process.exit(failed ? 1 : 0);
