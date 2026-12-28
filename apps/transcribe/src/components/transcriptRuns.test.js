import {test} from "node:test";
import assert from "node:assert/strict";
import {splitRanges, leadLength, wordRuns, groupMatches, segmentOffsets, segmentAt, caretOffset, bandScrollTarget, wrapIndex, shortRegexError, findReadout, liveTailText} from "./transcriptRuns.js";
import {findMatches} from "../lib/transcript.js";

test("splitRanges cuts a piece at match boundaries", () => {
  assert.deepEqual(splitRanges(" not", 4, [{from: 5, to: 8, index: 2}]), [{text: " ", match: -1}, {text: "not", match: 2}]);
  assert.deepEqual(splitRanges("dogs", 10, []), [{text: "dogs", match: -1}]);
  assert.deepEqual(splitRanges("abcdef", 0, [{from: 1, to: 2, index: 0}, {from: 3, to: 5, index: 1}]),
    [{text: "a", match: -1}, {text: "b", match: 0}, {text: "c", match: -1}, {text: "de", match: 1}, {text: "f", match: -1}]);
  assert.deepEqual(splitRanges("word", 10, [{from: 0, to: 3, index: 0}, {from: 20, to: 25, index: 1}]), [{text: "word", match: -1}]);
});

test("leadLength", () => {
  assert.equal(leadLength(" And"), 1);
  assert.equal(leadLength("我"), 0);
});

test("wordRuns: a match spanning two words and the space between", () => {
  const runs = wordRuns([{text: " Ask"}, {text: " not"}], [{from: 3, to: 6, index: 0}]);
  assert.deepEqual(runs, [
    {lead: [{text: " ", match: -1}], body: [{text: "As", match: -1}, {text: "k", match: 0}]},
    {lead: [{text: " ", match: 0}], body: [{text: "n", match: 0}, {text: "ot", match: -1}]},
  ]);
  assert.deepEqual(wordRuns([{text: "我"}, {text: "们"}], []), [{lead: [], body: [{text: "我", match: -1}]}, {lead: [], body: [{text: "们", match: -1}]}]);
});

test("wordRuns agrees with transcript.findMatches offsets", () => {
  const segment = {id: "a", words: [{text: " Ask", start: 0, end: 1}, {text: " not", start: 1, end: 2}, {text: " what", start: 2, end: 3}]};
  const matches = findMatches({language: "en", segments: [segment]}, "k not w");
  const runs = wordRuns(segment.words, groupMatches(matches).get("a"));
  const marked = runs.flatMap(run => [...run.lead, ...run.body]).filter(part => part.match === 0).map(part => part.text).join("");
  assert.equal(marked, "k not w");
  assert.equal(runs.flatMap(run => [...run.lead, ...run.body]).map(part => part.text).join(""), " Ask not what");
});

test("groupMatches keeps global indices", () => {
  assert.deepEqual(groupMatches([{segmentId: "a", from: 1, to: 4}, {segmentId: "b", from: 0, to: 2}, {segmentId: "a", from: 9, to: 12}]).get("a"),
    [{from: 1, to: 4, index: 0}, {from: 9, to: 12, index: 2}]);
});

test("segmentOffsets and segmentAt", () => {
  const offsets = segmentOffsets([{words: [1, 2, 3]}, {words: [4]}, {words: [5, 6]}]);
  assert.deepEqual(offsets, [0, 3, 4]);
  assert.deepEqual([0, 2, 3, 4, 5, -1].map(index => segmentAt(offsets, index)), [0, 0, 1, 2, 2, -1]);
  assert.equal(segmentAt([], 0), -1);
});

test("caretOffset points at the word in the trimmed display text", () => {
  const words = [{text: " Ask"}, {text: " not"}, {text: " what"}];
  assert.equal(caretOffset(words, 2), 8);
  assert.equal("Ask not what".slice(caretOffset(words, 2)), "what");
  assert.equal(caretOffset(words, 0), 0);
  assert.equal(caretOffset([{text: "我"}, {text: "们"}], 1), 1);
});

test("bandScrollTarget only scrolls outside the middle band", () => {
  assert.equal(bandScrollTarget(500, 520, 0, 400, 0.25), 310);
  assert.equal(bandScrollTarget(200, 220, 0, 400, 0.25), null);
  assert.equal(bandScrollTarget(10, 30, 0, 400, 0.25), 0);
});

test("wrapIndex", () => {
  assert.equal(wrapIndex(11, 1, 12), 0);
  assert.equal(wrapIndex(0, -1, 12), 11);
  assert.equal(wrapIndex(4, 1, 12), 5);
});

test("shortRegexError and findReadout", () => {
  let message = "";
  try { new RegExp("(", "giu"); } catch (error) { message = error.message; }  // the real V8 message, to test the prefix pattern
  assert.equal(shortRegexError(message), "Unterminated group");
  assert.equal(shortRegexError("Bad pattern"), "Bad pattern");
  assert.deepEqual(findReadout({matches: [1, 2, 3], error: ""}, 1, "you"), {text: "2 of 3", error: false});
  assert.deepEqual(findReadout({matches: [1, 2], error: ""}, 5, "you"), {text: "2 of 2", error: false});
  assert.deepEqual(findReadout({matches: [], error: ""}, 0, "zebra"), {text: "No matches", error: false});
  assert.deepEqual(findReadout({matches: [], error: ""}, 0, ""), {text: "", error: false});
  assert.deepEqual(findReadout({matches: [], error: message}, 0, "("), {text: "Unterminated group", error: true});
});

test("liveTailText takes the longer of provisional and partial", () => {
  assert.equal(liveTailText([{text: " so we"}, {text: " went"}], " so we went to"), " so we went to");
  assert.equal(liveTailText([{text: " so we"}, {text: " went"}], " so"), " so we went");
  assert.equal(liveTailText([], " hello"), " hello");
  assert.equal(liveTailText([], ""), "");
});
