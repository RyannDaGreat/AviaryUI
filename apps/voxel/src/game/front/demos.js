/**
 * Demos of the Front (demos.js lists them after its own): the campaign from the beach, and one demo per later mission so each can be tried on its own. Each starts the
 * Front at the mission's start line with a soldier's kit: a Buzz Gun and a Ranger Rifle with rounds, bandages, medkits and body armour.
 */
import {ageSeed} from "../ages/catalog.js";
import {seedToInt} from "../noise.js";
import {FRONT_AGE} from "./age.js";
import {frontGenerator} from "./gen.js";
import {MISSIONS} from "./route.js";
import {missionSpot} from "./places.js";
import {KIT} from "./kit.js";

/** The sample world of every demo (the universe seed). */
const SAMPLE = "penguin";

/** Blocks past the start line where a mission's demo starts, when the usual spot (missionSpot's INTO) faces a bank: the Steelfields' line lies in a dip, and eight blocks in the ground rises two blocks within six. */
const DEMO_INTO = {steelfield: 4};

const seed = ageSeed(FRONT_AGE.id, SAMPLE), gen = frontGenerator(seedToInt(SAMPLE));
/** Pure function. A player row at a spot {x, y, z, yaw, pitch}. @example playerAt({x: 1, y: 2, z: 3, yaw: 0, pitch: 0}).spawn // [1, 2, 3] */
export const playerAt = ({x, y, z, yaw, pitch = 0}) => ({x, y, z, yaw, pitch, spawn: [x, y, z]});

/** Pure function. The demo's name for a mission. @example demoName({name: "The Citadel"}) // "The Front: The Citadel" */
const demoName = m => `The Front: ${m.name}`;

export const FRONT_DEMOS = MISSIONS.map((m, i) => ({
  id: i === 0 ? "front" : `front_${m.id}`, name: demoName(m), icon: m.icon,
  blurb: `${m.brief} Mission ${i + 1} of ${MISSIONS.length} of a linear campaign: soldiers shoot back, so dodge and weave.`,
  get spec() { return {name: demoName(m), seed, mode: "survival", give: KIT, time: FRONT_AGE.look.time, player: playerAt(missionSpot(gen, i, DEMO_INTO[m.id]))}; },
  subject: {open: true},
}));
