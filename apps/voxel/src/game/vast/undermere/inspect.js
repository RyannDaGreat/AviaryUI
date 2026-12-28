/**
 * Inspect lines of Undermere ("look closer"): each part of the city (zones.js) and every block of its own. Fragments, never a lecture: each
 * line is one thing you notice, and together they tell the story the letters tell (agents/plans/undermere2.md). Plain words, short,
 * specific; nothing from agents/ai_words.txt.
 */
import {block, where} from "../../inspect/registry.js";
import {DISTRICTS} from "./plan.js";
import {zoneOf} from "./zones.js";

/** Query. The Undermere site that holds an aimed block, or null. */
const siteOf = (t, game) => { const hit = game.world.terrain.vast?.sitesAt(t.x, t.z, t.y).find(([k]) => k === "undermere"); return hit ? hit[1] : null; };

/** Command. Registers a `where` rule for one zone of the city. */
const zone = (name, lines) => where(`undermere:${name}`, (t, game) => { const s = siteOf(t, game); return !!s && zoneOf(s, t) === name; }, lines);

zone("gatehouse", [
  "A gatehouse with nothing to guard but a hole and a stair. The steps are worn in the middle, worn by feet going up.",
  "The glyphs over the door are cut fresh and shallow, by people in a hurry: up, and the open sky.",
]);
zone("stair", [
  "The stair turns round its stone newel, one step at a time, for four hundred blocks. Every sixth step a lamp still burns.",
  "Somebody counted the steps once: the tally marks on the newel stop halfway. Somebody tired.",
  "The walls are lined with brick all the way down. They did not trust the rock with their stair.",
]);
zone("seal", [
  "The seal: a frame of pillar stone where a wall once shut the stair. Its bricks are stacked neatly on this side.",
  "It was taken apart from below, carefully, brick by brick. Nobody broke in. Somebody let themselves out.",
]);
zone("balcony", [
  "From here you see the near terraces, the lamps all dark, the island's hall in the middle of the lake.",
  "The stair down the wall ends in air. The rock fall took the steps and left the winch.",
  "The winch drum turns freely. Its rope is slack; something heavy belongs on the plate beside it.",
]);
zone("moot", [
  "The Moot Hall: one room for everyone, round the column that holds up the roof.",
  "Eight walls of pictures, numbered underneath. The last one is only chalk.",
  "Two bowls of tokens by the walls. One spills over.",
]);
zone("spindle", [
  "The Spindle: one column of stone as wide as a house, cut free from the rock and left standing to hold the roof.",
  "Crystal slots are set into the column all the way up. They are dark. Whatever lit them is under your feet.",
]);
zone("island", ["The island is paved and swept. Nothing grows here; the light was never meant for plants.", "Two causeways meet here, one to the Stacks, one to the homes by the stair."]);
zone("lake", [
  "The Mere glows from below: cold lamps on the bed, set in a pattern you only see from high up.",
  "Still water. The glow under it shows every pebble on the bed.",
]);
zone("heart", [
  "The Heart: a band of iron grate round the Spindle's root, pipes running out like roots, and the deep fire glowing under the floor.",
  "The pipes go up into the rock toward every lamp in the city. All of their light came from down here.",
  "A desk with two dials, one over the other, and a lever. A card lies on it.",
]);
zone("tower", [
  "Pell's tower climbs the cavern wall to the roof. It was built in a hurry and built well.",
  "The stair goes up and up. Somebody carried rods and rope up here, many times.",
]);
zone("skyglass", [
  "The Skyglass: a room under the roof with windows over the whole city.",
  "An iron hatch in the ceiling, sealed with the Lampwrights' mark. Over it the shaft goes up into the dark.",
  "A page on a stand, thick and faintly shiny.",
]);
zone("court", [
  "The Lamp Court. A bench on a dais, chairs for the wardens, benches for everyone else.",
  "Over the bench, the creed again: the flame, and the sky shut.",
  "A cell behind bars in the corner. The gap where its door was stands open.",
]);
zone("memorial", [
  "Small cairns in rows, all alike. Count them.",
  "A stele with a number cut in it, and a flame over the number.",
]);
zone("stacks", [
  "The Stacks: everything they knew, copied twice. A lectern stands under the dome for each Age.",
  "Along the back wall, bars of yellow plaster, shorter and shorter. The last is only chalk.",
  "The lectern in the very middle is empty, waiting for a page nobody has written yet.",
]);
zone("lived", [
  "Wenna's room. A cot, a crate of food tins, a lamp still lit.",
  "The room is warmer than the rest of the city. It was the last one with anybody in it.",
]);
const HALL_LINES = {
  inkworks: ["Inkworks: vats on a deck over the drop, racks for drying paper. Black stains run down every wall.", "Everything the city knew went onto paper made here."],
  measure: ["Measure Hall: brass rings over the roof. Inside, chart tables still hold their charts.", "They measured the bells and the rock. One of them measured too well."],
  lampwrights: ["Lampwrights: the chimney's mouth still glows. The forges are cold.", "Every lamp in the city came out of this hall, and every wick, and in the end every law."],
  haulers: ["Haulers: a warehouse with its wide door open and its crates still stacked.", "The Haulers carried everything, and at the end they carried the old and the small up the stair."],
  quarry: ["Quarry Hall: a stepped pit under a winch frame, half under the heap.", "They cut deeper here for crystal, for brighter lamps. The roof did not want them there."],
  granary: ["The Fen's granary: bins along both walls, and nearly all of them empty.", "Two bales left. They took the food with them, which means they meant to walk a long way."],
};
for (const [type, lines] of Object.entries(HALL_LINES)) zone(`hall:${type}`, lines);
const DISTRICT_LINES = {
  stacks: "the record keepers' homes, books by every bed",
  inkworks: "ink-stained doorsteps, shelves of paper",
  measure: "tidy houses, a tower on the wall",
  harbor: "piers, boats, rope; every boat still tied up",
  hearth: "homes by the stair, every table set for supper",
  court: "the Lampwrights' quarter, its court on the third terrace",
  fallen: "the worst of it: a heap where the roof came down, houses under it",
  fen: "fungus beds and fish ponds; the beds are dead",
};
DISTRICTS.forEach((dist, s) => zone(`district:${s}`, [
  `${dist.name}: ${DISTRICT_LINES[dist.id]}.`,
  "A wick well stands on the second terrace of every district. Light it and the district's lamps wake.",
  "Over every door the same two glyphs: a flame, and a dome filled in.",
]));

