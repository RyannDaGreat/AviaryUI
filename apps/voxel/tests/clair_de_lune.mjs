// Checks of the scored Clair de lune (src/game/music/scores/clair_de_lune.js and score.js) that need no browser: the notes (count, key, known
// intervals of the theme), the tempo and the length, the dynamics, the pedal and the rolled chords, and where the game plays it.
// Usage: node apps/voxel/tests/clair_de_lune.mjs   (exit code 1 when a check fails)
import clair from "../src/game/music/scores/clair_de_lune.js";
import {curve, levelPoints, secondsTable, decodeHand, pedalChanges, pedalRelease, rollDelays, performScore, DYNAMICS} from "../src/game/music/score.js";
import {THEMES} from "../src/game/music/themes.js";
import {MusicEngine} from "../src/game/music/engine.js";
import {estimateKey} from "../src/game/music/tools/midi.mjs";
import {allows, defaultMusic} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"], name = m => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
const {unitsPerBeat: perBeat} = clair.notes, barUnits = clair.beatsPerBar * perBeat;
const right = decodeHand(clair.notes.rh), left = decodeHand(clair.notes.lh), arrangement = THEMES.ocean.night[0];
const built = performScore(clair, arrangement);
const barOf = u => 1 + u / barUnits;

// ---------- the notes ----------
check("743 right-hand and 725 left-hand notes", right.length === 743 && left.length === 725, `${right.length} + ${left.length}`);
check("D flat major", clair.key.tonic === 1 && clair.key.mode === "major" && estimateKey([...right, ...left].map(n => ({midi: n.midi, dur: n.du}))).name === "C# major");
check("9/8: the bar is 4.5 quarter notes, three pulses of a dotted quarter", clair.beatsPerBar === 4.5 && clair.beatsPerPulse * 3 === clair.beatsPerBar);
const lastUnit = Math.max(...[...right, ...left].map(n => n.u + n.du));
check("72 bars (the last chord is a dotted half)", Math.ceil(barOf(lastUnit) - 1) === 72, `ends in bar ${barOf(lastUnit).toFixed(2)}`);
const topLine = (from, to) => [...new Set(right.filter(n => barOf(n.u) >= from && barOf(n.u) < to).map(n => n.u))].map(u => Math.max(...right.filter(n => n.u === u).map(n => n.midi)));
const theme = topLine(1, 5);
check("the theme, bars 1 to 4 (top line): Ab5 F5 | Eb5 F5 Eb5 | Db5 Eb5 Db5 F5 Db5 | C5 Db5 C5", theme.map(name).join(" ") === "Ab5 F5 Eb5 F5 Eb5 Db5 Eb5 Db5 F5 Db5 C5 Db5 C5", theme.map(name).join(" "));
check("the theme falls a minor third, then a tone; the second phrase starts a tone up", theme[1] - theme[0] === -3 && theme[2] - theme[1] === -2 && theme[3] - theme[2] === 2);
const opening = right.filter(n => n.u === perBeat), openingLeft = left.find(n => n.u === perBeat / 2);
check("bar 1: the right hand enters on the second beat with Ab5 and F5, the left hand a half beat in with F4 and Ab4", opening.map(n => name(n.midi)).sort().join() === "Ab5,F5" && name(openingLeft.midi) === "F4", `${opening.length} notes`);
const finalChord = [...right, ...left].filter(n => barOf(n.u) >= 72).map(n => n.midi % 12);
check("the last chord is D flat major (Db, F, Ab)", new Set(finalChord).size === 3 && [1, 5, 8].every(c => finalChord.includes(c)), [...new Set(finalChord)].map(c => NAMES[c]).join(" "));
const flow = left.filter(n => barOf(n.u) >= 29 && barOf(n.u) < 30).map(n => name(n.midi));
check("bar 29, the flowing arpeggio: 18 sixteenths up and down the chord of D flat", flow.length === 18 && flow.slice(0, 4).join(" ") === "Db2 Ab2 Db3 F3", flow.join(" "));
const modulation = left.filter(n => barOf(n.u) >= 37 && barOf(n.u) < 38).map(n => n.midi % 12);
check("bar 37, En animant, is in C sharp minor (G sharp, E and C sharp in the left hand)", [8, 4, 1].every(c => modulation.includes(c)));

// ---------- tempo and length ----------
const table = secondsTable(clair.tempo, clair.beatsPerBar, clair.beatsPerPulse, perBeat, lastUnit);
const secondsOf = (a, b) => table[Math.round((b - 1) * barUnits)] - table[Math.round((a - 1) * barUnits)];
const middle = 12 / (secondsOf(9, 13) / 60);
check("the Andante is about 66 dotted quarters a minute (bars 9 to 12)", Math.abs(middle - 66) < 3, `${middle.toFixed(1)} a minute`);
check("Un poco mosso (bar 27) is faster than the Andante; Calmato (bar 43) and the end are slower", curve(clair.tempo, 28) > curve(clair.tempo, 10) && curve(clair.tempo, 45) < curve(clair.tempo, 10) && curve(clair.tempo, 71.5) < 40);
check("the music lasts several minutes (3 to 6)", table[lastUnit] > 180 && table[lastUnit] < 360, `${(table[lastUnit] / 60).toFixed(2)} minutes`);
check("time never runs backwards", table.every((s, i) => i === 0 || s > table[i - 1]));

