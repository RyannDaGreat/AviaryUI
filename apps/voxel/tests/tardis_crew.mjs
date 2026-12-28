// The Tardis crew (src/game/tardis/): the Doctor, the Schoolteacher and K9. Dialogue tables, looks, kinds and spawn eggs, the talk, following and "Stay here", spawnCrew and dismissCrew, K9: the repair
// rule, joining, the nose gun, going down and the robot messages, and the synthesized sounds being registered.
// Run: node tests/tardis_crew.mjs     Exit code 1 when a check fails. No browser.
import fs from "node:fs";
import {arena, pet, BoxWorld, PLAYER, check, done, run} from "./pets_arena.mjs";
import {KINDS} from "../src/game/mobs.js";
import {DIALOGUES} from "../src/game/stories/talk.js";
import {SPELLS} from "../src/game/stories/spells.js";
import {enter, view, choose} from "../src/game/stories/dialogue.js";
import {DOCTOR_TALK, TEACHER_TALK, CREW_SPELLS, AMBIENT, K9_LINES, crewTree} from "../src/game/tardis/crewtalk.js";
import {doctorAppearance, teacherAppearance} from "../src/game/tardis/crewlook.js";
import {k9Parts, nearestFoe} from "../src/game/tardis/k9.js";
import {spawnCrew, dismissCrew, followPlayer, inviteCrew} from "../src/game/tardis/crew.js";
import {missingParts} from "../src/game/people/appearance.js";
import {designParts} from "../src/game/people/designer.js";
import {treatPet, curePet} from "../src/game/pets/down.js";
import {petAction} from "../src/game/pets/actions.js";
import {isRepairKit, COMPANION} from "../src/game/animals.js";
import {ENTRY_BY_ID} from "../src/game/summon/entries.js";
import "../src/game/summon/register.js"; // the spawn eggs are items (summon/register.js)
import {items} from "../src/game/items.js";
import {registerCrewSfx} from "../src/game/tardis/crewsfx.js";

const BANNED = fs.readFileSync(new URL("../../../agents/ai_words.txt", import.meta.url), "utf8").split("\n").filter(l => l.trim() && !l.startsWith("#") && !l.includes(".*"));
const banned = new RegExp(`\\b(${BANNED.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\w*").join("|")})`, "i");
const MAX_LINE_WORDS = 22; // a child reads one line in a breath

