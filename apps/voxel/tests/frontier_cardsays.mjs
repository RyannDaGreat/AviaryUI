// The click card of a villager whose errand owns him says what the errand does (storydesk.js personView reads entry.goTo.doing), not the day's word for the duty he holds.
// Before: the card read only the plan's word and where the body stood: a woodcutter breaking a log by hand, 70 blocks from his stall, was "is walking, heading to the market stall" (page, realpage6) while his errand log said "break the log by hand".
// S1 an errand's words reach the card. S2 a note (a mend, news of damage) still wins over the errand. S3 with no errand the card is the body's words as before.
// Run: node tests/frontier_cardsays.mjs   (seconds; stub runtime, no sim)
import assert from "node:assert/strict";
import {StoryDesk} from "../src/game/frontier/world/storydesk.js";

const ERRAND_WORDS = "is breaking a log by hand", NOTE_WORDS = "is carrying news of damage", PLAN_WORD = "is selling at the stall";
const PLAN_AT = {x: 9, z: 9}, BODY_FAR = {x: 79, z: 9, vx: 0, vz: 0, moving: true}; // the plan has him at the stall; the body is 70 blocks away
const person = {id: 7, name: "Test Cutter", job: "woodcutter", age: 30}, town = {id: 1, name: "Testville", stock: {}, price: {}};

/** Query. The card's `doing` of a stub desk whose villager has these goTo, notes. */
function cardOf(goTo, note = null) {
  const e = {mob: {body: BODY_FAR}, goTo, bd: null, chat: null, lastTalk: null}, notes = new Map(note ? [[person.id, note]] : []);
  const rt = {timeOfDay: () => 0.2, avatars: {entry: () => e, placeAt: () => ({doing: PLAN_WORD, moving: true, ...PLAN_AT}), notes, emergent: {destinationOf: () => PLAN_WORD}}};
  const desk = Object.assign(Object.create(StoryDesk.prototype), {rt, find: () => ({person, town, planTown: {}})});
  return desk.personView(person.id).doing;
}

assert.equal(cardOf({doing: ERRAND_WORDS}), ERRAND_WORDS, "S1 the errand's words reach the click card");
assert.equal(cardOf({doing: ERRAND_WORDS}, NOTE_WORDS), NOTE_WORDS, "S2 a note still wins over the errand");
assert.equal(cardOf(null), "is walking", "S3 no errand: the body's words (walking toward the plan's place)");
console.log("cardsays ok");
