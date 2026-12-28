/**
 * Animation playback: which frame comes next, how long a frame lasts, and the player that runs it in real time.
 *
 * A loop range is {from, to, direction} (inclusive frame indices, direction "forward" | "reverse" | "pingpong").
 * A play state is {index, dir} (dir +1 or -1, the way a ping-pong is travelling now) and, while timed, {index, dir, left}
 * (`left` = milliseconds the current frame still has to show). Everything below the "Player" heading is pure; the
 * player and `blit` are the only parts that touch the browser.
 */

export const DIRECTIONS = ["forward", "reverse", "pingpong"];
export const MIN_FRAME_MS = 1;  // a frame must last at least 1 ms: a zero-length frame would never use up any time, so catching up on elapsed time could not end
export const STALL_MS = 1000;  // a gap longer than this between two animation frames is a sleeping tab, not time to catch up on: playback resumes where it was
export const RATE_WINDOW_MS = 1000;  // the measured rate counts frame changes over the last second
export const TAG_COLORS = [  // the app's tag colours, distinct on light and dark timelines (the same list as Doc.addTag hands out)
  {value: "#e0644e", name: "Red"}, {value: "#5b8def", name: "Blue"}, {value: "#56b870", name: "Green"},
  {value: "#e3b341", name: "Yellow"}, {value: "#a77bdc", name: "Violet"}, {value: "#43b5b0", name: "Teal"},
];
const MS_PER_SECOND = 1000;
const RATE_DECIMALS = 1;

// -- Ranges -------------------------------------------------------------------------------------------------------

/**
 * Pure function. The range playback loops over: the loop tag's frames and direction, or every frame forward when there
 * is no loop tag (or the tag is gone). A tag that reaches past the last frame is cut to it.
 *
 * @param {number} frameCount - Frames in the document (at least 1)
 * @param {{id:number, from:number, to:number, direction:string}[]} tags
 * @param {number|null} loopTag - Tag id, or null for all frames
 * @returns {{from:number, to:number, direction:string}}
 *
 * @example loopRange(10, [], null) // {from: 0, to: 9, direction: "forward"}
 * @example loopRange(10, [{id: 7, from: 2, to: 5, direction: "pingpong"}], 7) // {from: 2, to: 5, direction: "pingpong"}
 * @example loopRange(4, [{id: 7, from: 2, to: 9, direction: "reverse"}], 7) // {from: 2, to: 3, direction: "reverse"}
 * @example loopRange(4, [], 99) // {from: 0, to: 3, direction: "forward"}: the tag is gone
 */
export function loopRange(frameCount, tags, loopTag) {
  const last = frameCount - 1, tag = loopTag == null ? null : tags.find(t => t.id === loopTag);
  if (!tag) return {from: 0, to: last, direction: "forward"};
  const from = Math.min(Math.max(tag.from, 0), last);
  return {from, to: Math.min(Math.max(tag.to, from), last), direction: tag.direction};
}

/**
 * Pure function. The tag a frame belongs to: `prefer` (a tag id) when it covers the frame, else the first tag that does, else null.
 *
 * @example tagAt([{id: 1, from: 0, to: 3}, {id: 2, from: 2, to: 6}], 3, 2).id // 2
 * @example tagAt([{id: 1, from: 0, to: 3}, {id: 2, from: 2, to: 6}], 3, null).id // 1
 * @example tagAt([{id: 1, from: 0, to: 3}], 9, null) // null
 */
export function tagAt(tags, index, prefer = null) {
  const covers = tag => tag.from <= index && index <= tag.to;
  return tags.find(tag => tag.id === prefer && covers(tag)) ?? tags.find(covers) ?? null;
}

/**
 * Pure function. The frames a frame operation applies to: the selected range, or just the current frame.
 *
 * @param {[number, number]|null} range
 * @param {number} frame
 * @returns {number[]} frame indices, ascending
 *
 * @example selectedFrames([2, 4], 0) // [2, 3, 4]
 * @example selectedFrames(null, 5) // [5]
 */
export function selectedFrames(range, frame) {
  const [from, to] = range ?? [frame, frame];
  return Array.from({length: to - from + 1}, (_, n) => from + n);
}

/**
 * Pure function. Row numbers (lanes) for tag spans so that overlapping tags do not share a row. Greedy, by start frame;
 * the result has one lane per input tag, in input order.
 *
 * @param {{from:number, to:number}[]} tags
 * @returns {number[]}
 *
 * @example tagLanes([{from: 0, to: 3}, {from: 4, to: 7}]) // [0, 0]
 * @example tagLanes([{from: 0, to: 5}, {from: 3, to: 8}, {from: 6, to: 9}]) // [0, 1, 0]
 */
export function tagLanes(tags) {
  const laneEnds = [], lanes = Array(tags.length);
  tags.map((tag, i) => [tag, i]).sort(([a], [b]) => a.from - b.from).forEach(([tag, i]) => {
    let lane = laneEnds.findIndex(end => end < tag.from);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = tag.to;
    lanes[i] = lane;
  });
  return lanes;
}

// -- Stepping -----------------------------------------------------------------------------------------------------

