// The words a watcher reads follow the BODY, not the plan's leg name (playtest6 faults: "is eating at home" while the body walks, or stands at the site). Pure part of peoplecard.js bodyDoing and the card text from it.
// Run: node tests/frontier_bodywords.mjs
import {bodyDoing, wordsOfBody, describeDoing, placeOfDoing, HELD_UP} from "../src/game/frontier/world/peoplecard.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
const PLAN = {x: 0, z: 0}, TOWN = {name: "Glenrock", stock: {}, price: {}}, PERSON = {job: "builder"};
const walking = {x: 30, z: 0, vx: 4.4, vz: 0}, standing = {x: 30, z: 0, vx: 0, vz: 0}, there = {x: 0.5, z: 0, vx: 0, vz: 0};

check(bodyDoing("is walking", {...PLAN, moving: true}, {x: 30, z: 0, moving: false}).doing === HELD_UP && bodyDoing("is walking", {...PLAN, moving: true}, {x: 30, z: 0, moving: true}).doing === "is walking" && bodyDoing("is walking", PLAN, {x: 30, z: 0, moving: false}).doing === HELD_UP, "the plan walks and the body stands (blocked): held up, not walking (v9page: 305 s on one cell with the card saying is walking)");
{
  const {inPlayersRoom} = await import("../src/game/frontier/world/life.js");
  check(!inPlayersRoom({x: 0, y: 60, z: 0}, {x: 0.5, y: 40, z: 0}) && inPlayersRoom({x: 0, y: 40, z: 0}, {x: 0.5, y: 40, z: 0}) && !inPlayersRoom({x: 0, y: 40, z: 0}, {x: 3, y: 40, z: 0}), "the player holds a villager only within 1.3 blocks AND in his height: a player flying 20 blocks over him does not (v9page: a farmer stood 305 s under him)");
}
const w = bodyDoing("is eating at home", PLAN, walking);
check(w.doing === "is walking" && w.dest === "is eating at home", "plan says eating at home, body walks 30 blocks away: it is walking, to the meal");
check(describeDoing(w.doing, PERSON, TOWN, w.dest).going === "home", "the card says it is going home");
const s = bodyDoing("is eating at home", PLAN, standing);
check(s.doing === HELD_UP && s.dest === "is eating at home", "plan says eating at home, body stands 30 blocks away: it is held up on the way, not eating");
check(describeDoing(s.doing, PERSON, TOWN, s.dest).now === HELD_UP, "the card reads the held-up words");
check(bodyDoing("is eating at home", PLAN, there).doing === "is eating at home", "at the table (within reach of the plan's spot): the plan's word stands");
check(bodyDoing("is at home for the evening", PLAN, {x: 0.5, z: 0, moving: true}).doing === "is walking" && bodyDoing("is at home for the evening", PLAN, {x: 0.5, z: 0, moving: false}).doing === "is at home for the evening", "a body that moves about at home is walking; one that stands is at home (main's ruling 12-30)");
check(bodyDoing("is walking", PLAN, standing).doing === HELD_UP && bodyDoing("is walking", PLAN, walking).doing === "is walking", "plan says walking: a body that moves walks, one that stands is held up (mind10: also when the plan itself does not move)");
check(bodyDoing("works", PLAN, null).doing === "works", "no body (drawn only): the plan's word stands");
check(bodyDoing("works", PLAN, standing).doing === HELD_UP, "plan says works, body stands at another place: not working");
const EATING = {doing: "is eating at home", x: 0, z: 0}, FORTY = 40; // the playtest fault: the body runs home 40 blocks away and the creature (card, name tag) said "is eating at home"
check(wordsOfBody(EATING, {x: FORTY, z: 0, moving: true}, false) === "is walking", "creature words: body 40 blocks from the plan runs: walking, not eating at home");
check(wordsOfBody(EATING, {x: FORTY, z: 0, moving: false}, false) === HELD_UP, "creature words: body 40 blocks away and still: held up");
check(wordsOfBody(EATING, {x: 0.5, z: 0, moving: false}, false) === "is eating at home", "creature words: at the table the plan word stands");
check(wordsOfBody({...EATING, rig: {}}, {x: FORTY, z: 0, moving: false}, false) === "is eating at home" && wordsOfBody(EATING, {x: FORTY, z: 0, moving: true}, true) === "is eating at home", "a crew figure and an errand keep their own words");
// mind10 (playtest7 cards): the leg's walk word of a body that stands at its place, a body that pushes at a wall, a destination that is not a place
check(bodyDoing("is heading home", PLAN, {x: 0.5, z: 0, moving: false}).doing === "is at home" && bodyDoing("was called home at dusk", PLAN, {x: 0.5, z: 0, moving: false}).doing === "is at home", "standing at its place after the walk home: at home, not heading home");
check(bodyDoing("is heading home", PLAN, null).doing === "is at home", "no creature (indoors): at home");
check(bodyDoing("is heading home", PLAN, {x: 30, z: 0, moving: true}).doing === "is walking", "walking home still reads walking");
check(bodyDoing("is eating at home", PLAN, {x: 0.5, z: 0, moving: true}).doing === "is walking", "on the way to the seat: walking, not yet eating");
check(bodyDoing("is walking", {...PLAN, moving: false}, {x: 30, z: 0, moving: false}).doing === HELD_UP, "the word is walking and the body does not move (plan not moving either): held up");
check(bodyDoing("is walking", PLAN, {x: 30, z: 0, vx: 4, vz: 0, moving: false}).doing === HELD_UP, "the body's `moving` (displacement) wins over its velocity (a body pushing at a wall)");
check(placeOfDoing("is at home") === "home" && placeOfDoing("is buying plank from Wim Yarrow") === "the stall of Wim Yarrow" && placeOfDoing("is selling at the stall") === "the market stall" && placeOfDoing("plays ball with the other children") === null, "placeOfDoing: no 'heading to is at home.'");
check(describeDoing("is walking", {job: "farmer"}, TOWN, "is at home").going === "home", "the card's heading-to text names a place");
check(placeOfDoing("has no food at home; walks to Hana Reed's stall to buy bread") === "the stall of Hana Reed" && placeOfDoing("has no food at home; walks to Ivo Hale to buy fish") === "Ivo Hale", "an unfed person's walk to buy (unfed.js buyWords) has a place: the stall of the keeper, or the seller at the door");
check(bodyDoing("is asleep", PLAN, {x: 0.5, z: 0, moving: false, resting: false}).doing === "is at home" && bodyDoing("is asleep", PLAN, {x: 0.5, z: 0, moving: false, resting: true}).doing === "is asleep" && bodyDoing("is asleep", PLAN, {x: 0.5, z: 0, moving: false}).doing === "is asleep", "asleep is said of a body that is resting in the bed: by the bed but not laid in it is at home; a body with no act state keeps the plan's word (job 4)");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
