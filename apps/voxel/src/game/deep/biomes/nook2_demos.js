/**
 * Demos of the second set of nooks (deep/biomes/nooks2.js), one each. Every start is the Places spot of its biome in the sample world (deep/places.js `findBiomeSpot`);
 * tests/caves290_nooks2.mjs checks that it still is. A change to a nook's placement or shape can move the spot: run the test and copy the spot it prints.
 */
import {demoAt, BASICS} from "./nook_demos.js";

/** Where to start in each nook: [x, y, z, yaw]; y is the first free block above the floor. */
const STARTS = {
  flooded_cathedral: [85.5, -107, -19.5, -1.5475], crystal_geode_hall: [-750.5, -252, -468.5, 2.533], root_caverns: [-93.5, -80, -293.5, 1.835],
  clockwork_ruins: [245.5, -586, -324.5, -1.864], sunken_library: [-88.5, -136, -437.5, 0.383],
};
const nookDemo = (...row) => demoAt(STARTS, ...row);

export const NOOK2_STARTS = STARTS;
export const NOOK2_DEMOS = [
  nookDemo("flooded_cathedral", "Flooded Cathedral", "mdi:church", "A drowned cathedral in an underground lake: a tower with a bell, a nave of pointed arches, stained glass that lights the water, an organ you can play, a crypt below and a bishop at the altar. Start on the causeway.", BASICS),
  nookDemo("crystal_geode_hall", "Crystal Geode Hall, Giant Geode Cave", "mdi:diamond-stone", "The inside of a giant geode: a hollow crystal dome 200 blocks wide, with crystal spears as tall as towers and a glass crystal tree in the middle that throws six coloured beams across the hall. Right-click a crystal to ring its note. Right-click the glass heart, and it sings a tune: play it back on the crystals and the sealed vault on the dais opens, kept by a prism golem.", BASICS),
  nookDemo("root_caverns", "Root Caverns, World Tree Roots", "mdi:tree", "The underside of a world tree: great roots like pillars, each with a stair of ledges you can climb to the roof, pools of warm sap that heal you, glowing root fruit, and in the middle the hollow Heart of the tree, where the Heartwood Warden drinks the sap to heal itself. Tunnels in the rim have rotten roots that fall in a chain when you step on them.", BASICS),
  nookDemo("clockwork_ruins", "Clockwork Ruins", "mdi:cog", "A round hall as wide as a village with a brass clock tower in the middle. Ten big gears turn in a ring round it and carry you across the pit, a pendulum swings over the outer floor, steam vents throw you up, and brass guards stand still till you come near. Turn the three dials to open the vault.", BASICS),
  nookDemo("sunken_library", "Sunken Library", "mdi:bookshelf", "A magic library like a wizard school's: a round hall under a dome with five floors of bookshelves round an open well, long naves of books, and moving staircases that swing across the well. A librarian trades at the desk. Part of the ground floor is under water.", BASICS),
];
