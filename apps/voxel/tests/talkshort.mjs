// The style target of everything an NPC says (owner: "Keep conversations with NPC's short and meaningful and not meandering"), checked on the written content:
//   1. no line is over LINE_WORDS words, except the story lines of the sources in STORY_SOURCES (each with its reason), which stay under STORY_WORDS;
//   2. no conversation chains more lines than it may: a dialogue node says at most LINES_BEFORE_ACTION lines, the first useful thing of a story person (a gift, a note, a spell) is
//      at most MAX_CLICKS_TO_USEFUL clicks away, a villager opens with one line and answers with one;
//   3. no line twice in a row: no equal neighbours in any cycled list (the wrap counts), no duplicate in a list, and a simulated run of villager talks never repeats a line back to back;
//   4. a trader opens its trade window on the first right click, with or without an item in hand; only a gnome with nothing to trade talks first.
// It also prints the table of lines, words and conversation lengths per kind of NPC. Usage: node apps/voxel/tests/talkshort.mjs
import assert from "node:assert/strict";
import {LINE_WORDS, STORY_WORDS, LINES_BEFORE_ACTION, wordCount} from "../src/game/talk/style.js";
import {sources} from "./talksources.mjs";

/** Clicks from the default first node of a story person to the first choice that gives something (give, spell or note). A named limit of this test, not of the engine. */
const MAX_CLICKS_TO_USEFUL = 2;
/** The shortest reason an allowlist entry may give (characters): a word or two is not a reason. */
const MIN_REASON = 20;

/**
 * Sources that may keep lines longer than LINE_WORDS (up to STORY_WORDS), each with the reason. A line is flagged `story` by the adapter below, so ordinary speech of the same
 * source (a hint, a reward line, a greeting) still has to be short.
 */
const STORY_SOURCES = {
  "Story people (note trails)": "the end of a note trail: a gift scene and the memory behind it. Each line is one story beat, two at most per screen.",
  "Story wizards": "quest givers: a line has to say what the quest is and why it matters, two at most per screen.",
  "Lightkeepers (garden myths)": "the myths told by the kneeling folk: three short story lines per garden. The hints and rewards of the same folk are not myths and stay short.",
  "Campfire tales": "a tale told at a campfire: a story, told one line at a time.",
};

// ---- the checks: pure functions that return the list of problems (empty = fine), so that the self-test below can prove each one fails on bad content
/** Pure function. Lines over the target: ordinary lines over LINE_WORDS, story lines (of a source in STORY_SOURCES) over STORY_WORDS, and stale or reasonless allowlist entries. @example wordProblems([{name: "A", lines: [{text: "word ".repeat(13)}]}], {}).length // 1 */
function wordProblems(srcs, allowlist) {
  const out = [];
  for (const src of srcs) {
    const allowed = allowlist[src.name];
    for (const l of src.lines) {
      const n = wordCount(l.text);
      if (n > LINE_WORDS && !(l.story && allowed)) out.push(`${src.name}: ${n} words (target ${LINE_WORDS}): "${l.text}"`);
      else if (n > STORY_WORDS) out.push(`${src.name}: story line of ${n} words (story target ${STORY_WORDS}): "${l.text}"`);
    }
    if (allowed && !src.lines.some(l => wordCount(l.text) > LINE_WORDS)) out.push(`${src.name} is in STORY_SOURCES but has no long line: remove the entry`);
  }
  for (const [name, reason] of Object.entries(allowlist)) { if (reason.length < MIN_REASON) out.push(`${name}: write the reason`); if (!srcs.some(s => s.name === name)) out.push(`${name} is not a source`); }
  return out;
}
/** Pure function. Clicks from the default first node of a tree to the first choice that gives something (give, spell or note); null when there is none. */
function clicksToUseful(tree) {
  const seen = new Set(), queue = [[tree.entry[tree.entry.length - 1].node, 0]];
  while (queue.length) {
    const [n, d] = queue.shift(); if (seen.has(n)) continue; seen.add(n);
    for (const c of tree.nodes[n].choices) { if (c.give || c.spell || c.note) return d + 1; if (c.next && tree.nodes[c.next]) queue.push([c.next, d + 1]); }
  }
  return null;
}
/** Pure function. Chains: a node with more than LINES_BEFORE_ACTION lines, or a first useful choice more than MAX_CLICKS_TO_USEFUL clicks away. */
function chainProblems(trees) {
  const out = [];
  for (const [id, tree] of trees) {
    for (const [nodeId, node] of Object.entries(tree.nodes)) if (node.say.length > LINES_BEFORE_ACTION) out.push(`${id}.${nodeId} says ${node.say.length} lines (most ${LINES_BEFORE_ACTION})`);
    const clicks = clicksToUseful(tree);
    if (clicks === null || clicks > MAX_CLICKS_TO_USEFUL) out.push(`${id}: the first useful choice is ${clicks} clicks away (most ${MAX_CLICKS_TO_USEFUL})`);
  }
  return out;
}
/** Pure function. Repeats: a line twice in one cycled list, or followed by itself (the wrap from the last line to the first counts). */
function repeatProblems(srcs) {
  const out = [];
  for (const src of srcs) for (const list of src.lists) {
    if (new Set(list).size !== list.length) out.push(`${src.name}: a line is in a list twice: ${JSON.stringify(list)}`);
    if (list.length > 1) for (let i = 0; i < list.length; i++) if (list[i] === list[(i + 1) % list.length]) out.push(`${src.name}: "${list[i]}" is followed by itself`);
  }
  return out;
}

