// Vivid biomes are rare (owner msg 295: "glowing mushroom forests are far too numerous ... The more vibrant something looks, the more special and thus rare it should be").
// The rule: rarity falls as vividness rises. Vividness (src/game/vividness.js) is saturation x brightness x (1 + emissive) x (1 + strange hue) of what a player sees from above,
// measured by tests/vivid_measure.mjs (the table is pinned below; re-run that script after changing a biome's blocks or colours, and update the table).
// Run: node tests/vivid_rarity.mjs     Exit code 1 when a check fails.
//
// RARITY BUDGET: the most share of the surface columns a biome may hold.
//   calm (vividness up to CALM_VIVID): no budget. Calm biomes are the common ground of the world: they fill what the vivid ones leave.
//   vivid: MAX_AT_CALM * (CALM_VIVID / vividness) ^ POWER. MAX_AT_CALM = 1.8 % because the owner called Toadcap Hollow (3.40 %), Bloom Meadow (4.29 %) and Blossom Dell (2.56 %) far too
//   numerous: the mildest vivid biome must come in clearly under all three. POWER = 0.6 makes the loudest biome, the glowing Moonspore Fen (vividness 1.44), come out at 0.8 %, the
//   limit tests/fen_rarity.mjs already held for it (the fen was 2.9 % before 2.3.16). CALM_VIVID = 0.38 sits between the plain woods, flats and weald (0.36 to 0.37, 13 to 15 % each,
//   the ground a player expects) and the blossom dell (0.39), the mildest of the vivid.
//   The share is of the columns the biome tables decide: a column a landmark shapes (canyons and mountains, landmarks/, each with its own rarity; the canyons stand in red mesa rock) is not counted.
//   Sea (Gull Bay) and micro regions (glade, sinkhole, oasis, crater: 6 to 15 blocks across by construction) are not measured: the sea is water, the micros are a few blocks.
//
// Checks: 1. every land biome of the world has a vividness entry (a new biome must be measured); 2. no vivid biome is over its budget; 3. rarity falls as vividness rises: each vivid
// biome holds less than the median calm biome, and a more vivid biome never has a bigger budget; 4. every vivid biome still exists (it is rare, not gone);
// 5. only vivid biomes have an entry in the rarity table (regions.js BLOB_RARITY). The Places rows and huts of the vivid biomes are tested by tests/vivid_keepers.mjs.
import {createTerrain} from "../src/game/terrain.js";
import {BIOME, BIOMES} from "../src/game/biomes.js";
import {BLOB_RARITY} from "../src/game/regions.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** Vividness of each overworld land biome, measured by tests/vivid_measure.mjs on 2026-12-26 (6 seeds, 24 columns per biome read at 16 cells). */
const VIVIDNESS = {
  [BIOME.MOONSPORE]: 1.442, [BIOME.HOLLOW]: 0.609, [BIOME.MESA]: 0.504, [BIOME.BLOOM]: 0.464, [BIOME.DELL]: 0.392, [BIOME.WOODS]: 0.370, [BIOME.FLATS]: 0.366, [BIOME.WEALD]: 0.364,
  [BIOME.NEEDLE]: 0.334, [BIOME.SAVANNA]: 0.318, [BIOME.DUNES]: 0.311, [BIOME.BOG]: 0.252, [BIOME.TAIGA]: 0.241, [BIOME.FROST]: 0.168, [BIOME.PEAKS]: 0.168,
};
/** The sea and the micro regions: not measured (see the header). */
const UNMEASURED = new Set([BIOME.BAY, BIOME.OASIS, BIOME.SINKHOLE, BIOME.CRATER, BIOME.GLADE]);
const CALM_VIVID = 0.38, MAX_AT_CALM = 0.018, POWER = 0.6;

/**
 * Pure function. The most share of the surface a biome of this vividness may hold.
 *
 * @param {number} vivid
 * @returns {number} 0..1; 1 for a calm biome (no budget)
 * @example budget(0.3) // 1
 * @example budget(1.442).toFixed(3) // "0.008" (the glowing fen: under one column in a hundred)
 * @example budget(0.5) < budget(0.4) // true (the louder, the rarer)
 */
export const budget = vivid => vivid <= CALM_VIVID ? 1 : MAX_AT_CALM * Math.pow(CALM_VIVID / vivid, POWER);

const SEEDS = ["penguin", "a", "b", "c", "d", "e"], HALF = 2500, STEP = 50, GRID = (2 * HALF) / STEP;
const land = id => !UNMEASURED.has(id) && BIOMES[id] !== undefined && id < 64;

check("budget examples", budget(0.3) === 1 && Math.abs(budget(1.442) - 0.008) < 0.0005 && budget(0.5) < budget(0.4));
const landIds = BIOMES.map((b, id) => b && land(id) ? id : null).filter(id => id !== null);
check("every overworld land biome has a vividness entry", landIds.every(id => VIVIDNESS[id] !== undefined), landIds.filter(id => VIVIDNESS[id] === undefined).map(id => BIOMES[id].name).join(", "));

const counts = {}; let total = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed);
  for (let iz = 0; iz < GRID; iz++) for (let ix = 0; ix < GRID; ix++) { const q = gen.profile(-HALF + ix * STEP, -HALF + iz * STEP); total++; if (!q.lm) counts[q.biome] = (counts[q.biome] ?? 0) + 1; }
}
const share = id => (counts[id] ?? 0) / total;
const byVivid = Object.keys(VIVIDNESS).map(Number).sort((a, b) => VIVIDNESS[b] - VIVIDNESS[a]);
for (const id of byVivid) console.log(`     ${BIOMES[id].name.padEnd(16)} vividness ${VIVIDNESS[id].toFixed(3)}  share ${(share(id) * 100).toFixed(2).padStart(5)} %  budget ${budget(VIVIDNESS[id]) < 1 ? (budget(VIVIDNESS[id]) * 100).toFixed(2) + " %" : "none"}`);

const vivid = byVivid.filter(id => VIVIDNESS[id] > CALM_VIVID), calm = byVivid.filter(id => VIVIDNESS[id] <= CALM_VIVID);
for (const id of vivid) check(`${BIOMES[id].name} holds at most ${(budget(VIVIDNESS[id]) * 100).toFixed(2)} % of the columns`, share(id) <= budget(VIVIDNESS[id]), `${(share(id) * 100).toFixed(2)} %`);
for (const id of vivid) check(`${BIOMES[id].name} exists in the world`, share(id) > 0);
const medianCalm = calm.map(share).sort((a, b) => a - b)[Math.floor(calm.length / 2)];
for (const id of vivid) check(`${BIOMES[id].name} is rarer than the median calm biome`, share(id) < medianCalm, `${(share(id) * 100).toFixed(2)} % < ${(medianCalm * 100).toFixed(2)} %`);
check("a more vivid biome never has a bigger budget", byVivid.every((id, i) => i === 0 || budget(VIVIDNESS[byVivid[i - 1]]) <= budget(VIVIDNESS[id])));
check("every biome with a rarity entry is a vivid one", Object.keys(BLOB_RARITY).every(id => VIVIDNESS[id] > CALM_VIVID), Object.keys(BLOB_RARITY).join(","));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all vivid rarity checks passed");
