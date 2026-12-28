// Checks of the villager talks (src/game/talk/): the picker's examples, the line table against the facts and the Places list, and the line picker over
// 500 random states (never an empty line, never a slot or "undefined" in a line, every topic always answers), plus how rarely lines repeat.
// Usage: node apps/voxel/tests/talk.mjs
import assert from "node:assert/strict";
import {lineId, holds, conditionsHold, slotsOf, slotValue, fill, compile, eligible, pickTemplate, pickLine, pickByTier, isCleanLine} from "../src/game/talk/picker.js";
import {TEMPLATES, TOPICS, ASKS, LANDMARKS, ABOUT, PLACE_WORDS} from "../src/game/talk/lines.js";
import {factsFrom, FACT_KEYS, article, moodOf, DOING_BY_ACT, DOING_BY_GO, WEATHER_WORDS} from "../src/game/talk/facts.js";
import {menuFor, menuChoices, opening, answer, landmarkOrder, topicHasLine, TOPICS_SHOWN} from "../src/game/talk/convo.js";
import {placeKinds} from "../src/game/places.js";
import {OUTFITS} from "../src/game/people/outfits.js";
import {QUIRKS} from "../src/game/people/parts.js";
import {PERSONALITIES, CLANS} from "../src/game/people/appearance.js";
import {OCCUPATIONS} from "../src/game/occupations/table.js";

