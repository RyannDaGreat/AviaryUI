// Checks that the recorded sound groups decode on demand: the audio start decodes only EAGER_GROUPS, a play of a sound of another group
// asks for its group once (and plays the synthesized version meanwhile), a context other than the live one never asks, and every sound is in a group.
// Usage: node apps/voxel/tests/sfx_groups.mjs   (exit code 1 when a check fails)
import {SAMPLE_ATLASES} from "../src/game/sfx/samples/index.js";
import {EAGER_GROUPS, IDLE_RELEASE_SECONDS, loadSamples, registerSamples, sampleCount, sampleOf, bankMemory, releaseIdleGroups} from "../src/game/sfx/samples.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

/** A decoder that returns a one-second mono buffer long enough for every take of the atlas, and counts the files it was given. */
const fetched = [];
const fetchBytes = async url => { fetched.push(url.split("/").pop()); return url; };
const makeCtx = () => ({currentTime: 0, createBufferSource: () => ({connect() {}, start() {}, stop() {}, playbackRate: {}}), createGain: () => ({connect() {}, gain: {}}), decodeAudioData: async url => { const seconds = SAMPLE_ATLASES.find(a => a.url === url)?.takes ?? {}; const end = Math.max(1, ...Object.values(seconds).flatMap(t => t.at.map(([s, d]) => s + d))); return {sampleRate: 1000, length: Math.ceil(end * 1000), numberOfChannels: 1, duration: end, getChannelData: () => new Float32Array(Math.ceil(end * 1000)).fill(0.1)}; }});
const live = makeCtx(), offline = makeCtx();
const table = {};
const sfx = (name, run) => { table[name] = {run}; };

registerSamples(sfx, table);
const [creatureName] = Object.keys(SAMPLE_ATLASES.find(a => a.group === "creature").takes);
const [uiName] = Object.keys(SAMPLE_ATLASES.find(a => a.group === "ui").takes);
const voice = ctx => ({k: {ctx}, pitch: 1, o: {}, rand: Math.random, t: 0, end: 0, keep: 0, out: {}});

check("nothing is decoded before the audio starts", sampleCount() === 0 && !sampleOf(creatureName));
await loadSamples(live, fetchBytes);
const groupsLoaded = [...new Set(SAMPLE_ATLASES.filter(a => fetched.includes(a.url.split("/").pop())).map(a => a.group))];
check("the audio start decodes only the eager groups", groupsLoaded.length === EAGER_GROUPS.length && EAGER_GROUPS.every(g => groupsLoaded.includes(g)), groupsLoaded.join(","));
check("an eager group's sounds are in the bank", !!sampleOf(uiName) && !sampleOf(creatureName));

table[creatureName].run(voice(offline));
await new Promise(r => setTimeout(r, 0));
check("a play on another context does not ask for the group", !fetched.includes("creature.ogg"));

table[creatureName].run(voice(live));
table[creatureName].run(voice(live));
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

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
