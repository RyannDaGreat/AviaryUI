// Transport: play, pause, seek and frame steps. The audio engine is the master clock while playing (picture follows
// sound, as in every editor); app.time is the playhead the viewer and the timeline read.
import {app} from "./store.svelte.js";
import {audio} from "./engine/audio.js";
import {projectDuration, snapToFrame} from "./model/project.js";

let frame = 0;

/** Query. The end of the project, at least one frame so an empty project can still step. */
const end = () => Math.max(projectDuration(app.project), 1 / app.project.fps);

/** Command. Starts playback from the playhead (from the start if the playhead is at the end). */
export async function play() {
  if (app.playing) return;
  if (app.time >= end() - 1 / app.project.fps) app.time = 0;
  app.playing = true;
  await audio.play(app.project, app.time);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
}

/** Command. Stops playback, leaving the playhead on the nearest frame. */
export function pause() {
  if (!app.playing) return;
  app.playing = false;
  audio.stop();
  cancelAnimationFrame(frame);
  app.time = snapToFrame(app.time, app.project.fps);
}

/** Command. Toggles play and pause. */
export const toggle = () => app.playing ? pause() : play();

/** Command. Advances the playhead from the audio clock, once per display frame; loops or stops at the end. */
function tick() {
  if (!app.playing) return;
  const t = audio.now();
  if (t >= end()) {
    if (app.loop) { audio.stop(); app.time = 0; audio.play(app.project, 0); }
    else { app.time = end(); pause(); return; }
  } else app.time = t;
  frame = requestAnimationFrame(tick);
}

/**
 * Command. Moves the playhead to timeline second t (clamped to the project); playback continues from there.
 *
 * @param {number} t
 */
export function seek(t) {
  const target = Math.min(Math.max(0, t), end());
  app.time = app.playing ? target : snapToFrame(target, app.project.fps);
  if (app.playing) { audio.stop(); audio.play(app.project, app.time); }
}

/**
 * Command. Pauses and moves the playhead by whole frames.
 *
 * @param {number} frames - Negative steps back
 */
export function step(frames) {
  pause();
  seek(snapToFrame(app.time, app.project.fps) + frames / app.project.fps);
}

/** Command. Restarts the audio from the playhead after an edit while playing (new clips, changed volume). */
export function refreshPlayback() {
  if (app.playing) { audio.stop(); audio.play(app.project, app.time); }
}

export const projectEnd = end;
