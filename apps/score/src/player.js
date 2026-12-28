/**
 * The player: schedules the score's notes on a Web Audio graph (one gain and pan stage per staff, then the master bus) and
 * moves `store.position`. The same graph is rebuilt on an OfflineAudioContext to render a WAV file.
 */
import {store} from './store.svelte.js';
import {buildPlayback, quartersToSeconds, secondsToQuarters} from './model/playback.js';
import {TICKS_PER_QUARTER} from './model/duration.js';
import {createMaster, scheduleNote, scheduleClick} from './audio/synth.js';
import {renderToWav} from './audio/wav.js';

const LOOKAHEAD_SECONDS = 0.35;  // how far ahead notes are handed to the audio clock
const TIMER_MS = 40;  // how often the scheduler wakes
const START_DELAY_SECONDS = 0.08;  // a short run-up so the first notes are not late
const RENDER_TAIL_SECONDS = 3;  // silence kept after the last note in an exported file, for the reverb and ringing notes
const EXPORT_SAMPLE_RATE = 44100;
export const MIN_PERCENT = Number.EPSILON;  // a speed of 0 divides by zero (the song would never end); anything above plays

let ctx = null, master = null, strips = [], timer = 0, raf = 0;
let plan = null;  // the playback plan being played
let voices = [];  // handles of scheduled notes, to cut them on stop
let origin = 0;  // ctx time at which played second `startSeconds` sounds
let startSeconds = 0, nextNote = 0, nextClick = 0, endSeconds = 0, loopStart = 0;
let segmentsForCursor = [];

/**
 * Pure function. The score position at a played position: {measure, tick, length} in ticks, or null past the end.
 * @param {number} quarters Played quarters
 * @returns {{measure: number, tick: number, length: number}|null}
 */
export function cursorTarget(quarters) {
  const segment = segmentsForCursor.findLast(item => item.playedStart <= quarters + 1e-9);
  if (!segment) return null;
  return {measure: segment.measure, tick: Math.min(segment.length, quarters - segment.playedStart) * TICKS_PER_QUARTER, length: segment.length * TICKS_PER_QUARTER};
}

/** Query. Played quarter position of a place in the score (first time it is played). */
export function playedPositionOf(measure, tick = 0) {
  const segments = plan?.segments ?? buildPlayback(store.score).segments;
  const hit = segments.find(segment => segment.measure === measure);
  return hit ? hit.playedStart + tick / TICKS_PER_QUARTER : 0;
}

/** Query. The nodes of one staff's strip: gain then pan. */
function makeStrip(context, destination) {
  const gain = context.createGain();
  const pan = context.createStereoPanner ? context.createStereoPanner() : null;
  gain.connect(pan ?? destination);
  pan?.connect(destination);
  return {gain, pan, input: gain};
}

/** Pure function. The gain of each staff: its volume, silenced by mute, or by another staff's solo. */
export function stripGains(staves) {
  const anySolo = staves.some(staff => staff.solo);
  return staves.map(staff => (staff.mute || (anySolo && !staff.solo) ? 0 : staff.volume));
}

/** Command. Apply the mixer's current values to the live strips. */
export function applyMixer() {
  if (!ctx) return;
  const gains = stripGains(store.score.staves);
  strips.forEach((strip, i) => {
    const staff = store.score.staves[i];
    if (!staff) return;
    strip.gain.gain.setTargetAtTime(gains[i], ctx.currentTime, 0.02);
    if (strip.pan) strip.pan.pan.setTargetAtTime(staff.pan, ctx.currentTime, 0.02);
  });
  master?.setVolume(store.masterVolume);
}

/** Command. Make the audio context and strips (needs a user gesture on most browsers). Throws a plain message when audio is unavailable. */
function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) throw new Error('This browser has no Web Audio, so it cannot play sound');
  ctx = new Context();
  master = createMaster(ctx);
  master.output.connect(ctx.destination);
}