// ---------- dynamics, pedal, voices ----------
const levels = levelPoints(clair.dynamics);
check("dynamics: pp at the start, f at bar 41, pp at the Calmato, ppp at the return, quieter still at the end", curve(levels, 2) === DYNAMICS.pp && curve(levels, 41) === DYNAMICS.f && curve(levels, 44) === DYNAMICS.pp && curve(levels, 51) === DYNAMICS.ppp && curve(levels, 71) < DYNAMICS.ppp);
check("every event has a finite time, a positive length and a velocity below 1", built.events.every(e => Number.isFinite(e.t) && e.dur > 0 && e.vel > 0 && e.vel < 1));
check("1468 events, both hands in the piano voice with a damper", built.events.length === 1468 && built.events.every(e => e.voice === "keys" && e.opts.damped === true));
const leadVelAt = bar => { const sel = built.events.filter(e => e.stem === "lead").filter(e => e.t - clair.preroll >= table[Math.round((bar - 1) * barUnits)] && e.t - clair.preroll < table[Math.round(bar * barUnits)]); return sel.reduce((s, e) => s + e.vel, 0) / sel.length; };
check("the loudness follows the markings (mean right-hand velocity: bar 3 < bar 41; bar 52 < bar 3; bar 70 the quietest)", leadVelAt(3) < leadVelAt(41) && leadVelAt(52) < leadVelAt(3) && leadVelAt(70) < leadVelAt(52), [3, 41, 52, 70].map(b => leadVelAt(b).toFixed(3)).join(" "));
const changes = pedalChanges(left, clair.beatsPerPulse * perBeat, lastUnit);
check("the pedal changes with the bass: at least once a bar, at most three times a bar (a bar has three pulses)", changes.length > 72 && changes.length < 216 && changes[0] === 0, `${changes.length} changes`);
check("a pedal change is never closer than a pulse", changes.every((c, i) => i === 0 || c - changes[i - 1] >= clair.beatsPerPulse * perBeat));
check("pedalRelease: a note stops when its key comes up, or at the next pedal change when the pedal is down", pedalRelease(30, [0, 24, 48], 96) === 48 && pedalRelease(96 + 1, [0, 24, 48], 99) === 99);
let heldEarly = 0, stoppedLate = 0;
for (const n of right) { const stop = pedalRelease(n.u + n.du, changes, lastUnit + 144); if (stop < n.u + n.du) heldEarly++; if (stop > n.u + n.du + 2 * clair.beatsPerPulse * perBeat) stoppedLate++; }
check("no note is cut before its key comes up, and none rings more than two pulses past it", heldEarly === 0 && stoppedLate === 0, `${heldEarly} early, ${stoppedLate} late`);
const rolled = rollDelays([...right, ...left], perBeat), rolledNotes = [...rolled.keys()];
const rollBars = [...new Set(rolledNotes.map(n => Math.floor(barOf(n.u))))];
check("the big chords are rolled from the bottom: bars 25, 26 and 72", [25, 26, 72].every(b => rollBars.includes(b)), `bars ${rollBars.join(" ")}`);
check("the melody is a hair ahead of its chord (inner notes later by MELODY_LEAD)", (() => { const top = built.events.find(e => e.midi === 80), inner = built.events.find(e => e.midi === 77 && e.t < top.t + 0.1); return inner.t > top.t; })());

// ---------- where the game plays it ----------
const placesOf = id => Object.entries(THEMES).flatMap(([theme, t]) => ["day", "night"].flatMap(set => t[set].filter(a => a.piece === id).map(a => `${theme}.${set}${a.world ? `(${a.world})` : ""}`)));
const places = placesOf("clair");
check("it plays at night in the meadow, forest, snow and ocean, on the Moon at night, and in the title night", ["meadow.night", "forest.night", "snow.night", "ocean.night", "age.night(moon)", "title.night"].every(p => places.includes(p)) && places.length === 6, places.join(" "));
check("no day arrangement plays it", places.every(p => p.includes(".night")));
check("the half copy (Mutopia 1778) is gone", placesOf(1778).length === 0);
const picks = world => { const e = new MusicEngine({}), seen = new Set(); for (let i = 0; i < 40; i++) { e.last = {}; e.rand = () => i / 40; seen.add(e.pickArrangement("age", "night", true, world).arrangement.piece); } return [...seen].join(); };
check("on the Moon the night of the Age theme is Clair de Lune and nothing else; in other worlds it is the Age's own piece", picks("moon") === "clair" && picks(null) === "1948" && picks("frost") === "1948", `${picks("moon")} / ${picks(null)} / ${picks("frost")}`);
check("the Moon's profile plays the Age theme (so the Moon night is this arrangement)", allows("moon", "music:age") && defaultMusic("moon") === "age");
check("the credit names Debussy, 1905 and the public domain", /Claude Debussy/.test(clair.credit) && /1905/.test(clair.credit) && /public domain/.test(clair.credit));

console.log(failed ? `${failed} checks FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
