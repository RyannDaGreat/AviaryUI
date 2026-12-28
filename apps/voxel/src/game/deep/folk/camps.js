/**
 * The camps of the cave folk (roles.js has the folk themselves): which nooks hold a camp, what kind of folk live there, the look and sound of the camp, and what its
 * people say about the place (talk.js says it). Light data only (no items, no shops): the world generator reads it in the worker (site.js).
 */
import {hashString} from "../../shops/standing.js";

/**
 * The camps, by the id of the nook they stand in. `name`: the camp's names (one by its site); `lamp`: the block of its lanterns (its light: gold, brass, green, blue, red);
 * `glow`: the colour of that light (rgb 0..1) for the sparks of a festival (runtime.js); `chime`: the semitones above the base note of the bell it rings now and then (its sound);
 * `oneIn`: one free standing cell of the nook in this many starts a camp (site.js; set by counting camps in the seed's lenses: a lens holds none to a few, and a nook with few flat
 * floors needs a smaller number); `fixed`: the camp is not grown by site.js: the nook's own decorate places its people (the Sunken Library's Circulation Desk); `lines`: what a gnome of the camp says about the place (eight, talk.js picks one by one). Nooks with a nest of their own stay without folk:
 * the Ossuary has its brutes, the Silk Warren its matron.
 */
