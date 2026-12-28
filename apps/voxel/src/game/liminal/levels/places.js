/**
 * Places rows and demos of the Backrooms levels beyond the Yellow Rooms, made from each level's `places` list (registry.js). A row works from
 * anywhere: inside its level it is an ordinary spot; from another world it hands back a `travel` that links into the level and stands the
 * player on the spot (like the Yellow Rooms' rows, ../places.js).
 */
import {LEVELS} from "./registry.js";
import {YELLOW} from "./yellow.js";
import {GROUP} from "../places.js";

/** The sample world of every demo. */
const SAMPLE = "penguin";
/** A demo's subject: a point this many blocks ahead of the start at eye height, within this many blocks, this big. */
const AHEAD = 5, WITHIN = 16, SIZE = 3, EYE = 1.6;
/** Kit: a little food and light. */
const KIT = [["trail_loaf", 4], ["torch", 6]];

/** Pure function. The player block of a spot. @example playerOf({x: 1, y: 2, z: 3, yaw: 0.5, pitch: 0.1}) // {x: 1, y: 2, z: 3, yaw: 0.5, pitch: 0.1} */
const playerOf = s => ({x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0});

/** Pure function. A Places row for a level's spot. */
function row(level, s) {
  return {
    id: `${level.id}:${s.key}`, label: `${level.age.name}: ${s.label}`, group: GROUP, blurb: s.blurb, time: s.time ?? level.age.look.time,
    locate(gen) {
      const spot = {...playerOf(s), exact: true, ...(s.focus && {focus: s.focus})};
      if (gen.age?.id === level.id) return spot;
      return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
        await g.ages.link(level.id, {arrive: spec => ({...spec, player: {...spec.player, ...playerOf(s)}})});
        return `${level.age.name}: ${s.label}`;
      }};
    },
  };
}

/** Pure function. A demo row for a level's spot. Its name starts with "Backrooms: " so the menu says what it is (owner msg 300). */
function demo(level, s) {
  const p = playerOf(s), name = `Backrooms: ${s.name}`;
  return {
    id: `${level.id}_${s.key}`, name, icon: s.icon, blurb: s.blurb,
    spec: {name, seed: `age:${level.id}:${SAMPLE}`, mode: "survival", time: s.time ?? level.age.look.time, give: KIT, player: {...p, spawn: [...level.age.spawn]}},
    subject: s.focus ? {focus: s.focus} : {at: [s.x - Math.sin(s.yaw) * AHEAD, s.y + EYE, s.z - Math.cos(s.yaw) * AHEAD], within: WITHIN, size: SIZE},
  };
}

const OTHERS = LEVELS.filter(l => l !== YELLOW);
export const LEVEL_PLACES = OTHERS.flatMap(l => (l.places ?? []).map(s => row(l, s)));
export const LEVEL_DEMOS = OTHERS.flatMap(l => (l.places ?? []).filter(s => s.demo).map(s => demo(l, s)));
