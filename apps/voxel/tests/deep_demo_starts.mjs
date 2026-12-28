// Where the underground demos start (owner msg 289; the 2.3.8 release probe of glowworm_cave showed the surface place name "Brealdstuck Commons" in the HUD,
// which is the surface region of that x, z and says nothing about the depth). Checks, with the real generator:
//  A. every underground demo starts INSIDE the biome it is named after (biomeAt at the feet), at the depth the demo says;
//  B. Falls Reach starts in sight of a lava fall: rays through the view find lava high over the sea, where only a fall can be.
// Run: node tests/deep_demo_starts.mjs     Exit code 1 when a check fails.
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {GLOWWORM_DEMO} from "../src/game/deep/biomes/glowworm_demo.js";
import {FALLS_DEMO} from "../src/game/deep/biomes/falls_demo.js";
import {biomeAt} from "../src/game/deep/biomes/index.js";
import {SEA_Y} from "../src/game/deep/underworld.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {blocks} from "../src/game/blocks.js";
import {PLAYER} from "../src/game/player.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const gen = createTerrain("penguin"), world = new GenWorld(gen);

for (const demo of [...UNDERGROUND_DEMOS, GLOWWORM_DEMO, FALLS_DEMO]) {
  const {x, y, z} = demo.spec.player, hit = biomeAt(gen.seed, Math.floor(x), y, Math.floor(z));
  check(`${demo.id}: starts inside its own biome`, hit?.biome.id === demo.id, `at ${x} ${y} ${z}: ${hit?.biome.id ?? "no biome"}`);
}

/** Field of view (radians, vertical and horizontal half angles) of the rays and how far (blocks) they march; render.js FOV 75 on a 16:9 window. */
const HALF_V = 0.5, HALF_H = 0.8, REACH = 90, RAYS_V = 7, RAYS_H = 11;
/** The fewest rays that must meet a fall: a rope is a few rays, a curtain many. */
const MIN_RAYS = 6;

/**
 * Query (generates blocks). How many rays through the view of a start meet lava at least FALL_ABOVE blocks over the sea before they meet anything opaque.
 *
 * @param {{x: number, y: number, z: number, yaw: number, pitch: number}} p - the start; yaw 0 looks toward -z, positive pitch looks up
 * @returns {number}
 */
function fallRays(p) {
  const FALL_ABOVE = 6, eye = [p.x, p.y + PLAYER.eye, p.z];
  let hits = 0;
  for (let i = 0; i < RAYS_V; i++) for (let j = 0; j < RAYS_H; j++) {
    const pitch = p.pitch + HALF_V * (2 * i / (RAYS_V - 1) - 1), yaw = p.yaw + HALF_H * (2 * j / (RAYS_H - 1) - 1);
    const d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    for (let t = 1; t < REACH; t += 0.5) {
      const id = world.getBlock(Math.floor(eye[0] + d[0] * t), Math.floor(eye[1] + d[1] * t), Math.floor(eye[2] + d[2] * t));
      if (blocks[id].liquid === "lava" && eye[1] + d[1] * t > SEA_Y + FALL_ABOVE) { hits++; break; }
      if (blocks[id].opaque) break;
    }
  }
  return hits;
}

const falls = UNDERGROUND_DEMOS.find(d => d.id === "lava_falls").spec.player;
const seen = fallRays(falls);
check("lava_falls: a lava fall is in view at the start", seen >= MIN_RAYS, `${seen} of ${RAYS_V * RAYS_H} rays`);

console.log(failed ? `${failed} check(s) FAILED` : "all underground demo start checks passed");
process.exit(failed ? 1 : 0);
