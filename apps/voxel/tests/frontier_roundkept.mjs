// A worker whose places are made again under his day (the town grew or shrank: life.js entry() swaps `places`, and a farmer's new places may hold no workRound) goes on with the round his stretch began with:
// before, Avatars.roundTimelineOf read e.places.workRound and threw "Cannot read properties of null (reading 'byDay')" (page v9 sim, Dunfell, day 5: the avatar pass failed for that farmer every frame).
// Run: node tests/frontier_roundkept.mjs
import assert from "node:assert/strict";
import {makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {LEGS} from "../src/game/frontier/world/schedule.js";

const MORNING = LEGS.findIndex(l => l.name === "work");
const head = makeHeadTown({work: true}), {av} = head;
const e = head.entries.find(x => x.places?.workRound);
assert.ok(e, "the town has a worker on a round");
const place = av.whereLeg(e, MORNING);
assert.ok(place.round, "his morning place carries the round");
e.places.workRound = null; // the places were made again with no round for him
const at = av.roundPlace(e, MORNING, place, 5, 100, place.spot);
assert.ok(Number.isFinite(at.x) && Number.isFinite(at.z), "his place on the round is still answered");
console.log("1 passed");