/* ---------- the lines ---------- */
const treeLines = tree => Object.values(tree.nodes).flatMap(n => n.say);
for (const [who, trees] of [["doctor", DOCTOR_TALK], ["teacher", TEACHER_TALK]]) {
  const home = trees[`crew_${who}`], follow = trees[`crew_${who}_follow`], lines = [...new Set(treeLines(home))];
  check(`${who}: 6 to 24 lines`, lines.length >= 6 && lines.length <= 24, `${lines.length} lines`);
  check(`${who}: lines are short`, lines.every(l => l.split(/\s+/).length <= MAX_LINE_WORDS), lines.filter(l => l.split(/\s+/).length > MAX_LINE_WORDS).join(" | "));
  check(`${who}: no banned word`, lines.every(l => !banned.test(l)));
  check(`${who}: the word is Tardis, never a capital-letter acronym`, lines.some(l => /\bTardis\b/.test(l)) && lines.every(l => !/TARDIS/.test(l)));
  check(`${who}: three or four topics, goodbye, and the invite`, home.nodes.menu.choices.length >= 5 && home.nodes.menu.choices.some(c => c.text === "Goodbye") && home.nodes.menu.choices.some(c => c.spell === `crew_come_${who}`));
  check(`${who}: the following tree offers Stay here instead`, follow.nodes.menu.choices.some(c => c.spell === `crew_stay_${who}`) && !follow.nodes.menu.choices.some(c => c.spell === `crew_come_${who}`));
  for (const [key, tree] of Object.entries(trees)) {
    check(`${key}: registered in DIALOGUES`, DIALOGUES[key] === tree);
    const bad = [];
    for (const [id, node] of Object.entries(tree.nodes)) for (const c of node.choices) { if (c.next && !tree.nodes[c.next]) bad.push(`${id}->${c.next}`); if (c.spell && !SPELLS[c.spell]) bad.push(`spell ${c.spell}`); }
    check(`${key}: every next node and spell exists`, bad.length === 0, bad.join(" "));
    const reach = new Set(), todo = [enter(tree, new Set()), enter(tree, new Set([`${who}_met`]))];
    while (todo.length) { const id = todo.pop(); if (reach.has(id)) continue; reach.add(id); for (const c of tree.nodes[id].choices) if (c.next) todo.push(c.next); }
    check(`${key}: every node can be reached`, reach.size === Object.keys(tree.nodes).length, `${reach.size} of ${Object.keys(tree.nodes).length}`);
    check(`${key}: first meeting then menu`, enter(tree, new Set()) === "first" && enter(tree, new Set([`${who}_met`])) === "menu");
    check(`${key}: first hello sets the met flag`, choose(tree, "first", 0).set[0] === `${who}_met`);
    check(`${key}: the view of the menu lists the choices`, view(tree, "menu", new Set()).choices.length === tree.nodes.menu.choices.length);
  }
  check(`${who}: ambient remarks exist and are short`, AMBIENT[who].length >= 4 && AMBIENT[who].every(l => l.split(/\s+/).length <= MAX_LINE_WORDS && !banned.test(l)));
}
check("the Doctor calls the player young person", treeLines(DOCTOR_TALK.crew_doctor).some(l => /young person/.test(l)));
check("the Doctor gets a name wrong now and then", treeLines(DOCTOR_TALK.crew_doctor).some(l => /Pam\? Pip\?/.test(l)));
check("K9 lines: every event has a line, short, no banned word", Object.values(K9_LINES).every(ls => ls.length && ls.every(l => l.split(/\s+/).length <= 14 && !banned.test(l))));
check("K9 never says the words of the old catchphrase", Object.values(K9_LINES).flat().every(l => !/affirmative|master|mistress/i.test(l)));
check("crewTree builds the menu from topics", crewTree({name: "A", first: ["x"], menu: "m", topics: [{id: "t", ask: "Why?", say: ["s"], more: ["m"]}], bye: ["b"], who: "doctor", following: false}).nodes.t_more.say[0] === "m");

/* ---------- the looks ---------- */
const doc = doctorAppearance(), teach = teacherAppearance();
check("the Doctor: a man, old, tall template, white hair swept back, no beard, frock coat, cravat, check trousers, stick, ring",
  doc.presentation === "masculine" && doc.age === "elder" && doc.template === "human" && doc.hair.style === "swept_back" && doc.hair.colour === "#f2f0ea" && doc.beard.style === "none" &&
  doc.look.top === "frock_coat" && doc.look.scarf === "cravat" && doc.look.bottom === "checked" && doc.look.tool === "walking_stick" && doc.quirks.join() === "signet_ring");
check("the Schoolteacher: a young woman, cardigan, tweed skirt, bouffant, handbag, notebook, pearls",
  teach.presentation === "feminine" && teach.age === "adult" && teach.template === "human" && teach.hair.style === "bouffant" && teach.look.top === "cardigan" && teach.look.bottom === "tweed_skirt" && teach.look.bag === "handbag" && teach.look.tool === "notebook" && teach.quirks.join() === "pearls");
check("the looks use only parts that exist", missingParts(doc).length === 0 && missingParts(teach).length === 0, [...missingParts(doc), ...missingParts(teach)].join());
check("the looks are the same every time", doctorAppearance().key === doc.key && teacherAppearance().key === teach.key && doc.key !== teach.key);
for (const a of [doc, teach]) {
  const parts = designParts(a, {}), base = parts.filter(p => !p.deco).map(p => p.name);
  check(`${a.outfit}: base parts and many worn boxes`, ["legL", "legR", "body", "armL", "armR", "head"].every(n => base.includes(n)) && parts.filter(p => p.deco).length > 40, `${parts.length} parts`);
  check(`${a.outfit}: no box has a NaN`, parts.every(p => p.size.every(Number.isFinite) && p.pivot.every(Number.isFinite)));
}