// ---- self-test: bad content must be caught
{
  const long = "one two three four five six seven eight nine ten eleven twelve thirteen", tree = {entry: [{node: "a"}], nodes: {a: {say: ["x", "y", "z"], choices: [{text: "go", next: "b"}]}, b: {say: ["x"], choices: [{text: "go", next: "c"}]}, c: {say: ["x"], choices: [{text: "take", give: ["k", 1]}]}}};
  assert.equal(wordProblems([{name: "A", lines: [{text: long}]}], {}).length, 1, "a long line must be caught");
  assert.equal(wordProblems([{name: "A", lines: [{text: long, story: true}]}], {A: "a story told at some length, with the reason written down"}).length, 0, "a story line is allowed to be longer, with a reason");
  assert.equal(wordProblems([{name: "A", lines: [{text: long, story: true}]}], {A: "short"}).length, 1, "an allowlist entry needs a written reason");
  assert.equal(wordProblems([{name: "A", lines: [{text: "short line"}]}], {A: "a reason that is long enough to count"}).length, 1, "a stale allowlist entry must be caught");
  assert.equal(wordProblems([{name: "A", lines: [{text: long + " " + long, story: true}]}], {A: "a story told at some length, with the reason written down"}).length, 1, "a story line over the story target must be caught");
  assert.equal(chainProblems([["t", tree]]).length, 2, "a node of three lines and a gift three clicks away must be caught");
  assert.equal(repeatProblems([{name: "A", lists: [["a", "b", "a", "a"]]}]).length, 3, "a duplicate, a line followed by itself and the wrap must be caught");
  assert.equal(repeatProblems([{name: "A", lists: [["a", "b", "a"]]}]).length, 2, "the wrap from the last line to the first must be caught");
  assert.equal(repeatProblems([{name: "A", lists: [["a", "b", "c"]]}]).length, 0);
  console.log("self-test ok: the checks catch long lines, long chains and repeats");
}

// ---- 1. words per line, and the table
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
console.log("| NPC kind | lines | mean words | p90 | max | over 12 | cycled lists |\n|---|---|---|---|---|---|---|");
let total = 0;
for (const src of sources) {
  const w = src.lines.map(l => wordCount(l.text)); total += w.length;
  console.log(`| ${src.name} | ${w.length} | ${(w.reduce((a, b) => a + b, 0) / w.length).toFixed(1)} | ${pct(w, 0.9)} | ${Math.max(...w)} | ${w.filter(x => x > LINE_WORDS).length} | ${src.lists.length} |`);
}
console.log(`| TOTAL | ${total} | | | | | |`);
assert.deepEqual(wordProblems(sources, STORY_SOURCES), [], "lines over the style target");
console.log("words per line ok");

// ---- 2. chains
assert.deepEqual(chainProblems(sources.flatMap(s => s.trees ?? [])), [], "conversations that chain too many lines");
console.log("conversation length ok");

