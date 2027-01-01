// The unfed duty takes off only the card notes it set itself (need12; nothing invented). A note another system set for a person (a kiln owner's "lets X use his kiln", a mender's, a gravedigger's)
// survives the duty's fed poll (UnfedDesk.unsay); a note the duty set (say) is taken off. On the old code the duty's poll deleted every note of a fed person: frontier_kilnrent R1 was red for it.
// Run: node tests/frontier_unfednote.mjs
import assert from "node:assert/strict";
import {UnfedDesk} from "../src/game/frontier/world/day/unfed.js";

const OWNER = 7, RENTER = 8;
const notes = new Map(), desk = Object.assign(Object.create(UnfedDesk.prototype), {rt: {avatars: {notes}}, noted: new Set()});
notes.set(OWNER, "lets Ida use his kiln for 1 wheat"); // set by another system (homekiln.js, for the owner)
assert.equal(desk.unsay(OWNER), false, "the duty set no note for the owner: nothing taken off");
assert.equal(notes.get(OWNER), "lets Ida use his kiln for 1 wheat", "the other system's note survives the poll");
desk.say(RENTER, "lights the kiln with 2 logs");
assert.equal(notes.get(RENTER), "lights the kiln with 2 logs");
assert.equal(desk.unsay(RENTER), true);
assert.equal(notes.has(RENTER), false, "the duty's own note is taken off");
assert.equal(desk.unsay(RENTER), false, "once");
console.log("ok the unfed duty takes off only its own card notes");