/** Command. Rebuild the strips for the current staves. */
function buildStrips(staves) {
  strips.forEach(strip => strip.gain.disconnect());
  strips = staves.map(() => makeStrip(ctx, master.input));
  applyMixer();
}

/**
 * Command. Start (or resume) playback from the stored position.
 * @param {{countIn?: boolean}} [options] countIn false skips the count-in bar even when it is switched on (a loop pass, a jump or a tempo change while playing)
 */
export function play({countIn = true} = {}) {
  try {
    ensureAudio();
  } catch (error) {
    store.say(error.message, true);
    return;
  }
  stopSound();
  plan = buildPlayback(store.score);
  segmentsForCursor = plan.segments;
  buildStrips(store.score.staves);
  const percent = Math.max(MIN_PERCENT, store.tempoPercent);
  const total = quartersToSeconds(plan.tempoSegments, plan.totalQuarters, percent);
  const range = loopRange(percent, total);
  loopStart = range.from;
  endSeconds = range.to;
  let from = quartersToSeconds(plan.tempoSegments, store.position, percent);
  if (from >= endSeconds - 1e-6 || from < range.from - 1e-6 && store.loop) from = range.from;
  startSeconds = from;
  const lead = store.countIn && countIn ? countInSeconds(percent) : 0;
  origin = ctx.currentTime + START_DELAY_SECONDS + lead - startSeconds;
  nextNote = plan.notes.findIndex(note => quartersToSeconds(plan.tempoSegments, note.start, percent) >= startSeconds - 1e-6);
  if (nextNote < 0) nextNote = plan.notes.length;
  nextClick = plan.clicks.findIndex(click => quartersToSeconds(plan.tempoSegments, click.at, percent) >= startSeconds - 1e-6);
  if (nextClick < 0) nextClick = plan.clicks.length;
  if (lead) scheduleCountIn(percent, lead);
  store.playing = true;
  timer = setInterval(pump, TIMER_MS);
  raf = requestAnimationFrame(follow);
  pump();
}

/** Query. Seconds of a one-bar count-in at the starting tempo. */
function countInSeconds(percent) {
  const first = plan.segments[0], qpm = plan.tempoSegments[0].qpm * percent / 100;
  return first.length * 60 / qpm;
}

/** Command. Schedule the click track of the count-in bar. */
function scheduleCountIn(percent, lead) {
  const qpm = plan.tempoSegments[0].qpm * percent / 100, beats = Math.max(1, Math.round(plan.segments[0].length));
  for (let i = 0; i < beats; i++) voices.push(scheduleClick(ctx, master.input, ctx.currentTime + START_DELAY_SECONDS + i * lead / beats, i === 0));
  void qpm;
}

/** Pure-ish query. Played seconds of the loop's start and end: the selected bars when looping with a selection, else the whole score. */
function loopRange(percent, total) {
  const selected = store.selectedEvents.map(address => address.measure);
  if (!store.loop || !selected.length) return {from: 0, to: total};
  const first = Math.min(...selected), last = Math.max(...selected);
  const startSegment = plan.segments.find(segment => segment.measure === first), endSegment = plan.segments.find(segment => segment.measure === last);
  return {from: quartersToSeconds(plan.tempoSegments, startSegment.playedStart, percent), to: quartersToSeconds(plan.tempoSegments, endSegment.playedStart + endSegment.length, percent)};
}