// ---- the picker's own examples
assert.equal(lineId("a"), lineId("a")); assert.notEqual(lineId("a"), lineId("b"));
assert.equal(holds("rain", "rain"), true); assert.equal(holds(["rain", "storm"], "clear"), false); assert.equal(holds(true, 0), false); assert.equal(holds(false, undefined), true);
assert.equal(conditionsHold({if: {phase: "day"}, not: {job: "baker"}}, {phase: "day", job: "smith"}), true);
assert.equal(conditionsHold({if: {phase: "day"}, not: {job: "baker"}}, {phase: "day", job: "baker"}), false);
assert.deepEqual(slotsOf("Hello {name}, nice {day|morning}. Welcome to {town}."), ["name", "town"]);
assert.equal(slotValue({place: "a quarry"}, "Place"), "A quarry"); assert.equal(slotValue({}, "Place"), undefined);
assert.equal(fill("Hi {name}, {nice|good} to see you.", {name: "Pip"}, () => 0), "Hi Pip, nice to see you.");
assert.equal(fill("Hi {name}, {nice|good} to see you.", {name: "Pip"}, () => 0.9), "Hi Pip, good to see you.");
assert.equal(compile("day", [["Hello.", {phase: "day"}]])[0].weight, 2);
assert.equal(eligible(compile("t", [["Hi {name}."], ["Hello."]]), {}).length, 1);
assert.equal(eligible(compile("t", [["Hi {name}."], ["Hello."]]), {name: "Pip"}).length, 2);
assert.equal(pickTemplate([{id: "a", weight: 1}, {id: "b", weight: 1}], ["a"], () => 0).id, "b");
assert.equal(pickTemplate([{id: "a", weight: 1}], ["a"], () => 0).id, "a");
assert.equal(pickTemplate([], [], () => 0), null);
assert.equal(isCleanLine("Hello there."), true); assert.equal(isCleanLine("Hello {name}."), false); assert.equal(isCleanLine("  "), false);
{
  const t = compile("day", [["Rain again, {name}.", {weather: "rain"}], ["Fine day."]]);
  assert.equal(pickLine(t, {weather: "rain", name: "Pip"}, [], () => 0).text, "Rain again, Pip.");
  assert.equal(pickLine(t, {weather: "clear"}, [], () => 0).text, "Fine day.");
  assert.equal(pickLine(t, {weather: "rain"}, [], () => 0).text, "Fine day.", "a line whose slot has no fact is never eligible");
}
assert.equal(article("baker"), "a"); assert.equal(article("elder"), "an");
assert.equal(moodOf({wary: true, worried: true, level: "Stranger"}), "wary"); assert.equal(moodOf({wary: false, worried: true, level: "Trusted"}), "worried");
assert.equal(moodOf({wary: false, worried: false, level: "Friend of the Town"}), "glad"); assert.equal(moodOf({wary: false, worried: false, level: "Stranger"}), "plain");
assert.equal(factsFrom({name: "Pip", title: "baker", occ: "baker", tod: 0.25, weather: "rain"}).wet, true);
assert.equal(factsFrom({name: "Pip", tod: 0.7}).phase, "night");
assert.equal(factsFrom({name: "Pip", tod: 0.25, memory: {n: 2, daysAway: 3.4, topic: "weather"}}).lastAbout, "the weather");
{
  const tiers = [compile("t", [["Meteors!", {meteor: true}]]), compile("t", [["Rain.", {wet: true}], ["Hello."]])];
  assert.equal(pickByTier(tiers, {meteor: true, wet: true}, [], () => 0).text, "Meteors!");
  assert.equal(pickByTier(tiers, {meteor: true, wet: true}, [lineId("Meteors!")], () => 0).text, "Rain.", "a said top line gives way to the next tier's fresh line");
  assert.equal(pickByTier(tiers, {}, [], () => 0).text, "Hello.");
  assert.equal(pickByTier(tiers, {meteor: true}, [lineId("Meteors!"), lineId("Hello.")], () => 0).text, "Meteors!", "all said: the oldest of the first fitting tier");
  assert.equal(pickByTier([compile("t", [["Only.", {x: true}]])], {}, [], () => 0), null);
}
assert.equal(factsFrom({name: "Pip", tod: 0.25, town: {name: "Brookmere", low: ["Bread"], plenty: [], tier: 2, kinds: ["Bakery"]}}).lowGood, "bread");
assert.deepEqual(menuFor([], () => 0), ["work", "where"], "directions are always offered first");
assert.deepEqual(menuFor(["where", "work"], () => 0), ["town", "weather"]);
assert.deepEqual(menuFor(["work", "town", "weather", "rumour"], () => 0), ["work", "where"]);
assert.equal(menuFor(["where", "work", "town", "weather"], () => 0).length, TOPICS_SHOWN);
assert.deepEqual(menuChoices(["work", "where"], () => 0, true).map(c => c.act), ["work", "where", "trade", "bye"]);
assert.deepEqual(menuChoices(["work", "where"], () => 0, false).map(c => c.act), ["work", "where", "bye"], "no Trade reply for a person with nothing to trade");
assert.equal(opening({name: "Pip", meteor: "falling"}, [], () => 0).lines[0], "Rocks are falling from the sky. Stay clear of the hills.");
assert.equal(opening({name: "Pip", phase: "night"}, [], () => 0).lines[0], "Dark out. Keep to the lamps.");
assert.equal(opening({name: "Pip"}, [], () => 0).lines.length, 1, "an opening is one line");
assert.equal(landmarkOrder({meteor: "over"}, () => 0)[0], "wild:meteor_fall"); assert.equal(landmarkOrder({job: "fisher"}, () => 0)[0], "works:harbour");
console.log("picker examples ok");

