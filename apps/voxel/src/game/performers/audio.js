/**
 * The sound of one performance: a song file (music/filesong.js FileSong, an `<audio>` element streamed through the Web Audio graph) positioned at the STAGE, not at the performer (the
 * performer may walk off or be unloaded; the song stays where it was sung). The path is
 *
 *   file.out -> distance gain -> stereo pan -> bus.music
 *
 * so the music volume and mute settings apply to it exactly as to the ambient music (audio.js applyVolumes sets bus.music). The gain and the pan follow the listener each frame
 * (performers/mix.js). The song is never stopped by the distance: at the audible radius its gain is 0 and it goes on playing, silent, to its end.
 */
import {FileSong} from "../music/filesong.js";
import {songArrangement} from "../music/songs.js";
import {gainAt, panOf} from "./mix.js";

/** Seconds the gain and the pan take to follow the listener (a smoothing constant: walking past the stage must not click). */
const FOLLOW_TAU = 0.12;

export class PerformanceAudio {
  /**
   * Command. Opens the song file (starts fetching it) and builds the nodes. Nothing plays until `start`.
   *
   * @param {object} audio - the audio object (audio.js: `internals` {ctx, bus, now, listener}, `running`)
   * @param {object} sidecar - the parsed sidecar of the song (music/songs.js parseSidecar)
   * @param {{x: number, y: number, z: number}} stage - where the song is heard from
   * @param {(file: object) => object} [openFile] - opens the file (tests pass a stub with FileSong's interface)
   */
  constructor(audio, sidecar, stage, openFile = file => new FileSong(audio.internals.ctx, file)) {
    const net = audio.internals;
    if (!net) throw new Error("performers: the audio context has not started, so a performance cannot open its song (the caller checks audio.internals first)");
    this.audio = audio; this.stage = stage; this.net = net;
    const arrangement = songArrangement(sidecar);
    this.trim = arrangement.trim; this.url = arrangement.file.url;
    this.file = openFile(arrangement.file);
    this.gain = net.ctx.createGain(); this.pan = net.ctx.createStereoPanner();
    this.gain.gain.value = 0; // silent until the first `follow` says how far the listener is
    this.file.out.connect(this.gain); this.gain.connect(this.pan); this.pan.connect(net.bus.music);
    this.level = 0; this.disposed = false;
  }

  /** Query. The audio element's error, if it failed to load or play (the runtime reports it and throws), else null. */
  get error() { return this.file.error; }

  /** Query. Whether enough of the song is buffered to play it through. */
  ready() { return this.file.ready(); }

  /** Query. The song's own length in seconds (NaN until its header is read). */
  get duration() { return this.file.duration; }

  /** Command. Starts the song from the beginning. */
  start() { this.file.play(); }

  /** Query. Whether the song played to its end. */
  finished() { return this.file.finished(); }

  /** Query. The gain the song has now at the listener (0..1, before the file's trim): for the ambient duck and the tests. */
  get heard() { return this.level; }

  /**
   * Command. Per frame: follows the listener (distance gain and pan) and the audio context (a suspended context pauses the song).
   */
  follow() {
    const {now, listener} = this.net, t = now(), s = this.stage;
    this.level = gainAt(Math.hypot(s.x - listener.x, s.y - listener.y, s.z - listener.z));
    this.gain.gain.setTargetAtTime(this.level * this.trim, t, FOLLOW_TAU);
    this.pan.pan.setTargetAtTime(panOf([s.x, s.z], listener), t, FOLLOW_TAU);
    this.file.tick(this.audio.running !== false, false);
  }

  /** Command. Stops the song and frees the file and the nodes. Only for a song that never started, or the world ending; a song that played to its end is disposed after it too. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.file.dispose();
    this.gain.disconnect(); this.pan.disconnect();
  }
}
