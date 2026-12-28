// How repetitive each Backrooms level is (liminal/novelty.js), on the generated level. Prints the numbers; with --era N measures the level as an era N world generates it.
// Run: node tests/backrooms_novelty.mjs [--era 15]
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {blocks} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {LIMINAL_AGES} from "../src/game/liminal/catalog.js";
import {measureLevel} from "../src/game/liminal/novelty.js";
import {PROPS, LANDMARKS} from "../src/game/liminal/variety.js";
import {ID} from "../src/game/blocks.js";

/** The furniture ids of the props and landmarks of liminal/variety.js: what the `props` number counts. */
const PROP_IDS = new Set([...PROPS, ...LANDMARKS.flatMap(l => l.cells.map(c => c[2]))].map(k => ID[k]));

export const PATCHES = 192;
const BASE = "penguin";

/** Query. The measured numbers of every Backrooms level at an era: {levelId: metrics}. */
export function measureAll(era) {
  const out = {};
  for (const age of LIMINAL_AGES) {
    const t = createAgeTerrain(`age:${age.id}:${BASE}`, era), cols = new Map();
    const blockAt = (x, y, z) => {
      const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = cx + "," + cz;
      if (!cols.has(k)) cols.set(k, t.generateColumn(cx, cz).blocks);
      const c = cols.get(k), H = c.length / (CS * CS);
      return y < 0 || y >= H ? 0 : c[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];
    };
    const [sx, sy, sz] = age.spawn;
    out[age.id] = measureLevel(blockAt, {x: Math.floor(sx), y: Math.floor(sy), z: Math.floor(sz)}, PATCHES, PROP_IDS);
  }
  return out;
}

if (process.argv[1].endsWith("backrooms_novelty.mjs")) {
  const eraArg = process.argv.indexOf("--era"), era = eraArg > 0 ? +process.argv[eraArg + 1] : 15;
  const m = measureAll(era);
  console.log(`era ${era}, ${PATCHES} patches per level`);
  for (const [id, v] of Object.entries(m)) console.log(id.padEnd(12), `distinct ${v.distinct}`.padEnd(14), `biggestSame ${v.biggestSame}`.padEnd(18), `novelty ${v.novelty.toFixed(2)}`.padEnd(14), `props ${v.props.toFixed(2)}`);
}
