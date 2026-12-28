/**
 * Narrations for the quiet scenes (vignettes), the secrets, the story trails and the wizard magic. Right click an empty hand on anything inside
 * one of them. Each scene's lines say what someone left here, and why it is nice that they did.
 */
import {plan, where} from "./registry.js";
import {ID, blocks} from "../blocks.js";

/** Command. Registers a table of {sceneKey: lines} under a plan kind ("vignette" or "secret"). */
const scenes = (kind, rows) => { for (const [type, lines] of Object.entries(rows)) plan(`${kind}:${type}`, lines); };

scenes("vignette", {
  swing_cliff: ["Somebody hung a swing where the ground stops, so the sunset would have something to swing in front of.", {text: "The sun is on the horizon. Sit, push off, and for a moment you are part of it.", when: {time: "dusk"}}],
  bench_lamp: ["A bench under a lamp, at the edge. Someone sat here a lot, and the lamp was for coming home after.", {text: "The lamp is lit, and the dark beyond it is all yours.", when: {time: "night"}}],
  telescope: ["A telescope on a hilltop. The brass is worn pale where hands hold it.", {text: "The stars come in sharp. Somebody has looked at the same one many nights.", when: {time: "night"}}],
  lantern_path: ["A path of lanterns, to one tree. Someone walked it every evening and wanted to see where they were going.", {text: "The lanterns lead you on, one by one, to a tree that is waiting.", when: {time: ["dusk", "night"]}}],
  cairn: ["A cairn on a ridge. Every walker adds a stone, and none of them says why.", "The top stone has been balanced very carefully, and nobody knows by whom."],
  picnic: ["A blanket and a basket by the water. Whoever it was went for a swim, or a long think, and has not come back yet."],
  dock: ["A little dock with a rod propped on it. It does not matter if anything bites.", {text: "The water is all evening on this dock. The rod has not moved, and nobody minds.", when: {time: "dusk"}}],
  rowboat: ["A rowboat tied up at the shore. The rope is a bit frayed, and the boat is perfectly sure of itself."],
  sunken_boat: ["A boat that sank in the shallows. Someone went home on foot and the boat has been resting since."],
  beach_chair: ["A beach chair under a parasol. It faces the water, and so does everything else here."],
  tire_swing: ["A tire on a rope from a tree. The branch has a groove in it where the rope has worked for years."],
  hammock: ["A hammock between two trees. It is the best use anyone ever found for two trees."],
  treehouse: ["A treehouse with a rope ladder. The sign on it says something firm and the spelling is brave."],
  sundial_garden: ["A garden somebody stopped tending, and a sundial that did not stop. It still tells the time, as long as there is sun.", {text: "No shadow, no time. The sundial waits till morning without a word.", when: {time: "night"}}],
  blanket_hill: ["A blanket on a hill, folded square. It is for lying down and doing nothing, and doing it properly."],
  kite_tree: ["A kite stuck in a tree, string trailing. Somebody went home sad, and the kite is still trying."],
  clothesline: ["Washing on a line. Every shirt has a bit of the wind in it, going about its day."],
  scarecrow: ["A scarecrow in a field. It does not scare anything. The crows sit on its shoulders and talk."],
  campfire_logs: ["A fire ring and four log seats, worn to the shape of people. Every one of them has told a story here.", {text: "The ashes are still warm. Someone left in a hurry, or in a good mood.", when: {time: "dawn"}}],
  stone_circle: ["Stones in a ring, with a lantern for each. Nobody remembers why. It has the feel of a thing done right.", {text: "The lanterns are lit, and the stones look like they are listening.", when: {time: ["dusk", "night"]}}],
  mailbox: ["A mailbox in the middle of nowhere. There is no road, no house and no name on it, and it still has a flag."],
  wishing_well: ["A well for wishing. The water is a long way down. A coin makes a very small sound, and so does a wish."],
  birdhouses: ["Birdhouses on a post, each one a different colour. The finches argue over which is theirs."],
  snowman: ["A snowman with a scarf. Someone made it with care, and then went inside, and the snowman has been waiting ever since."],
  orchard: ["A few apple trees and a ladder, left leaning. Someone is coming back for the top ones."],
});