/**
 * Pure function. Where playback starts in a range: the first frame going forward or ping-pong, the last going reverse.
 *
 * @example startState({from: 2, to: 5, direction: "forward"}) // {index: 2, dir: 1}
 * @example startState({from: 2, to: 5, direction: "reverse"}) // {index: 5, dir: -1}
 */
export function startState({from, to, direction}) {
  return direction === "reverse" ? {index: to, dir: -1} : {index: from, dir: 1};
}

/**
 * Pure function. The state for starting at a given frame: that frame when it is inside the range, else the range's start.
 *
 * @example beginAt(3, {from: 2, to: 5, direction: "forward"}) // {index: 3, dir: 1}
 * @example beginAt(9, {from: 2, to: 5, direction: "forward"}) // {index: 2, dir: 1}
 * @example beginAt(3, {from: 2, to: 5, direction: "reverse"}) // {index: 3, dir: -1}
 */
export function beginAt(index, range) {
  const inside = index >= range.from && index <= range.to;
  return inside ? {index, dir: range.direction === "reverse" ? -1 : 1} : startState(range);
}

/**
 * Pure function. The frame after this one. Forward and reverse wrap round; ping-pong turns at each end without showing the
 * end frame twice (0 1 2 1 0 1 2 ...). The turn direction is carried in the state. A frame outside the range
 * re-enters at the range's start.
 *
 * @param {{index:number, dir:number}} state
 * @param {{from:number, to:number, direction:string}} range
 * @returns {{index:number, dir:number}}
 *
 * @example stepFrame({index: 4, dir: 1}, {from: 2, to: 4, direction: "forward"}) // {index: 2, dir: 1}: wraps
 * @example stepFrame({index: 2, dir: -1}, {from: 2, to: 4, direction: "reverse"}) // {index: 4, dir: -1}
 * @example stepFrame({index: 3, dir: 1}, {from: 0, to: 3, direction: "pingpong"}) // {index: 2, dir: -1}: turns at the end
 * @example stepFrame({index: 0, dir: -1}, {from: 0, to: 3, direction: "pingpong"}) // {index: 1, dir: 1}
 * @example stepFrame({index: 7, dir: 1}, {from: 0, to: 3, direction: "forward"}) // {index: 0, dir: 1}: was outside
 */
export function stepFrame({index, dir}, range) {
  const {from, to, direction} = range;
  if (index < from || index > to) return startState(range);
  if (from === to) return {index, dir};
  if (direction === "forward") return {index: index >= to ? from : index + 1, dir: 1};
  if (direction === "reverse") return {index: index <= from ? to : index - 1, dir: -1};
  const heading = index + dir > to || index + dir < from ? -dir : dir;
  return {index: index + heading, dir: heading};
}

/**
 * Pure function. How long a frame shows, in milliseconds (at least MIN_FRAME_MS; a frame that is missing counts as the minimum).
 *
 * @example frameMs([{duration: 100}, {duration: 240}], 1) // 240
 * @example frameMs([{duration: 0}], 0) // 1
 */
export function frameMs(frames, index) {
  return Math.max(MIN_FRAME_MS, frames[index]?.duration ?? MIN_FRAME_MS);
}

/**
 * Pure function. Move a timed state forward by `elapsed` milliseconds, stepping through as many frames as that covers.
 * A gap over STALL_MS counts as nothing (see there).
 *
 * @param {{index:number, dir:number, left:number}} state - `left`: ms the current frame has left
 * @param {{from:number, to:number, direction:string}} range
 * @param {(index:number) => number} msOf - Duration of a frame in ms
 * @param {number} elapsed - ms since the last call
 * @returns {{state: {index:number, dir:number, left:number}, steps: number}} steps: how many times the frame changed
 *
 * @example advance({index: 0, dir: 1, left: 50}, {from: 0, to: 2, direction: "forward"}, () => 100, 30) // {state: {index: 0, dir: 1, left: 20}, steps: 0}
 * @example advance({index: 0, dir: 1, left: 50}, {from: 0, to: 2, direction: "forward"}, () => 100, 260) // {state: {index: 0, dir: 1, left: 90}, steps: 3}: three frames end after 50, 150 and 250 ms; 10 ms into the wrapped frame
 * @example advance({index: 2, dir: 1, left: 10}, {from: 0, to: 2, direction: "forward"}, () => 100, 15) // {state: {index: 0, dir: 1, left: 95}, steps: 1}: wrapped
 * @example advance({index: 0, dir: 1, left: 50}, {from: 0, to: 2, direction: "forward"}, () => 100, 5000).steps // 0: a stall
 */
export function advance(state, range, msOf, elapsed) {
  if (elapsed > STALL_MS) return {state, steps: 0};
  let {index, dir, left} = state, steps = 0, spent = elapsed;
  while (spent >= left) {
    spent -= left;
    ({index, dir} = stepFrame({index, dir}, range));
    left = msOf(index);
    steps++;
  }
  return {state: {index, dir, left: left - spent}, steps};
}

// -- Rates --------------------------------------------------------------------------------------------------------

