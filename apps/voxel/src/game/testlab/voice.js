/**
 * The recorded voice of SADOS: loads the clip of a fixed line when the line is about to be spoken, and plays it on the game's voice bus
 * (audio.js `playClip`: it follows Master and the "Robot voice" volume). Nothing is loaded before a line is said, and a line is said only
 * while the visitor is inside the facility, so a player who never enters a chamber never downloads a clip. A clip is a small opus file
 * (about 3 kB per second of speech, public/audio/glados/, rendered by tools/glados_voice/render.py); it is decoded when wanted, kept only
 * until it has played, and then dropped, so at most the line being said and the line waiting are in memory.
 */
import {lineIdOf, clipFile, CLIP_DIR} from "./voice_lines.js";

export class RobotVoice {
  /** @param {object} game - needs `audio` (createAudio) and `settings.robotVoiceOn` */
  constructor(game) { this.g = game; }

  /** Query. Whether the recorded voice is switched on (Settings, Sound, "Robot voice"). */
  get on() { return this.g.settings.robotVoiceOn; }

  /**
   * Command (starts a download). Wants the clip of a line. The returned entry fills in as it loads: `ready` (decoded, `seconds` is its
   * length) or `failed` (the error was already reported with console.error; the caller falls back).
   *
   * @param {string} text - the caption text of a fixed line
   * @returns {{id: string, ready: boolean, failed: boolean, seconds: number, buffer: AudioBuffer|null}|null} null when there is nothing to
   *   load: the voice is off, audio is locked or not started yet, or the text is not a fixed line (that one is reported)
   */
  request(text) {
    const {audio} = this.g;
    if (!this.on || !audio.running) return null;
    const id = lineIdOf(text);
    if (id === undefined) { console.error(`robot voice: no recording for the line "${text}"`); return null; }
    const entry = {id, ready: false, failed: false, seconds: 0, buffer: null};
    fetch(new URL(CLIP_DIR + clipFile(id), document.baseURI))
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then(bytes => audio.decode(bytes))
      .then(buffer => { entry.buffer = buffer; entry.seconds = buffer.duration; entry.ready = true; })
      .catch(e => { entry.failed = true; console.error(`robot voice: clip ${id} failed:`, e); });
    return entry;
  }

  /**
   * Command. Plays a ready clip; its buffer is released when it ends.
   *
   * @param {{buffer: AudioBuffer|null}} entry - from `request`, `ready`
   * @returns {{stop: Function}} stops it quickly (the visitor left)
   */
  play(entry) {
    return this.g.audio.playClip(entry.buffer, {onEnd: () => { entry.buffer = null; }});
  }
}
