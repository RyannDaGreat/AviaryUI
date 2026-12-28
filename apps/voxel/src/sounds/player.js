/**
 * Playback for the sound listing page (sounds.html): one audio engine of the game (`createAudio`), plays a sound effect or a SADOS clip,
 * plays a list in order with a gap, and stops everything. Positional playback is not used: every sound plays at the listener.
 */
import {createAudio} from "../game/audio.js";
import {semitoneRatio} from "./view.js";

/** Shortest wait after a sound starts, in seconds: a click is a few milliseconds long, but the next one should not start on top of it. */
export const MIN_SOUND_SECONDS = 0.25;
/** Seconds between two sounds in "Play all" when the slider is not moved. */
export const DEFAULT_GAP_SECONDS = 0.6;
/** The answer while the AudioContext is not running yet (the first click starts it; it can take a few milliseconds). */
const NOT_RUNNING = {ok: false, seconds: 0, message: "Audio is starting. Click again in a moment."};

/**
 * Command (builds the audio engine; it makes no sound and opens no AudioContext until `unlock`).
 *
 * @param {string} clipBase - folder of the SADOS clips relative to the page (voice_lines.js CLIP_DIR)
 * @returns {{
 *   unlock: () => boolean, stats: () => object, ready: Promise<void>,
 *   playSound: (name: string, o: {semitones: number, volume: number}) => {ok: boolean, seconds: number, message: string},
 *   playClip: (clip: {id: string, url: string}, o: {volume: number}) => Promise<{ok: boolean, seconds: number, message: string}>,
 *   playList: (items: object[], o: object, signal: {stopped: boolean}) => Promise<number>, stopAll: () => void,
 * }}
 */
export function createPlayer() {
  const audio = createAudio();
  const voices = new Set();   // sound voices started by this page, for Stop
  const buffers = new Map();  // clip id -> decoded AudioBuffer
  let clip = null;            // the clip being played: {stop}

  /** Command. Starts the audio context. Must run inside a click or key press; calling it again does nothing. */
  const unlock = () => audio.startContext();

  /** Command (async). Starts the audio context and waits until it runs. @returns {Promise<boolean>} */
  async function running() {
    unlock();
    await audio.context?.resume();
    return audio.running;
  }

  /** Query. Seconds from now to the end of a voice. */
  const secondsLeft = voice => Math.max(0, voice.end - audio.context.currentTime);

  /**
   * Command. Plays one sound effect (starts the audio first when it is not running). Says plainly when nothing was played.
   *
   * @param {string} name
   * @param {{semitones: number, volume: number}} o - pitch change and volume factor
   * @returns {{ok: boolean, seconds: number, message: string}}
   */
  function playSound(name, {semitones, volume}) {
    if (!unlock()) return NOT_RUNNING;
    const voice = audio.play(name, {pitch: semitoneRatio(semitones), volume});
    if (!voice) return {ok: false, seconds: 0, message: `"${name}" did not play: the effect library is still loading, or the level is too low to hear.`};
    voices.add(voice);
    const seconds = secondsLeft(voice);
    return {ok: true, seconds, message: `Played "${name}" (${seconds.toFixed(2)} s)`};
  }

  /**
   * Command (async, fetches and decodes the clip the first time). Plays a SADOS voice clip.
   *
   * @param {{id: string, url: string}} item
   * @param {{volume: number}} o
   * @returns {Promise<{ok: boolean, seconds: number, message: string}>}
   */
  async function playClip({id, url}, {volume}) {
    if (!(await running())) return NOT_RUNNING;
    if (!buffers.has(id)) {
      const response = await fetch(new URL(url, document.baseURI));
      if (!response.ok) throw new Error(`Clip ${id}: ${response.status} ${response.statusText} (${url})`);
      buffers.set(id, await audio.decode(await response.arrayBuffer()));
    }
    audio.setVolumes({voice: Math.min(1, volume)});
    clip?.stop();
    clip = audio.playClip(buffers.get(id));
    return {ok: true, seconds: clip.seconds, message: `Played clip ${id} (${clip.seconds.toFixed(2)} s)`};
  }

  /** Command. Stops every sound and clip this page started (they fade out quickly). */
  function stopAll() {
    for (const voice of voices) audio.stopVoice(voice);
    voices.clear();
    clip?.stop();
    clip = null;
  }

  /**
   * Command (async). Plays rows one after another with a gap, until the list ends or `signal.stopped` turns true.
   *
   * @param {{kind: "sound"|"clip", name?: string, id?: string, url?: string}[]} items
   * @param {{semitones: number, volume: number, gap: number, onItem: (item: object, result: object) => void}} o
   * @param {{stopped: boolean}} signal
   * @returns {Promise<number>} how many were played
   */
  async function playList(items, {semitones, volume, gap, onItem}, signal) {
    let played = 0;
    if (!(await running())) { onItem(null, NOT_RUNNING); return 0; }
    for (const item of items) {
      if (signal.stopped) break;
      const result = item.kind === "clip" ? await playClip(item, {volume}) : playSound(item.name, {semitones, volume});
      onItem(item, result);
      if (result === NOT_RUNNING) break;  // the context is not running: every next item would fail the same way
      if (!result.ok) continue;
      played++;
      await new Promise(resolve => setTimeout(resolve, (Math.max(result.seconds, MIN_SOUND_SECONDS) + gap) * 1000));
    }
    return played;
  }

  return {unlock, stats: () => audio.stats(), ready: audio.ready.then(() => {}), playSound, playClip, playList, stopAll};
}
