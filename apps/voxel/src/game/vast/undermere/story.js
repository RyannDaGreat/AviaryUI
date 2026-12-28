/**
 * The words of Undermere (agents/plans/undermere2.md): the letters you can read where people left them, and the discovery log, one entry per
 * find in the order the log numbers them. Written for this world; plain words, in the voices of the people who wrote them. Nothing here tells
 * the whole story: each letter is one person's piece of it, and some of them are wrong.
 *
 * People: Wenna (keeper of the Stacks, the last to leave), Pell (a measurer, who found daylight), Odo (a warden of the Lamp Court), Corin
 * (quarry foreman), Mara (keeper of a fen terrace), Bram (a hauler at the Harbor), Sefa (a child of the Hearth Quarter), Tull (clerk of the Moot).
 */

/**
 * Letters by id: title and text (paragraphs split by a blank line), and the find it counts as. The layout (plan.js `letters`) says where each
 * one lies; the daylight page reads blank until the Skyglass is open (runtime.js).
 */
export const LETTERS = {
  wenna_desk: {title: "A half-written page", text: "Third bell of the last week. The Quarry went first, after the Fall, then the Haulers with their carts, then the Lampwrights with the good wicks.\n\nInkworks shut today. I said I would stay with the books until the last copy is dry. The cup has gone cold twice.\n\nIf you read this, the wells still take a flame. The stands at the door want three books from three places. I am sorry for the"},
  wenna_last: {title: "Wenna's last page", text: "The last copy is dry. I have put the good ones on the cart for nobody, and the rest back on the shelves where they were.\n\nIt is very quiet without the bell. I keep waking at the old hours.\n\nPell always said the shaft would show me. I am too old for Pell's ladder, so I will take the long stair like everyone else. If it burns, it burns. I want to see what they all saw."},
  pell_desk: {title: "Measures, in Pell's hand", text: "Rock over the roof at the Measure Hall: the old books say ten hundred steps of stone. My rods say less. Much less.\n\nThe Heart runs cooler every turn. The wardens say the deep fire is resting. Fire does not rest.\n\nIf the stone is thin, there is something on the other side of it. I mean to drill a hole the width of a hand and listen."},
  pell_cell: {title: "Scratched by the door", text: "They ask me what I saw. I tell them. Pale, and blue, and very far up, and it did not burn. Wind came down the hole and it smelled of rain.\n\nOdo says I opened the sky. I say it was never shut. We shut ourselves.\n\nForty-two bells in here. I have counted them on the wall in eights, like a child, so I do not lose them."},
  odo_ledger: {title: "Light ledger, Lamp Court", text: "By order of the Court: lamps on the upper terraces to burn half a bell, not a whole one. Fen lamps keep their full bell; we must eat.\n\nThe Heart is resting. It has rested before. Keep the flame. Close the sky.\n\nAny lamp found burning past its hour will be taken back to the Court."},
  odo_judgment: {title: "Judgment of the Court", text: "Pell of the Measure, for cutting a hole in the roof of the world and letting in what our first mothers fled: the hole to be stopped with iron and the Lampwrights' seal, the rods taken, Pell kept at the Court until the fit passes.\n\nThe sky is closed. It was closed for our good. Nobody will speak of the hole."},
  corin_memorial: {title: "Corin, at the cairns", text: "Twenty-nine. I have built one cairn each and set them in rows of eight, the way we count, so that nobody has to read to know how many.\n\nWe cut too deep for crystal because the Court wanted brighter lamps. The roof did not want us there.\n\nI have set the Heart's lock to their number. Whoever wakes the Heart again will have to remember them first."},
  mara_log: {title: "Fen log, third terrace", text: "Glowcap beds, east rows: a hand high, should be a forearm. The light is too short. Fish are thin.\n\nTwo turns ago we filled the granary to the roof. This turn it is a quarter full and the Court says ration it.\n\nI asked the measurers how long the Heart has. They looked at each other and did not answer."},
  bram_log: {title: "Harbor log, Haulers", text: "Every boat in, every boat tied, oars shipped. The lake goes nowhere but round, so nobody is going by water.\n\nWe opened the Heart's gate to cool it one last time and then shut it again, and the sump filled. Someone who knows the wheel can empty it.\n\nTaking the big rope up the stair. They say there is a lot of up."},
  sefa_note: {title: "A note on a supper table", text: "Mama, the bell rang in the middle of supper so we went. Gran says leave the bowls, someone will wash them.\n\nI took my bear and my good boots. Bram is carrying Gran's chair.\n\nWe will wait for you at the top. Gran says the top is very high and very bright and I am not to look straight at it."},
  ferran_note: {title: "Pinned to a door", text: "Gone ahead with the Ferrans. The kettle is on the hook, the key is under the step. If the Moot changes its mind, which it will not, ring twice."},
  tull_tally: {title: "Tally of the Moot", text: "Question put: do we go up?\n\nUP: more tokens than the bowl holds. We stopped counting and let it spill.\n\nSTAY: eleven. I counted them twice so nobody could say I did not.\n\nThe Court asked for the vote to be kept from the wall. I have not painted it. The painters can draw it when we know how it ends."},
  copyist_note: {title: "Copyist's note, Inkworks", text: "Last batch of black. Wenna wants every book copied twice before we go, one to carry and one to leave. Nobody asked her why leave one.\n\nI think she means for whoever comes after. I think she means you, whoever you are."},
  seal_notice: {title: "Notice, guard alcove", text: "Wells lit on the third bell. The stair below the balcony is down since the fall: use the winch, and put a weight on the plate first, or it will not hold you. Weights are by the wall.\n\nThe seal is open. Leave it open."},
  heart_card: {title: "Card on the Heart's desk", text: "To wake the Heart: the sump must be dry (the gate is at the Harbor). Set the two dials, the eights on top, as we write them. Then the lever.\n\nThe number is ours to remember. Ask the cairns."},
  daylight_page: {title: "A page in the Skyglass", text: "It is green up there. Tell them it is green.\n\nIf you are reading this, the light found the page, and the light came down my hole. So the sky is open, and it always was.\n\nGo up. Everyone did. - Pell", dark: "The page looks blank. The paper is thick and faintly shiny, as if the writing waits for a light it has not had."},
};

