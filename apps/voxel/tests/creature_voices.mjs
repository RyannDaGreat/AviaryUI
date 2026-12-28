// Cries of creatures: every kind has a hurt and a death sound that exist, the two differ, and a blow on each kind asks for its hurt sound (and a kill for
// its death sound) with a pitch and volume. Also the doctests of bestiary/voices.js, the family table, and the size, variation and small-hit rules.
// Run: node tests/creature_voices.mjs     Exit code 1 when a check fails.
import {readFileSync} from "node:fs";
import {deepStrictEqual} from "node:assert";
import {fileURLToPath} from "node:url";
import {dirname, join} from "node:path";
import * as THREE from "three";
import {Mobs, KINDS} from "../src/game/mobs.js";
import {SFX, loadSfxLibrary} from "../src/game/audio.js";
import {installMobShading} from "../src/game/shaders/mob.js";
import * as voices from "../src/game/bestiary/voices.js";

const {FAMILIES, familyOf, sizePitch, hurtVolume, creatureVoice, bulkOf} = voices;
await loadSfxLibrary(); // fills SFX with the sound table
installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const kinds = Object.entries(KINDS);

/* ---------- doctests of voices.js ---------- */
{
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/game/bestiary/voices.js"), "utf8");
  const examples = [...text.matchAll(/@example\s+(.+?)\s+\/\/\s+(.+)$/gm)].map(m => ({expression: m[1], expected: m[2].replace(/\s+\(.*$/, "")}));
  const names = Object.keys(voices), values = Object.values(voices);
  let wrong = 0;
  for (const {expression, expected} of examples) {
    let got, want;
    try { got = new Function(...names, `return (${expression});`)(...values); want = new Function(`return (${expected});`)(); deepStrictEqual(got, want); } catch (e) { wrong++; console.log("   doctest:", expression, "->", got, "expected", expected, e.name === "SyntaxError" ? e.message : ""); }
  }
  check("every @example of voices.js gives what it says", examples.length >= 15 && wrong === 0, `${examples.length} examples, ${wrong} wrong`);
}

/* ---------- the audit: every kind, every sound ---------- */
check("there are many kinds to check", kinds.length >= 300, `${kinds.length} kinds`);
const silent = kinds.filter(([, d]) => !d.snd.hurt || !d.snd.die).map(([k]) => k);
check("every creature kind has a hurt and a die sound", silent.length === 0, silent.join(","));
const unknown = kinds.flatMap(([k, d]) => ["idle", "hurt", "die"].filter(r => d.snd[r] && !SFX[d.snd[r]]).map(r => `${k}.${r}=${d.snd[r]}`));
check("no kind names a sound that does not exist", unknown.length === 0, unknown.join(","));
const same = kinds.filter(([, d]) => d.snd.hurt === d.snd.die).map(([k]) => k);
check("a death does not sound like a hit", same.length === 0, same.join(","));
const placeholder = kinds.filter(([, d]) => ["bst_hurt_small", "bst_hurt_big", "foe_hurt"].includes(d.snd.hurt) || ["bst_die_small", "bst_die_big", "foe_die"].includes(d.snd.die)).map(([k]) => k);
check("no kind is left on the shared placeholder cries", placeholder.length === 0, placeholder.join(","));
check("every family has a hurt and a die voice in the sound table", FAMILIES.every(f => SFX[`cv_${f}_hurt`] && SFX[`cv_${f}_die`]), FAMILIES.join(","));
{
  const count = Object.fromEntries(FAMILIES.map(f => [f, kinds.filter(([k, d]) => d.snd.hurt === `cv_${f}_hurt` || d.snd.die === `cv_${f}_die`).length]));
  check("every family is used by at least one kind", FAMILIES.every(f => count[f] > 0), JSON.stringify(count));
}

/* ---------- the pure rules ---------- */
check("a mouse cries higher than a dog, and a dog higher than an elephant", sizePitch("cv_squeal_hurt", KINDS.mouse.size) > sizePitch("cv_squeal_hurt", KINDS.dog.size) && sizePitch("cv_squeal_hurt", KINDS.dog.size) > sizePitch("cv_squeal_hurt", KINDS.elephant.size));
check("the pitch has no ceiling or floor: a firefly and a giant differ more than 3 times", sizePitch("cv_buzz_hurt", KINDS.firefly.size) / sizePitch("cv_rumble_die", KINDS.giant_reader.size) > 3, `${sizePitch("cv_buzz_hurt", KINDS.firefly.size).toFixed(2)} / ${sizePitch("cv_rumble_die", KINDS.giant_reader.size).toFixed(2)}`);
check("a hand-made voice keeps its own pitch", sizePitch("foe_clank", KINDS.elephant.size) === 1 && sizePitch("mob_dog_whine", KINDS.dog.size) === 1);
check("a person's voice follows the size too: a gnome higher than a heavy soldier", sizePitch("mob_gnome_hurt", KINDS.gnome.size) > sizePitch("bst_person_hurt", KINDS.fr_heavy.size));
check("a scratch is quieter than a hard hit, a hard hit is full", hurtVolume(1, 100) < hurtVolume(10, 100) && hurtVolume(10, 100) < hurtVolume(25, 100) && hurtVolume(25, 100) === 1 && hurtVolume(1000, 10) === 1);
{
  let seed = 1; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pitches = Array.from({length: 40}, () => creatureVoice("cv_bark_hurt", KINDS.dog, {amount: 5, rand}).pitch);
  check("every hit of one creature has its own pitch", new Set(pitches.map(p => p.toFixed(4))).size > 30 && Math.max(...pitches) / Math.min(...pitches) > 1.05, `${Math.min(...pitches).toFixed(3)}..${Math.max(...pitches).toFixed(3)}`);
  check("a death is always at full volume", creatureVoice("cv_bark_die", KINDS.dog, {rand}).volume === 1);
}
check("the family rules agree with the body: pig squeals, wolf barks, snake hisses, bear roars, bird chirps, bee buzzes, elephant rumbles, slug splats, golem clanks, rabbit squeals",
  [["pig", "squeal"], ["wolf", "bark"], ["column_adder", "hiss"], ["bear", "roar"], ["finch", "chirp"], ["bee", "buzz"], ["elephant", "rumble"], ["gloam_slug", "splat"], ["salt_golem", "clank"], ["rabbit", "squeal"]].every(([k, f]) => familyOf(k, KINDS[k]) === f),
  [["pig"], ["wolf"], ["column_adder"], ["bear"], ["finch"], ["bee"], ["elephant"], ["gloam_slug"], ["salt_golem"], ["rabbit"]].map(([k]) => `${k}:${familyOf(k, KINDS[k])}`).join(" "));
check("the sizes are real numbers", kinds.every(([, d]) => Number.isFinite(bulkOf(d.size)) && bulkOf(d.size) > 0));

/* ---------- a blow on each kind asks for its hurt sound; a kill, for its death sound ---------- */
const log = [];
const world = {getBlock: () => 0, getSkyLight: () => 15, getBlockLight: () => 0};
const mobs = new Mobs(new THREE.Scene(), world, {
  sound: (name, x, y, z, o) => log.push({name, o}), drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => {}, died: () => {},
});
mobs.ctx = {player: {x: 0, y: 5, z: 0, dead: true}}; // a death hook (the spore balloon's pop) reads the player; the game sets this at the first mobs.update
{
  const noHurt = [], noDie = [], noOpts = [], broke = [];
  for (const [k, d] of kinds) {
    let m;
    try { m = mobs.spawn(k, 0.5, 5, 0.5, {}); } catch (e) { broke.push(`${k}: ${e.message}`); continue; }
    m.friend = false; m.buddy = false; m.health = d.health * 1000; m.stunned = 0;
    log.length = 0;
    mobs.hurt(m, 1, 5, 5);
    const hurts = log.filter(s => s.name === d.snd.hurt); // (a shield may also ring with the same sound, without a cry's options)
    if (!hurts.length) noHurt.push(k); else if (!hurts.some(h => h.o?.pitch > 0 && h.o?.volume > 0)) noOpts.push(k);
    log.length = 0;
    mobs.kill(m); // (a dummy, a trainer and a spook take no damage: the death itself is what is checked)
    if (!log.some(s => s.name === d.snd.die)) noDie.push(k);
    if (!m.removed) mobs.remove(m);
  }
  check("every kind could be spawned for the test", broke.length === 0, broke.join(" | "));
  check("hitting each kind requests its hurt sound", noHurt.length === 0, noHurt.join(","));
  check("every hurt cry has a pitch and a volume", noOpts.length === 0, noOpts.join(","));
  check("killing each kind requests its death sound", noDie.length === 0, noDie.join(","));
}
{
  const pig = mobs.spawn("pig", 0.5, 5, 0.5, {}); pig.health = 1000; log.length = 0;
  mobs.hurt(pig, 0.5, 5, 5); mobs.hurt(pig, 8, 5, 5);
  const [soft, hard] = log;
  check("the pig squeals when hit (the owner's complaint), quieter for the small hit", soft.name === "cv_squeal_hurt" && hard.name === "cv_squeal_hurt" && soft.o.volume < hard.o.volume, `${soft.o.volume.toFixed(2)} vs ${hard.o.volume.toFixed(2)}`);
}

console.log(failed ? `${failed} check(s) FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
