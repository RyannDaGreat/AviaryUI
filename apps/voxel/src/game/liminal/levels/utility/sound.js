/**
 * What the Utility Halls sound like. The drone (machine whirr, a 50 Hz mains hum with a second tone beating against it, a low rumble, a thin
 * band of dripping hiss) is a spec for ambience.js. `loudness` says how loud it is where the player stands (loudest in the well and in the
 * station, quietest out on the decks). `tick` adds single sounds: drips, clanks and now and then a knock on a pipe, from near the player and,
 * in the grate region, from the floors below, which is where the sound of the other storeys comes up through the gratings.
 */
import {WELL, STATION, TUNNELS, GRATE, FLOORS, storeyAt, isGrateStorey} from "./terrain.js";

/** The drone spec (see levels/ambience.js): mains hum and its beating partner, a rumble, and bands of noise that wobble like machinery. */
export const DRONE = {
  tones: [[50, 0.1, 0.04], [50.7, 0.08, 0.05], [100, 0.05, 0.03], [150.4, 0.02, 0.06]],
  bands: [
    {color: "pink", type: "bandpass", f: 900, q: 1.1, g: 0.16, wobble: [0.17, 0.06], sweep: [0.04, 160]},
    {color: "brown", type: "lowpass", f: 140, g: 0.24},
    {color: "white", type: "bandpass", f: 5200, q: 3, g: 0.02, wobble: [0.31, 0.015]},
  ],
};

/** How loud the drone is out on the decks, and in the places it is loudest, with how far (blocks) from each place the level falls to the decks' level. */
const DECK_LEVEL = 0.5, FALLOFF = 45;
const PLACE_LEVEL = [[WELL, 1], [STATION, 1], [TUNNELS, 0.85], [GRATE, 0.75]];

/** Pure function. The distance (blocks, in the plane) from a point to an inclusive rectangle {x0, z0, x1, z1}; 0 inside. @example rectDistance({x0: 0, z0: 0, x1: 4, z1: 4}, 7, 2) // 3 */
const rectDistance = (r, x, z) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

/**
 * Pure function. How loud the drone is at a spot: the decks' level, raised toward each place's level as the spot nears it.
 *
 * @param {number} x
 * @param {number} z
 * @returns {number} gain in [0, 1]
 *
 * @example loudness(0, 0) // 1 (inside the well)
 * @example loudness(-300, 300) // 0.5 (out on the decks)
 */
export function loudness(x, z) {
  return PLACE_LEVEL.reduce((best, [rect, level]) => Math.max(best, DECK_LEVEL + (level - DECK_LEVEL) * Math.max(0, 1 - rectDistance(rect, x, z) / FALLOFF)), DECK_LEVEL);
}

/** Seconds between single sounds, how far (blocks) they come from, and the shares of the sounds: [name, share, volume]. */
const GAP = [3, 11], REACH = [5, 24];
const SOUNDS = [["drip_cave", 0.38, 0.8], ["drip_pool", 0.22, 0.8], ["clank", 0.32, 0.55], ["spk_pipe_knock", 0.08, 0.7]];
/** Storeys under the player a sound may come from inside the grate region. */
const BELOW_MAX = 3;

/**
 * Pure function. The next single sound: its name, volume, delay and where it comes from, from the player's spot and a source of numbers in [0, 1).
 *
 * @param {{x: number, y: number, z: number}} at - the player's feet
 * @param {() => number} rand
 * @returns {{name: string, volume: number, wait: number, x: number, y: number, z: number}}
 *
 * @example nextSound({x: 0, y: 109, z: 0}, () => 0.5).name // "drip_pool"
 */
export function nextSound(at, rand) {
  let u = rand();
  const [name, , volume] = SOUNDS.find(([, share]) => (u -= share) < 0) ?? SOUNDS[0];
  const angle = rand() * 2 * Math.PI, reach = REACH[0] + rand() * (REACH[1] - REACH[0]), k = storeyAt(at.y);
  const below = k > 0 && isGrateStorey(k) ? Math.ceil(rand() * BELOW_MAX) : 0;
  const y = below ? FLOORS[Math.max(0, k - below)] + 2 : at.y + 1 + rand() * 3;
  return {name, volume, wait: GAP[0] + rand() * (GAP[1] - GAP[0]), x: at.x + Math.cos(angle) * reach, y, z: at.z + Math.sin(angle) * reach};
}

/** Command. The level's per-second hook: plays a single sound when its wait is over (keeps the wait on the runtime). */
export function tick(runtime, dt) {
  runtime.soundWait = (runtime.soundWait ?? 0) - dt;
  if (runtime.soundWait > 0) return;
  const s = nextSound(runtime.g.player.body, Math.random);
  runtime.soundWait = s.wait;
  runtime.g.sound(s.name, s.x, s.y, s.z, {volume: s.volume});
}