// ---- 3. no line twice in a row
assert.deepEqual(repeatProblems(sources), [], "lines repeated back to back");
{
  const {factsFrom} = await import("../src/game/talk/facts.js"), {opening, answer, menuFor, menuChoices} = await import("../src/game/talk/convo.js"), {TOPICS} = await import("../src/game/talk/lines.js");
  let seed = 99; const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = list => list[Math.floor(rand() * list.length)];
  const states = Array.from({length: 40}, () => factsFrom({name: "Pip", title: "baker", occ: pick(["baker", "scribe", "resident", "soldier", "fisher"]), tod: rand(), weather: pick(["clear", "rain", "storm", undefined]), act: pick(["bake", undefined]),
    atWork: rand() < 0.5, meteor: rand() < 0.1 ? "over" : undefined, look: {personality: pick(["bold", "shy", "fussy"]), quirks: [], outfit: "sailor", age: "adult", clan: "x"}, level: pick(["Stranger", "Trusted"]), town: rand() < 0.5 ? {name: "Brookmere", tier: 2, kinds: ["Bakery"], low: [], plenty: []} : undefined}));
  let steps = 0;
  for (const facts of states) {
    const said = [], shown = [];
    const o = opening(facts, said, rand); assert.equal(o.lines.length, 1, "an opening is one line"); shown.push(o.lines[0]); said.push(...o.ids);
    for (let i = 0; i < 12; i++) {
      const topic = pick(TOPICS), a = answer(topic, facts, said, rand); assert.equal(a.lines.length, 1, "an answer is one line");
      assert.notEqual(a.lines[0], shown[shown.length - 1], `the same line twice in a row: "${a.lines[0]}"`);
      shown.push(a.lines[0]); said.push(...a.ids); steps++;
      const o2 = opening(facts, said, rand); assert.notEqual(o2.lines[0], shown[shown.length - 1], `the same opening twice in a row: "${o2.lines[0]}"`); shown.push(o2.lines[0]); said.push(...o2.ids);
    }
    for (const c of menuChoices(menuFor([], rand), rand, true)) assert.ok(wordCount(c.text) <= LINE_WORDS, `reply too long: ${c.text}`);
  }
  console.log(`no repeat in ${steps} simulated answers ok`);
}

// ---- 4. a trader opens its trade window on the first click
{
  const {Interact} = await import("../src/game/interact.js");
  /** A stand-in game: every system the click passes by does nothing and answers nothing; the ones that matter are spies. */
  const quiet = () => new Proxy(function () {}, {get: () => quiet(), apply: () => undefined});
  const withQuiet = target => new Proxy(target, {get: (t, k) => k in t ? t[k] : quiet()});
  const click = ({shop, offers, held, folk}) => {
    const log = [], mob = {kind: "gnome", shop, folk, body: {x: 0, y: 0, z: 0}, gnomeName: "Pip Tester"};
    const real = {
      player: {sneaking: false}, emit: (name) => log.push(name), sound: () => {}, hand: {swingNow: () => {}},
      talks: {open: () => { log.push("talk"); return true; }},
      shops: withQuiet({offersFor: () => offers, jobOffersFor: () => offers, tradeOffersOf: () => offers, use: () => false, folk: {talk: () => log.push("folk")}, greet: () => {}}),
      alive: withQuiet({jobs: withQuiet({offersFor: () => [], readablesFor: () => [], cardFor: () => null, use: () => false})}),
    };
    const g = withQuiet(real);
    const it = Object.create(Interact.prototype); it.g = g; it.mobTarget = {mob}; it.target = null;
    it.use(held);
    return log;
  };
  const offer = [{give: ["gnome_coin", 1], get: ["bread", 1]}];
  assert.deepEqual(click({shop: "bakery", offers: offer, held: null}), ["trade"], "a shopkeeper opens its trade window at once");
  assert.deepEqual(click({shop: undefined, offers: offer, held: null}), ["trade"], "a villager with job goods opens its trade window at once");
  assert.deepEqual(click({shop: undefined, offers: offer, held: {key: "stick"}}), ["trade"], "an item in hand still goes straight to the trade window");
  assert.deepEqual(click({shop: undefined, offers: [], held: null}), ["talk"], "a gnome with nothing to trade talks");
  assert.deepEqual(click({shop: undefined, offers: [], held: {key: "stick"}}), ["trade"], "an item in hand with nothing to trade opens the (empty) window as before");
  assert.deepEqual(click({shop: undefined, offers: offer, held: null, folk: {id: "x", nook: "y"}}), ["folk"], "cave folk keep their own window");
  console.log("trader click ok");
}
console.log("talkshort: all ok");
