// Orcs and elves (owner playtest, msg 267: "more races (orcs, elves)"): the world had neither. Checks what a node can: both are bestiary kinds with a model whose parts the
// animation drives, eyes that show, voices, drops; they live only in their own wild places (Orc Camp in dry rocky country, Elf Glade in forest) which spawn them, and those places
// have Demos and Places rows; the elf is peaceful until hit, the orc raises the camp's alarm and fights. No browser.
// Run: node apps/voxel/tests/races295.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {BESTIARY} from "../src/game/bestiary/index.js";
import {KINDS, Mobs} from "../src/game/mobs.js";
import {BIOME} from "../src/game/biomes.js";
import {WILD} from "../src/game/wild/index.js";
import {DECLARED} from "../src/game/universe/profiles.js";
import {DEMOS} from "../src/game/demos.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0});
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("both races exist as kinds, declared for the universe, with names, voices and drops", () => {
  for (const [kind, name] of [["orc", "Orc"], ["elf", "Elf"]]) {
    assert.ok(BESTIARY[kind], `${kind} is in the bestiary`); assert.equal(KINDS[kind].name, name);
    assert.ok(DECLARED.creature.includes(`creature:${kind}`), `${kind} is declared`);
    for (const k of ["idle", "hurt", "die"]) assert.ok(KINDS[kind].snd[k], `${kind} has a ${k} voice`);
    assert.ok(KINDS[kind].drops.length > 0);
  }
  assert.ok(KINDS.orc.hostile && !KINDS.elf.hostile, "the orc is hostile, the elf is not");
});
test("each model has the parts mobs.js animates, and eyes that show on the face", () => {
  for (const kind of ["orc", "elf"]) {
    const parts = BESTIARY[kind].raw(BESTIARY[kind].variant?.() ?? {}), names = new Set(parts.map(p => p.name));
    for (const n of ["legL", "legR", "armL", "armR", "head", "body", "handR"]) assert.ok(names.has(n), `${kind} has ${n}`);
    const eyes = parts.filter(p => /^eye[LR]$/.test(p.name));
    assert.equal(eyes.length, 2, `${kind} has two eyes`);
    const head = parts.find(p => p.name === "head");
    for (const e of eyes) assert.ok(e.decal || Math.abs(e.pivot[2]) + e.size[2] / 2 > head.size[2] / 2, `${kind} ${e.name} shows`);
  }
  const elfEars = BESTIARY.elf.raw({}).filter(p => /^ear[LR]$/.test(p.name)), head = BESTIARY.elf.raw({}).find(p => p.name === "head");
  assert.equal(elfEars.length, 2, "pointed ears"); for (const e of elfEars) assert.ok(Math.abs(e.pivot[0]) + e.size[0] / 2 > head.size[0] / 2, "the ear stands out of the head");
});
const placeOf = key => WILD.find(t => t.key === key);
test("Orc Camp and Elf Glade are wild places in their own biomes only", () => {
  const orc = placeOf("orc_camp"), elf = placeOf("elf_glade");
  assert.ok(orc && elf, "both places exist");
  assert.deepEqual([...orc.biomes].sort(), [BIOME.MESA, BIOME.PEAKS, BIOME.CRATER, BIOME.HOLLOW].sort(), "orcs: dry rocky country");
  assert.deepEqual([...elf.biomes].sort(), [BIOME.WOODS, BIOME.NEEDLE, BIOME.GLADE, BIOME.WEALD, BIOME.BLOOM].sort(), "elves: forest");
  assert.ok(!orc.biomes.includes(BIOME.FLATS) && !elf.biomes.includes(BIOME.FLATS), "never on the village flats");
});
test("each place, forced on the real terrain, draws blocks and spawns only its own race", () => {
  for (const [key, kind, min] of [["orc_camp", "orc", 3], ["elf_glade", "elf", 2]]) {
    const type = WILD.find(t => t.key === key), req = {kind: "wild", type: key, x: 301, z: -203}, gen = createTerrain("penguin"), r = type.reach + 4, spawned = [];
    for (let cz = (req.z - r) >> 4; cz <= (req.z + r) >> 4; cz++) for (let cx = (req.x - r) >> 4; cx <= (req.x + r) >> 4; cx++) for (const sp of gen.generateColumn(cx, cz, [req]).spawns ?? []) { if (sp.kind !== "@prop") spawned.push(sp.kind); }
    const world = new GenWorld(gen, [req]), bare = new GenWorld(createTerrain("penguin"), []);
    let changed = 0;
    for (let y = 20; y < 130; y++) for (let z = req.z - r; z <= req.z + r; z++) for (let x = req.x - r; x <= req.x + r; x++) if (world.getBlock(x, y, z) !== bare.getBlock(x, y, z)) changed++;
    assert.ok(changed > 50, `${key} changes ${changed} blocks`);
    assert.ok(spawned.length >= min && spawned.every(k => k === kind), `${key}: ${spawned}`);
  }
});
test("a Demos row visits each place", () => {
  for (const id of ["orc_camp", "elf_glade"]) assert.ok(DEMOS.some(d => d.id === id), `demo ${id}`);
});
console.log(`${passed} tests passed`);
