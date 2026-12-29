/**
 * The Frontier's "Play god" tools: things the player picks, then uses by pointing at the world (right click on a block or a person), to throw
 * obstacles in the sim's way and watch what the people do. Every tool makes a REAL change (blocks removed, fire lit, a storm brought, a command
 * run in the sim), never only a picture. A tool whose hook does not exist for the running sim is listed as unavailable with the plain reason.
 *
 * Glossary: tool = one entry of GOD_TOOLS; aim = what the tool is used on ("block" or "person"; "none": it acts the moment it is picked); armed = the tool the next right click uses;
 * capability = a command name the running sim lists in `state.capabilities` (simworker.js), so the tool knows the sim can do it.
 * Every number here is invented, not approved by owner.
 */

/** Blocks from the pointed block an explosion eats (explodeAt radius; a house wall is about 4 blocks thick at most). */
export const EXPLODE_RADIUS = 4;
/** Blocks from the pointed block a road is dug up (the roads are 3 wide, so this takes a stretch about 5 long), and fire spreads from. */
export const DIG_RADIUS = 2, FIRE_RADIUS = 3;
/** How far under the road's surface height the dig looks for the road's top block (the painter lays the road at the ground height, or one above it). */
const ROAD_TOP_SEARCH = [2, 1, 0, -1];

/**
 * Pure function. The cells of a disc of `radius` blocks round a point, on the ground plane.
 * @param {number} x @param {number} z @param {number} radius
 * @returns {Array<[number, number]>} [x, z] block cells, nearest the centre first
 * @example discCells(0, 0, 1) // [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1]]
 */
export function discCells(x, z, radius) {
  const cells = [];
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) if (dx * dx + dz * dz <= radius * radius) cells.push([x + dx, z + dz]);
  return cells.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z) || a[1] - b[1] || a[0] - b[0]);
}

/**
 * Pure function. Why a tool that needs the game's weather system cannot be used here, or null when it can.
 * @param {{active: boolean}|undefined} weather - game.weather
 * @returns {string|null}
 * @example weatherReason({active: false}) // "the Frontier has its own sky: the game's weather system is off here"
 * @example weatherReason({active: true}) // null
 */
export const weatherReason = weather => (weather?.active ? null : "the Frontier has its own sky: the game's weather system is off here");

/**
 * Pure function. Why a tool that needs a sim command cannot be used, or null when the sim lists the command.
 * @param {string[]|undefined} capabilities - state.capabilities
 * @param {string} command @param {string} what - the plain name of the thing, for the reason
 * @returns {string|null}
 * @example capabilityReason([], "sicken", "illness") // "this simulation has no illness yet"
 * @example capabilityReason(["sicken"], "sicken", "illness") // null
 */
export const capabilityReason = (capabilities, command, what) => ((capabilities ?? []).includes(command) ? null : `this simulation has no ${what} yet`);

/** Command. Blows a sphere out of the world at the pointed block (the game's own explosion: blocks go, things nearby are hurt). */
function blowUp(rt, hit) {
  rt.g.explode(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, EXPLODE_RADIUS, {owner: "player"});
  return "Boom.";
}

/** Command. Digs up the road round the pointed block: the top block of every road cell in DIG_RADIUS goes. Says so when there is no road there. */
function digRoad(rt, hit) {
  const dug = [];
  for (const [x, z] of discCells(hit.x, hit.z, DIG_RADIUS)) {
    if (!rt.ground.road(x, z)) continue;
    const base = rt.ground.heightAt(x, z), y = ROAD_TOP_SEARCH.map(d => base + d).find(yy => rt.g.world.getBlock(x, yy, z) > 0);
    if (y !== undefined) { rt.g.sim.set(x, y, z, 0); dug.push([x, y, z]); }
  }
  return dug.length ? `Dug up ${dug.length} blocks of road.` : "That is not a road. Point at the road itself.";
}

/** Command. Sets alight every flammable block within FIRE_RADIUS of the pointed block (the weather system's fires spread and burn them away). */
function setFire(rt, hit) {
  let lit = 0;
  for (let dy = -FIRE_RADIUS; dy <= FIRE_RADIUS; dy++) for (const [x, z] of discCells(hit.x, hit.z, FIRE_RADIUS)) if (rt.g.weather.fires.ignite(x, hit.y + dy, z)) lit++;
  return lit ? `${lit} blocks catch fire.` : "Nothing there burns.";
}

/**
 * Command. Brings world-wide weather through the runtime's hook (rt.spawnWeather): rain, blizzard and hurricane are spells of the game's weather.
 * @param {string} kind - rain | blizzard | hurricane @param {string} told - what the player is told
 */