export const CAMPS = {
  fossil_gallery: {role: "fossil_hunter", names: ["Trowel Rest", "Brush Camp", "Dig Camp"], lamp: "lantern", glow: [1, 0.78, 0.35], chime: 0, oneIn: 500,
    lines: ["We dig slow here. The ribs were there before the hills.", "Do not pry shells from the wall. Brush round, then lift.", "Something big sleeps by the eastern hoard. We leave it be.",
      "Tap the wall. Hollow means shell, solid means stone.", "Found a tooth as long as my arm. I voted to sell.",
      "Bones to the trader, fossils on the shelf. Nothing in pockets.", "The oldest layer is at the bottom. So are the arguments.", "Dust gets in the lamps. Wipe the glass before blaming oil."]},
  rime_hollows: {role: "crystal_tuner", names: ["Frost Hearth", "Hush Tent", "Clear Note"], lamp: "lantern_paper_blue", glow: [0.45, 0.7, 1], chime: 7, oneIn: 120,
    lines: ["The ice rings when tapped right. It rings flat in the east.", "Keep your breath slow. The icicles come down when you shout.", "We tune by the cold. A warm room makes every note sour.",
      "Do not lick the walls. Every new hire tries.", "Frost builds on the strings overnight. We play them anyway.", "Three taps and a hum is safe. Four is a rockfall.",
      "Blue lamps for the cold. Warm light makes the ice sweat.", "An icicle falls every hour. Nobody has caught the moment yet."]},
  buried_halls: {role: "lantern_keeper", names: ["Low Lantern", "Hall Light", "Dim Hearth"], lamp: "lantern_brass", glow: [1, 0.6, 0.25], chime: 4, oneIn: 200,
    lines: ["Someone laid these bricks by hand. We keep their lamps lit.", "The avenue lamps were burning when we came. We trim wicks.", "Do not ring the bell. We do not know who rings back.",
      "The vault key is on the throne dais. So is the king.", "Every lamp has a number. We never found the list.",
      "Keep to the avenue. The side streets have more doors than people.", "The forge hall still rings some nights. We do not look.", "Snuff the four throne fires and the king can be hurt. Untested."]},
  magma_chamber: {role: "mole_miner", names: ["Shore Shift", "Slag Row", "Warm Boots"], lamp: "lantern_paper_red", glow: [1, 0.35, 0.2], chime: 2, oneIn: 40,
    lines: ["Stay on the black glass. The orange rock bites.", "The lake gives good ore for a bad price. Mind your hair.", "We shut the shutters at the rumble. You should too.",
      "The glass cools in strips. Walk the dark strips, never the red.", "I lost a boot to the shore. It was a good boot.", "Slag rolls downhill. So does gossip.",
      "Hot rock ticks as it cools. Silence means it is thinking.", "We trade in the cool hours, after the lake settles."]},
  flooded_cathedral: {role: "lantern_keeper", names: ["Vault Light", "Nave Camp", "Drip Hearth"], lamp: "lantern_paper_warm", glow: [1, 0.82, 0.5], chime: 9, oneIn: 100,
    lines: ["Count the pillars if lost. The number is never the same.", "The lamps hang low so the water gives them back.", "A warden guards the far aisle hoard. It hates noise.",
      "The water has no tide, but it has moods.", "We read the pillars like a calendar. Knee-deep means a bad week.", "If a lamp gives back two reflections, step away from it.",
      "Whispering carries. Singing carries further. Do not sing.", "The organ pipes hum when the water rises. Nobody knows the tune."]},
  crystal_geode_hall: {role: "crystal_tuner", names: ["Geode Rest", "Chime Camp", "Facet Row"], lamp: "lantern_paper_green", glow: [0.4, 1, 0.6], chime: 11, oneIn: 40,
    lines: ["Every cluster has its own note. Learn three to find your way.", "Take the loose shards. Leave the ones growing from the wall.", "The beetles chew the soft ones. We have a bounty on them.",
      "A cracked crystal rings sour. Throw it back, however pretty.", "We tune at dawn out of habit. There is no dawn here.", "Stand still and the hall hums back. Move and it stops. Rude.",
      "Rose for gifts, azure for tools, violet for nothing. Just nice.", "Do not whistle. The big cluster answers, and it is always flat."]},
  root_caverns: {role: "deep_trader", names: ["Rootside Market", "Knot Stall", "Moss Bench"], lamp: "lantern", glow: [1, 0.78, 0.35], chime: 5, oneIn: 800,
    lines: ["Roots bring news from the top. Mostly about rain.", "I buy what the deep gives up. I never ask where.", "The snares are in the thick roots. Walk round the thin ones.",
      "Everything here is a trade. Even the roots, with each other.", "Bring a pearl. I will name its price before I look.",
      "The sap runs sweeter by the old stump. Do not ask why.", "A fair price is one both of us complain about.", "Mind the snares. They are for grubs, but grubs cannot read."]},
  clockwork_ruins: {role: "mole_miner", names: ["Gear Shift", "Pipe Camp", "Tick Row"], lamp: "lantern_brass", glow: [1, 0.6, 0.25], chime: 3, oneIn: 400,
    lines: ["The pipes still tick. Nobody knows what they are counting.", "Brass is worth more than it looks. Leave the big levers.", "The brass men wake near you, then wind down. Count to fourteen.",
      "The pipes tick faster at noon. We see no sun. They know.", "Oil your boots. The floors are brass, and brass remembers every footstep.",
      "A gear the size of a table. It is the table now.", "If the ticking stops, run. If it speeds up, run faster.", "The pit gears turn all day. Use the edge."]},
  glowcap_forest: {role: "lantern_keeper", names: ["Capwright Green", "Stalk Hollow", "Spore Row"], lamp: "lantern_paper_warm", glow: [0.5, 0.9, 1], chime: 12, oneIn: 1, fixed: true,
    lines: ["The big tree is older than the hall. We sweep its doorstep.", "Do not pick the shelf steps. Climb them, and say thank you.", "Pink caps bounce. Blue ones just hold you up. Learn which first.",
      "Spores glow when happy. Do not ask about the grey ones.", "The river is lit from below. Not our doing. We just fish.", "Climb to the crown and the forest hums. Birthday treat.",
      "A sporeling is a mushroom with an opinion. Keep it off paths.", "Hut roofs are grown, not built. Pay the roof when you leave."]},
  sunken_library: {role: "librarian", fixed: true, names: ["Circulation Desk", "Returns Desk", "Reading Desk"], lamp: "lantern_paper_warm", glow: [1, 0.82, 0.5], chime: 8, oneIn: 1,
    lines: ["Books go out through me. Bring them back or pay for them.", "Take any book. The tome shelves hold the good ones.", "The swinging stairs keep their own hours. Wait for one to dock.",
      "Do not lean on railings. Some are older than the water.", "The ground floor is flooded. So is whatever keeps the pit vault.", "Recipe books cost twelve coins, handbooks too. I only read the prices.",
      "Quiet, please. The dome carries every sound to every floor.", "I buy paper, ink and loose pages. Blank pages are worth more."]},
  ember_orchard: {role: "fire_keeper", fixed: true, names: ["Ember Stall", "Mother Tree Camp", "Warm Root"], lamp: "lantern_paper_red", glow: [1, 0.5, 0.15], chime: 2, oneIn: 1,
    lines: ["The Mother Tree was burning when we came down. It still is.", "Pick the low boughs. High ones are for birds. There are none.",
      "Stand in a flame once and you learn. Mind the little ones.", "Buds ripen in a minute. Picked early, they stay buds.",
      "Elk and moths leave the fruit alone. Only you are hungry.", "Do not climb the trunk. Bark is warm in cracks, hot elsewhere.",
      "Jam keeps a year. I have never kept it a week.", "The pools are bath-sized and the rims boot-wide. Walk the soil."]},
  clay_beds: {role: "potter", fixed: true, names: ["Kiln Yard", "Brick Row", "Slip Camp"], lamp: "lantern_paper_warm", glow: [1, 0.62, 0.3], chime: 1, oneIn: 1,
    lines: ["Dig the pits, not the banks. The banks hold the valley up.", "Red clay lies low, white lies high. I only dig it.", "The kiln predates the camp and has never gone out.",
      "A tile takes four lumps of one colour. Three is a mess.", "Bring clay and I pay. Bring a pot, I find the flaw.", "Pit-bottom slip is wet clay, slow to wade. Dry it first.",
      "Each bank step is one block. Walk up, do not dig.", "Full big pots are not for sale. Mind your hands."]},
  sinter_springs: {role: "bath_keeper", fixed: true, names: ["Bathhouse Desk", "Soak Desk", "Spring Lodge"], lamp: "lantern_paper_warm", glow: [1, 0.82, 0.5], chime: 6, oneIn: 1,
    lines: ["Teal and green water is safe. The redder, the hotter.", "Never wade the Great Spring's middle. The rust ring is boiling.", "The Gusher goes every minute and a half. The ground rumbles first.",
      "The bath is warm and free. So are the pools outside.", "The path runs down the side. Nobody climbs the terraces.", "The roof is not coming down. It has said so for centuries.",
      "A pail of warm water soothes burns. Nothing else, I think.", "Look first. Orange water looks like teal until you are in it."]},
  ember_spires: {role: "spire_smith", fixed: true, names: ["Deck Forge", "Great Spire Smithy", "Top Anvil"], lamp: "lantern_paper_red", glow: [1, 0.45, 0.12], chime: 4, oneIn: 1,
    lines: ["The Great Spire came first. We built round it: a city.", "Stand in the red updraft. It lifts you to the deck.",
      "Rope and plank bridges. Do not run. Do not look down.", "The forge has not gone cold since my grandmother's grandmother.",
      "I turn the lava's slag into steel. Nobody thanks the lava.", "Far-spire bats dive at lamps. Carry your torch low.",
      "Glide off the deck. The updraft does the rest.", "I pay for slag, iron and coal. Not for opinions on heat."]},
};

/** Pure function. The camp rows' nook ids. @example NOOK_IDS.length // 9 */
export const NOOK_IDS = Object.keys(CAMPS);

/**
 * Pure function. The settlement id of a camp: its centre post.
 *
 * @example siteId(10, -120, 4) // "folk:10,-120,4"
 */
export const siteId = (x, y, z) => `folk:${x},${y},${z}`;

/**
 * Pure function. The name of a camp: one of its nook's names, picked by the site.
 *
 * @param {string} nook - a key of CAMPS @param {string} id - a siteId
 * @returns {string}
 * @example campName("fossil_gallery", "folk:1,-300,2") === campName("fossil_gallery", "folk:1,-300,2") // true
 * @example CAMPS.fossil_gallery.names.includes(campName("fossil_gallery", "folk:5,-250,9")) // true
 */
export const campName = (nook, id) => { const names = CAMPS[nook].names; return names[hashString(`${id}|name`) % names.length]; };