scenes("secret", {
  carved_tree: ["Two sets of initials in a tree, and a heart round them. The tree has been growing round it ever since."],
  waterfall_room: ["A dry room behind a waterfall. The sound of the water is the walls."],
  fairy_door: ["A very small door in the foot of a tree. There is a mat. There is a lamp. Somebody lives here and is not at home."],
  mushroom_ring: ["A ring of mushrooms. Step in, and the grass goes quiet."],
  whale_bones: ["The ribs of something huge. A whole life went by here, and the sand has been tidying up since."],
  flower_smile: ["Flowers in the shape of a smile. Somebody planted a good mood here, and it grew."],
  lone_lamp: ["A lit lamp in the deep woods, and nobody near. It has been burning a long time, and the oil never seems to run out."],
  bottle_on_sand: ["A bottle with a note in it, half in the sand. The note is dry. The sea is not trusted to carry it any further."],
  cat_shed: ["A cat on a shed roof, sound asleep. It is the whole reason the shed is here."],
  time_capsule: ["Something is buried here. The grass is a different green where it was dug up and put back."],
  dog_grave: ["A small stone and a name. A very good dog was here, and the person who made this wanted you to know."],
  living_room: ["A living room in a meadow: a sofa, a rug, a lamp. Somebody wanted to feel at home with the whole sky for a ceiling."],
  door_to_nowhere: ["A door in the middle of a field, with nothing around it. It is shut. It looks like it has been shut on purpose."],
  x_marks: ["A red X. It is not on a map. Whoever made it has the map and the shovel."],
  look_up: ["Letters laid out on the ground. They are meant to be read from higher up, which is the whole joke."],
  little_library: ["A little library on a post. Take one, leave one. A lot of people have, and it has done nobody any harm."],
});

scenes("vignette", {
  memorial_bench: ["A bench with a plaque on its post. Somebody chose this spot for the view, and then somebody else kept the cup filled.", {text: "The light on the valley is the kind the plaque was written for.", when: {time: ["dusk", "dawn"]}}],
  fishing_spot: ["A flat rock, a bucket and a tally. The tally says what the day did not bring, and the day was good anyway."],
  hermit_tea: ["Two stumps and a table, and the tea is already poured. Whoever lives out here expects company about as often as it comes, and sets the cups anyway."],
  stargazer_chair: ["A rocking chair in a gap cut in the trees, aimed straight up. This is a chair for people who wait for one thing, and do not mind how long.", {text: "The gap is full of stars. The chair is empty, and it looks hopeful.", when: {time: "night"}}],
  keeper_log: ["A lamp on a post and a book of days. Nobody is paid to keep it, and it has been kept.", {text: "The lamp is lit. Whoever it is for, tonight, it is for them.", when: {time: ["dusk", "night"]}}],
  bell_buoy: ["A buoy with a bell, a long way out. It rings with the swell, and every so often, someone out there answers."],
  honesty_stall: ["A stall with pies and a tin and no seller. It runs on one coin and a goose."],
});

scenes("secret", {
  mitten_post: ["A red mitten on a fence post. Somebody dropped it and somebody else picked it up and put it where it could be seen. That is the whole of it, and it is kind."],
  hearth_photo: ["A chimney, a fireplace and an armchair, in a field. The house is gone. The room kept its mind."],
  signpost: ["A signpost in the sand with three boards. One distance on each, all the same, and an apology."],
  sand_letters: ["Big letters in the sand: S, O, S. A towel and a lemonade sit beside them. It is the most relaxed distress call anyone has made."],
  squirrel_stash: ["Acorns in a row, at the foot of an oak, under a sign. Somebody counts them every evening."],
  summit_register: ["A tin box in a cairn, with a book inside. Every page is a person who got up here and wanted to say so."],
  penpal_hollow: ["A letter in a hollow tree. It asks for a stranger to write back, and it has the patience of a tree."],
});

/* ---------------- the small details of the other worlds (vignettes/worlds.js; they have no plans, so a block test finds them) ---------------- */

/** Pure function. Whether a block's key starts with a name. @example keyIs({id: 1}, "stone") // true when block 1 is stone */
const keyIs = (t, prefix) => blocks[t.id].key.startsWith(prefix);

