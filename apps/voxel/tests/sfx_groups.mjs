// Checks the decode policy of the recorded sound groups: the audio start decodes EAGER_GROUPS, then START_GROUPS; every group is in one of them or
// is a large group decoded ahead (warmGroups); a play of a sound whose group is not decoded asks for the group once and waits for it (v.wait, no
// stand-in), a context other than the live one never asks (it plays the stand-in), and every sound is in a group.
// Usage: node apps/voxel/tests/sfx_groups.mjs   (exit code 1 when a check fails)
import {SAMPLE_ATLASES} from "../src/game/sfx/samples/index.js";
import {LAYER_ATLASES} from "../src/game/sfx/samples/layers.js";
import {TOWN_ATLASES} from "../src/game/sfx/samples/town.js";
/** Every atlas: base recordings, layers and town layers. */
const ALL_ATLASES = [...SAMPLE_ATLASES, ...LAYER_ATLASES, ...TOWN_ATLASES];
import {EAGER_GROUPS, START_GROUPS, IDLE_RELEASE_SECONDS, loadSamples, registerSamples, sampleCount, sampleOf, bankMemory, releaseIdleGroups, warmGroups, keepGroup} from "../src/game/sfx/samples.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** A decoder that returns a one-second mono buffer long enough for every take of the atlas, and counts the files it was given. */
const fetched = [];
const fetchBytes = async url => { fetched.push(url.split("/").pop()); return url; };
const makeCtx = () => ({currentTime: 0, createBufferSource: () => ({connect() {}, start() {}, stop() {}, playbackRate: {}}), createGain: () => ({connect() {}, gain: {}}), decodeAudioData: async url => { const seconds = ALL_ATLASES.find(a => a.url === url)?.takes ?? {}; const end = Math.max(1, ...Object.values(seconds).flatMap(t => t.at.map(([s, d]) => s + d))); return {sampleRate: 1000, length: Math.ceil(end * 1000), numberOfChannels: 1, duration: end, getChannelData: () => new Float32Array(Math.ceil(end * 1000)).fill(0.1)}; }});
const live = makeCtx(), offline = makeCtx();
const table = {};
const sfx = (name, run) => { table[name] = {run}; };

registerSamples(sfx, table);
const [creatureName] = Object.keys(SAMPLE_ATLASES.find(a => a.group === "creature").takes);
const [uiName] = Object.keys(SAMPLE_ATLASES.find(a => a.group === "ui").takes);
const voice = ctx => ({k: {ctx}, pitch: 1, o: {}, rand: Math.random, t: 0, end: 0, keep: 0, out: {}});

check("nothing is decoded before the audio starts", sampleCount() === 0 && !sampleOf(creatureName));
const groups = [...new Set(ALL_ATLASES.map(a => a.group))], warm = [...warmGroups(1, true)];
check("every group is decoded at start, or is a large group decoded ahead", groups.every(g => EAGER_GROUPS.includes(g) || START_GROUPS.includes(g) || warm.includes(g)), groups.filter(g => !EAGER_GROUPS.includes(g) && !START_GROUPS.includes(g) && !warm.includes(g)).join(","));
check("warmGroups doctests", JSON.stringify(warmGroups(3, false)) === "[\"creature\"]" && JSON.stringify(warmGroups(0, true)) === "[\"weapon\"]" && warmGroups(0, false).length === 0);
await loadSamples(live, fetchBytes, EAGER_GROUPS, []); // the eager groups only, so a group of the start list can be tested on demand
const groupsLoaded = [...new Set(ALL_ATLASES.filter(a => fetched.includes(a.url.split("/").pop())).map(a => a.group))];
check("a start given only the eager groups decodes only them", groupsLoaded.length === EAGER_GROUPS.length && EAGER_GROUPS.every(g => groupsLoaded.includes(g)), groupsLoaded.join(","));
check("an eager group's sounds are in the bank", !!sampleOf(uiName) && !sampleOf(creatureName));

const elsewhere = voice(offline);
table[creatureName].run(elsewhere);
check("a play on another context does not wait", elsewhere.wait === undefined);
await new Promise(r => setTimeout(r, 0));
check("a play on another context does not ask for the group", !fetched.includes("creature.ogg"));

const waiting = voice(live);
table[creatureName].run(waiting);
table[creatureName].run(voice(live));
check("a live play of a sound whose group is not decoded waits for the decode (no stand-in)", waiting.wait instanceof Promise);
await new Promise(r => setTimeout(r, 0));
check("a play of a sound of another group asks for the group once", fetched.filter(f => f === "creature.ogg").length === 1);
check("the group is in the bank afterwards", !!sampleOf(creatureName) && sampleCount() > 0);
const mem = bankMemory();
check("the memory of the bank counts the decoded groups", mem.atlases === EAGER_GROUPS.length + 1, `${mem.atlases} atlases`);


// a group nobody plays for a while is let go; the eager groups and the groups played lately stay
live.currentTime = IDLE_RELEASE_SECONDS - 1;
check("a group decoded less than the idle time ago stays", releaseIdleGroups(live.currentTime).length === 0 && !!sampleOf(creatureName));
live.currentTime = IDLE_RELEASE_SECONDS + 1;
const gone = releaseIdleGroups(live.currentTime);
check("an idle group is released, the eager ones are kept", gone.join() === "creature" && !sampleOf(creatureName) && !!sampleOf(uiName), gone.join());
check("the memory of the bank is the eager groups again", bankMemory().atlases === EAGER_GROUPS.length);
table[creatureName].run(voice(live));
await new Promise(r => setTimeout(r, 0));
check("a play of a released group asks for it again", fetched.filter(f => f === "creature.ogg").length === 2 && !!sampleOf(creatureName));
live.currentTime += IDLE_RELEASE_SECONDS - 1; table[creatureName].run(voice(live)); // a play counts as use (the take plays at once)
live.currentTime += 2;
check("a group played lately is not released", releaseIdleGroups(live.currentTime).length === 0);


// the default start decodes the small groups after the eager ones; a group the game keeps warm is decoded and not released while kept
await loadSamples(live, fetchBytes);
const startFiles = ALL_ATLASES.filter(a => START_GROUPS.includes(a.group)).map(a => a.url.split("/").pop());
check("the default start decodes every START_GROUPS group", startFiles.every(f => fetched.includes(f)), `${startFiles.filter(f => !fetched.includes(f)).join(",") || "all"}`);
const kept = live.currentTime += IDLE_RELEASE_SECONDS * 3;
keepGroup("weapon", kept);
await new Promise(r => setTimeout(r, 0));
check("keepGroup decodes a large group", fetched.includes("weapon.ogg"));
check("a kept group is not released at the next sweep", !releaseIdleGroups(kept + 1).includes("weapon"));
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
