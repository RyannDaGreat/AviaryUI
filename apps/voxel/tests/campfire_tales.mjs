// The campfire storyteller (vignettes/campfire_tales.js, scenes_camp.js CAMPFIRE_LOGS, acts.js `tell` and SEAT_TICKS.story), without a browser: the tales, the scene's
// entities across many fires, the seat tick and the click act on a stand-in of the Vignettes object.
// Run: node tests/campfire_tales.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {TALES, STORY_FIRST, STORY_GAP, tellOf, nextLine, dueLine} from "../src/game/vignettes/campfire_tales.js";
import {CAMPFIRE_LOGS} from "../src/game/vignettes/scenes_camp.js";
import {makeScene} from "../src/game/vignettes/scene.js";
import {EXTRA_ACTS, SEAT_TICKS, EXTRA_HINTS} from "../src/game/vignettes/acts.js";
import {LOOKS} from "../src/game/vignettes/models.js";
import {createTerrain} from "../src/game/terrain.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
/** The longest line the HUD pill shows comfortably (letters). */
const MAX_LINE = 120;

// 1. the tales
const banned = fs.readFileSync(new URL("../../../agents/ai_words.txt", import.meta.url), "utf8").split("\n").filter(l => l && !l.startsWith("#")).map(w => new RegExp(`\\b${w}`, "i"));
const lines = TALES.flatMap(t => t.lines);
check("tales: several, each of three to six lines", TALES.length >= 6 && TALES.every(t => t.lines.length >= 3 && t.lines.length <= 6), `(${TALES.length} tales, ${lines.length} lines)`);
check(`tales: every line fits the pill (${MAX_LINE} letters)`, lines.every(l => l.length <= MAX_LINE), `(longest ${Math.max(...lines.map(l => l.length))})`);
check("tales: none of the words in ai_words.txt", lines.concat(TALES.map(t => t.title)).every(l => !banned.some(re => re.test(l))), banned.filter(re => lines.some(l => re.test(l))).join(" "));
check("tales: titles are different", new Set(TALES.map(t => t.title)).size === TALES.length);
check("tales: tellOf covers the whole range", tellOf(0) === TALES[0] && tellOf(0.9999999) === TALES[TALES.length - 1]);

// 2. dueLine and nextLine
const tale = ["a", "b", "c"];
check("dueLine: nothing before the first, then one line per gap, then nothing", dueLine(tale, 0, STORY_FIRST - 0.1) === null && dueLine(tale, 0, STORY_FIRST) === "a" && dueLine(tale, 1, STORY_FIRST + STORY_GAP - 0.1) === null
  && dueLine(tale, 1, STORY_FIRST + STORY_GAP) === "b" && dueLine(tale, 3, 1e6) === null);
check("nextLine: goes round", [0, 1, 2, 3, 4].map(i => nextLine(tale, i)).join("") === "abcab");

// 3. the scene: across many fires, about a third have a teller; the teller sits on a stump with the fire in front; every seat of a teller fire carries the tale
{
  const gen = createTerrain("penguin");
  let withTeller = 0, total = 400, bad = [];
  for (let seed = 1; seed <= total; seed++) {
    const s = makeScene({gen, b: null, ox: 0, oz: 0, rot: 0, L: 60, seed: seed * 7919});
    CAMPFIRE_LOGS.draw(s);
    const people = s.entities.filter(e => e.prop === "vg_person"), seats = s.entities.filter(e => e.act === "sit");
    if (!people.length) { if (seats.length !== 4 || seats.some(e => e.tick)) bad.push(`quiet fire ${seed}: ${seats.length} seats`); continue; }
    withTeller++;
    const t = people[0];
    if (people.length !== 1 || t.look !== "storyteller" || t.pose !== "sit" || t.act !== "tell" || !t.story?.length || !LOOKS[t.look]) bad.push(`teller ${seed}`);
    if (seats.length !== 3 || seats.some(e => e.tick !== "story" || e.story !== t.story || !e.hint)) bad.push(`seats of ${seed}`);
    if (seats.some(e => Math.hypot(e.x - t.x, e.z - t.z) < 1)) bad.push(`a seat on the teller ${seed}`);
  }
  check("scene: about a third of the fires have a teller, 35% give or take", withTeller > total * 0.25 && withTeller < total * 0.45, `(${withTeller} of ${total})`);
  check("scene: a teller fire has one seated teller and three seats with the tale, a quiet fire its four plain seats", bad.length === 0, bad.slice(0, 3).join("; "));
}

// 4. the acts on a stand-in vignettes object
{
  const said = [], vg = {heard: new Map(), g: {say: t => said.push(t)}, discover: () => {}};
  const e = {id: "x#1", story: tale};
  for (let i = 0; i < 4; i++) EXTRA_ACTS.tell(vg, e);
  check("tell: each click is the next line, round and round", said.join("") === "abca");
  check("tell: has a hint", /listen|hear/.test(EXTRA_HINTS.tell));
  const seat = {e: {story: tale}, t: 0}, told = [];
  vg.g.say = t => told.push(t);
  for (let t = 0; t < 60; t += 0.1) { seat.t = t; SEAT_TICKS.story(vg, seat); }
  check("seat tick: the tale is told once, in order, a line every gap", told.join("") === "abc" && seat.told === 3);
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