/** Command. Hand the notes that start soon to the audio clock; handle the end and looping. */
function pump() {
  if (!plan) return;
  const percent = Math.max(MIN_PERCENT, store.tempoPercent);
  const horizon = ctx.currentTime + LOOKAHEAD_SECONDS - origin;
  const stripGainsNow = stripGains(store.score.staves);
  while (nextNote < plan.notes.length) {
    const note = plan.notes[nextNote];
    const at = quartersToSeconds(plan.tempoSegments, note.start, percent);
    if (at > horizon || at >= endSeconds) break;
    const staff = store.score.staves[note.staff];
    const length = quartersToSeconds(plan.tempoSegments, note.start + note.duration, percent) - at;
    if (staff && stripGainsNow[note.staff] > 0) voices.push(scheduleNote(ctx, strips[note.staff].input, {midi: note.midi, duration: length, velocity: note.velocity / 127, instrument: staff.instrument}, origin + at));
    nextNote += 1;
  }
  while (store.metronome && nextClick < plan.clicks.length) {
    const click = plan.clicks[nextClick];
    const at = quartersToSeconds(plan.tempoSegments, click.at, percent);
    if (at > horizon || at >= endSeconds) break;
    voices.push(scheduleClick(ctx, master.input, origin + at, click.accent));
    nextClick += 1;
  }
  if (!store.metronome) while (nextClick < plan.clicks.length && quartersToSeconds(plan.tempoSegments, plan.clicks[nextClick].at, percent) < horizon) nextClick += 1;
  voices = voices.filter(voice => voice.endTime > ctx.currentTime);
  if (ctx.currentTime - origin >= endSeconds) {
    if (store.loop) { store.position = secondsToQuarters(plan.tempoSegments, loopStart, percent); play({countIn: false}); } else stop();
  }
}

/** Command. Move the shown position with the audio clock. */
function follow() {
  if (!store.playing) return;
  const percent = Math.max(MIN_PERCENT, store.tempoPercent);
  const seconds = Math.min(endSeconds, Math.max(startSeconds, ctx.currentTime - origin));
  store.position = secondsToQuarters(plan.tempoSegments, seconds, percent);
  raf = requestAnimationFrame(follow);
}

/** Command. Cut all sound now. */
function stopSound() {
  clearInterval(timer);
  cancelAnimationFrame(raf);
  if (ctx) for (const voice of voices) voice.stop(ctx.currentTime);
  voices = [];
}

/** Command. Pause: the position stays where it is. */
export function pause() {
  if (!store.playing) return;
  stopSound();
  store.playing = false;
}

/** Command. Stop and go back to the start (or the loop's start). */
export function stop() {
  stopSound();
  store.playing = false;
  store.position = 0;
}

/** Command. Play or pause. */
export function toggle() { if (store.playing) pause(); else play(); }

/** Command. Jump to a score position (bar, tick); keeps playing if it was playing. */
export function seek(measure, tick = 0) {
  store.position = playedPositionOf(measure, tick);
  if (store.playing) play({countIn: false});
}

/** Command. Restart playback in place (the tempo or loop changed under it). */
export function refresh() { if (store.playing) play({countIn: false}); }

/**
 * Command. Render the score to a WAV file (every staff, mixer settings applied, repeats unrolled).
 * @param {object} score
 * @param {number} [bitDepth]
 * @returns {Promise<Uint8Array>}
 */
export async function renderWav(score, bitDepth = 16) {
  const planned = buildPlayback(score);
  const percent = 100;
  const seconds = quartersToSeconds(planned.tempoSegments, planned.totalQuarters, percent) + RENDER_TAIL_SECONDS;
  return renderToWav(EXPORT_SAMPLE_RATE, seconds, async offline => {
    const bus = createMaster(offline);
    bus.output.connect(offline.destination);
    bus.setVolume(store.masterVolume);
    const gains = stripGains(score.staves);
    const staffStrips = score.staves.map((staff, i) => { const strip = makeStrip(offline, bus.input); strip.gain.gain.value = gains[i]; if (strip.pan) strip.pan.pan.value = staff.pan; return strip; });
    for (const note of planned.notes) {
      const staff = score.staves[note.staff];
      if (gains[note.staff] <= 0) continue;
      const at = quartersToSeconds(planned.tempoSegments, note.start, percent);
      const length = quartersToSeconds(planned.tempoSegments, note.start + note.duration, percent) - at;
      scheduleNote(offline, staffStrips[note.staff].input, {midi: note.midi, duration: length, velocity: note.velocity / 127, instrument: staff.instrument}, at);
    }
  }, bitDepth);
}