function spawn(kind, told) {
  return async rt => { const {x, z} = rt.g.player.body; await rt.spawnWeather(kind, x, z); return told; };
}

/**
 * Command. Sends a hazard (tornado, storm) at the town where the player points: the sim runs it at the town nearest the pointed block (it refuses a hazard its biome does not allow, and that
 * error is told to the player). Throws when the pointed ground is outside every town's reach.
 * @param {string} kind - tornado | storm @param {string} told - the start of what the player is told; the town's name follows
 */
function strike(kind, told) {
  return async (rt, hit) => {
    const {town, out} = rt.ground.nearTown(hit.x, hit.z);
    if (out > 0) throw new Error(`there is no town where you point (${Math.round(out)} blocks from ${town.name}); point at a town's ground`);
    await rt.spawnWeather(kind, hit.x, hit.z);
    return `${told} ${town.name}.`;
  };
}

/** Query. Why fire is off: lighting a building needs the sim to see a burnt house, and that hook has not landed. */
const fireReason = () => "the sim cannot see a burnt house yet";

/** Command. Asks the sim to make a person sick. */
async function sicken(rt, mob) {
  await rt.sim.command({kind: "sicken", person: mob.frontier.id});
  const p = rt.state.people[mob.frontier.town]?.find(x => x.id === mob.frontier.id);
  return `${p?.name ?? "They"} caught it.`;
}

/**
 * The tools. `reason(rt)` is why the tool cannot be used now (plain words) or null; `use(rt, target)` does it and returns what to tell the player.
 * @type {Array<{id: string, label: string, icon: string, hint: string, aim: "block"|"person"|"none", reason: (rt: object) => string|null, use: (rt: object, target: object) => string|Promise<string>}>}
 */
export const GOD_TOOLS = [
  {id: "explode", label: "Blow up", icon: "mdi:bomb", hint: "Blow up: a hole where you point (the game explosion: blocks go, things nearby are hurt)", aim: "block", reason: () => null, use: blowUp},
  {id: "road", label: "Dig road", icon: "mdi:road-variant", hint: "Dig road: removes the top block of the road where you point", aim: "block", reason: () => null, use: digRoad},
  {id: "fire", label: "Fire", icon: "mdi:fire", hint: "Fire: sets alight what burns where you point", aim: "block", reason: fireReason, use: setFire},
  {id: "tornado", label: "Tornado", icon: "mdi:weather-tornado", hint: "Tornado: the sim sends a tornado at the town you point at (plains towns only)", aim: "block", reason: () => null, use: strike("tornado", "A tornado is coming down on")},
  {id: "storm", label: "Storm", icon: "mdi:weather-lightning-rainy", hint: "Storm: the sim sends a storm at the town you point at (coast towns only)", aim: "block", reason: () => null, use: strike("storm", "A storm is coming in on")},
  {id: "rain", label: "Rain", icon: "mdi:weather-pouring", hint: "Rain: rain over the whole world for half a day", aim: "none", reason: rt => weatherReason(rt.g.weather), use: spawn("rain", "Rain everywhere.")},
  {id: "blizzard", label: "Blizzard", icon: "mdi:weather-snowy-heavy", hint: "Blizzard: a blizzard over the whole world for half a day", aim: "none", reason: rt => weatherReason(rt.g.weather), use: spawn("blizzard", "A blizzard everywhere.")},
  {id: "hurricane", label: "Hurricane", icon: "mdi:weather-hurricane", hint: "Hurricane: heavy rain over the whole world for a day and a half (the game has no true hurricane)", aim: "none", reason: rt => weatherReason(rt.g.weather), use: spawn("hurricane", "A hurricane of heavy rain everywhere.")},
  {id: "sneeze", label: "Sneeze", icon: "mdi:virus", hint: "Sneeze bottle: makes the person you point at sick", aim: "person", reason: rt => capabilityReason(rt.state?.capabilities, "sicken", "illness"), use: sicken},
];

/**
 * Pure function. What the pointing hint says for a tool, so the player knows what to do next.
 * @param {{label: string, aim: string}} tool
 * @returns {string}
 * @example aimText({label: "Blow up", aim: "block"}) // "Blow up: right click a block."
 * @example aimText({label: "Sneeze", aim: "person"}) // "Sneeze bottle: right click a person."
 */
export const aimText = tool => `${tool.label}: right click ${tool.aim === "block" ? "a block" : "a person"}.`;
