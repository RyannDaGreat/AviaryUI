/**
 * SADOS (said "SayDos"), the steward of the annex: speaks as a caption (event "lab-caption", drawn by ui/Captions.svelte) and as a recorded
 * voice (one clip per fixed line, voice.js). Where no clip can play (the recording failed to load; reported on the console) it falls back to
 * the synthesized voice (one short syllable per word, see sfx.js); the "Robot voice" setting off means captions only. SADOS only talks while the visitor is inside the facility: the runtime passes `present` every
 * frame, and the moment it is false (the visitor left, died or respawned elsewhere) the line being spoken is cut, its caption cleared and the
 * waiting line dropped. At most one line waits: a newer remark replaces an older one, so lines never pile up. A list of lines is read in turn,
 * so a line does not repeat before the list is used up. How much SADOS says on its own is the chatter budget (../chatter.js, Settings "Robot
 * chatter"): ordinary remarks are minutes apart and never repeat, important moments speak freely, and "off" says nothing at all.
 */
import {OVERSEER, LINE_GAP, CAPTION_SECONDS_PER_WORD, CAPTION_MIN} from "./constants.js";
import {captionSeconds} from "./lines.js";
import {RobotVoice} from "./voice.js";
import {ChatterBudget, CHATTER_MODES, DEFAULT_CHATTER, freshLine, isImportant} from "../chatter.js";

/** Seconds between two syllables of the voice, the pitch range of a word, and the voice volume. */
const SYLLABLE_GAP = 0.19, PITCH_LOW = 0.85, PITCH_SPAN = 0.35, VOICE_VOLUME = 0.55;
/** A waiting remark older than this (seconds of play) is dropped unless it is a success line: it talks about a room the visitor has left. */
const STALE_SECONDS = 25;
/** The three syllable sounds (sfx.js). */
const SYLLABLES = ["sados_a", "sados_b", "sados_c"];
/** The steward's own name has its own two syllables ("Say", "Dos"; sfx.js) at a fixed pitch, so it always sounds like the name. */
/** Seconds the caption stays after a recorded line ends. */
const CLIP_TAIL_SECONDS = 0.5;
const NAME_SYLLABLES = [{sound: "sados_say", pitch: 1}, {sound: "sados_dos", pitch: 0.92}];

/**
 * Pure function. Pitch and syllable for a word, from its letters: the same word always sounds the same.
 *
 * @param {string} word
 * @returns {{sound: string, pitch: number}}
 *
 * @example voiceOf("gate").sound // "sados_b"
 * @example voiceOf("gate").pitch > 0.85 // true
 */