/**
 * Pure function. Frame changes per second, from the times (ms) at which frames changed: the changes inside the window
 * ending at `now`, as intervals. Null while fewer than two changes are in the window.
 *
 * @param {number[]} stamps - ascending times of frame changes
 * @param {number} now
 * @param {number} [windowMs]
 * @returns {number|null}
 *
 * @example rateFromStamps([0, 100, 200, 300], 300) // 10
 * @example rateFromStamps([0, 125, 250, 375, 500], 500) // 8
 * @example rateFromStamps([100], 150) // null
 */
export function rateFromStamps(stamps, now, windowMs = RATE_WINDOW_MS) {
  const recent = stamps.filter(stamp => stamp >= now - windowMs);
  if (recent.length < 2) return null;
  return ((recent.length - 1) * MS_PER_SECOND) / (recent.at(-1) - recent[0]);
}

/**
 * Pure function. A rate as text: one decimal, no trailing zero.
 *
 * @example formatFps(10) // "10"
 * @example formatFps(8.333) // "8.3"
 * @example formatFps(null) // "-"
 */
export function formatFps(fps) {
  return fps == null ? "-" : String(Number(fps.toFixed(RATE_DECIMALS)));
}

/**
 * Pure function. The rate a frame duration stands for, in frames per second.
 *
 * @example nominalFps(100) // 10
 * @example nominalFps(240) // 4.166666666666667
 */
export const nominalFps = ms => MS_PER_SECOND / Math.max(MIN_FRAME_MS, ms);

// -- Player -------------------------------------------------------------------------------------------------------

/**
 * Plays frames in real time: requestAnimationFrame with the measured time between animation frames (no timer, so no
 * drift), each frame for its own duration, over the loop range.
 */
export class Player {
  #raf = 0;
  #last = 0;
  #state = null;
  #stamps = [];
  #rate = null;

  /**
   * Command. Make a player; nothing runs until start().
   *
   * @param {{range: () => object, duration: (index:number) => number, onFrame: (index:number) => void, onRate: (fps:number|null) => void}} hooks
   *   range: the loop range now (asked at every step, so tag edits apply at once); duration: ms of a frame;
   *   onFrame: called when the frame changes; onRate: the measured rate (null once the player stops)
   */
  constructor({range, duration, onFrame, onRate}) {
    this.range = range;
    this.duration = duration;
    this.onFrame = onFrame;
    this.onRate = onRate;
  }

  /** Query. Whether it is running. */
  get running() {
    return this.#raf !== 0;
  }

  /** Query. The frame it is on, or null when stopped. */
  get index() {
    return this.#state?.index ?? null;
  }

  /** Command. Start at a frame (the range's start when that frame is outside the range). Calls onFrame when the start differs. */
  start(index) {
    this.stop();
    this.#begin(index);
    this.#last = performance.now();
    this.#raf = requestAnimationFrame(now => this.#tick(now));
  }

  /** Command. Jump to a frame without stopping, and give it its whole duration. */
  seek(index) {
    this.#begin(index);
  }

  /** Command. Stop, and clear the reported rate. */
  stop() {
    if (this.#raf) cancelAnimationFrame(this.#raf);
    this.#raf = 0;
    this.#state = null;
    this.#stamps = [];
    if (this.#rate !== null) this.onRate(null);
    this.#rate = null;
  }

  /** Command. Take the state for a frame. */
  #begin(index) {
    const range = this.range(), at = beginAt(index, range);
    this.#state = {...at, left: this.duration(at.index)};
    if (at.index !== index) this.onFrame(at.index);
  }

  /** Command. One animation frame: advance by the elapsed time and report changes. */
  #tick(now) {
    this.#raf = requestAnimationFrame(next => this.#tick(next));
    const {state, steps} = advance(this.#state, this.range(), this.duration, now - this.#last);
    this.#last = now;
    this.#state = state;
    if (!steps) return;
    this.#stamps.push(now);
    this.#stamps = this.#stamps.filter(stamp => stamp >= now - RATE_WINDOW_MS);
    this.onFrame(state.index);
    const rate = rateFromStamps(this.#stamps, now);
    if (rate !== null && formatFps(rate) !== formatFps(this.#rate)) {
      this.#rate = rate;
      this.onRate(rate);
    }
  }
}

// -- Drawing ------------------------------------------------------------------------------------------------------

/**
 * Pure function. The whole-number scale at which a picture fits a box, or 0 when it does not even fit at 1x.
 *
 * @example integerFit(29, 29, 16, 16) // 1
 * @example integerFit(100, 60, 16, 16) // 3
 * @example integerFit(29, 29, 32, 32) // 0
 */
export const integerFit = (boxW, boxH, w, h) => Math.floor(Math.min(boxW / w, boxH / h));

/**
 * Command. Draw pixels onto a canvas, resizing the canvas to the pixel grid first.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {Uint32Array} pixels - (h*w) 0xAABBGGRR, which is R, G, B, A in memory order on every browser's hardware
 * @param {number} w
 * @param {number} h
 */
export function blit(canvas, pixels, w, h) {
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const bytes = new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length * 4);
  canvas.getContext("2d").putImageData(new ImageData(bytes, w, h), 0, 0);
}
