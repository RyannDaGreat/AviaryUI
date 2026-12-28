/**
 * Atlas rows of the belt (space/): the launch yard on the home world, the Moon, the Garden Cube's edge and pillar, the Orbital Station. The space agent owns
 * the bodies; these rows only name the places. Starts are read from the space demos (space/demos.js) and arrivals go through the space Places
 * rows (space/places.js `travel`: a link to the body with its chart, or a walk on the same cube), so the numbers live in one place.
 */
import {DEMOS as SPACE_DEMOS} from "../space/demos.js";
import {PLACES as SPACE_PLACES} from "../space/places.js";
import {terrainFor} from "../places.js";
import {UNIVERSE_SEED} from "./seed.js";

/** Query. The player start of a space demo. @throws {Error} for an unknown demo */
function demoStart(id) {
  const demo = SPACE_DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`universe: no space demo "${id}"`);
  return demo.spec.player;
}

/**
 * Command. Goes to a space Places row the way the Places menu does (its `travel`: link to the body or walk on it). Moves the player, may swap the world.
 * @returns {Promise<string>} what to tell the player
 */
async function viaSpacePlace(game, placeId) {
  const row = SPACE_PLACES.find(p => p.id === placeId);
  if (!row) throw new Error(`universe: no space place "${placeId}"`);
  const spot = row.locate(game.world.terrain);
  if (!spot?.travel) throw new Error(`universe: space place "${placeId}" has no way there from here`);
  return spot.travel(game);
}

/** Query. The visitor's spot at the launch yard of the sample world (space/places.js "space:launch"). */
function yardStart() {
  const row = SPACE_PLACES.find(p => p.id === "space:launch");
  if (!row) throw new Error('universe: no space place "space:launch"');
  return row.locate(terrainFor(UNIVERSE_SEED));
}

export const BELT_ROWS = [
  {id: "launch_yard", name: "Launch yard", body: "home", face: "top", ring: "spawn", made: "terrain", reach: "walk", start: yardStart,
    blurb: "The concrete pad near the spawn where a shuttle waits. Take its console to fly to the Moon and the other worlds."},
  {id: "moon", name: "The Moon: landing pad", body: "moon", face: "top", ring: "belt", made: "body", reach: "ship", start: () => demoStart("moon"), go: game => viaSpacePlace(game, "space:moon"),
    blurb: "The landing pad on the Moon, by the great crater. Reach it by shuttle or with the Moon book."},
  {id: "cube_edge", name: "Garden Cube edge", body: "garden", face: "top", ring: "belt", made: "body", reach: "ship", start: () => demoStart("cube_edge"), go: game => viaSpacePlace(game, "space:edge"),
    blurb: "Where one face of the Garden Cube turns into the next."},
  {id: "world_pillar", name: "Garden Cube world pillar", body: "garden", face: "top", ring: "belt", made: "body", reach: "ship", start: () => demoStart("world_pillar"), go: game => viaSpacePlace(game, "space:pillar"),
    blurb: "The tower at a corner of the Garden Cube, where three faces meet."},
  {id: "station", name: "Orbital Station", body: "station", face: "top", ring: "belt", made: "body", reach: "ship", start: () => demoStart("station"), go: game => viaSpacePlace(game, "space:station"),
    blurb: "The station in orbit over the home world: dock a shuttle, or use its book."},
];
