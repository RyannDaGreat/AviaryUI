// The built-in demo projects (Demos menu, ?demo=<id>). Each is built from generated media only (GLSL scenes, titles,
// solids, adjustment clips, synthesized music); build() returns plain project JSON quickly, and the music renders
// lazily when the media pool loads the project. Each demo's module loads on first use (its own small chunk). The first
// entry opens by default. `poster`: the second the playhead starts on, a frame that shows what the demo is (frame 0 is often black).
import {fontsReady} from "../engine/titles.js";

/**
 * Pure function. A demo's async build: loads its module and waits for the title fonts (the app loads them lazily,
 * and a title drawn before its font arrives would show a fallback face), then builds the project.
 *
 * @param {() => Promise<object>} load - Dynamic import of the demo module
 * @param {string} name - The module's builder export
 * @returns {() => Promise<object>}
 *
 * @example await demoBuild(() => import("./channelIntro.js"), "buildChannelIntro")() // {name: "Channel intro", …}
 */
const demoBuild = (load, name) => async () => {
  const [module] = await Promise.all([load(), fontsReady()]);
  return module[name]();
};

export const DEMOS = [
  {id: "channel-intro", poster: 4, name: "Channel intro", icon: "mdi:television-play", build: demoBuild(() => import("./channelIntro.js"), "buildChannelIntro"),
    description: "Ten-second synthwave ident: logo pop and spin under a glow, a gold light sweep, a flash and a glitch cut on the hits."},
  {id: "travel-montage", poster: 7.2, name: "Travel montage", icon: "mdi:airplane", build: demoBuild(() => import("./travelMontage.js"), "buildTravelMontage"),
    description: "Ten scenes cut on the beat of a lo-fi track, one warm cinematic grade, push-ins, letterbox, grain and location lower-thirds."},
  {id: "green-screen", poster: 10.2, name: "Green-screen composite", icon: "mdi:account-box-outline", build: demoBuild(() => import("./greenScreen.js"), "buildGreenScreen"),
    description: "A penguin and a gem keyed off green over generated scenes, keyframed moves, a colour match that follows the background."},
  {id: "kinetic-type", poster: 6, name: "Kinetic type", icon: "mdi:format-text-variant", build: demoBuild(() => import("./kineticType.js"), "buildKineticType"),
    description: "Words slam, flip and glitch on the beats of a house track over warped motion backgrounds with aberration hits."},
  {id: "grade-reveal", poster: 8, name: "Grade before/after", icon: "mdi:palette-outline", build: demoBuild(() => import("./gradeReveal.js"), "buildGradeReveal"),
    description: "Flat camera-log scenes, then a full grade (wheels, curves, saturation) on an adjustment layer, revealed by a wipe."},
];
