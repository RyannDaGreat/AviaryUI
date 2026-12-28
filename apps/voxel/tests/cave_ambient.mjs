// The least light in the deep band (owner msg 289 and the biomes282 report: "plain caves very dark at y -454"): deep/layers.js caveAmbient, set by render.js
// as the uAmbient uniform. Checks: the surface is unchanged; the deep floor is CAVE_AMBIENT_GAIN times brighter by luminance; each layer keeps a cast of its own
// fog colour; it is a pure function of its arguments and never NaN (a void with no fog).
// Run: node tests/cave_ambient.mjs     Exit code 1 when a check fails.
import {SURFACE_AMBIENT, CAVE_AMBIENT_GAIN, caveAmbient, deepFogAt, deepShare, LAYERS} from "../src/game/deep/layers.js";
import {DeepBiomeProbe} from "../src/game/deep/biomes/probe.js";
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {createTerrain} from "../src/game/terrain.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const luma = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

check("surface: share 0 gives the surface's own floor", caveAmbient(0, [0.01, 0.02, 0.03]).every((v, i) => near(v, SURFACE_AMBIENT[i])), JSON.stringify(caveAmbient(0, [0.01, 0.02, 0.03])));
check("surface: deepShare is 0 at y 0 and above", deepShare(0) === 0 && deepShare(120) === 0);
for (const layer of LAYERS) {
  const y = (layer.top + layer.bottom) / 2, fog = deepFogAt(y), a = caveAmbient(deepShare(y), fog);
  check(`${layer.id}: ${CAVE_AMBIENT_GAIN} times the surface floor by luminance`, near(luma(a) / luma(SURFACE_AMBIENT), CAVE_AMBIENT_GAIN, 1e-9), `rgb ${a.map(v => v.toFixed(3)).join(" ")}`);
  check(`${layer.id}: finite and positive in every channel`, a.every(v => Number.isFinite(v) && v > 0));
}
const flooded = caveAmbient(1, LAYERS[0].fog), under = caveAmbient(1, LAYERS[LAYERS.length - 1].fog);
check("the Underworld's floor is redder than the Flooded Deep's, the Flooded Deep's bluer-green", under[0] / luma(under) > flooded[0] / luma(flooded) && flooded[2] / luma(flooded) > under[2] / luma(under));
check("halfway into the deep: halfway in luminance", near(luma(caveAmbient(0.5, LAYERS[0].fog)), (luma(SURFACE_AMBIENT) + CAVE_AMBIENT_GAIN * luma(SURFACE_AMBIENT)) / 2, 1e-9));
check("no fog colour (the void): finite, the surface tint, brighter", caveAmbient(1, [0, 0, 0]).every(Number.isFinite) && near(caveAmbient(1, [0, 0, 0])[2] / caveAmbient(1, [0, 0, 0])[0], SURFACE_AMBIENT[2] / SURFACE_AMBIENT[0], 1e-9));

/* a biome of very dark rock raises the floor further, eased in by the probe like the fog */
check("boost 2 doubles the floor's luminance", near(luma(caveAmbient(1, LAYERS[0].fog, 2)) / luma(caveAmbient(1, LAYERS[0].fog)), 2, 1e-9));
check("boost does nothing at the surface (share 0)", caveAmbient(0, LAYERS[0].fog, 3).every((v, i) => near(v, SURFACE_AMBIENT[i])));
const withAmbient = BIOMES.filter(b => b.ambient);
// glass_hollows and lodestone_mass are rock so dark that they need it; the Fossil Gallery (a long hall to read from its rim) and the Silk Warren (pale web seen from afar) ask for a little more too: any biome may, if it is a boost
check("the very dark rock biomes (glass_hollows, lodestone_mass) keep their ambient factor, and every factor is a boost above 1", ["glass_hollows", "lodestone_mass"].every(id => withAmbient.some(b => b.id === id)) && withAmbient.every(b => Number.isFinite(b.ambient) && b.ambient > 1), withAmbient.map(b => `${b.id} ${b.ambient}`).join());
{
  const terrain = createTerrain("penguin"), probe = new DeepBiomeProbe(), spot = UNDERGROUND_DEMOS.find(d => d.id === "glass_hollows").spec.player;
  probe.update(0, terrain, [spot.x, spot.y, spot.z]);
  check("probe: no factor the moment you arrive (eased in)", probe.ambient() === 1, String(probe.ambient()));
  for (let i = 0; i < 40; i++) probe.update(0.25, terrain, [spot.x, spot.y, spot.z]);
  const want = BIOMES.find(b => b.id === "glass_hollows").ambient;
  const inside = 1 + (want - 1) * probe.weight; // the factor follows how far inside the biome the eye is (0 at the rim, 1 from BIOME_EDGE blocks in)
  check("probe: inside Glass Hollows the factor settles at the biome's own, by how far inside", probe.weight > 0 && near(probe.ambient(), inside, 0.01 * want), `${probe.ambient().toFixed(3)} of ${want} at weight ${probe.weight.toFixed(2)}`);
  for (let i = 0; i < 80; i++) probe.update(0.25, terrain, [spot.x, 30, spot.z]);
  check("probe: out of the biome the factor eases back to 1", probe.ambient() === 1, String(probe.ambient()));
}

console.log(failed ? `${failed} check(s) FAILED` : "all cave ambient checks passed");
process.exit(failed ? 1 : 0);
