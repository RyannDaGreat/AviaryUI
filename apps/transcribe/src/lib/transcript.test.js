import { test } from "node:test";
import assert from "node:assert/strict";
import {
    formatTimestamp, formatClock, wordsText, segmentText, newId, groupSegments, flattenWords, wordIndexAt,
    tokenizeText, retimeWords, editSegmentText, findMatches, replaceMatches, buildCues, wrapLines, lcsPairs,
    spliceRanges, toSRT, toVTT, toTXT, toJSON, fromJSON, transcriptStats,
} from "./transcript.js";

const W = (text, start, end) => ({ text, start, end });

// "And so my fellow Americans, ask not what your country can do for you, ask what you can do for your country."
const JFK = [
    W(" And", 0, 0.3), W(" so", 0.3, 0.6), W(" my", 0.6, 1.0), W(" fellow", 1.0, 1.4), W(" Americans,", 1.4, 2.1),
    W(" ask", 3.2, 3.6), W(" not", 3.6, 4.2), W(" what", 5.0, 5.3), W(" your", 5.3, 5.6), W(" country", 5.6, 6.1),
    W(" can", 6.1, 6.4), W(" do", 6.4, 6.7), W(" for", 6.7, 7.0), W(" you,", 7.0, 7.6), W(" ask", 8.0, 8.4),
    W(" what", 8.4, 8.7), W(" you", 8.7, 9.0), W(" can", 9.0, 9.3), W(" do", 9.3, 9.6), W(" for", 9.6, 9.9),
    W(" your", 9.9, 10.2), W(" country.", 10.2, 10.9),
];
const JFK_TEXT = "And so my fellow Americans, ask not what your country can do for you, ask what you can do for your country.";
const jfkTranscript = () => ({ language: "en", segments: [{ id: "s1", words: JFK }] });

/** Command. Asserts word times never go backwards and every end >= start. */
function assertMonotonic(words) {
    words.forEach((w, i) => {
        assert.ok(w.start <= w.end, `word ${i} ${JSON.stringify(w)} ends before it starts`);
        if (i) assert.ok(w.start >= words[i - 1].start, `word ${i} starts before word ${i - 1}`);
    });
}

/** Pure function. n contiguous words of `duration` s each; texts from textAt(i), extra gap before index gapAt. */
function makeWords(n, { duration = 0.5, textAt = (i) => ` w${i}`, gapAt = -1, gap = 0 } = {}) {
    return Array.from({ length: n }, (_, i) => {
        const start = i * duration + (gapAt >= 0 && i >= gapAt ? gap : 0);
        return W(textAt(i), start, start + duration);
    });
}

