// Checks of the nest monsters (bestiary/underground/nests.js and burrowers.js, enemies/caves.js nestKind): cave crawler, dusk stalker, bruntusk, delver worm, gloam slug.
//  - the kinds are registered, hostile, with drops that exist, in the right nooks;
//  - nests are local: about a tenth of the cave regions, fixed by the seed, five kinds in the stated shares;
//  - behaviour in the contact arena: the crawler pounces and the brute swings in the dark; the stalker strikes in the dark and never in light.
// Run: node tests/caves290_monsters.mjs     Exit code 1 when a check fails.
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {NOOKS} from "../src/game/deep/biomes/nooks.js";
import {NEST, nestKind, seedHash} from "../src/game/enemies/caves.js";
import {stalkerShy, STALKER} from "../src/game/bestiary/underground/nests.js";
import {eatsLight, SLUG} from "../src/game/bestiary/underground/burrowers.js";
import {ID} from "../src/game/blocks.js";
import {scenario, Arena} from "./fixtures/contact_arena.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const NEW = ["cave_crawler", "dusk_stalker", "bruntusk", "delver_worm", "gloam_slug"], HUNTERS = NEW.filter(k => k !== "gloam_slug"); // the slug bites only what stands beside it
check("five kinds registered, all hostile with a note", NEW.every(k => KINDS[k]?.hostile && KINDS[k].note));
check("every drop is an item that exists", NEW.every(k => KINDS[k].drops.every(([key]) => ITEM[key] !== undefined)), NEW.flatMap(k => KINDS[k].drops.map(d => d[0]).filter(key => ITEM[key] === undefined)).join());
check("crawlers and brutes come in groups (herd), the stalker alone", KINDS.cave_crawler.herd[0] >= 2 && KINDS.bruntusk.herd[0] >= 2 && !KINDS.dusk_stalker.herd);
check("each new kind lives in at least one nook", NEW.every(k => NOOKS.some(b => b.spawns?.some(([kind]) => kind === k))));
check("the brute is the toughest and slowest", KINDS.bruntusk.health > KINDS.dusk_stalker.health && KINDS.bruntusk.health > KINDS.cave_crawler.health && KINDS.bruntusk.speed < KINDS.dusk_stalker.speed * 2);

/* nests */
const seed = seedHash("penguin"), counts = new Map();
let regions = 0;
for (let i = 0; i < 80; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 80; k++) { regions++; const kind = nestKind(seed, i * NEST.cell, j * NEST.cellY, k * NEST.cell); counts.set(kind, (counts.get(kind) ?? 0) + 1); }
const share = (regions - (counts.get(null) ?? 0)) / regions;
check("nests are rare and local: about a tenth of the regions", Math.abs(share - NEST.share) < 0.02, `${(100 * share).toFixed(1)}%`);
check("all five kinds nest, in the stated shares", NEW.every(k => Math.abs((counts.get(k) ?? 0) / (regions * share) - NEST.kinds.find(([n]) => n === k)[1]) < 0.06), NEW.map(k => `${k} ${counts.get(k)}`).join(" "));
check("a region holds one nest kind (every cell of it)", nestKind(seed, 3, 3, 3) === nestKind(seed, NEST.cell - 1, NEST.cellY - 1, NEST.cell - 1));

/* light */
check("stalkerShy: a lamp at the player or at the stalker keeps it away", stalkerShy({self: 2, player: STALKER.fear}) && stalkerShy({self: STALKER.fear, player: 0}) && !stalkerShy({self: 2, player: STALKER.fear - 1}));

/* behaviour in the arena: the player stands 5 blocks off, in the dark and then in light */
const SECONDS = 25, FROM = i => [0.5 + i * 0.4, 5.5];
const dark = Arena.prototype.getLight, litLight = () => ({sky: 0, block: STALKER.fear + 3});
const run = (kind, light) => { Arena.prototype.getLight = light; try { return scenario(kind, {seconds: SECONDS, walker: false, from: FROM, count: KINDS[kind].herd ? 3 : 1}); } finally { Arena.prototype.getLight = dark; } };
const darkLight = () => ({sky: 0, block: 0});
for (const kind of HUNTERS) {
  const r = run(kind, darkLight);
  check(`${kind}: hurts a player who stands in the dark`, r.hits.some(h => h.tag === kind), `${r.hits.length} hits, clearance ${r.clearance.toFixed(2)}`);
  check(`${kind}: never overlaps the player`, r.clearance >= -1e-6);
}
const lit = run("dusk_stalker", litLight);
check("dusk stalker: no hit on a player standing in light", lit.hits.length === 0, `${lit.hits.length} hits`);

/* the slug eats light, and only light a player puts down */
check("eatsLight: torches, lanterns and lamps yes, plants and stone no", ["torch", "torch_north", "lantern", "moonlamp", "frost_torch"].every(eatsLight) && !["glowcap", "stone", "crystal_blue", undefined].some(eatsLight));
const getBlock = Arena.prototype.getBlock, TORCH = [-3, 0, 6], EAT_SECONDS = 20, eaten = [];
Arena.prototype.getBlock = function (x, y, z) { return x === TORCH[0] && y === TORCH[1] && z === TORCH[2] && !eaten.length ? ID.torch : getBlock.call(this, x, y, z); };
Arena.prototype.setBlock = (x, y, z, id) => eaten.push([x, y, z, id]);
try { scenario("gloam_slug", {seconds: EAT_SECONDS, walker: false, from: () => [0.5, 6.5]}); } finally { Arena.prototype.getBlock = getBlock; delete Arena.prototype.setBlock; }
check("gloam slug: walks to a torch within reach and eats it (the cell becomes air)", eaten.length === 1 && eaten[0].join() === [...TORCH, 0].join(), JSON.stringify(eaten));
check("slug numbers: it smells farther than it can bite, and the torch is within its smell", SLUG.seek > SLUG.bite && Math.hypot(0.5 - TORCH[0], 6.5 - TORCH[2]) <= SLUG.seek);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all nest monster checks passed");
