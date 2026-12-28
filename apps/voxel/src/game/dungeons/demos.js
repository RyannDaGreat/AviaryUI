/**
 * Demos of the dungeons (DEMO RULE: each starts somewhere worth looking at). Each places one dungeon in the sample world with a structure
 * request (kind.js `forced`) at a spot where its kind's ground is, and starts in front of its shrine door. The starts are fixed numbers:
 * tests/dungeons.mjs checks that they still match the request's site (agents/.scratchpad/voxel_dungeons/demo_spots.mjs finds new ones).
 */
import {KIND_NAME} from "./constants.js";
import {tierSet} from "../armor/catalog.js";

const SAMPLE = "penguin";
/** Kit of a dungeon visit: light, food, bandages, a sword (the sand bag for the plinth waits in the treasure chamber). */
const KIT = [["torch", 16], ["trail_loaf", 6], ["bandage", 4], ["iron_sword", 1]];
/** What a visitor wears. */
const WEAR = tierSet("hide");

/** Per kind: the site's entrance (x, z, the request), and the start in front of the shrine door (shrineSpot of that site). */
const SITES = {
  vine: {at: [-750, -731], start: {x: -749.5, y: 52, z: -719.5, yaw: 0, pitch: 0}, time: 0.32},
  sand: {at: [1014, 310], start: {x: 1003.5, y: 51, z: 310.5, yaw: -Math.PI / 2, pitch: 0}, time: 0.4},
  crypt: {at: [434, -1489], start: {x: 434.5, y: 41, z: -1477.5, yaw: 0, pitch: 0}, time: 0.62},
  anvil: {at: [-1723, -479], start: {x: -1722.5, y: 79, z: -467.5, yaw: 0, pitch: 0}, time: 0.3},
  wind: {at: [-84, -1614], start: {x: -94.5, y: 88, z: -1613.5, yaw: -Math.PI / 2, pitch: 0}, time: 0.5},
  frost: {at: [1119, -3104], start: {x: 1119.5, y: 39, z: -3114.5, yaw: -Math.PI, pitch: 0}, time: 0.36}, // in the winter lands (seasons.js): the old site by the Old Lands is summer now
  mine: {at: [-484, 259], start: {x: -483.5, y: 52, z: 248.5, yaw: -Math.PI, pitch: 0}, time: 0.45},
  fort: {at: [400, 14], start: {x: 400.5, y: 53, z: 3.5, yaw: -Math.PI, pitch: 0}, time: 0.35},
  sewer: {at: [218, -308], start: {x: 218.5, y: 47, z: -296.5, yaw: 0, pitch: 0}, time: 0.55},
};

/** Pure function. A demo of one kind's dungeon. */
const demo = (id, kindId, name, icon, blurb) => {
  const s = SITES[kindId];
  return {
    id, name, icon, blurb,
    spec: {name, seed: SAMPLE, mode: "survival", time: s.time, give: KIT, wear: WEAR, extras: [{kind: KIND_NAME, x: s.at[0], z: s.at[1], dungeon: kindId}], player: s.start},
    subject: {at: [s.at[0] + 0.5, s.start.y + 3, s.at[1] + 0.5], within: 16},
  };
};

export const DUNGEON_DEMOS = [
  demo("vine_temple", "vine", "The Vine Temple", "mdi:pillar", "An overgrown shrine in a mossy wood with a stair going down. Below: dart walls, cracked floors, a chasm you cross on hanging vines, and a relic on a plinth that does not like being lifted. Look for the sand bag."),
  demo("sand_tomb", "sand", "The Sand Tomb", "mdi:pyramid", "A sunken tower among the dunes with obelisks at its corners. Below: floors that crack, blades that swing across the halls, darts, and a tall hall that fills with sand once you find its lever."),
  demo("drowned_crypt", "crypt", "Bog Crypt", "mdi:grave-stone", "A crypt tower in the bog at dusk, bones on its steps. Below: spike floors, cracked tiles over pits, darts, and a passage you can only cross by diving under the water."),
  demo("anvil_vault", "anvil", "Ram Trap Vault", "mdi:anvil", "A bronze-banded vault door high in the peaks. Below: iron rams that grind across the halls in a steady beat, darts, spike floors, and a hall of four levers whose answer is written in lamps on the opposite wall."),
  demo("wind_temple", "wind", "The Wind Temple", "mdi:weather-windy", "White marble posts on a high summit around a square stair down. Below: floors that crack, grilles whose air lifts you where you cannot jump, swinging blades, and a hall you cross by riding three updrafts over a high wall."),
  demo("frost_catacomb", "frost", "The Frost Catacomb", "mdi:snowflake", "A snowed-in door between two ice-capped obelisks on the frozen shelf. Below: icicles that crack and fall on whoever stops, ice floors that carry you past the edge, darts, and a frozen cascade over a pool crossed on ledges."),
  demo("lost_mine", "mine", "The Lost Mine", "mdi:pickaxe", "A timbered adit in a dry hollow, a cart rail running into the dark. Below: darts, cracked floors over pits, swinging blades, a chasm to cross, and the Ore Maw at the bottom."),
  demo("ruined_bastion", "fort", "Ruined Gatehouse Dungeon", "mdi:castle", "A broken gatehouse on the plains with a stair going down. Below: darts, iron rams, spike floors, a hall of levers, and the Bastion Marshal in the vault."),
  demo("old_sewer", "sewer", "The Old Sewer", "mdi:pipe", "A rusted grate on low ground, a stair down. Below: cracked floors, spikes, blades, a hall that floods, and the Culvert Behemoth in the vault."),
];

export {SITES};
