/**
 * What a world still has to do before it can be played, as counted phases for the loading bar (ui/loadbar.js). The phases are exactly
 * what `Game.loadedEnough` and the ground search wait for, so the bar is full at the moment the world starts, never before or after.
 */

/** The world is playable when columns within this many columns of the player are meshed (a square of (2R+1)² columns). */
export const LOAD_RADIUS = 2;

/** The phases of a world load, in order, with their labels. */
export const WORLD_PHASES = [
  {id: "helpers", label: "Starting the world helpers"},
  {id: "generate", label: "Making the land"},
  {id: "mesh", label: "Building the blocks"},
  {id: "ground", label: "Finding the ground"},
  {id: "feet", label: "Loading the blocks at your feet"},
];

/**
 * Query. The counted phases of the current world load: the world's workers started (their modules loaded), columns around the player generated (one ring further than the meshed ones,
 * since a mesh needs its neighbours) and meshed, the ground found, the blocks
 * at the feet loaded, and the launch yard found when the player is to face it (reads the world; changes nothing).
 *
 * @param {{world: object, player: {body: {x: number, y: number, z: number}}, needsGround: boolean}} game
 * @returns {{id: string, label: string, done: number, total: number}[]}
 */
export function worldLoadPhases(game) {
  const {cx, cz} = game.world.center, b = game.player.body, R = LOAD_RADIUS + 1;  // generation reaches one column further: a column is meshed once its eight neighbours are made (world.js neighboursReady)
  let ready = 0, made = 0, meshed = 0, total = 0;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const c = game.world.column(cx + dx, cz + dz), inner = Math.max(Math.abs(dx), Math.abs(dz)) <= LOAD_RADIUS;
    made++; if (c?.ready) ready++;
    if (inner) { total++; if (c?.meshed) meshed++; }
  }
  const feet = !game.needsGround && game.world.readyAt(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)) && !game.space.yardPending;
  const counts = {helpers: [game.world.workersStarted, game.world.pool.length], generate: [ready, made], mesh: [meshed, total], ground: [game.needsGround ? 0 : 1, 1], feet: [feet ? 1 : 0, 1]};
  return WORLD_PHASES.map(p => ({...p, done: counts[p.id][0], total: counts[p.id][1]}));
}
