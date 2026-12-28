/**
 * Demos of the underground biomes (demos.js lists them), one per biome. Each starts at a standing spot inside the biome in the sample world,
 * facing open ground. The numbers come from deep/places.js `findBiomeSpot`: a change to a biome's placement or shape can move them; run
 * `node agents/.scratchpad/underground/batch1/find_spot.mjs <biome id>` to find new ones.
 */
import {tierSet} from "../../armor/catalog.js";

/** The sample world's seed (demos.js SAMPLE_SEED; not imported, demos.js imports this file). */
const SAMPLE_SEED = "penguin";
/** Where to start in each biome: [x, y, z, yaw, pitch]; y is the first free block above the floor (the finder's standing spot); the pitch is 0.1 when missing. */
const STARTS = {ash_dunes: [173.5, -975, 276.5, -1.859], lava_delta: [-239.5, -979, -120.5, 1.564], still_cenote: [-306.5, -48, -787.5, 1.0522315490264693], root_mat: [-16.5, -28, 143.5, -3.142], vein_terraces: [638.5, -329, 85.5, -2.2468, -0.1], salt_bed: [-466.5, -211, -232.5, -3.142], moon_meadow: [-493.5, -561, -525.5, 1.5606154212128216], hanging_caps: [-155.5, -542, 100.5, 0, 0.5], ember_orchard: [-154.5, -688, 923.5, 1.563, 0], column_hall: [-267.5, -833, -183.5, -1.565],
  crystal_garden: [463.5, -480, -472.5, 0.785], geode_field: [201.5, -441, 343.5, 0], glowcap_forest: [-648.5, -632, 245.5, -1.26, 0.45], spore_maze: [-66.5, -489, -360.5, -3.075],
  magma_field: [1661.5, -713, 775.5, 1.096], lava_lakes: [-249.5, -807, 201.5, -0.505], drowned_galleries: [713.5, -69, -366.5, 1.249], dripstone_grove: [786.5, -174, -98.5, -0.018],
  clay_beds: [-67.5, -135, -112.5, 1.5707963267948966], lodestone_mass: [-256.5, -295, 709.5, -2.5654, 0.25], sinter_springs: [-199.5, -728, -350.5, 0.4012], glass_hollows: [-532.5, -703, 512.5, 1.026],
  ash_plains: [320.5, -975, 1762.5, 1.56], rib_halls: [-282.5, -978, 190.5, 2.916, 0.25], ember_spires: [344.5, -981, -877.5, -2.544], lava_falls: [12.5, -973, 344.5, -0.25, 0.4],
  cinder_shoals: [92.5, -954, -68.5, 0.021], long_drips: [711.5, -953, -20.5, 0], glass_spires: [152.5, -961, 519.5, 1.571]};
