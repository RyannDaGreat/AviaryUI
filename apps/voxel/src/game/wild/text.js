import {SETTLE_LINES} from "./more_places.js";
import {FEN_LINES} from "./fen_hermit.js";
import {KEEPER_LINES} from "./vivid_keepers.js";
import {RACE_LINES} from "./races.js";

/**
 * What a wild place says when you right click it with an empty hand (inspect/text_wild.js registers each as `wild:<key>`). One entry per type of wild/index.js WILD:
 * tests/wild.mjs fails for a type with no lines. Short, plain, a little dry, like the other places.
 */
export const WILD_LINES = {
  ...SETTLE_LINES,
  ...FEN_LINES,
  ...KEEPER_LINES,
  ...RACE_LINES,
  salt_pan: ["A salt pan. The water left a long time ago and took nothing with it but the colour.", "The cracks are even. Somebody tidy made them, and it was the sun."],
  bamboo_highland: ["A bamboo highland. It is louder than it looks: the stalks talk to each other all day.", "Someone keeps the path clear and the lanterns lit, and never gets seen."],
  fungal_bog: ["A bog under giant toadstools. Wet, warm, and every cap is a small roof for something.", "The plank walk is old but holds. Stay on it."],
  painted_hoodoos: ["Hoodoos. The soft rock went and the hard rock stayed, and each stayed in its own colours.", "Every pillar wears a hat it did not choose."],
  sinter_terraces: ["Terraces of warm water, each pool a step above the next. The rims are crusted cream, orange and white.", "The water is warm in the middle and cool at the edge. Nobody planned it, and it is exactly right."],
  elder_grove: ["An elder grove. These trees were old before anyone here could count.", "The stones in the ring are soft with moss. They were set down gently."],
  floating_meadow: ["A meadow with rocks in the air over it. The flowers below look up, and the rocks pretend not to see.", "Nothing holds them up. They were never told to come down."],
  wayside_shrine: ["A wayside shrine. A roof, an urn and a lantern, kept lit by whoever passed last.", "Walkers leave a flower here. The flowers are fresh, and the walkers are not around."],
  trapper_camp: ["A trapper's camp. A tent, a fire, and a rack of hides drying in no hurry.", "The dog looks up, decides you are fine, and goes back to sleep."],
  timber_lookout: ["A lookout in timber. Eight blocks up there is a deck, a rail and a lantern, and more sky than you expected.", "Everyone who climbs it says the same thing: it is further up than it looks."],
  beached_wreck: ["A ship, a long way from any water. The sea went, or the ship did, and neither will say.", "The mast is snapped. The sail still hangs from it, thin as a thought."],
  crashed_ship: ["A copper hull driven into the ground nose first. The metal is still warm in the sun, and green where the weather got in.", "The ground around it is scorched flat. Whatever it was running from, it ran well."],
  ruin_field: ["Old foundations. Four rooms with no roofs and a well in the middle that still holds water.", "The walls come up to your knee, then your chest, then stop. Somebody stopped building, or something did."],
  geyser_field: ["A geyser field. The ground here is thin and the water under it is not patient.", "Step on a white rim and the vent throws you up. Sneak if you would rather stay."],
  rock_pools: ["Rock pools. Each basin is its own small sea, with weed, coral and nothing to say to the next one.", "The water is clear to the sand. Something in the weed is watching you back."],
  cairn_trail: ["A trail of cairns, a few steps apart. Somebody went this way and wanted the next person to find it.", "Add a stone if you like. The last cairn has a lantern, so somebody expects company."],
  glacier_crevasse: ["A crevasse. Blue walls, nine blocks of dark, and a bridge of snow that was fine yesterday.", "The ice makes a sound deep down. It is only settling. Probably."],
  mushroom_ring: ["A ring of toadstools round a mossy stump. Nobody planted them in a circle, and nobody is sure how they got there.", "The moss inside the ring is dry and warm. The grass outside is not."],
  meteor_fall: ["A meteor fall. The crater is round, the rim is thrown up, and the grey stone in the floor is not from here.", "The ground is scorched to a black skirt. It cooled long ago and still looks fresh."],
  fossil_dig: ["A fossil dig. Rope round a pit, a lantern on a post, and a ribcage the size of a house standing in the dirt.", "Whoever dug this stopped in a hurry. The tools are gone and the bones are not."],
  sunken_road: ["A sunken road. Wheels wore it down two blocks, and then the wheels stopped coming.", "The milestone is blank. The road is not: it knows where it goes."],
  tree_village: ["A village in three trees. Decks, a hut, a rope walk, and a ladder that is the only polite way in.", "The people who built this did not like the ground. It showed in everything they made."],
  lava_tube: ["The mouth of a lava tube. Black rock, a round tunnel, and a glow at the back that is not a lamp.", "The floor is warm through your boots. The pit is deeper than the light goes."],
  watch_line: ["A line of watchtowers, all broken in different amounts. They were built to see one another, and they still do.", "The tall one still has a door and a chest. The short ones have a view of the tall one."],
  oasis_town: ["An oasis town. A round pool, four flat roofs, palms for shade, and a stall with its awning up.", "Every door faces the water. It is the one thing the town agreed on."],
  hermit_hut: ["A hermit's hut. Thatch roof, a woodpile, a garden of bushes, and a lantern left at the door in case.", "The chimney is cold today. The hermit is somewhere close and does not want to be asked."],
  abandoned_mine: ["An abandoned mine. A timber portal, a rail with a cart on it, and a tunnel that goes in further than it should.", "The beams hold. The cart rolls if you push it. The chest at the end is still there for a reason."],
  ice_fishing: ["An ice fishing hole, and a hut with a lamp at its door. Two holes are open and nothing is biting.", "The penguins stand about looking sure of themselves. They have never caught anything here either."],
  tide_pools: ["Tide pools. The sea leaves a little of itself in each basin every time it goes out.", "Each pool has a crab, a weed and an opinion about you. The opinions are short."],
  lighthouse: ["A lighthouse in red and white bands. The lamp room at the top is glass all round, and the keeper's cottage is at the bottom, small and warm.", "The ladder is inside. Count the rungs on the way up and you will get a different number than on the way down."],
  stilt_huts: ["Huts on stilts over the shallows, joined by one plank walk. Nets on the walls, crates at the door, a lantern at the end.", "Nobody is home. The tide is, and it comes and goes under the floor like a quiet pet."],
  wreck_beach: ["A ship on its side on the sand. The ribs stand out of its flank and the mast is snapped like a twig.", "The sea brought it in and has not come back for it. The chest is in the hull. It stayed dry. Somehow."],
  sea_cave: ["A sea cave. The mouth is open to the water, and inside is a still pool and a few crystals that glow on their own.", "The sound in here is the sea, slowed down. It is a good place to be quiet for a while."],
  sea_stacks: ["Sea stacks: pillars of rock the water never got round to taking. Some have a tuft of grass on top, like a hat.", "Every one was part of the cliff once. They are the parts that said no."],
  monastery: ["A monastery behind a wall. A chapel, a bell tower, a dormitory, a well and a garden. Everything is stone and everything is swept.", "The bell is up the ladder. Nobody rings it. They say it rings when it wants to be heard, and it is wrong about that rarely."],
  cable_car: ["A cable-car line. A timber station, three gantries in a row and a rope that does not sag as much as you think it should.", "The gondola hangs in the middle of the line. It has been there so long the lantern is part of the view."],
  alpine_hut: ["An alpine hut, stone below and timber above, with a roof steep enough for any snow. The fire outside is for company, not for heat.", "The keeper has a tale for every visitor. Sit on a log and say nothing, and you will get the long one."],
  ruined_convoy: ["Four wagons stopped on a cracked road, and none of them left. One is covered, one is broken, one is on its side and one is black.", "The cold fire is by the road. Whatever stopped them, it stopped them one at a time and they all stayed by the fire first."],
};