/** The postcard rack's line in each Age (the rack is a bookcase with a poster on it, and no other Age but the Yellow Rooms has furniture). */
const POSTCARDS = {
  kettle: "A rack of postcards of the Kettle Isles: the pier from nine angles, and one of a very large kettle. On the back: \"Wish you were here. Wish the kettle were smaller.\"",
  bough: "A rack of Greatbough postcards. Every one is of a single leaf. Every one says: \"The tree sends its regards.\"",
  noonwatch: "A rack of Noonwatch postcards, all the same: the clock at noon. \"No time like it,\" they say, on the back, in a hand that is not in a hurry.",
  gloam: "A rack of Gloam Orchard postcards: pears at dusk. \"Having a lovely time. Nobody has asked what time it is.\"",
  moor: "A rack of Tallow Moor postcards: a candle on a hill and a lot of heather. \"Brought a candle. Did not need it. Kept it anyway.\"",
  kilnglass: "A rack of Kilnglass postcards, each of a glass bird. \"Fragile. Will not post well.\"",
  hushbell: "A rack of Hushbell postcards. They are blank, except for one word on each: \"Shh.\"",
  ropeway: "A rack of Ropeway postcards: a cable car over a lot of cloud. \"Hanging in there,\" says the back, and the joke is meant.",
  mirrormere: "A rack of Mirrormere postcards: a lake and its reflection. Only one of the two is the right way up, and they will not say which.",
  saltcellar: "A rack of Saltcellar postcards: a hill of salt in the sun. \"Take with a pinch.\"",
};
for (const [id, text] of Object.entries(POSTCARDS)) where(`age_postcards:${id}`, (t, game) => game.ages.id === id && (keyIs(t, "bookcase_oak") || keyIs(t, "poster_mountain")), [text]);

where("moon_chair", (t, game) => game.world.terrain.cube?.id === "moon" && (keyIs(t, "chair_white") || keyIs(t, "table_side_white") || keyIs(t, "goods_mugs")),
  ["A deck chair, and a small table with a cup on it, on the Moon. Somebody brought it up for the view of home. Nobody has asked you to move."]);

/** Pure function. Whether a block is of the Moon, for the lines of its hardware. */
const onMoon = game => game.world.terrain.cube?.id === "moon";

where("moon_derelict", (t, game) => onMoon(game) && keyIs(t, "old_probe_hull"),
  ["An early probe, sent from home to listen to the Moon. Its batteries ran flat in the first long night, and nobody came back for it."]);
where("moon_lander", (t, game) => onMoon(game) && (keyIs(t, "gold_foil") || keyIs(t, "lander_panel") || keyIs(t, "radiator_panel")),
  ["Gold foil, white panels and black radiators: a lander built to sit still in the sun for years. The foil keeps the heat out. The panels keep the dust out."]);
where("moon_solar", (t, game) => onMoon(game) && keyIs(t, "solar_cell"),
  ["A solar panel, tilted toward the low sun. It makes power all day and nothing at night. The dust on it has not been brushed off for a long time."]);
where("moon_capsule", (t, game) => onMoon(game) && keyIs(t, "sample_hatch"),
  ["The hatch of a sample capsule. It came down here on purpose, scorched on the way in, with a few jars of the Moon inside for someone to collect."]);

where("lowtide_sandcastle", (t, game) => !!game.world.terrain.lowtide && (keyIs(t, "sandstone") || keyIs(t, "oak_planks_slab")),
  ["A sandcastle, built at low tide with real care. The sign says: \"Please do not wash away. Management.\" The tide has read it, and will do as it likes."]);

where("deep_lunch", (t, game) => !game.ages.id && t.y < 0 && (keyIs(t, "goods_mugs") || (keyIs(t, "crate") && game.world.getBlock(t.x, t.y + 1, t.z) === ID.goods_mugs)),
  ["A crate for a table, a thermos, a lantern still lit. In the dust on the lid someone wrote: \"Back at two.\" The dust has been there a long while, and so has two."]);

/* ---------------- the wizards' work ---------------- */
plan("wizard", ["A wizard's home. The wizard works with light, and the place has been tidied around that."]);