/* ---------- kinds and spawn eggs ---------- */
for (const [kind, name] of [["doctor", "Doctor"], ["schoolteacher", "Schoolteacher"], ["k9", "K9"]]) {
  check(`${kind}: a creature kind named ${name}`, KINDS[kind]?.name === name && !KINDS[kind].hostile);
  const e = ENTRY_BY_ID.get(kind);
  check(`${kind}: a spawn egg called ${name} Spawn Egg`, !!e && e.name === name && items.some(i => i?.key === `egg_${kind}`), e ? e.key : "no entry");
  check(`${kind}: a Field Guide line of at most 12 words`, KINDS[kind].note.split(/\s+/).length <= 12 && !banned.test(KINDS[kind].note));
}
check("the eggs come after the old ones (ids never move)", ["doctor", "schoolteacher", "k9"].every(k => items.findIndex(i => i?.key === `egg_${k}`) > items.findIndex(i => i?.key === "egg_crater_warden")));
check("K9 is a robot companion repaired by iron or copper", COMPANION.k9.robot && isRepairKit("iron_ingot") && isRepairKit("copper_ingot") && !isRepairKit("bandage") && !isRepairKit("bone"));
const k9p = k9Parts(), names = k9p.map(p => p.name), byName = Object.fromEntries(k9p.map(p => [p.name, p]));
check("K9 model: parents come before children, ears, eyeband, slit, nose gun, tail aerial and wheels",
  k9p.every((p, i) => p.parent === "root" || k9p.findIndex(q => q.name === p.parent) < i) && ["earL", "earR", "lensBand", "glowScan", "barrel", "glowMuzzle", "tail", "wheelFL", "wheelBR"].every(n => names.includes(n)));
check("K9 model: the visor and the muzzle glow, the muzzle starts hidden", byName.glowScan.glow && byName.glowMuzzle.glow && byName.glowMuzzle.hidden && byName.lensBand.hex.startsWith("#6"));
check("K9 sounds are registered", (() => { const got = []; registerCrewSfx(n => got.push(n), {tone() {}, noise() {}, vox() {}, modal() {}}); return ["k9_beep", "k9_happy", "k9_hurt", "k9_down", "k9_fire", "k9_servo"].every(n => got.includes(n)); })());
check("K9 uses only sounds that are registered", Object.values(KINDS.k9.snd).every(n => n.startsWith("k9_")) && ["voice", "glad", "soothed"].every(k => COMPANION.k9[k].startsWith("k9_")));