/** The look-up of a start that gives no pitch of its own: a little above level. */
const START_PITCH = 0.1;
/** What a visitor wears: a lamp cap with iron. */
const WEAR = ["lamp_cap", ...tierSet("iron").slice(1)];
/** Kit for the Ash Dunes: light, food, a sword, bandages, a spade and stone to stand on (the worm cannot reach you on rock). */
const ASH_KIT = [["iron_sword", 1], ["iron_spade", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["stone", 32], ["hand_lantern", 1]];

/** Kit for the Lava Delta: light, food, a sword, bandages, stone and two pails of water to cap lava with, and the Ash Mantle (heat gear from the Ash Dunes' loot) to try on against the eel. */
const DELTA_KIT = [["iron_sword", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["stone", 64], ["water_pail", 2], ["hand_lantern", 1], ["ash_mantle", 1], ["ox_horn", 6], ["hide", 8], ["ashbloom", 8]];

/** Kit for the Still Cenote: light, food, a sword, bandages, a boat-free swim (the Pearl Cap helps under water) and torches for the dark lake. */
const CENOTE_KIT = [["iron_sword", 1], ["iron_pickaxe", 1], ["iron_spade", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1], ["pearl_helm", 1], ["copper_ingot", 4]];

/** Kit for the Root Mat: a hatchet for the roots (they are wood), a sword for the beetles, light and food. */
const ROOT_KIT = [["iron_sword", 1], ["iron_hatchet", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1]];

/** Kit for the Vein Terraces: an iron pick (it cuts lodestone), light, food, a sword, four copper lumps to drop where a packrat can see them and six gold nuggets to feed the rockjaw. */
const VEIN_KIT = [["iron_sword", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1], ["copper_lump", 4], ["gold_nugget", 6]];

/** Kit for the Salt Mine Cathedral: a sword for the scorpion and golem, a pick to test the dark crust, light, food, planks to bridge a pit, and a pail for the brine lake. */
const SALT_KIT = [["iron_sword", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1], ["grilled_chop", 4], ["oak_planks", 16], ["water_pail", 1]];

/** Kit for the Moon Meadow: shears for the capbacks, a bow-free kit (nothing here hunts you), food and light. */
const MEADOW_KIT = [["shears", 1], ["iron_sword", 1], ["torch", 16], ["trail_loaf", 8], ["bandage", 4], ["hand_lantern", 1]];

/** Kit for the Hanging Caps: a sword and bandages for the jelly, light and food. */
const CAPS_KIT = [["iron_sword", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1]];

/** Kit for the Ember Orchard: a sword, light, food and bandages, the Ash Mantle against the heat near the pools, and hide, a kiln and a workbench to turn the fruit into jam and a hood. */
const ORCHARD_KIT = [["iron_sword", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1], ["ash_mantle", 1], ["hide", 6], ["kiln", 1], ["workbench", 1]];

/** Kit for the Column Hall: a slag pick (it cuts hex stone), a sword for the guardians and the adder, light, food, bandages, and loose rubble to lure a slag grub. */
const HALL_KIT = [["slag_pickaxe", 1], ["iron_sword", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1], ["rubble", 12], ["ash_mantle", 1]];

/** The basics of a visit to the cave layers: a sword, a pick, light, food and bandages. */
const BASICS = [["iron_sword", 1], ["iron_pickaxe", 1], ["torch", 32], ["trail_loaf", 8], ["bandage", 6], ["hand_lantern", 1]];

/** Kit for the Crystal Garden and the Geode Field: the basics (the pick breaks crystal and cracks geodes); the crystal gives its own light. */
const CRYSTAL_KIT = [...BASICS, ["iron_spade", 1]];

/** Kit for the Glowcap Forest: the basics and a hatchet for the small mushroom trees. */
const FOREST_KIT = [...BASICS, ["iron_hatchet", 1]];

/** Kit for the Spore Maze: the basics, glow sticks to mark the turns because the passages all look alike, and a hatchet (it cuts hedge) for the one who gives up. */
const MAZE_KIT = [...BASICS, ["glow_stick", 16], ["iron_hatchet", 1]];

/** Kit for the lava caves of the Basalt Deep (Magma Field, Lava Lakes): the basics, stone and two pails of water to cap lava with, and the Ash Mantle against the heat. */
const LAVA_CAVE_KIT = [...BASICS, ["stone", 64], ["water_pail", 2], ["ash_mantle", 1]];

/** Kit for the Drowned Galleries: the basics, a spade for the clay, the Diving Helm (breath lasts longer) and Fin Boots (swim faster) to put on. */
const DROWNED_KIT = [...BASICS, ["iron_spade", 1], ["diving_helm", 1], ["fin_boots", 1], ["glow_stick", 16]];

/** Kit for the Clay Beds: a spade (it cuts clay, gravel and dirt fast), the basics and rope for the holes. */
const CLAY_KIT = [["iron_spade", 1], ...BASICS, ["rope", 12]];

/** Kit for the Lodestone Mass: the basics (an iron sword and pick, which the Mass pulls out of your hand), a frostgem pick that it leaves alone and still cuts lodestone, a wood pick and four iron lumps to watch the pull. */
const LODE_KIT = [...BASICS, ["frostgem_pickaxe", 1], ["wood_pickaxe", 1], ["iron_lump", 4]];

/** Kit for the Underworld regions: the basics, stone to build a safe standing place and two pails of water to cap lava with, and the Ash Mantle against the heat. */
const UNDERWORLD_KIT = [...BASICS, ["stone", 64], ["water_pail", 2], ["ash_mantle", 1]];

/** Kit for the Ember Spires: the Underworld kit, the Ember Coat for the lava round the city, a hang glider for the way off the deck, and slag and coal to sell to the smith. */
const SPIRES_KIT = [...UNDERWORLD_KIT, ["ember_coat", 1], ["hang_glider", 1], ["torch", 8], ["coal", 6], ["slag_chunk", 6]];

/** Kit for the Cinder Shoals: the Underworld kit and bridge rolls to cross a trough of lava, with the Ember Coat against the vents. */
/** Kit for the Lava Lakes and the Magma Cave: the Underworld kit and the Ember Coat against the heat of the lava. */
const HEAT_KIT = [...UNDERWORLD_KIT, ["ember_coat", 1]];

const SHOALS_KIT = [...UNDERWORLD_KIT, ["bridge_roll", 4], ["ember_coat", 1]];

/** Kit for the Rib Halls: the Underworld kit, a little iron, bone and an Ember Coat for the walk to the heart. */
const RIBS_KIT = [...UNDERWORLD_KIT, ["iron_ingot", 4], ["bone", 6], ["ember_coat", 1]];

/** Pure function. A demo row at a biome's start. @example demo("ash_dunes", "Ash Dunes", "mdi:weather-windy", "...", 0.3, []).spec.player.y // -964 */
const demo = (id, name, icon, blurb, time, give) => {
  const [x, y, z, yaw, pitch = START_PITCH] = STARTS[id];
  return {id, name, icon, blurb, spec: {name, seed: SAMPLE_SEED, mode: "survival", time, give, wear: WEAR, player: {x, y, z, yaw, pitch}}, subject: {open: true}};
};

export const UNDERGROUND_DEMOS = [
  demo("ash_dunes", "Ash Dunes", "mdi:weather-windy", "Dunes as tall as towers under a soft grey haze, with a flat basin at the middle where the bones of a dune worm lie: a long neck, a skull and the arches of its spine, and a hoard chest between the ribs. Half-buried gates, towers and a giant stone head stand in the sand. Every few minutes an ash storm blows through: get behind a wall, or it pushes you along. Ash oxen graze the ashbloom. A line of dust running at you is a dune worm: when the ground rumbles, step onto rock.", 0.3, ASH_KIT),
  demo("ash_plains", "Ash Plains", "mdi:tree-outline", "A flat grey plain under a low haze, with a forest of trees turned to stone, broken and fallen. At the middle lies an old battlefield: a war automaton of rusted iron as tall as a tower, kneeling on its planted sword, with siege towers and wrecked engines round it and skulls on stakes. Climb the ash ramp up its back into its chest: a hoard chest stands there. Ash wraiths drift out of the haze at you: they keep away from light, so keep a torch in hand.", 0.3, ASH_KIT),
  demo("lava_delta", "Lava Delta", "mdi:waves", "Lava pours from a smoking mound in the middle and spreads out in braided channels between banks of black slate, then cools to a crust on the plain at the rim. The black plates over the lava give way a second after you step on them: run across, or keep to the slate. A glowing school runs the channels at dawn, and the magma eels follow it. Stay three blocks from the lava, or wear the Ash Mantle.", 0.02, DELTA_KIT),
  demo("still_cenote", "Still Cenote", "mdi:water", "A cenote: a collapsed sinkhole with a column of sunlight falling down a chimney of roots and soil into a perfectly clear pool. Take the ladder down the cliff. A stepped stone temple stands on the bed with urns and gold plates on its tiers, and its top is a dry platform in the beam, with an altar, a chest and a guardian. An underwater tunnel on the far side leads to a hidden air chamber. Pearl clams sit on the bed and a glimmer pike patrols the dark. Three pearls and two copper make a cap that lets you breathe longer.", 0.3, CENOTE_KIT),
  demo("root_mat", "Root Mat", "mdi:tree", "A low hall under the forest: the roof is a mat of roots, vines hang to the peat floor, and puddles stand in the hollows. Beetles feed on the litter and snare roots lie across the floor. Cut the roots with a hatchet and spin them into rope.", 0.3, ROOT_KIT),
  demo("vein_terraces", "Vein Terraces, Gold Mine", "mdi:layers-triple", "A round pit of terraced walls, striped in gold, silver, copper and iron ore, with ramps that wind down ring by ring to a giant gold nugget in timber scaffolds. Climb the ladders to the catwalk and the bridge to the nugget. Orebeetles eat lichen and leave ore pellets, a packrat takes any ore you drop, and a rockjaw eats gold nuggets: drop one in front of it, and hit it while it chews.", 0.3, VEIN_KIT),
  demo("salt_bed", "Salt Mine Cathedral", "mdi:grain", "An old salt mine cut like a church, as at Wieliczka: a long carved nave with salt chandeliers, and at its end a domed chapel with saints in the walls and a great saint behind the altar. The altar holds the miners' hoard, and the last statue there is a salt golem: it sleeps until you come near. A brine lake lies off the nave: water melts salt, so lead the golem into it, or fill the pail there and pour it over the golem. Rail tunnels with carts lead off the nave, and pits under thin crust lie in the grotto across the water.", 0.3, SALT_KIT),
  demo("moon_meadow", "Moon Meadow", "mdi:flower-tulip", "A hidden meadow with a Moon: a glowing ball in the cavern roof pours a beam of pale light onto a round pond. An island in the pond holds a ruined pavilion and a picnic that someone left behind: stepping stones lead out to it, and the hamper holds food. It is night, so the moonflowers are open; by day they shut, and the moonpetals make tea and lamps. Capbacks graze in herds: shear one and it only looks surprised. Nothing here hunts you, but at dusk an owl comes down for the hares.", 0.7, MEADOW_KIT),
  demo("hanging_caps", "Hanging Caps, Upside-Down Mushroom Forest", "mdi:mushroom", "A tall dark hall with a forest growing from its roof: giant caps, each wider than a house, hung on thick stems, with glowing gills under every one. Climb a glow strand up to the tops of the caps and walk the canopy, or press Sprint on a strand to leap across to the next cap. The strands end on landing pads of spring caps. A few big crown caps carry a chest. Sloths graze the floor, and a clear blob that is taller than it was a moment ago is a cap jelly about to leap.", 0.3, CAPS_KIT),
  demo("column_hall", "Column Hall, Giant Pillar Temple", "mdi:pillar", "A buried temple of colossal columns, like the great halls of Karnak: a hundred-block avenue of fire bowls to a gate, then rows of fluted columns taller than a church under a coffered roof, shafts of light between them, and pairs of stone guardians along the way. At the far end a sanctum holds a sealed sarcophagus. Press the four glyph plinths in the order carved on the wall to open it. The Sun Crown is inside, and taking it wakes the guardians.", 0.3, HALL_KIT),
  demo("ember_orchard", "Ember Orchard, Burning Trees", "mdi:fire", "An orchard of burning trees on warm ash soil: black trunks, crowns of ember leaves with flames on top and glowing fruit underneath, in rows round small lava pools. One Mother Tree as thick as a house burns under a dome in the middle, with a fire-keeper's stall at its foot. Pick the ember fruit (a bud grows back in a minute or two), sell it to the keeper, cook it into jam at a kiln or sew it into a heat hood. Stay out of the flames on the ground. Ember elk charge when cornered.", 0.3, ORCHARD_KIT),
  demo("crystal_garden", "Crystal Garden, Crystal Flower Garden", "mdi:diamond-stone", "A tended garden of crystal under a high roof. Pale paths run between square beds with brick edging: clipped crystal trees, rows of crystal flowers in two colours, ponds with causeways, lamp posts at the corners. Now and then a house of crystal and glass with a tree growing in it. A small crystal gardener walks the beds and plants whatever is missing: break a flower and watch it come back.", 0.3, CRYSTAL_KIT),
  demo("geode_field", "Geode Field, Cracked Geodes", "mdi:egg-outline", "A wide plain under a high roof, with half-buried geodes as big as houses: some sealed, some cracked down the side with crystal glowing inside, some lying open like a cut geode. Loose geodes lie on the ground. Right-click one to tap it: a dull knock is rock, a ring is crystal, a deep ring that goes on is a find. Crack the good ones with a pick.", 0.3, CRYSTAL_KIT),
  demo("glowcap_forest", "Giant Mushroom Forest", "mdi:forest", "A hall of giant mushrooms in a village of gnomes. Caps a dozen blocks across stand on stalks as tall as towers: climb the spiral of shelf steps round a stalk and the ladder through the cap, or hop up on the pink springy caps. Two rivers glow from the bed, clouds of spores drift over the ground, and in the middle stands the ancient mushroom tree: go in at the door, take the stair round inside it, and find the chest in its crown.", 0.3, FOREST_KIT),
  demo("spore_maze", "Spore Maze, Hedge Maze", "mdi:grid", "A hedge maze of fungus, as tall as a house, under a cave roof. One gap in the outer wall, long winding passages, dead ends with a basket or two in them, and a violet haze that slows you and makes your head swim. The glowing cap of the Old Cap shows over the hedges: that is the middle. Inside it are a chest and the Maze Keeper, who spits spores. Mark your turns with glow sticks.", 0.3, MAZE_KIT),
  demo("magma_field", "Magma Cave", "mdi:volcano", "A flat black plain under a low roof, cracked all over and glowing in the cracks, with a canyon of lava across the middle. The ground erupts: a seep smokes and rumbles, then throws lava on everything round it. Step away at the rumble. Three bridges of crust cross the canyon and give way a second after you step on them, so run. Slabs of crust on the plain that lift and glow are crawlers: step aside.", 0.3, HEAT_KIT),
  demo("drowned_galleries", "Flooded Caves", "mdi:diving-scuba", "A cave-diving system. You start at a dive camp on a dry shore. Follow the rope line under the water: an old diving bell with air inside, a great cavern with a sunken ship (its captain's cabin still holds air), a garden of pillars where morays lie in the wall holes, an angler hanging its lantern in a deep pit, and a drowned vault of treasure at the end of a narrow squeeze. Air domes and chimneys along the way let you breathe. Put on the Diving Helm for four times the breath, and the Fin Boots to swim faster.", 0.3, DROWNED_KIT),
  demo("dripstone_grove", "Dripstone Grove, Stalactite Cave", "mdi:water-outline", "A limestone show cave under a hall as tall as a tower. A clear lake in front of you, a stair of rimstone pools coming down under a flowstone waterfall, giant stalagmites, stalactites and columns, and curtains of flowstone on the roof. A narrow passage in the south-east leads to a round chamber of cave pearls: take a Tide Pearl from each pool, and three make a Pearl Helm. Listen for the drops.", 0.3, BASICS),
  demo("clay_beds", "Clay Beds", "mdi:shovel", "A potters' valley: terraced banks of red, ochre, white and blue clay step up on both sides of a flat floor. At the head of the valley a brick kiln with a chimney up to the roof is still burning, and the potters' yard in front of it sells pots and bricks. Clay pits are sunk into the floor; their walls show every colour. Dig them with the spade, take the clay to the potter, or fire four of a colour in a kiln for a hard tile", 0.3, CLAY_KIT),
  demo("lodestone_mass", "Lodestone Mass, Magnet Cave", "mdi:magnet", "A dome cavern with a lump of lodestone the size of a house hanging in the air, and iron needles standing round it like filings round a magnet. It pulls iron: drop an iron lump and watch it fly up and stick, then walk in with the iron pick in your hand. Swap to the frostgem pick, which it leaves alone, and the chest on the floor under it is yours.", 0.3, LODE_KIT),
  demo("sinter_springs", "Hot Spring Cave, Sinter Terraces", "mdi:hot-tub", "A hot-spring cave built after Pamukkale and the Grand Prismatic Spring. Nine terraces of white travertine step down in pools under a high dome. The colour of the crust under the water is its heat: teal and green are warm and heal you, yellow, orange and rust scald. The Great Spring has rings of colour round the Old Gusher: it rumbles for eight seconds, then throws a column of scalding water up to the roof, about every minute and a half. A ruined bathhouse stands behind the spring, with a warm bath, a chest and a keeper who trades. A stair runs down the side of the terraces.", 0.3, BASICS),
  demo("glass_hollows", "Glass Hollows, Lightning Glass Cave", "mdi:flash", "A desert that was buried and then fused into glass by one old storm. Fulgurite tendrils hang from the roof, tall glass spires stand on frozen dunes, and three glass bridges cross a moat to an island with the Bolt, a column of lightning frozen in glass. Prisms split its light into rainbows. Right-click the coloured rods of the glass harp to play it, and any glass creature that carries the note you play shatters. Two glass scorpions guard the chest. Start on the island.", 0.3, BASICS),
  demo("lava_lakes", "Lava Lakes", "mdi:ferry", "A still sea of lava under a dome of rock, with black islets in it and a lighthouse on the island in the middle. Obsidian rafts shuttle from dock to dock on a timer: step on when one is in, ride it across, step off at the next pad. Lava skates rise under the raft and throw you: stand in the middle, or wear heat gear. The lamp room at the top of the lighthouse holds a hoard chest.", 0.3, HEAT_KIT),
  demo("lava_falls", "Lava Falls", "mdi:waterfall", "Lava pours from the roof in ropes and wide curtains, some a dozen blocks across, and the sea under them boils white where it lands. A curtain falls without a sound until it hits. Stay back from the foot of one.", 0.3, UNDERWORLD_KIT),
  demo("rib_halls", "Rib Halls, Giant Skeleton", "mdi:skull-outline", "The inside of something dead and enormous, lying on its back over a sea of lava. A road of bone runs 150 blocks between ribs as tall as houses, past lungs of sinew, to a heart that still beats: you can hear it and feel it, and red motes puff out each time. The Rib Warden keeps the heart. It takes double damage just after the thump and almost none the rest of the beat, so wait for the thump, hit, step back. A skull with red eyes at the far end holds a hoard chest. Warden ribs and sinew make a Rib Cuirass.", 0.3, RIBS_KIT),
  demo("ember_spires", "Ember Spires, Spire City", "mdi:castle", "A city of fire-folk on a tower of black glass in the middle of the lava sea. You start on the long causeway that leads to it. Three red updrafts rise from vents on the foot island: stand in one and the heat carries you up to the deck, 30 blocks over the lava, where a forge burns and the spire smith sells slag steel and hang gliders. Six thin spires ring the deck, joined to it by rope bridges with lamps on posts, and Cinder Bats roost on the platforms. They dive at a lamp and drop slag. A crown of lamps burns on top of the Great Spire.", 0.3, SPIRES_KIT),
  demo("cinder_shoals", "Cinder Shoals", "mdi:volcano-outline", "Black cinder dunes with lava lying in the troughs between them. Ember vents hiss on the crests: steam first, then a column of fire that burns and throws you up. Learn the hiss and step off, or time one and ride it over a trough. A great cone stands in the middle with a geyser on top. Cinder hoppers crouch before they leap: step aside.", 0.3, SHOALS_KIT),
  demo("long_drips", "Long Drips", "mdi:arrow-collapse-down", "The roof hangs thick with cones of black rock, some longer than a tree, some long enough to reach the islands under them and stand as black columns. Every drop that falls echoes under the roof. Walk in under them and look up.", 0.3, UNDERWORLD_KIT),
  demo("glass_spires", "Glass Spires", "mdi:needle", "Thin needles of coloured glass stand on the islands in the lava, taller than a house, and the colour changes every few blocks of height. You can see the lava glow through them. Right-click one and it rings.", 0.3, UNDERWORLD_KIT),
];
