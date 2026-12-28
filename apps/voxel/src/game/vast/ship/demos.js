/**
 * Demos of the ship (demos.js lists them after its own). "Hesper" starts on the bridge of the Hesper of the sample world, facing the window
 * arc. The site was found with agents/.scratchpad/voxel23s/ship/find_site.mjs (seed "penguin": ship origin -1315, -1895; its station under the
 * saucer at y 47); a change to the terrain or the site rules can move it, and `node tests/vast_ship.mjs` says so.
 */
import {placeSpot} from "./site.js";
import {KEEL_Y} from "./kind.js";

/** The Hesper of the sample world: the site's origin (the station is found from it, but the demo needs only the ship). */
export const SAMPLE_SHIP = {x: -1315, z: -1895, keel: KEEL_Y};
/** Morning: the land below is lit. */
const MORNING = 0.18;

const bridge = placeSpot({...SAMPLE_SHIP, station: null}, "bridge");

export const DEMOS = [{
  id: "hesper", name: "Starship Hesper", icon: "mdi:space-station",
  blurb: "Start on the bridge of the survey ship Hesper, 300 blocks over the land. Walk her decks, talk to the crew, look down through the glass floor of the Lantern, and stand on the pad in the beam room to go down to the ground.",
  spec: {name: "Starship Hesper", seed: "penguin", mode: "creative", time: MORNING, player: {x: bridge.x, y: bridge.y, z: bridge.z, yaw: bridge.yaw, pitch: bridge.pitch}},
  subject: {at: bridge.focus.at, within: 30, size: bridge.focus.size},
}];
