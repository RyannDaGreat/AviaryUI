// What a click on a building shows from the sim (housecard.js lotNotes): the household, the damage and its day, the mend, who mended it; a line only when the sim has the data.
// Run: node tests/frontier_housecard.mjs     Exit code 1 on a failure.
import {lotNotes} from "../src/game/frontier/world/housecard.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const base = {residents: [], building: null, progress: [], events: [], townId: 0, daysPerYear: 12, nameOf: id => `P${id}`};
check(lotNotes({...base, residents: ["Ann Fry", "Bo Fry", "Cy Fry"]})[0] === "Lives here: Ann Fry, Bo Fry and Cy Fry.", "the household in words");
check(lotNotes(base).length === 0, "nothing known: no lines");
const hazard = {kind: "hazard", day: 1205, town: 0, text: "A house lost a quarter", data: {hazard: "damage", building: 3}};
const damaged = lotNotes({...base, building: {id: 3, damage: 0.25}, events: [hazard], progress: [{kind: "repair", mend: 3, daysDone: 1, daysTotal: 4, stage: "building", stalled: "no planks"}]});
check(damaged.join("|") === "Damaged: 25% of it is gone.|Year 100, day 6: A house lost a quarter.|Mend: building, 25% done, held up: no planks.", `damage, its day and the mend (${damaged.join(" | ")})`);
const mended = lotNotes({...base, building: {id: 3, damage: 0}, events: [hazard, {kind: "building_repaired", day: 1210, town: 0, actors: [7, 8], text: "x", data: {mend: 3}}]});
check(mended.at(-1) === "Mended Year 100, day 11 by P7 and P8.", `who mended it (${mended.at(-1)})`);
check(lotNotes({...base, building: {id: 3, damage: 0}, events: [{...hazard, town: 1}]}).length === 0, "another town's damage is not shown");
check(lotNotes({...base, residents: ["Ann Fry"], mendWhy: "Ann Fry cannot mend the hole in the house: no crate"}).join("|") === "Lives here: Ann Fry.|Ann Fry cannot mend the hole in the house: no crate.", "a hole the household could not mend: the reason is a line of the card");
console.log(failed ? `${failed} failed` : "frontier housecard: ok");
process.exit(failed ? 1 : 0);
