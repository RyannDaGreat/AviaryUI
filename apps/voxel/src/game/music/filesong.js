/**
 * One song file playing: an `<audio>` element streamed through the Web Audio graph (MediaElementAudioSourceNode), so the file is never
 * decoded into memory as a whole (a 3 minute stereo song would be about 70 MB of samples) and the music volume bus, the mute setting and
 * the master dynamics treat it like every other music. The engine (engine.js) owns the fades, the pause and the end of the song.
 */

/** HTMLMediaElement.HAVE_ENOUGH_DATA: the browser expects to play to the end without stalling. */
const HAVE_ENOUGH_DATA = 4;

export class FileSong {
  /**
   * Command. Creates the element and starts fetching the file; nothing plays until `play`.
   *
   * @param {AudioContext} ctx
   * @param {{url: string, loop: {start: number, end: number|null}}} file - see songs.js songArrangement
   * @param {() => HTMLAudioElement} [makeElement] - the element factory (tests pass a stub)
   */
  constructor(ctx, {url, loop}, makeElement = () => new Audio()) {
    this.url = url; this.loop = loop; this.error = null; this.started = false;
    this.native = loop.start === 0 && loop.end === null; // the browser's own loop covers a loop of the whole file
    const el = this.el = makeElement();
    el.preload = "auto";
    el.addEventListener("error", () => { this.error = new Error(`music: the song file ${url} failed to load or play (${el.error?.message ?? "no detail"}, code ${el.error?.code})`); });
    el.src = url;
    this.node = ctx.createMediaElementSource(el);
    this.out = ctx.createGain();
    this.node.connect(this.out);
  }

  /** Command. Plays the file at this speed from now on (1 = as recorded); the pitch moves with the speed, like a record. Call before `play`. */
  setRate(rate) {
    this.el.preservesPitch = false;
    this.el.playbackRate = rate;
  }

  /** Query. Whether enough of the file is buffered to play it through. */
  ready() { return this.el.readyState >= HAVE_ENOUGH_DATA; }

  /** Query. The length of the file in seconds (NaN until the header is read). */
  get duration() { return this.el.duration; }

  /** Query. Whether the song played to its end (never true while it loops). */
  finished() { return this.started && this.el.ended && !this.el.loop; }

  /** Command. Starts playing `from` seconds into the file (0: the start). A refused play (the page has not been touched yet) is an error the engine rethrows. @param {number} [from] */
  play(from = 0) {
    this.started = true;
    this.el.currentTime = from;
    this.resume();
  }

  /** Command. Plays the element, or records why it could not. */
  resume() { this.el.play().catch(error => { this.error = error; }); }

  /**
   * Command. Once per frame: follows the audio context (a suspended context pauses the song, a running one resumes it) and keeps the loop.
   * A loop of the whole file uses the element's own `loop`; a loop with its own points seeks back when the end point is passed (to the
   * next frame, so the seam can be up to one frame late: the renderer's own loops use the whole file).
   *
   * @param {boolean} running - whether the audio context is running
   * @param {boolean} wantLoop - whether the song should loop now
   */
  tick(running, wantLoop) {
    const el = this.el;
    if (!running) { if (!el.paused) el.pause(); return; }
    if (el.paused && this.started && !el.ended) this.resume();
    el.loop = wantLoop && this.native;
    if (!wantLoop || this.native) return;
    if (el.ended) { el.currentTime = this.loop.start; this.resume(); }
    else if (el.currentTime >= (this.loop.end ?? el.duration)) el.currentTime = this.loop.start;
  }

  /** Command. Stops the song and frees the element and its nodes. */
  dispose() {
    this.el.pause();
    this.node.disconnect(); this.out.disconnect();
    this.el.removeAttribute("src");
    this.el.load(); // drops the buffered data
  }
}
