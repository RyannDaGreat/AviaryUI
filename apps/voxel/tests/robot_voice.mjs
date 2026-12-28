// Checks of the recorded voice of SADOS. Usage: node apps/voxel/tests/robot_voice.mjs   (no browser, no ffmpeg)
// 1. every spoken line has a clip file and a manifest entry, and the manifest and the files hold nothing else (so lines.js and coop_lines.js
//    cannot change without the clips being rendered again: node tools/glados_voice/render.py);
// 2. the overseer plays a clip when one is ready, waits for one that is loading, falls back to the synthesized voice when one failed, and is
//    silent (captions only) when the voice is off; the caption lasts as long as the clip; leaving cuts the clip.
import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {CHAMBER_LINES, GENERAL_LINES} from "../src/game/testlab/lines.js";
import {lineTable, lineIdOf, clipFile, speechOf} from "../src/game/testlab/voice_lines.js";
import {Overseer} from "../src/game/testlab/overseer.js";

const CLIP_DIR = fileURLToPath(new URL("../public/audio/glados/", import.meta.url));

// ---- the table covers every line
const table = lineTable();
const allTexts = [...Object.values(CHAMBER_LINES).flatMap(({name, ...kinds}) => Object.values(kinds).flat()), ...Object.values(GENERAL_LINES).flat()];
assert.equal(table.length, allTexts.length, "the table lists every line of lines.js and coop_lines.js");
assert.equal(new Set(table.map(r => r.id)).size, table.length, "line ids are unique");
assert.equal(new Set(table.map(r => r.text)).size, table.length, "line texts are unique (the overseer finds a clip by its text)");
for (const text of allTexts) assert.ok(lineIdOf(text), `no id for: ${text}`);
assert.equal(speechOf("I am SADOS."), "I am Say Dos.");
assert.ok(table.every(r => !r.speech.includes("SADOS")), "the voice never has to read the name as letters");

// ---- clips and manifest match the table
const manifest = JSON.parse(readFileSync(CLIP_DIR + "manifest.json", "utf8"));
const files = readdirSync(CLIP_DIR).filter(f => f.endsWith(".ogg")).sort();
assert.deepEqual(files, table.map(r => clipFile(r.id)).sort(), "the clip files are exactly the lines (render the voice again after editing lines)");
assert.deepEqual(Object.keys(manifest.lines).sort(), table.map(r => r.id).sort(), "the manifest holds exactly the lines");
for (const r of table) {
  const m = manifest.lines[r.id];
  assert.equal(m.text, r.text, `manifest text of ${r.id} is stale`);
  assert.equal(m.speech, r.speech, `manifest speech of ${r.id} is stale`);
  assert.ok(m.seconds > 0.5 && m.bytes > 500, `${r.id}: clip too short or too small`);
}

// ---- the overseer with a fake game
/** Query-free fake game: a clock, captions collected, settings, and an audio whose clips are logged. */
function fakeGame(on = true) {
  const g = {playTime: 0, captions: [], bleeps: [], clipsPlayed: [], stops: 0, settings: {robotVoiceOn: on}, audio: {running: true, play: name => g.bleeps.push(name)}};
  g.emit = (name, c) => g.captions.push(c);
  return g;
}
/** Overseer whose clip loader is replaced by a stub returning `entry` (or null), and whose player is logged. */
function overseerWith(g, entry) {
  const o = new Overseer(g);
  o.clips.request = () => entry;
  o.clips.play = e => { g.clipsPlayed.push(e); return {stop: () => { g.stops++; }}; };
  return o;
}
const SHORT = ["Good."], LONG_CLIP = 9;

{ // a ready clip: played once, the caption lasts as long as the clip, no bleeps
  const g = fakeGame(), entry = {ready: true, failed: false, seconds: LONG_CLIP};
  const o = overseerWith(g, entry);
  o.say("t", SHORT); o.update(0.1, true);
  assert.equal(g.clipsPlayed.length, 1); assert.equal(g.bleeps.length, 0);
  assert.ok(g.captions[0].seconds >= LONG_CLIP, "caption stays while the clip plays");
  o.update(0.1, false); // the visitor leaves
  assert.equal(g.stops, 1, "leaving stops the clip"); assert.equal(g.captions.at(-1).text, null, "leaving clears the caption");
}
{ // a clip that is still loading holds the line; it starts when decoded
  const g = fakeGame(), entry = {ready: false, failed: false, seconds: 0};
  const o = overseerWith(g, entry);
  o.say("t", SHORT); o.update(0.1, true);
  assert.equal(g.captions.length, 0, "no caption until the clip is ready");
  entry.ready = true; entry.seconds = 2; o.update(0.1, true);
  assert.equal(g.clipsPlayed.length, 1); assert.equal(g.captions.length, 1);
}
{ // a failed clip (reported by the loader) falls back to the synthesized voice
  const g = fakeGame(), o = overseerWith(g, {ready: false, failed: true, seconds: 0});
  o.say("t", SHORT); o.update(0.1, true);
  assert.equal(g.clipsPlayed.length, 0); assert.ok(g.bleeps.length > 0, "bleeps replace the missing clip"); assert.equal(g.captions.length, 1);
}
{ // voice off: captions only, no clip and no bleeps
  const g = fakeGame(false), o = overseerWith(g, null);
  o.say("t", SHORT); o.update(0.1, true); o.update(1, true);
  assert.equal(g.clipsPlayed.length, 0); assert.equal(g.bleeps.length, 0); assert.equal(g.captions.length, 1);
}
console.log(`robot voice: ${table.length} lines, ${files.length} clips, manifest and overseer checks passed`);