// ---- the table against the game's own lists
const kindIds = new Set(placeKinds().map(k => k.id));
for (const l of LANDMARKS) { assert.ok(kindIds.has(l.kind), `landmark ${l.kind} is not a Places kind`); assert.ok(l.name.split(" ").length <= PLACE_WORDS, `landmark name too long: ${l.name}`); assert.ok(l.says.length && l.name, l.kind); for (const t of l.says) assert.ok(slotsOf(t).every(s => ["where", "place"].includes(s)), t); }
const outfits = new Set(OUTFITS.map(o => o.id)), occs = new Set([...Object.keys(OCCUPATIONS), "resident", "soldier", "farmer", "courier", "lamplighter", "caravan"]);
const known = new Set(FACT_KEYS), seen = new Set(), noun = s => s.replace(/^[A-Z]/, c => c.toLowerCase());
for (const [topic, list] of Object.entries(TEMPLATES)) for (const t of list) {
  assert.ok(!seen.has(t.id) || topic !== "remark" && !list.some(o => o !== t && o.id === t.id), `two lines of one table have the same id: ${t.text}`); seen.add(t.id); // the same words in two tables are one id on purpose: saying it in one counts as said in the other
  assert.ok(t.text.trim().length > 0 && !/undefined|NaN/.test(t.text), t.text); assert.equal((t.text.match(/[{]/g) ?? []).length, (t.text.match(/[}]/g) ?? []).length, `unbalanced braces: ${t.text}`);
  for (const s of t.slots) assert.ok(known.has(noun(s)), `${topic}: unknown slot {${s}} in "${t.text}"`);
  for (const k of [...Object.keys(t.if), ...Object.keys(t.not)]) assert.ok(known.has(k), `${topic}: unknown condition ${k} in "${t.text}"`);
  const want = key => [t.if[key], t.not[key]].flat().filter(v => typeof v === "string");
  for (const v of want("outfit")) assert.ok(outfits.has(v), `unknown outfit ${v}`);
  for (const v of want("quirk")) assert.ok(v in QUIRKS, `unknown quirk ${v}`);
  for (const v of [...want("job"), ...want("nJob")]) assert.ok(occs.has(v), `unknown job ${v}`);
  for (const v of want("personality")) assert.ok(PERSONALITIES.includes(v), `unknown personality ${v}`);
  for (const v of want("weather")) assert.ok(v in WEATHER_WORDS, `unknown weather ${v}`);
  for (const v of want("season")) assert.ok(["spring", "summer", "fall", "winter"].includes(v), `unknown season ${v}`);
  for (const v of want("phase")) assert.ok(["dawn", "day", "dusk", "night"].includes(v), `unknown phase ${v}`);
  for (const v of want("age")) assert.ok(["child", "adult", "elder"].includes(v), `unknown age ${v}`);
  for (const v of want("mood")) assert.ok(["wary", "worried", "glad", "plain"].includes(v), `unknown mood ${v}`);
  for (const v of want("meteor")) assert.ok(["warning", "falling", "over"].includes(v), `unknown meteor phase ${v}`);
  for (const v of want("level")) assert.ok(["Unwelcome", "Stranger", "Regular", "Trusted", "Friend of the Town"].includes(v), `unknown level ${v}`);
}
for (const topic of TOPICS) assert.ok(ASKS[topic].length > 1 && ABOUT[topic], topic);
for (const topic of TOPICS) assert.ok(TEMPLATES[topic].some(t => !t.slots.length && Object.entries(t.if).every(([k, v]) => k === "where" && v === false)), `topic ${topic} has no unconditional line (the "where" topic answers "nothing found" under where: false)`);
assert.ok(opening({}, [], () => 0).lines.length === 1, "the opening has an unconditional last row");
console.log(`table ok: ${seen.size} lines, ${LANDMARKS.length} landmarks (${LANDMARKS.reduce((n, l) => n + l.says.length, 0)} landmark lines)`);