block("um_lamp_dark", ["A Wickfolk street lamp, cold. They all went out the same night.", "Brass and amber glass. It wakes when its district's well is lit."]);
block("um_lamp_lit", ["Lit again, after all this time.", "Warm light on old stone. The terrace looks lived in."]);
block("um_well_dark", ["A wick well: a brass bowl on a plinth. It is cold, and it wants a flame.", "Hold a torch or a lantern and right click the bowl."]);
block("um_well_lit", ["The well burns, and its district's lamps with it.", "A small flame in a big bowl. It is enough for the lamps, not for the roof."]);
block("um_crystal_dark", ["A ceiling crystal, dark. Thousands of them, set into the roof by hand.", "They brightened and dimmed once a bell, like a day. The light came up from the Heart."]);
block("um_crystal_dim", ["One of the few crystals still glowing, faintly, like a star."]);
block("um_crystal_lit", ["The roof is awake. The light comes from everywhere at once."]);
block("um_winch", ["A winch drum on a frame. The rope runs over the edge to the rim below.", "It needs a counterweight on its plate before it will take a rider."]);
block("um_weight", ["A counterweight: an iron block with a lifting eye. Heavy, but you can carry one."]);
block("um_weight_plate", ["A grated plate beside the winch. A weight belongs here."]);
block("um_rest_empty", ["A reading stand by the Stacks' door. Set a book from an Age on it.", "Three stands, one door. Three books from three different Ages."]);
block("um_rest_full", ["The stand holds a book's picture now, faintly lit from inside."]);
block("um_stacks_door", ["The door of the Stacks, shut fast. There is no keyhole, only three stands in front of it."]);
block("um_page", ["A half-written page on the desk. Right click to read it."]);
block("um_notice", ["A notice on a stand. Right click to read it."]);
block("um_book", ["A book with a picture of a lake under a stone sky. Right click to go there."]);
block("um_book_home", ["A book that shows pale brick and blue windows: the Library of Ages. Right click to go back."]);
block("um_letter", ["Somebody's writing, left where they left it. Right click to read it."]);
block("um_letter_stand", ["A page on a stand, left for whoever came next. Right click to read it."]);
block("um_supper", ["A bowl of stew gone to dust and a heel of bread. Nobody finished.", "The spoon is still in the bowl."]);
block("um_token", ["Clay tokens, each with a thumbprint pressed in. One person, one token."]);
block(/^um_num_/, ["A numeral of the Wickfolk, cut in slate: an octagon, and strokes inside it.", "A dot, upright strokes, a cross stroke. Count the strokes."]);
block("um_word_shut", ["A glyph: a dome, filled in solid. Over every door in the city.", "Next to the flame it reads like a rule: keep the one, shut the other."]);
block("um_word_sky", ["A glyph: an open dome over a line. The same dome as over every door, but not filled in."]);
block("um_word_flame", ["A glyph: a flame on a wick."]);
block("um_word_up", ["A glyph: a chevron over a stroke, pointing up."]);
block(/^um_dial_/, ["A brass dial with a numeral on it. Right click to turn it to the next one."]);
block("um_gate_wheel", ["The water gate's wheel. A chain runs from it to the iron sluice in the Mere.", "Right click to turn it."]);
block("um_heart_cold", ["The Heart's core: an iron grate round the column. Cold."]);
block("um_heart_lit", ["The Heart is running. Heat comes off the grate in waves."]);
block(/^um_lever_/, ["A lever. Right click to pull it."]);
block("um_hatch", ["An iron hatch, sealed with the Lampwrights' mark: a flame over a filled dome."]);
block("um_daylight", ["Daylight, real daylight, with dust turning in it.", "It came a long way down to get here."]);