/** Near-pure function (stateful PRNG). Deterministic random numbers in [0, 1) (mulberry32). */
function prng(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

test("formatTimestamp", () => {
    assert.equal(formatTimestamp(0), "00:00:00.000");
    assert.equal(formatTimestamp(62.345), "00:01:02.345");
    assert.equal(formatTimestamp(3725.5, { separator: "," }), "01:02:05,500");
    assert.equal(formatTimestamp(1.9996), "00:00:02.000"); // rounds to ms without "1000" ms
    assert.equal(formatTimestamp(62.345, { hours: false }), "01:02.345");
    assert.equal(formatTimestamp(3725.5, { hours: false }), "62:05.500");
    assert.throws(() => formatTimestamp(-1), RangeError);
    assert.throws(() => formatTimestamp(NaN), /formatTimestamp: expected seconds >= 0/);
});

test("formatClock", () => {
    assert.equal(formatClock(0), "0:00");
    assert.equal(formatClock(62.9), "1:02");
    assert.equal(formatClock(3723), "1:02:03");
    assert.equal(formatClock(36000), "10:00:00");
    assert.throws(() => formatClock(Infinity), RangeError);
});

test("wordsText and segmentText", () => {
    assert.equal(wordsText(JFK), JFK_TEXT);
    assert.equal(wordsText([]), "");
    assert.equal(segmentText({ id: "x", words: [W("我", 0, 1), W("们", 1, 2)] }), "我们");
});

test("newId is short and unique", () => {
    const ids = Array.from({ length: 1000 }, newId);
    assert.ok(ids.every((id) => /^[0-9a-z]{8}$/.test(id)));
    assert.equal(new Set(ids).size, ids.length);
});

test("groupSegments: one sentence stays one segment, words preserved", () => {
    const segments = groupSegments(JFK);
    assert.equal(segments.length, 1);
    assert.deepEqual(segments[0].words, JFK);
    assert.equal(typeof segments[0].id, "string");
});

test("groupSegments: a pause >= 1.2 s starts a new segment", () => {
    const words = [W(" Ask", 0, 0.5), W(" not.", 0.5, 1), W(" Thank", 2.2, 2.6), W(" you.", 2.6, 3), W(" Bye", 4.1, 4.5)];
    const segments = groupSegments(words);
    assert.deepEqual(segments.map(segmentText), ["Ask not.", "Thank you. Bye"]); // 1.1 s gap does not split
    assert.notEqual(segments[0].id, segments[1].id);
});

test("groupSegments: sentence end splits once the segment lasts >= 12 s", () => {
    const words = makeWords(30, { textAt: (i) => (i === 9 || i === 25 ? ` s${i}.` : ` w${i}`) });
    assert.deepEqual(groupSegments(words).map((s) => s.words.length), [26, 4]); // 5 s at word 9 is not enough
});

test("groupSegments: sentence end splits once the segment has >= 40 words", () => {
    const words = makeWords(45, { duration: 0.2, textAt: (i) => (i === 39 ? " end." : " w") });
    assert.deepEqual(groupSegments(words).map((s) => s.words.length), [40, 5]);
});

test("groupSegments: closing quotes after sentence punctuation count as a sentence end", () => {
    const words = makeWords(30, { textAt: (i) => (i === 25 ? ' go."' : ` w${i}`) });
    assert.deepEqual(groupSegments(words).map((s) => s.words.length), [26, 4]);
});

test("groupSegments: segments over 30 s split at the largest pause", () => {
    const words = makeWords(80, { gapAt: 50, gap: 0.5 }); // 40.5 s, no punctuation, one 0.5 s pause
    assert.deepEqual(groupSegments(words).map((s) => s.words.length), [50, 30]);
    const even = makeWords(80); // no pauses at all: split nearest the middle
    assert.deepEqual(groupSegments(even).map((s) => s.words.length), [40, 40]);
    const long = makeWords(200); // 100 s -> every part <= 30 s
    const parts = groupSegments(long);
    assert.ok(parts.every((s) => s.words.at(-1).end - s.words[0].start <= 30));
    assert.deepEqual(flattenWords(parts), long);
});

test("groupSegments: empty input", () => {
    assert.deepEqual(groupSegments([]), []);
});

test("flattenWords and wordIndexAt", () => {
    const segments = [{ id: "a", words: JFK.slice(0, 5) }, { id: "b", words: JFK.slice(5) }];
    const words = flattenWords(segments);
    assert.deepEqual(words, JFK);
    assert.equal(wordIndexAt(words, -0.1), -1);
    assert.equal(wordIndexAt(words, 0), 0);
    assert.equal(wordIndexAt(words, 1.2), 3); // " fellow"
    assert.equal(wordIndexAt(words, 2.5), 4); // gap after " Americans," -> previous word
    assert.equal(wordIndexAt(words, 3.2), 5); // exactly at " ask" start
    assert.equal(wordIndexAt(words, 10.5), 21);
    assert.equal(wordIndexAt(words, 99), 21);
    assert.equal(wordIndexAt([], 1), -1);
});

test("tokenizeText", () => {
    assert.deepEqual(tokenizeText(" And so, my fellow Americans."), [" And", " so,", " my", " fellow", " Americans."]);
    assert.deepEqual(tokenizeText("Ask  not\nwhat "), ["Ask", "  not", "\nwhat"]);
    assert.deepEqual(tokenizeText("我们去北京。"), ["我", "们", "去", "北", "京。"]);
    assert.deepEqual(tokenizeText("「東京」へ行く"), ["「東", "京」", "へ", "行", "く"]);
    assert.deepEqual(tokenizeText("我用iPhone拍照"), ["我", "用", "iPhone", "拍", "照"]);
    assert.deepEqual(tokenizeText("   "), []);
    assert.deepEqual(tokenizeText(""), []);
    assert.equal(tokenizeText(" And so, my").join(""), " And so, my");
});

test("lcsPairs", () => {
    assert.deepEqual(lcsPairs(["ask", "not", "what"], ["ask", "what"]), [[0, 0], [2, 1]]);
    assert.deepEqual(lcsPairs([], ["a"]), []);
});

test("retimeWords: fixing a misheard word keeps all timings", () => {
    const misheard = JFK.map((w, i) => (i === 9 ? W(" county", w.start, w.end) : w));
    const fixed = retimeWords(misheard, " " + JFK_TEXT);
    assert.deepEqual(fixed, JFK);
});

test("retimeWords: replaced words share their span by character length", () => {
    const words = retimeWords(JFK.slice(7, 11), " what the nation can"); // "your country" (5.3-6.1) -> "the nation"
    assert.deepEqual(words, [W(" what", 5.0, 5.3), W(" the", 5.3, 5.567), W(" nation", 5.567, 6.1), W(" can", 6.1, 6.4)]);
});

test("retimeWords: insertion gets the gap between neighbours, or zero length", () => {
    const words = retimeWords(JFK.slice(0, 7), " And so my dear fellow Americans, please ask not");
    assert.deepEqual(words.map((w) => w.text).join(""), " And so my dear fellow Americans, please ask not");
    assert.deepEqual(words[3], W(" dear", 1.0, 1.0)); // no gap between " my" and " fellow"
    assert.deepEqual(words[6], W(" please", 2.1, 3.2)); // fills the pause
    assert.deepEqual(words[4], JFK[3]);
    const split = retimeWords(JFK.slice(4, 6), " Americans, I say, ask"); // "I" (1 char) and "say," (4) share the 1.1 s gap
    assert.deepEqual(split.map((w) => [w.start, w.end]), [[1.4, 2.1], [2.1, 2.32], [2.32, 3.2], [3.2, 3.6]]);
    assert.deepEqual(retimeWords(JFK.slice(0, 2), " Well, and so"), [W(" Well,", 0, 0), W(" and", 0, 0.3), W(" so", 0.3, 0.6)]);
    assert.deepEqual(retimeWords(JFK.slice(0, 2), " And so on"), [JFK[0], JFK[1], W(" on", 0.6, 0.6)]);
});

test("retimeWords: deleted words vanish, others keep timing", () => {
    const words = retimeWords(JFK.slice(0, 5), " And fellow Americans,");
    assert.deepEqual(words, [JFK[0], JFK[3], JFK[4]]);
});

test("retimeWords: punctuation and case edits keep timing", () => {
    const words = retimeWords(JFK.slice(4, 7), " Americans! Ask not");
    assert.deepEqual(words, [W(" Americans!", 1.4, 2.1), W(" Ask", 3.2, 3.6), W(" not", 3.6, 4.2)]);
});

test("retimeWords: CJK edits retime per character", () => {
    const old = [W("我", 0, 0.2), W("们", 0.2, 0.4), W("去", 0.4, 0.6), W("东", 0.6, 0.8), W("京。", 0.8, 1.0)];
    assert.deepEqual(retimeWords(old, "我们去南京。"), [W("我", 0, 0.2), W("们", 0.2, 0.4), W("去", 0.4, 0.6), W("南", 0.6, 0.8), W("京。", 0.8, 1.0)]);
});

test("retimeWords: empty text, and edits always stay monotonic", () => {
    assert.deepEqual(retimeWords(JFK, "   "), []);
    assert.throws(() => retimeWords([], "hello"), /no old words/);
    assert.throws(() => retimeWords(JFK, null), TypeError);
    const random = prng(42);
    const vocabulary = ["ask", "not", "what", "your", "country", "can", "do", "the", "nation", "you,", "please"];
    for (let trial = 0; trial < 200; trial++) {
        const tokens = JFK.map((w) => w.text).filter(() => random() > 0.3);
        const edited = tokens.flatMap((t) => (random() < 0.2 ? [t, " " + vocabulary[Math.floor(random() * vocabulary.length)]] : [t]));
        const words = retimeWords(JFK, edited.join(""));
        assert.equal(words.map((w) => w.text).join(""), edited.join("").trimEnd());
        assertMonotonic(words);
    }
});

test("editSegmentText: immutable update keeps the leading separator", () => {
    const misheard = { language: "en", segments: [{ id: "s1", words: JFK.map((w, i) => (i === 9 ? W(" county", w.start, w.end) : w)) }] };
    const before = JSON.stringify(misheard);
    const fixed = editSegmentText(misheard, "s1", JFK_TEXT); // UI passes trimmed display text
    assert.deepEqual(fixed, jfkTranscript());
    assert.equal(JSON.stringify(misheard), before);
    assert.notEqual(fixed.segments, misheard.segments);
});

test("editSegmentText: emptied segment is removed; unknown id throws", () => {
    const t = { language: "en", segments: [{ id: "a", words: JFK.slice(0, 5) }, { id: "b", words: JFK.slice(5) }] };
    const result = editSegmentText(t, "a", "  ");
    assert.deepEqual(result.segments.map((s) => s.id), ["b"]);
    assert.throws(() => editSegmentText(t, "zzz", "hi"), /no segment with id "zzz"/);
});

test("findMatches: case-insensitive by default, offsets into raw text", () => {
    const t = jfkTranscript();
    const matches = findMatches(t, "ASK");
    const pattern = { source: "ASK", flags: "giu" };
    assert.deepEqual(matches, [
        { segmentId: "s1", segmentIndex: 0, from: 29, to: 32, wordFrom: 5, wordTo: 5, pattern },
        { segmentId: "s1", segmentIndex: 0, from: 71, to: 74, wordFrom: 14, wordTo: 14, pattern },
    ]);
    const raw = JFK.map((w) => w.text).join("");
    assert.equal(raw.slice(29, 32), "ask");
    assert.deepEqual(findMatches(t, "ASK", { caseSensitive: true }), []);
    assert.deepEqual(findMatches(t, ""), []);
});

test("findMatches: whole word, multi-word, regex and multiple segments", () => {
    const t = { language: "en", segments: [{ id: "a", words: JFK.slice(0, 14) }, { id: "b", words: JFK.slice(14) }] };
    assert.equal(findMatches(t, "you").length, 4); // you, your, you, your
    const whole = findMatches(t, "you", { wholeWord: true });
    assert.deepEqual(whole.map((m) => [m.segmentIndex, m.wordFrom]), [[0, 13], [1, 2]]);
    const phrase = findMatches(t, "fellow americans");
    assert.deepEqual(phrase.map((m) => [m.wordFrom, m.wordTo]), [[3, 4]]);
    const regex = findMatches(t, "c\\w+y", { regex: true });
    assert.deepEqual(regex.map((m) => [m.segmentId, m.wordFrom]), [["a", 9], ["b", 7]]);
    assert.deepEqual(findMatches(t, "^", { regex: true }), []); // empty matches are skipped
    assert.throws(() => findMatches(t, "(unclosed", { regex: true }), /Invalid regular expression/);
});

test("replaceMatches: one match, all matches, retiming the edited words", () => {
    const t = jfkTranscript();
    const matches = findMatches(t, "country");
    const one = replaceMatches(t, matches.slice(0, 1), "nation");
    assert.equal(segmentText(one.segments[0]), JFK_TEXT.replace("country", "nation"));
    assert.deepEqual(one.segments[0].words[9], W(" nation", 5.6, 6.1));
    const all = replaceMatches(t, matches, "nation");
    assert.equal(segmentText(all.segments[0]), JFK_TEXT.replaceAll("country", "nation"));
    assert.deepEqual(all.segments[0].words[21], W(" nation.", 10.2, 10.9));
    assert.deepEqual(all.segments[0].words.map((w) => [w.start, w.end]), JFK.map((w) => [w.start, w.end]));
    assert.ok(segmentText(replaceMatches(t, matches.slice(0, 1), "$& $1").segments[0]).includes("your $& $1 can")); // literal
});

test("replaceMatches: regex with group references", () => {
    const t = jfkTranscript();
    const options = { regex: true, wholeWord: true };
    const query = "(can) (do)";
    const matches = findMatches(t, query, options);
    assert.equal(matches.length, 2);
    const result = replaceMatches(t, matches, "$2 $1", { regex: true });
    assert.equal(segmentText(result.segments[0]), "And so my fellow Americans, ask not what your country do can for you, ask what you do can for your country.");
    assertMonotonic(result.segments[0].words);
    const names = replaceMatches(t, findMatches(t, "(?<w>A\\w+)", { regex: true, caseSensitive: true }), "<$<w>>", { regex: true });
    assert.equal(segmentText(names.segments[0]).slice(0, 30), "<And> so my fellow <Americans>");
});

test("replaceMatches: invalid use throws", () => {
    const t = jfkTranscript();
    const matches = findMatches(t, "ask");
    const { pattern, ...noPattern } = matches[0];
    assert.throws(() => replaceMatches(t, [noPattern], "x", { regex: true }), /missing pattern/);
    assert.throws(() => replaceMatches(t, [{ ...matches[0], pattern: { source: "not", flags: "giu" } }], "x", { regex: true }), /stale match/);
    const edited = replaceMatches(t, matches.slice(0, 1), "demand"); // offsets of the old text no longer fit
    assert.throws(() => replaceMatches(edited, matches.slice(1), "x", { regex: true }), /stale match/);
    assert.throws(() => replaceMatches(t, [matches[0], { ...matches[0], from: 29 }], "x"), /overlap/);
    assert.throws(() => replaceMatches(t, [{ ...matches[0], segmentId: "gone" }], "x"), /no segment/);
});

test("spliceRanges", () => {
    assert.equal(spliceRanges("ask not what", [{ from: 8, to: 12, text: "why" }, { from: 0, to: 3, text: "Ask" }]), "Ask not why");
    assert.throws(() => spliceRanges("abc", [{ from: 2, to: 9, text: "" }]), /outside the text/);
});

test("wrapLines balances lines at piece boundaries", () => {
    assert.equal(wrapLines([" ask", " what", " you", " can", " do"], { maxLineChars: 10, maxLines: 2 }), "ask what\nyou can do");
    assert.equal(wrapLines([" short"], { maxLineChars: 42, maxLines: 2 }), "short");
    assert.equal(wrapLines(tokenizeText(" one two three four five six seven eight nine"), { maxLineChars: 15, maxLines: 3 }), "one two three\nfour five six\nseven eight nine");
    assert.equal(wrapLines(tokenizeText("我们今天去北京看朋友"), { maxLineChars: 6, maxLines: 2 }), "我们今天去\n北京看朋友");
});

test("buildCues: JFK with defaults (7 s limit, two balanced lines)", () => {
    const cues = buildCues(jfkTranscript());
    assert.deepEqual(cues.map((c) => [c.start, c.end, c.text]), [
        [0, 7, "And so my fellow Americans, ask\nnot what your country can do for"],
        [7, 10.9, "you, ask what you can do for your country."],
    ]);
    assert.deepEqual(flattenWords([{ words: cues[0].words }, { words: cues[1].words }]), JFK);
});

test("buildCues: prefers breaking after punctuation; minGap separates cues", () => {
    const cues = buildCues(jfkTranscript(), { maxLineChars: 20 });
    assert.deepEqual(cues.map((c) => [c.start, c.end, c.text]), [
        [0, 2.1, "And so my fellow\nAmericans,"],
        [3.2, 7, "ask not what your\ncountry can do for"],
        [7, 10.2, "you, ask what you\ncan do for your"],
        [10.2, 10.9, "country."],
    ]);
    const spaced = buildCues(jfkTranscript(), { maxLineChars: 20, minGap: 0.1 });
    assert.deepEqual(spaced.map((c) => c.end), [2.1, 6.9, 10.1, 10.9]);
});

test("buildCues: never merges across segments; long single word gets its own cue", () => {
    const t = { language: "en", segments: [{ id: "a", words: [W(" Hi.", 0, 0.5)] }, { id: "b", words: [W(" Bye.", 0.6, 1)] }] };
    assert.deepEqual(buildCues(t).map((c) => c.text), ["Hi.", "Bye."]);
    const long = { language: "de", segments: [{ id: "a", words: [W(" Donaudampfschifffahrtsgesellschaftskapitän", 0, 9), W(" ja", 9, 10)] }] };
    assert.deepEqual(buildCues(long, { maxLineChars: 10 }).map((c) => c.text), ["Donaudampfschifffahrtsgesellschaftskapitän", "ja"]);
});

test("toSRT exact output", () => {
    const srt = toSRT(buildCues(jfkTranscript()));
    assert.equal(srt, [
        "1", "00:00:00,000 --> 00:00:07,000", "And so my fellow Americans, ask", "not what your country can do for", "",
        "2", "00:00:07,000 --> 00:00:10,900", "you, ask what you can do for your country.", "",
    ].join("\n"));
    assert.equal(toSRT([]), "");
});

test("toVTT exact output, karaoke tags and escaping", () => {
    const cues = buildCues(jfkTranscript(), { maxLineChars: 20 }).slice(0, 1);
    assert.equal(toVTT(cues), "WEBVTT\n\n00:00:00.000 --> 00:00:02.100\nAnd so my fellow\nAmericans,\n");
    assert.equal(toVTT(cues, { karaoke: true }),
        "WEBVTT\n\n00:00:00.000 --> 00:00:02.100\nAnd <00:00:00.300>so <00:00:00.600>my <00:00:01.000>fellow\n<00:00:01.400>Americans,\n");
    const tricky = buildCues({ language: "en", segments: [{ id: "a", words: [W(" R&D", 0, 1), W(" <3", 1.24, 2)] }] });
    assert.equal(toVTT(tricky, { karaoke: true }), "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nR&amp;D <00:00:01.240>&lt;3\n");
    assert.equal(toVTT([]), "WEBVTT\n");
});

test("toTXT with and without timestamps", () => {
    const t = { language: "en", segments: [{ id: "a", words: JFK.slice(0, 5) }, { id: "b", words: JFK.slice(5).map((w) => W(w.text, w.start + 70, w.end + 70)) }] };
    assert.equal(toTXT(t), "And so my fellow Americans,\n\nask not what your country can do for you, ask what you can do for your country.");
    assert.equal(toTXT(t, { timestamps: true }), "[0:00] And so my fellow Americans,\n\n[1:13] ask not what your country can do for you, ask what you can do for your country.");
    assert.equal(toTXT({ language: null, segments: [] }), "");
});

test("toJSON shape, meta and millisecond rounding", () => {
    const t = { language: "en", segments: [{ id: "a", words: [W(" And", 0.1 + 0.2, 0.30049), W(" so", 0.30049, 0.6)] }] };
    const data = JSON.parse(toJSON(t, { model: "whisper-base", source: "jfk.wav" }));
    assert.deepEqual(data, {
        format: "penguin-transcribe", version: 1, model: "whisper-base", source: "jfk.wav", language: "en",
        segments: [{ start: 0.3, end: 0.6, text: "And so", words: [W(" And", 0.3, 0.3), W(" so", 0.3, 0.6)] }],
    });
    assert.match(toJSON(t), /\n {2}"format"/); // pretty-printed
});

test("fromJSON round-trips and validates", () => {
    const t = { language: "en", segments: [{ id: "a", words: JFK.slice(0, 5) }, { id: "b", words: JFK.slice(5) }] };
    const back = fromJSON(toJSON(t, { model: "x" }));
    assert.equal(back.language, "en");
    assert.deepEqual(back.segments.map((s) => s.words), [JFK.slice(0, 5), JFK.slice(5)]);
    assert.ok(back.segments.every((s) => /^[0-9a-z]{8}$/.test(s.id) && s.id !== "a" && s.id !== "b"));
    const good = JSON.parse(toJSON(t));
    const bad = (patch) => JSON.stringify({ ...good, ...patch });
    assert.throws(() => fromJSON("{oops"), SyntaxError);
    assert.throws(() => fromJSON(bad({ format: "srt" })), /not a penguin-transcribe file/);
    assert.throws(() => fromJSON(bad({ version: 2 })), /unsupported version 2/);
    assert.throws(() => fromJSON(bad({ language: 5 })), /language must be a string or null/);
    assert.throws(() => fromJSON(bad({ segments: {} })), /segments must be an array/);
    assert.throws(() => fromJSON(bad({ segments: [{ words: [] }] })), /segments\[0\]\.words must be a non-empty array/);
    assert.throws(() => fromJSON(bad({ segments: [{ words: [{ text: " hi", start: "0", end: 1 }] }] })), /segments\[0\]\.words\[0\] must be/);
    assert.equal(fromJSON(bad({ language: undefined })).language, null);
});

test("transcriptStats", () => {
    const stats = transcriptStats({ language: "en", segments: [{ id: "a", words: JFK.slice(0, 5) }, { id: "b", words: JFK.slice(5) }] });
    assert.deepEqual({ ...stats, wordsPerMinute: Math.round(stats.wordsPerMinute) }, { words: 22, segments: 2, duration: 10.9, wordsPerMinute: 121 });
    assert.deepEqual(transcriptStats({ language: null, segments: [] }), { words: 0, segments: 0, duration: 0, wordsPerMinute: 0 });
});

test("tokenizeText keeps French spaced punctuation with its word", () => {
    assert.deepEqual(tokenizeText(" ce langage : « Hé ! bonjour, ces bois. » À ces"), [" ce", " langage :", " « Hé !", " bonjour,", " ces", " bois. »", " À", " ces"]);
});