/**
 * The discovery log, in order. `id` is the find (flag um:found:<id>); `title` is what the log calls it; `line` is what you learned, in your
 * own words. Kinds: "letter" (read it), "device" (worked it), "look" (came near it), "place" (walked into it).
 */
export const DISCOVERIES = [
  {id: "balcony", kind: "place", title: "The balcony", line: "A whole city under the ground, dark, round a lake. Nobody answers."},
  {id: "seal", kind: "look", title: "The seal", line: "The great door at the foot of the long stair lies on the city side. It was opened from below, not broken in."},
  {id: "seal_notice", kind: "letter", title: "The guard's notice", line: "Somebody left orders to keep the seal open."},
  {id: "hearth", kind: "place", title: "The Hearth Quarter", line: "Homes by the stair, doors shut, beds made."},
  {id: "supper", kind: "look", title: "Supper on the tables", line: "Every table in the Hearth Quarter is set and the food never eaten. They left in the middle of a meal."},
  {id: "sefa_note", kind: "letter", title: "Sefa's note", line: "A bell rang at supper and they all went, together, up to somewhere high and bright."},
  {id: "ferran_note", kind: "letter", title: "A note on a door", line: "They left in good order, keys under steps. They did not expect to come back."},
  {id: "moot", kind: "place", title: "The Moot Hall", line: "A hall on the island where everyone met, round the stone column that holds up the roof."},
  {id: "murals", kind: "look", title: "The eight walls", line: "The Moot Hall's walls tell their history: a burning sky, a long stair down, a door sealed, a machine, a made sky, a dimming, a hole to the light, a fall. Each is numbered: 1 to 7, then a 1 over a 0."},
  {id: "chalk", kind: "look", title: "The chalked wall", line: "The last wall was never painted: only chalk lines of a stair going up to a white square."},
  {id: "bowls", kind: "look", title: "Two bowls of tokens", line: "One bowl spills over, the other holds a handful. Over the full one, the glyph that means up."},
  {id: "tull_tally", kind: "letter", title: "The Moot's tally", line: "They voted to go up. Eleven wanted to stay."},
  {id: "stacks", kind: "place", title: "The Stacks", line: "The library hall. Books copied twice, and a door that wants three books from three places."},
  {id: "census", kind: "look", title: "The count wall", line: "A wall of bars: how many lived here each turn. The bars shrink, drop sharply once, and the last is only drawn in chalk."},
  {id: "wenna_desk", kind: "letter", title: "Wenna's half-written page", line: "The keeper of the Stacks stayed behind to finish copying the books."},
  {id: "wenna_last", kind: "letter", title: "Wenna's last page", line: "Wenna finished and took the long stair up after the others. Pell's shaft would have shown her."},
  {id: "inkworks", kind: "place", title: "Inkworks", line: "Ink vats and drying racks. Everything they knew went onto paper made here."},
  {id: "copyist_note", kind: "letter", title: "The copyist's note", line: "One copy to carry, one to leave, for whoever comes after."},
  {id: "fen", kind: "place", title: "The Fen Terraces", line: "Fungus beds and fish ponds under lamps. The beds are dead and the granary is empty."},
  {id: "mara_log", kind: "letter", title: "Mara's fen log", line: "The made light grew short. Harvests shrank, and the Court rationed the granary."},
  {id: "court", kind: "place", title: "The Lamp Court", line: "The Lampwrights' forges and their court. Every lintel in the city carries their creed: flame, and the sky shut."},
  {id: "odo_ledger", kind: "letter", title: "The light ledger", line: "Light was owed and rationed. The wardens said the Heart was only resting."},
  {id: "odo_judgment", kind: "letter", title: "The judgment of Pell", line: "Pell cut a hole to the sky and was locked up for it. The hole was stopped with iron."},
  {id: "cell", kind: "look", title: "Pell's cell", line: "Tally marks by a cell door, counted in eights."},
  {id: "pell_cell", kind: "letter", title: "Pell, in the cell", line: "Pell saw the sky through the hole: pale, blue, far up, and it did not burn."},
  {id: "measure", kind: "place", title: "Measure Hall", line: "Brass rings over the roof. The measurers measured time and the rock."},
  {id: "pell_desk", kind: "letter", title: "Pell's measures", line: "The stone over the city was much thinner than their old books said."},
  {id: "tower", kind: "place", title: "The Listening Tower", line: "Pell's tower climbs the cavern wall to the roof. At the top, an iron hatch with the Lampwrights' seal."},
  {id: "harbor", kind: "place", title: "The Harbor", line: "Piers, boats and the Haulers' warehouses. Every boat is still tied up."},
  {id: "tally_board", kind: "look", title: "The Haulers' tally board", line: "Glyphs over stacks of crates: two, five, seven, and a 1 over a 0 over eight crates. They counted in eights."},
  {id: "bram_log", kind: "letter", title: "Bram's harbor log", line: "Nobody left by water. The Heart's sump is flooded; the wheel at the Harbor can empty it."},
  {id: "fallen", kind: "place", title: "The Fallen Quarter", line: "The roof came down on the Quarry quarter. Houses lie under the heap."},
  {id: "cairns", kind: "look", title: "The cairns", line: "Small cairns for the dead of the Fall, in rows of eight: three full rows and five more. The stele in front has a number cut in it."},
  {id: "corin_memorial", kind: "letter", title: "Corin's letter", line: "Twenty-nine died in the Fall. The Heart's lock is set to that number."},
  {id: "gate", kind: "device", title: "The water gate", line: "You turned the Harbor's wheel. The Heart's sump under the Moot Hall drained."},
  {id: "heart_card", kind: "letter", title: "The Heart's card", line: "Two dials, eights on top, then the lever. Ask the cairns."},
  {id: "heart", kind: "device", title: "The Heart wakes", line: "You set the lost and pulled the lever. The Heart woke, and with it every lamp and the whole roof."},
  {id: "skyglass", kind: "device", title: "The Skyglass", line: "You opened Pell's hatch. Daylight fell down the shaft into the city for the first time in a long time."},
  {id: "daylight_page", kind: "letter", title: "Pell's page in the light", line: "The sky was never shut. They all went up, and they did not die out: they walked out into the world you came from."},
];

/** Pure function. The discovery row of an id, or undefined. @example findOf("cairns").kind // "look" */
export const findOf = id => DISCOVERIES.find(d => d.id === id);

/**
 * Pure function. The log as a note: the finds made so far, numbered in the log's order, and how many are left.
 *
 * @param {Set<string>|string[]} found - ids found
 * @returns {{title: string, text: string}}
 * @example logNote(["balcony"]).text.startsWith("1. The balcony") // true
 * @example logNote([]).text.includes("Nothing yet") // true
 */
export function logNote(found) {
  const has = new Set(found), rows = DISCOVERIES.map((d, i) => [i + 1, d]).filter(([, d]) => has.has(d.id));
  const head = `${rows.length} of ${DISCOVERIES.length} found.`;
  if (!rows.length) return {title: "Undermere: what you have found", text: `Nothing yet. ${head} Go down the long stair and look around.`};
  return {title: "Undermere: what you have found", text: [...rows.map(([n, d]) => `${n}. ${d.title}: ${d.line}`), head].join("\n\n")};
}
