// Checks of the light variety of the nooks (deep/biomes/probe.js flicker, nooks2.js shafts and coloured lanterns, the Light Shaft block):
//  - flickerFactor stays between 1 - amp and 1, is 1 with no amp, and is held under the ceiling;
//  - the probe eases a biome's flicker in and out (1 outside any biome), and never dims more than the biome's amp;
//  - every biome's flicker is {amp, hz} with positive numbers;
//  - the Light Shaft is a see-through block that gives light and does not stop it, and has an item;
//  - the real nooks have the lights they say: the cathedral has stained glass in two hues and blue lanterns, the root caverns glowing fruit and sap veins, the clockwork red ones.
// Run: node tests/caves290_light.mjs     Exit code 1 when a check fails.
import {flickerFactor, DeepBiomeProbe} from "../src/game/deep/biomes/probe.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks, LIGHT_EMIT, LIGHT_BLOCK, SOLID, OPAQUE} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* the wave */
const TIMES = Array.from({length: 400}, (_, i) => i * 0.137), AMP = 0.1, HZ = 2.5;
const values = TIMES.map(t => flickerFactor(t, AMP, HZ));
check("flickerFactor: between 1 - amp and 1", values.every(v => v >= 1 - AMP - 1e-9 && v <= 1 + 1e-9), `least ${Math.min(...values).toFixed(3)}`);
check("flickerFactor: it does move (the dip reaches at least half of amp)", Math.min(...values) < 1 - AMP / 2);
check("flickerFactor: 1 with no amp", TIMES.every(t => flickerFactor(t, 0, HZ) === 1));
check("flickerFactor: held under the ceiling whatever is asked", TIMES.every(t => flickerFactor(t, 0.9, HZ) >= 0.75 - 1e-9));

/* the biomes' flickers */
const flickering = BIOMES.filter(b => b.flicker);
check("some biomes flicker", flickering.length >= 4, flickering.map(b => b.id).join());
check("every flicker has a small positive amp and a positive hz", flickering.every(b => b.flicker.amp > 0 && b.flicker.amp <= 0.25 && b.flicker.hz > 0));

/* the probe */
const probe = new DeepBiomeProbe();
probe.reset({seed: 1});
check("the probe: no flicker outside a biome", probe.flicker(3.3) === 1);
const biome = flickering[0];
probe.hit = {biome}; probe.weight = 1; probe.flickerTo = biome.flicker; probe.flickerMix = 1;
const inside = TIMES.map(t => probe.flicker(t));
check("the probe: inside the biome it flickers, never below 1 - amp", Math.min(...inside) < 1 && inside.every(v => v >= 1 - biome.flicker.amp - 1e-9), `least ${Math.min(...inside).toFixed(3)}`);
probe.flickerMix = 0.5;
check("the probe: half way in, half the dip", TIMES.every(t => Math.abs(probe.flicker(t) - (1 + flickerFactor(t, biome.flicker.amp, biome.flicker.hz)) / 2) < 1e-9));

/* the block */
const shaft = blocks[ID.light_shaft];
check("the Light Shaft: not solid, not opaque, lets light through, gives light", shaft && !SOLID[ID.light_shaft] && !OPAQUE[ID.light_shaft] && LIGHT_BLOCK[ID.light_shaft] === 0 && LIGHT_EMIT[ID.light_shaft] > 8, `light ${LIGHT_EMIT[ID.light_shaft]}`);
check("the Light Shaft: blended, with an item", shaft.alpha === "blend" && ITEM.light_shaft !== undefined);

/* the real nooks */
const gen = createTerrain("penguin"), world = new GenWorld(gen), RADIUS = 45, ROWS = 24;
const census = (id, keys) => {
  const spot = findBiomeSpot(gen, 0, 0, BIOMES.find(b => b.id === id)), n = Object.fromEntries(keys.map(k => [k, 0]));
  const [sx, sy, sz] = [Math.floor(spot.x), Math.floor(spot.y), Math.floor(spot.z)];
  for (let x = sx - RADIUS; x <= sx + RADIUS; x++) for (let z = sz - RADIUS; z <= sz + RADIUS; z++) for (let y = sy - ROWS; y <= sy + ROWS; y++) {
    const b = world.getBlock(x, y, z);
    for (const k of keys) if (b === ID[k]) n[k]++;
  }
  return n;
};
const cathedral = census("flooded_cathedral", ["stained_red", "stained_blue", "lantern_paper_blue"]);
check("the Flooded Cathedral has stained glass that gives its own colours, and blue lanterns", cathedral.stained_red > 0 && cathedral.stained_blue > 0 && cathedral.lantern_paper_blue > 0 && LIGHT_EMIT[ID.stained_blue] > 0, JSON.stringify(cathedral));
const roots = census("root_caverns", ["root_fruit", "sap_vein"]);
check("the Root Caverns have glowing fruit and sap veins", roots.root_fruit > 0 && roots.sap_vein > 0, JSON.stringify(roots));
const clockwork = census("clockwork_ruins", ["lantern_paper_red"]);
check("the Clockwork Ruins have red lanterns", clockwork.lantern_paper_red > 0, JSON.stringify(clockwork));

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all light checks passed");