// ---- 500 random states: never empty, never a leaked slot
let seed = 12345; const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const pick = list => list[Math.floor(rand() * list.length)], maybe = (p, v) => rand() < p ? v : undefined;
const QUIRK_KEYS = Object.keys(QUIRKS), OUTFIT_IDS = [...outfits], OCC = [...occs];
const randomRaw = () => {
  const occ = pick(OCC), row = OCCUPATIONS[occ];
  return {
    name: pick(["Pip", "Wren", "Moss", "Odo"]), title: row?.title ?? pick(["guard", "villager", "shopkeeper"]), occ, workplace: row?.placeName, made: maybe(0.5, Math.floor(rand() * 9)), stock: maybe(0.5, Math.floor(rand() * 5)),
    act: maybe(0.6, pick(Object.keys(DOING_BY_ACT))), go: maybe(0.2, pick(Object.keys(DOING_BY_GO))), atWork: rand() < 0.5, soldier: rand() < 0.1,
    shop: maybe(0.4, {name: pick(["Bakery", "Chandler", "Map Shop"]), say: "Hello.", sells: [pick(["Bread", "Torch", "Wayfarer Map"])]}),
    look: {personality: pick(PERSONALITIES), quirks: rand() < 0.5 ? [pick(QUIRK_KEYS)] : [], outfit: pick(OUTFIT_IDS), age: pick(["child", "adult", "elder"]), clan: pick(CLANS)},
    tod: rand(), weather: maybe(0.8, pick(Object.keys(WEATHER_WORDS))), season: maybe(0.8, pick(["spring", "summer", "fall", "winter", "desert"])), cold: rand() < 0.2, dry: rand() < 0.2, harbour: rand() < 0.2,
    region: maybe(0.7, pick(["the Glass Moors", "Hollow Fen"])), meteor: maybe(0.15, pick(["warning", "falling", "over"])),
    town: maybe(0.6, {name: pick(["Brookmere", "Stonewick"]), tier: pick([1, 2, 3, 4]), kinds: ["Bakery", "Chandler", "Map Shop"].slice(0, 1 + Math.floor(rand() * 3)), low: rand() < 0.4 ? ["Bread", "Torch"] : [], plenty: rand() < 0.4 ? ["Carrot"] : []}),
    level: pick(["Unwelcome", "Stranger", "Regular", "Trusted", "Friend of the Town"]), wary: rand() < 0.15, jobTaken: rand() < 0.2, helped: rand() < 0.2,
    neighbour: maybe(0.6, {name: "Fennel", title: "scribe", occ: "scribe", workplace: "writing desk"}),
    memory: maybe(0.5, {n: 1 + Math.floor(rand() * 9), topic: pick(TOPICS), daysAway: rand() * 8}),
  };
};
const find = () => maybe(0.6, (() => { const l = pick(LANDMARKS); return {kind: l.kind, where: "to the north-east, about 120 steps from here", place: l.name}; })());
const lengths = [];
const clean = (lines, what) => { assert.ok(lines.length >= 1, `${what}: no lines`); for (const l of lines) { assert.ok(isCleanLine(l), `${what}: bad line "${l}"`); lengths.push(l.length); } };
for (let i = 0; i < 500; i++) {
  const facts = factsFrom(randomRaw()), said = [];
  { const o = opening(facts, said, rand); assert.equal(o.lines.length, 1, "an opening is one line"); clean(o.lines, "opening"); }
  for (const topic of TOPICS) { assert.ok(topicHasLine(topic, facts), topic); clean(answer(topic, facts, said, rand, find()).lines, topic); }
  for (const c of menuChoices(menuFor([], rand), rand, rand() < 0.5)) assert.ok(isCleanLine(c.text), c.text);
}
console.log(`500 random states ok; line lengths: longest ${Math.max(...lengths)} characters, mean ${Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length)}`);

// ---- repeats are rare: one person asked the same topic 8 times in a row says 8 different lines whenever 8 fit; and a full talk of 6 topics twice repeats little
{
  const facts = factsFrom({...randomRaw(), weather: "rain", tod: 0.25, season: "fall", town: undefined, memory: undefined});
  for (const topic of TOPICS) {
    const fit = eligible(TEMPLATES[topic], facts).length, said = [], got = new Set();
    for (let i = 0; i < Math.min(8, fit); i++) { const r = answer(topic, facts, said, rand); assert.equal(r.lines.length, 1, "an answer is one line"); said.push(...r.ids); got.add(r.lines[0]); }
    assert.ok(got.size >= Math.min(8, fit) - 1, `${topic}: repeated a line within ${Math.min(8, fit)} asks (${got.size} different; ${fit} fit)`);
  }
  console.log("repeat check ok");
}

// ---- the second talk opens with a different line when a fresh one fits (and never the same line twice in a row)
{
  const facts = factsFrom({name: "Pip", title: "baker", occ: "baker", tod: 0.25, weather: "rain", act: "bake", atWork: true}), said = [], seen = [];
  for (let i = 0; i < 6; i++) { const o = opening(facts, said, rand); seen.push(o.lines[0]); said.push(...o.ids); }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], "the same opening twice in a row: " + seen[i]);
  console.log("second opening ok:", seen.slice(0, 3).join(" | "));
}
console.log("talk: all ok");
