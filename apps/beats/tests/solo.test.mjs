/**
 * Node test: solo and mute combinations for channels, mixer tracks (with sends and the master) and playlist rows, the
 * solo click helpers, and that a song compiled for playback/export follows playlist solos.
 * Run: node tests/solo.test.mjs
 */
import assert from "node:assert/strict";
import {audibility} from "../src/audio/mixer.js";
import {playlistAudibility, soloCount, clearSolos, clickSolo, isExclusiveClick} from "../src/model/solo.js";
import {createProject, createPattern, createMixerTrack, compileEvents, compileAutomation, normalizeProject, MASTER, uid} from "../src/model/project.js";
import {patternTickAt} from "../src/model/notes.js";

const heard = (flags, keys) => Object.fromEntries(keys.map((key, i) => [key, flags[i]]));
let checks = 0;
const eq = (actual, expected, label) => { assert.deepEqual(actual, expected, label); checks++; };

/** channels a,b,c with {mute, solo} flags. */
const channelsOf = spec => spec.map(([mute, solo], i) => ({id: "abc"[i], mute, solo, mixer: MASTER}));
const channelHeard = spec => [...audibility({channels: channelsOf(spec), mixer: [{id: MASTER}]}).channel.values()];

// channels: no solo, mute only, solo only, solo + mute
eq(channelHeard([[false, false], [false, false], [false, false]]), [true, true, true], "nothing set");
eq(channelHeard([[true, false], [false, false], [false, false]]), [false, true, true], "mute one");
eq(channelHeard([[false, true], [false, false], [false, false]]), [true, false, false], "solo one");
eq(channelHeard([[false, true], [false, true], [false, false]]), [true, true, false], "solo two");
eq(channelHeard([[true, true], [false, false], [false, false]]), [false, false, false], "muted and soloed: mute wins, the rest are soloed out");
eq(channelHeard([[true, true], [false, true], [false, false]]), [false, true, false], "two solos, one muted");

// mixer: master, dry track X, bus B (X sends to B), unrelated Y
const mixer = (soloIds, muteIds = []) => {
  const make = (id, extra = {}) => ({...createMixerTrack(id), id, solo: soloIds.includes(id), mute: muteIds.includes(id), ...extra});
  return [make(MASTER), make("X", {sends: [{to: "B", amount: 1}]}), make("B"), make("Y")];
};
const trackHeard = (soloIds, muteIds) => audibility({channels: [], mixer: mixer(soloIds, muteIds)}).track;
const want = (obj, expected) => eq(Object.fromEntries(obj), expected);
want(trackHeard([]), {[MASTER]: true, X: true, B: true, Y: true});
want(trackHeard(["X"]), {[MASTER]: true, X: true, B: true, Y: false});  // a soloed track keeps the bus it sends to (reverb tail)
want(trackHeard(["B"]), {[MASTER]: true, X: false, B: true, Y: false});  // soloing the bus alone: its sources are not heard
want(trackHeard(["Y"]), {[MASTER]: true, X: false, B: false, Y: true});
want(trackHeard(["X", "Y"]), {[MASTER]: true, X: true, B: true, Y: true});
want(trackHeard([MASTER]), {[MASTER]: true, X: true, B: true, Y: true});  // the master cannot be soloed
want(trackHeard(["X"], ["B"]), {[MASTER]: true, X: true, B: false, Y: false});  // a muted bus stays muted under its source's solo
want(trackHeard([], [MASTER]), {[MASTER]: false, X: true, B: true, Y: true});

// playlist rows
eq(playlistAudibility([{}, {}, {}]), [true, true, true]);
eq(playlistAudibility([{mute: true}, {}]), [false, true]);
eq(playlistAudibility([{solo: true}, {}, {solo: true, mute: true}]), [true, false, false]);
eq(playlistAudibility([{solo: false}, {solo: true}]), [false, true]);

// solo count and clearing
const project = createProject();
eq(soloCount(project), 0);
project.channels[0].solo = true; project.mixer[0].solo = true; project.mixer[1].solo = true; project.tracks[1].solo = true;
eq(soloCount(project), 3, "master solo is not counted");
clearSolos(project);
eq(soloCount(project), 0);

// click helpers
clickSolo(project, project.channels[1], false);
clickSolo(project, project.tracks[0], false);
eq(soloCount(project), 2, "plain click adds");
clickSolo(project, project.channels[1], false);
eq(soloCount(project), 1, "plain click toggles off");
clickSolo(project, project.mixer[2], true);
eq([project.mixer[2].solo, soloCount(project)], [true, 1], "exclusive click clears every list");
clickSolo(project, project.mixer[2], true);
eq(soloCount(project), 0, "exclusive click on the only solo clears it");
eq([isExclusiveClick({altKey: true}), isExclusiveClick({ctrlKey: true}), isExclusiveClick({shiftKey: true}), isExclusiveClick({})], [true, true, false, false]);

// playback and export compile: a pattern on each of two playlist rows
const song = createProject();
song.patterns = [createPattern("A"), createPattern("B")];
const [pa, pb] = song.patterns, channel = song.channels[0];
pa.notes = {[channel.id]: [{id: uid(), tick: 0, dur: 24, pitch: 60, vel: 0.8}]};
pb.notes = {[channel.id]: [{id: uid(), tick: 0, dur: 24, pitch: 72, vel: 0.8}]};
song.clips = [{id: "c1", track: 0, start: 0, length: pa.length, type: "pattern", ref: pa.id, offset: 0},
  {id: "c2", track: 1, start: 0, length: pb.length, type: "pattern", ref: pb.id, offset: 0}];
const pitches = () => compileEvents(song, "song").events.map(event => event.pitch).sort();
eq(pitches(), [60, 72], "no solo: both rows play");
song.tracks[1].solo = true;
eq(pitches(), [72], "row 2 soloed: only row 2 plays");
song.tracks[0].solo = true;
eq(pitches(), [60, 72], "both soloed");
song.tracks[0].mute = true;
eq(pitches(), [72], "soloed and muted: mute wins");
song.tracks[1].solo = false; song.tracks[0].mute = false;
eq(pitches(), [60], "row 1 soloed");
eq([patternTickAt(song, "song", pb.id, 0), patternTickAt(song, "song", pa.id, 0)], [null, 0], "playhead follows the same rule");
clearSolos(song);
eq(pitches(), [60, 72], "solos cleared: the export is the same as before any solo");

// automation clips ignore solo, obey mute
song.automations = [{id: "au", name: "x", color: "#fff", target: {scope: "channel", id: channel.id, param: "volume"}, points: [{tick: 0, value: 0.5}]}];
song.clips.push({id: "c3", track: 2, start: 0, length: 96, type: "automation", ref: "au"});
song.tracks[0].solo = true;
eq(compileAutomation(song).length, 1, "automation on a row outside the solo still runs");
song.tracks[2].mute = true;
eq(compileAutomation(song).length, 0, "muted automation row stops");

// old files without the solo field load with solo off
const old = normalizeProject({format: "penguin-beats", version: 1, channels: [], patterns: [], tracks: [{name: "T", color: "#fff", mute: false}]});
eq(old.tracks[0].solo, false, "old project track");

console.log(`solo.test.mjs: ${checks} checks passed`);
