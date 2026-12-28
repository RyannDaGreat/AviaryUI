/**
 * The slideshow player: where a running show is (slide, steps done, the running step's clock, a transition's
 * progress), black/white screens, ink and the laser pointer. The slideshow, presenter view, audience window and the
 * editor's animation preview each drive one with requestAnimationFrame; the pure timeline (timeline.js) turns its
 * position into element looks.
 *
 * A presenter's player emits every user action ({name, args}); the audience window's player (a follower) applies them,
 * so both stay in step without a shared clock. A follower never advances on its own.
 */
import {resolveSlide} from "../lib/model/deck.js";
import {slideTimeline, animFrame, restFrame, firstStep} from "./timeline.js";
import {DEFAULT_TRANSITION_SECONDS} from "./transitions.js";

const MS = 1000;  // milliseconds per second

/**
 * The running show: the player keys go to and the function that ends the show (the slideshow or presenter view sets
 * both while mounted), and whether the next presenter view rehearses timings.
 */
export const showSession = $state({player: null, exit: null, rehearse: false});

export const AUDIENCE_CHANNEL = "penguin-slides-audience";  // BroadcastChannel name shared by presenter view and its audience window

export class ShowPlayer {
  slide = $state(0);  // deck index on screen
  done = $state(0);  // steps of that slide completed
  t = $state(null);  // seconds into the running step (steps[done]), or null when waiting for a click
  transition = $state(null);  // {from: deck index | null, p} while the slide's entry transition plays
  blank = $state(null);  // null | "black" | "white"
  ended = $state(false);  // the "End of slide show" screen
  tool = $state(null);  // null | "pen" | "laser"
  ink = $state({});  // {[slideId]: [{points: [[x, y]...]}]} in slide units; a slide's ink is cleared when it is left
  laser = $state(null);  // {x, y} in slide units while the laser is over the slide
  deck = $state.raw(null);

  #cache = new WeakMap();  // slide object -> {resolved, timeline}
  #runStart = 0;
  #transitionStart = 0;
  #slideStart = 0;
  #raf = 0;
  #emit; #onend; #follower; #onslide; #timed;

  /**
   * @param {object} deck
   * @param {object} [opts] - emit(action) for every user action; follower: never advance alone; onend(): the show
   *   should close; onslide(fromIndex, toIndex, ms): a slide was left after ms (rehearse timings); timed: false ignores
   *   the slides' advance-after timings (while rehearsing new ones)
   */
  constructor(deck, {emit = null, follower = false, onend = () => {}, onslide = () => {}, timed = true} = {}) {
    this.deck = deck;
    this.#emit = emit; this.#follower = follower; this.#onend = onend; this.#onslide = onslide; this.#timed = timed;
  }

  /** Query (cached). A slide's drawn elements and timeline. @param {number} index @returns {{resolved: object, timeline: object}} */
  info(index) {
    const slide = this.deck.slides[index];
    if (!slide) throw new Error(`No slide ${index}`);
    let entry = this.#cache.get(slide);
    if (!entry) {
      const resolved = resolveSlide(this.deck, slide);
      entry = {resolved, timeline: slideTimeline(slide.animations, resolved.elements)};
      this.#cache.set(slide, entry);
    }
    return entry;
  }

  /** Query. Number of steps on a slide. @param {number} index @returns {number} */
  stepCount(index) { return this.info(index).timeline.steps.length; }

  /** Query. The element looks of a slide in a frame (SlideView's anim). @param {number} index @param {{step, t}} frame */
  animAt(index, frame) {
    const {resolved, timeline} = this.info(index);
    return timeline.items.length ? animFrame(timeline, resolved.elements, this.deck.size, frame) : null;
  }

  /** Query. The current frame of the slide on screen. @returns {{step: number, t: number}} */
  get frame() { return {step: this.done, t: this.t ?? -Infinity}; }

  /** Query. The slide's look right now. */
  get anim() { return this.animAt(this.slide, this.frame); }

  /** Query. Slides the show visits, in order (hidden ones skipped). @returns {number[]} */
  get order() { return this.deck.slides.flatMap((s, i) => s.hidden ? [] : [i]); }

  /** Query. The next shown slide after index, or null. */
  nextIndex(index) { return this.order.find(i => i > index) ?? null; }

  /** Query. The previous shown slide before index, or null. */
  prevIndex(index) { return this.order.findLast(i => i < index) ?? null; }

  /** Query. What the next click shows: the same slide one step on, or the next slide's start; null at the end. @returns {{index, frame}|null} */
  get upcoming() {
    if (this.done < this.stepCount(this.slide)) return {index: this.slide, frame: restFrame(this.done + 1)};
    const next = this.nextIndex(this.slide) ?? (this.deck.show?.loop ? this.order[0] : null);
    return next === null || next === undefined ? null : {index: next, frame: restFrame(firstStep(this.info(next).timeline))};
  }