export function voiceOf(word) {
  let h = 7;
  for (const ch of word.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return {sound: SYLLABLES[h % SYLLABLES.length], pitch: PITCH_LOW + ((h >>> 3) % 100) / 100 * PITCH_SPAN};
}

/**
 * Pure function. The syllables of a spoken line: one per word, and the steward's name as its two name syllables ("Say Dos").
 *
 * @param {string} text - the caption text
 * @returns {Array<{sound: string, pitch: number}>}
 *
 * @example syllablesOf("I am SADOS.").length // 4 (I, am, Say, Dos)
 * @example syllablesOf("SADOS, here")[1].sound // "sados_dos"
 */
export function syllablesOf(text) {
  const name = new RegExp(`^${OVERSEER}\\W*$`, "i");
  return text.trim().split(/\s+/).flatMap(word => name.test(word) ? NAME_SYLLABLES : [voiceOf(word)]);
}

export class Overseer {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.clips = new RobotVoice(game);
    this.playing = null; // the recorded clip being played: {stop}
    this.waiting = null;
    this.counts = new Map();
    this.gap = 0;
    this.last = null;
    this.spoken = [];
    this.voice = null; // the line being voiced: {syllables, i, next}
    this.showing = false; // a caption of ours is on screen
    this.budget = new ChatterBudget(); // survives a world change: a line said once this session is not said again
    this.busy = false; // the visitor is fighting, falling or running (runtime passes it each frame)
  }

  /** Query. The rules of the "Robot chatter" setting (chatter.js CHATTER_MODES entry; null is off). */
  get rules() { return CHATTER_MODES[this.g.settings.robotChatter ?? DEFAULT_CHATTER]; }

  /**
   * Command. Says one line of a list (the next unread one). `id` names the list for the read-in-turn counter. The line waits for the current
   * one to end; it replaces a line that is already waiting (a success line is only replaced by another success line).
   *
   * @param {string} id - unique name of the list, e.g. "c3:enter"
   * @param {string[]} lines
   * @param {boolean} [force] - a success line: it outranks plain remarks
   * @returns {void}
   */
  say(id, lines, force = false) {
    if (!lines?.length) throw new Error(`overseer: no lines for ${id}`);
    const rules = this.rules, important = isImportant(id);
    if (!this.budget.allows(rules, id, this.g.playTime)) return;
    if (rules.hushWhenBusy && !important && this.busy) return;
    if (this.waiting?.force && !force) return;
    const n = this.counts.get(id) ?? 0;
    const text = freshLine(lines, n, this.budget.said, rules.noRepeat);
    if (text === null) return; // every line of the list was said this session
    this.counts.set(id, n + 1);
    this.waiting = {id, text, force, important, at: this.g.playTime, clip: this.clips.request(text)}; // the clip loads while the line waits for its turn
  }

  /**
   * Command. One frame: voices the current line syllable by syllable and starts the waiting line when the gap after the last one is over.
   *
   * @param {number} dt - seconds
   * @param {boolean} present - the visitor is inside the facility and alive; false silences SADOS at once
   * @param {boolean} [busy] - the visitor is fighting, falling or running (chatter.js isBusy): an ordinary remark waits (and goes stale)
   * @returns {void}
   */
  update(dt, present, busy = false) {
    this.busy = busy;
    if (!present || !this.rules) { this.silence(); return; }
    this.gap -= dt;
    this.voiceStep();
    if (this.waiting && !this.waiting.force && this.g.playTime - this.waiting.at > STALE_SECONDS) this.waiting = null;
    if (this.gap > 0 || !this.waiting) return;
    if (busy && this.rules.hushWhenBusy && !this.waiting.important) return;
    const {id, text, clip} = this.waiting;
    if (clip && !clip.ready && !clip.failed) return; // the clip is still arriving: the line starts when it is decoded
    this.waiting = null;
    const useClip = clip?.ready;
    const seconds = Math.max(captionSeconds(text, CAPTION_SECONDS_PER_WORD, CAPTION_MIN), useClip ? clip.seconds + CLIP_TAIL_SECONDS : 0);
    this.gap = seconds + LINE_GAP;
    this.last = {id, text, at: this.g.playTime};
    this.budget.spoke(id, text, this.g.playTime);
    this.spoken.push(this.last);
    this.showing = true;
    this.g.emit("lab-caption", {speaker: OVERSEER, text, seconds});
    if (useClip) this.playing = this.clips.play(clip);
    else if (this.clips.on) { this.voice = {syllables: syllablesOf(text), i: 0, next: this.g.playTime}; this.voiceStep(); } // no clip: the old synthesized voice
  }

  /** Command. Plays the syllables that are due (local only: other players hear their own SADOS when they are inside). */
  voiceStep() {
    const v = this.voice;
    while (v && v.i < v.syllables.length && this.g.playTime >= v.next) {
      const {sound, pitch} = v.syllables[v.i++];
      this.g.audio.play(sound, {pitch, volume: VOICE_VOLUME});
      v.next += SYLLABLE_GAP;
    }
    if (v && v.i >= v.syllables.length) this.voice = null;
  }

  /** Command. Cuts the line being spoken, clears its caption and drops the waiting line. */
  silence() {
    this.waiting = null; this.voice = null; this.gap = 0;
    this.playing?.stop(); this.playing = null;
    if (this.showing) { this.showing = false; this.g.emit("lab-caption", {speaker: OVERSEER, text: null, seconds: 0}); }
  }

  /** Command. Forgets everything (a world change). */
  reset() { this.silence(); }
}