/* ---------- a world with the crew ---------- */
const game = () => {
  const a = arena(new BoxWorld()), talks = [];
  a.mobs.ctx = {player: PLAYER, timeOfDay: 0.5, day: 1};
  a.mobs.hooks.talk = e => talks.push(e);
  a.mobs.hooks.rayShot = () => null;
  return {...a, talks, g: {mobs: a.mobs, player: {body: PLAYER}}};
};
{
  const {mobs, said, sounds, talks, g} = game();
  const crew = spawnCrew(g, {x: 0.5, y: 0, z: 0.5});
  check("spawnCrew makes the Doctor, the Schoolteacher and K9 and returns their handles", crew.doctor.kind === "doctor" && crew.companion.kind === "schoolteacher" && crew.k9.kind === "k9" && mobs.list.length === 3);
  check("they stand near the point, apart from each other", [crew.doctor, crew.companion, crew.k9].every(m => Math.hypot(m.body.x - 0.5, m.body.z - 0.5) < 3) && crew.doctor.body.x !== crew.companion.body.x);
  check("none of them follows at first", !crew.doctor.friend && !crew.companion.friend && !crew.k9.friend);
  check("the people are as tall as people", crew.doctor.body.h > 1.6 && crew.companion.body.h > 1.6 && crew.k9.body.h < 1);

  // talk
  check("a right click on the Doctor opens his talk", mobs.interact(crew.doctor, undefined) && talks.at(-1).who === "crew_doctor");
  check("a right click on the Schoolteacher opens hers", mobs.interact(crew.companion, undefined) && talks.at(-1).who === "crew_teacher");

  // standing about: they stay near home, face the player
  run(mobs, 20);
  check("at home they potter near the spot", [crew.doctor, crew.companion].every(m => Math.hypot(m.body.x - m.home[0], m.body.z - m.home[1]) < 6));
  check("a person near the player turns to face the player", (() => { PLAYER.x = 4; const m = crew.doctor; m.body.x = 2.5; m.body.z = 0.5; run(mobs, 2); return m.state === "greet" && Math.abs(Math.atan2(Math.sin(m.yaw - Math.atan2(-(PLAYER.x - m.body.x), -(PLAYER.z - m.body.z))), Math.cos(m.yaw - Math.atan2(-(PLAYER.x - m.body.x), -(PLAYER.z - m.body.z))))) < 0.3; })());
  check("they make a remark now and then while you stand near", said.some(s => s.startsWith("Doctor: ") || s.startsWith("Schoolteacher: ")), said.slice(-2).join(" | "));

  // come with me, stay here
  const answer = CREW_SPELLS.crew_come_doctor(g);
  check("Come with me: the Doctor follows and says so", crew.doctor.friend && crew.doctor.name === "Doctor" && /Come with you/.test(answer) && SPELLS.crew_come_doctor === CREW_SPELLS.crew_come_doctor);
  check("a following person opens the Stay here talk", mobs.interact(crew.doctor, undefined) && talks.at(-1).who === "crew_doctor_follow");
  PLAYER.x = 30; run(mobs, 8);
  check("the following Doctor walks after the player", Math.hypot(crew.doctor.body.x - PLAYER.x, crew.doctor.body.z - PLAYER.z) < 28 && crew.doctor.body.x > 3, `${crew.doctor.body.x.toFixed(1)}`);
  check("a following person saves with the friends and comes back as the same kind", mobs.friendsJson().some(f => f.kind === "doctor" && f.name === "Doctor"));
  CREW_SPELLS.crew_stay_doctor(g);
  check("Stay here: he stops following and stays where he is", !crew.doctor.friend && crew.doctor.home[0] === crew.doctor.body.x);
  followPlayer(crew.companion);
  check("followPlayer makes a crew member a friend", crew.companion.friend && crew.companion.name === "Schoolteacher");
  let threw = false; const stranger = mobs.spawn("fluffback", 0, 0, 0); try { followPlayer(stranger); } catch { threw = true; } mobs.remove(stranger);
  check("followPlayer refuses anyone who is not crew", threw);
  PLAYER.x = 4;
  const again = spawnCrew(g, {x: 0.5, y: 0, z: 0.5});
  check("spawnCrew again keeps a following friend with the player and makes no duplicates", again.doctor === crew.doctor && again.companion === crew.companion && again.companion.friend && mobs.list.filter(m => m.kind === "doctor").length === 1);

  // K9
  const k = crew.k9;
  check("a K9 that is not yours stands about and does not follow", (() => { PLAYER.x = 40; run(mobs, 3); return Math.hypot(k.body.x - 0.5, k.body.z - 0.5) < 5; })());
  PLAYER.x = 4;
  check("a right click on K9 makes him join: a friend named K9", mobs.interact(k, undefined) === true && k.friend && k.name === "K9" && said.at(-1).startsWith("K9: "));
  check("then a right click opens the pet menu", mobs.interact(k, undefined) && said.at(-1) === "menu:K9");
  PLAYER.x = 20; run(mobs, 6);
  check("K9 follows the player", Math.hypot(k.body.x - PLAYER.x, k.body.z - PLAYER.z) < 12, `${k.body.x.toFixed(1)}`);
  check("K9 saves as a friend", mobs.friendsJson().some(f => f.kind === "k9" && f.name === "K9"));
  PLAYER.x = 4; k.body.x = 4.5; k.body.z = 0.5;

  // K9 shoots a hostile creature near the player
  const foe = mobs.spawn("zombie", 7, 0, 0.5);
  foe.state = "idle"; foe.health = 40; const before = foe.health;
  check("K9 sees a hostile creature near the player", nearestFoe(mobs, k, PLAYER) === foe);
  run(mobs, 3);
  check("K9 shoots it with the nose gun: damage, sparks and the sound", foe.health < before || foe.removed, `${before} -> ${foe.removed ? "dead" : foe.health}`);
  check("K9 made the sound of the gun", sounds.includes("k9_fire"));
  mobs.remove(foe);
  check("K9 does not shoot friends or gentle creatures", (() => { const sheep = mobs.spawn("fluffback", 7, 0, 0.5); const r = nearestFoe(mobs, k, PLAYER) === null; mobs.remove(sheep); return r; })());

  // down and repair
  k.health = 0; mobs.kill(k);
  check("K9 goes down instead of dying, and says it needs repair", k.injured && mobs.downPets.has(k) && said.some(s => s.includes("K9 has no power and needs repair")));
  check("a bandage does not help a robot", !treatPet(mobs, k, "bandage") && k.injured);
  check("an iron ingot repairs him: up again, working again", treatPet(mobs, k, "iron_ingot") && !k.injured && said.at(-1) === "K9 is working again", said.at(-1));
  k.health = 5;
  check("a copper ingot repairs a hurt K9 too", treatPet(mobs, k, "copper_ingot") && k.health > 5);
  k.health = k.def.health;
  check("a whole K9 takes nothing", !treatPet(mobs, k, "iron_ingot"));
  k.health = 3; mobs.kill(k);
  check("a vet visit cures K9 as well", (() => { curePet(mobs, k); return !k.injured && k.health === k.def.health; })());
  // the pet menu's Repair button
  k.health = 4;
  const inv = {slots: [{id: items.findIndex(i => i?.key === "iron_ingot")}], remove(key) { this.slots[0] = null; }};
  const said2 = []; petAction({mobs, inventory: inv, player: {mode: "survival"}, say: t => said2.push(t)}, k, "feed");
  check("the pet menu's Repair button uses an ingot from the pack", said2.at(-1) === "K9 is repaired" && k.health > 4 && inv.slots[0] === null, said2.join(" | "));
  petAction({mobs, inventory: {slots: []}, player: {mode: "survival"}, say: t => said2.push(t)}, k, "feed");
  check("and says what is missing when there is none", said2.at(-1) === "No iron or copper ingot to repair K9", said2.at(-1));

  // dismiss
  const gone = dismissCrew(g);
  check("dismissCrew removes crew that are not following you, never a friend or your pet", gone === 1 && mobs.list.length === 2 && mobs.list.every(m => m.friend), `${gone} removed, ${mobs.list.map(m => m.kind).join()}`);
  k.friend = false; crew.companion.friend = false;
  check("dismissCrew takes everyone once none follow", dismissCrew(g) === 2 && mobs.list.length === 0);
  let noOne = false; try { inviteCrew(g, "doctor", true); } catch { noOne = true; }
  check("inviting someone who is not there fails loudly", noOne);
}

/* ---------- Hardcore pets ---------- */
{
  const {mobs, g} = game(); mobs.hooks.hardcorePets = () => true;
  const k = pet(mobs, "k9", 1.5, 0, 0.5, "K9");
  k.health = 0; mobs.kill(k);
  check("with Hardcore pets on, K9 really dies (the pet rules apply to him)", !mobs.list.includes(k));
}

done();