  /** Command. Start at a slide (its transition plays from black) and run the clock. @param {number} index */
  start(index) {
    this.#enter(index, true);
    const loop = now => { this.#tick(now); this.#raf = requestAnimationFrame(loop); };
    this.#raf = requestAnimationFrame(loop);
  }

  /** Command. Stop the clock. */
  stop() { cancelAnimationFrame(this.#raf); }

  /** Command. Next: leave a blank screen, finish a transition or running step, play the next step, or go on to the next slide. */
  next() { this.#user("next"); }
  /** Command. Previous: undo the last step, or back to the previous slide fully built. */
  prev() { this.#user("prev"); }
  /** Command. Go to a slide (with its transition). @param {number} index */
  goTo(index) { this.#user("goTo", index); }
  /** Command. Toggle a black or white screen. @param {"black"|"white"} kind */
  setBlank(kind) { this.#user("setBlank", kind); }
  /** Command. Erase the ink on the current slide. */
  clearInk() { this.#user("clearInk"); }
  /** Command. Replace the current slide's ink (pen strokes). @param {object[]} strokes */
  setInk(strokes) { this.#user("setInk", strokes); }
  /** Command. Move or hide the laser dot. @param {{x, y}|null} pos */
  setLaser(pos) { this.#user("setLaser", pos); }
  /** Command. Jump without a transition to a slide and step (audience joining a running show). */
  jump(index, done) { this.#user("jump", index, done); }

  /** Command. Toggle the pen or laser; leaving the laser hides its dot. @param {"pen"|"laser"} tool */
  toggleTool(tool) {
    this.tool = this.tool === tool ? null : tool;
    if (this.tool !== "laser" && this.laser) this.setLaser(null);
  }

  /** Command. Apply an action another player emitted. @param {{name: string, args: any[]}} action */
  apply(action) {
    const run = this.#actions[action.name];
    if (!run) throw new Error(`Unknown show action "${action.name}"`);
    run(...action.args);
  }

  /** Command. Run an action and tell followers. */
  #user(name, ...args) {
    this.#actions[name](...args);
    this.#emit?.({name, args: JSON.parse(JSON.stringify(args))});
  }

  #actions = {
    next: () => {
      if (this.ended) { this.#onend(); return; }
      if (this.blank) { this.blank = null; return; }
      if (this.transition) { this.transition = null; this.#afterEnter(); return; }
      if (this.t !== null) { this.#finishStep(); return; }
      if (this.done < this.stepCount(this.slide)) { this.#run(); return; }
      const next = this.nextIndex(this.slide);
      if (next !== null) this.#enter(next, true);
      else if (this.deck.show?.loop && this.order.length) this.#enter(this.order[0], true);
      else { this.#leaveInk(); this.ended = true; }
    },
    prev: () => {
      if (this.ended) { this.ended = false; return; }
      if (this.blank) { this.blank = null; return; }
      if (this.transition) {
        const from = this.transition.from;
        this.transition = null;
        if (from !== null) this.#enter(from, false, this.stepCount(from));
        return;
      }
      if (this.t !== null) { this.t = null; return; }
      if (this.done > firstStep(this.info(this.slide).timeline)) { this.done -= 1; return; }
      const prev = this.prevIndex(this.slide);
      if (prev !== null) this.#enter(prev, false, this.stepCount(prev));
    },
    goTo: index => { this.ended = false; this.blank = null; this.#enter(index, index !== this.slide); },
    jump: (index, done) => { this.ended = false; this.#enter(index, false, done); },
    setBlank: kind => { this.blank = this.blank === kind ? null : kind; },
    clearInk: () => { this.ink[this.deck.slides[this.slide].id] = []; },
    setInk: strokes => { this.ink[this.deck.slides[this.slide].id] = strokes; },
    setLaser: pos => { this.laser = pos; },
    end: () => { this.#leaveInk(); this.ended = true; },
  };

  /** Command. Tell followers the show ended (presenter closing). */
  end() { this.#user("end"); }

  /** Command. Drop the ink of the slide being left. */
  #leaveInk() {
    const id = this.deck.slides[this.slide]?.id;
    if (id && this.ink[id]) delete this.ink[id];
  }

  /**
   * Command. Show a slide: its transition from the slide on screen (or black), then its automatic step.
   * @param {number} index
   * @param {boolean} withTransition
   * @param {number|null} [done] - steps already complete (going back shows the slide fully built)
   */
  #enter(index, withTransition, done = null) {
    const from = this.ended || this.#slideStart === 0 ? null : this.slide;
    const now = performance.now();
    if (from !== null) this.#onslide(from, index, now - this.#slideStart);
    this.#leaveInk();
    this.ended = false;
    this.slide = index;
    this.done = done ?? 0;
    this.t = null;
    this.#slideStart = now;
    const effect = this.deck.slides[index].transition?.effect ?? "none";
    if (withTransition && effect !== "none") { this.transition = {from, p: 0}; this.#transitionStart = now; }
    else { this.transition = null; this.#afterEnter(); }
  }

  /** Command. Once the slide is in, its automatic first step plays. */
  #afterEnter() {
    if (this.done === 0 && this.info(this.slide).timeline.steps[0]?.auto) this.#run();
  }

  /** Command. Start the next step's clock. */
  #run() { this.t = 0; this.#runStart = performance.now(); }

  /** Command. The running step ends. */
  #finishStep() { this.t = null; this.done += 1; }

  /** Command. One animation frame: advance a transition, a running step, and timed auto-advance. @param {number} now */
  #tick(now) {
    if (this.transition) {
      const seconds = this.deck.slides[this.slide].transition?.duration ?? DEFAULT_TRANSITION_SECONDS;
      const p = (now - this.#transitionStart) / (seconds * MS);
      if (p >= 1) { this.transition = null; this.#afterEnter(); }
      else this.transition = {from: this.transition.from, p};
      return;
    }
    if (this.t !== null) {
      const t = (now - this.#runStart) / MS;
      if (t >= this.info(this.slide).timeline.steps[this.done].duration) this.#finishStep(); else this.t = t;
      return;
    }
    const after = this.deck.slides[this.slide]?.advance?.after;
    if (this.#follower || !this.#timed || this.ended || this.blank || after === null || after === undefined) return;
    if (this.done < this.stepCount(this.slide)) this.next();  // a timed slide plays its click steps by itself
    else if (now - this.#slideStart >= after * MS) this.next();
  }

  /** Query. Seconds the current slide has been on screen. @returns {number} */
  slideSeconds() { return (performance.now() - this.#slideStart) / MS; }
}
