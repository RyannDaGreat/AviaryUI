/**
 * The Buddy gyms out in the home world: each gym region of the universe atlas (universe/regions.js, kind "gym") raises its gym the first time
 * a player comes near in a session. Two stages: when the player is near, the floor height is read from the terrain under the whole gym and the blocks are
 * built (kit.js `buildGym`; cells not loaded yet go into the world's edits); once all the gym's land has loaded, its people are placed (a
 * trainer put on land that has not loaded would fall through it). The blocks are built once per world (`buildGym` finds them on a later
 * visit or in a saved world); the people are placed each session. Atlas rows (atlas.js) take a visitor to the yard of each.
 */
import {REGIONS} from "../../universe/regions.js";
import {BUILDS} from "../../light/workshop.js";
import {UNIVERSE_SEED} from "../../universe/seed.js";
import {GYMS} from "./index.js";
import {PLAN, buildGym, landReady, onGym} from "./kit.js";
import {DOOR_AHEAD, GYM_PLACES} from "./atlas.js";

/** Gym names by gym id, said on the way in. */
const NAMES = Object.fromEntries(GYM_PLACES.map(([id, name]) => [id, name]));

/** How near (blocks, flat) a player must come to a gym's door before it is raised: well inside the view distance, so the land by the door has loaded. */
const WAKE = 48;
/** The ground at the door and in the yard must have loaded before the gym is raised (a visitor is set on its floor). */
const DOOR_POINTS = [[0, 0], [0, PLAN.yard]];
/** Spacing (blocks) of the points over the whole gym's ground (dx, dz from the door, dz north) whose natural height sets the gym's floor: the middle of their heights, so a pond or a gully under a few points does not lift or sink it. */
const SAMPLE_STEP = 6;
const SAMPLES = [];
for (let dz = PLAN.yard; dz <= PLAN.arenaEnd; dz += SAMPLE_STEP) for (let dx = -PLAN.half; dx <= PLAN.half; dx += SAMPLE_STEP) SAMPLES.push([dx, dz]);

/** The gym sites: {id, gym, x, z} with (x, z) the middle of the front door. Each region row names its gym. */
export const GYM_SITES = REGIONS.filter(r => r.kind === "gym").map(r => {
  if (!GYMS[r.gym]) throw new Error(`buddy gyms: region ${r.id} names an unknown gym "${r.gym}"`);
  return {id: r.id, gym: r.gym, x: r.at[0], z: r.at[1]};
});

/**
 * Pure function. The middle value of a list of numbers (the lower middle for an even count).
 * @example median([64, 70, 63, 90, 65]) // 65
 * @example median([4, 1, 3, 2]) // 2
 */
export const median = xs => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];

/** Query. The floor height of a gym site: the middle of the natural ground under the whole gym (terrain.surfaceY, so it does not depend on what has loaded). */
export function floorOf(world, site) {
  return median(SAMPLES.map(([dx, dz]) => world.terrain.surfaceY(site.x + dx, site.z - dz))) + 1;
}

/** The gym sites of a running world: built, then peopled, once each per session. */
export class GymSites {
  constructor(game) { this.g = game; this.built = new Map(); this.peopled = new Set(); this.toYard = new Set(); this.inside = null; } // built: site id -> the gym's painter; toYard: demo visitors still to stand in a yard; inside: the gym site the player stands in

  /** Query. Whether the world is the home world of the universe, where the gym sites stand. */
  get here() { const g = this.g; return !g.ages.id && (g.ages.homeSeed ?? g.seed) === UNIVERSE_SEED; }

  /**
   * Command. Builds a site's gym when the land by its door has loaded; a player standing on its ground is set on its floor, or, with
   * `toYard`, in its yard facing the door (the gym demos). Returns whether it is built.
   */
  raise(site, toYard = false) {
    const g = this.g, b = g.player.body, y = floorOf(g.world, site);
    if (DOOR_POINTS.some(([dx, dz]) => g.world.topY(site.x + dx, site.z - dz) < 0)) return false; // the land by the door has not loaded: a visitor set down there would fall
    this.built.set(site.id, buildGym(g, {x: site.x, y, z: site.z}, GYMS[site.gym]));
    if (toYard) { g.player.teleport(site.x + 0.5, y, site.z + DOOR_AHEAD + 0.5); g.player.yaw = 0; g.player.pitch = 0; }
    else if (onGym(site, b.x, b.z)) g.player.teleport(b.x, y, b.z);
    return true;
  }

  /** Command. Builds a gym the player has come near once the land by its door has loaded, places its people once all its land has loaded, and says its name on the way in. */
  update() {
    const g = this.g, b = g.player.body;
    if (g.loading || g.needsGround || !this.here) return;
    const inside = GYM_SITES.find(s => this.built.has(s.id) && onGym(s, b.x, b.z))?.id ?? null;
    if (inside !== this.inside) { this.inside = inside; if (inside) g.say(NAMES[GYM_SITES.find(s => s.id === inside).gym]); }
    for (const site of GYM_SITES) {
      if (this.peopled.has(site.id)) continue;
      const p = this.built.get(site.id);
      if (!p) { if (Math.hypot(b.x - site.x, b.z - site.z) <= WAKE && this.raise(site, this.toYard.has(site.id))) this.toYard.delete(site.id); }
      else if (landReady(g.world, p.o)) {
        this.peopled.add(site.id);
        GYMS[site.gym].people(p, g);
      }
    }
  }

  /** Command. Leaving the world: the next session raises its gyms again (their people; the blocks are saved). */
  clear() { this.built.clear(); this.peopled.clear(); this.toYard.clear(); this.inside = null; }
}

/**
 * Command. Adds the gym demos' builds to the light engine (light/workshop.js BUILDS, run once the world is playable): each raises its gym at
 * once and stands the visitor in the yard facing the door, wherever the game settled them; while the land by the door is still loading,
 * the next step that finds it loaded does both.
 */
export function registerGymBuilds() {
  for (const site of GYM_SITES) BUILDS[site.gym] = light => { const s = light.g.buddies.sites; if (!s.raise(site, true)) s.toYard.add(site.id); };
}
