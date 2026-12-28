/**
 * The look-ahead scheduler. `pump(untilTime)` hands every note, automation sample and metronome click that falls before
 * `untilTime` (audio time) to the rig, once. The realtime engine calls it from a timer with `now + LOOKAHEAD_SECONDS`;
 * the offline renderer calls it chunk by chunk. Nothing is scheduled further ahead than the pump asks for, so a project
 * edit (`setProject`), a pattern switch or a tempo change takes effect for everything after the frontier, with no note
 * replayed or left hanging.
 *
 * Time mapping: a TempoMap holds segments {time, tick, secondsPerTick}; a tempo change or a loop wrap adds a segment,
 * so `position()` stays continuous. Ticks are PPQ 96 (model/time.js).
 */
import {compileEvents, compileAutomation, automationValueAt} from "../model/project.js";
import {secondsPerTick, beatTicks, barTicks} from "../model/time.js";

/** How far ahead of the audio clock the realtime pump schedules. */
export const LOOKAHEAD_SECONDS = 0.12;
/** Interval of the realtime pump timer. */
export const PUMP_INTERVAL_MS = 25;
/** Automation is sampled about this often (control rate): short enough to sound smooth, cheap enough for many lanes. */
const AUTOMATION_SECONDS = 0.01;
/** Realtime playback starts this far in the future so the first notes are not late. */
export const START_DELAY_SECONDS = 0.05;
/** Past tempo segments older than this are dropped (position() never asks about them). */
const SEGMENT_KEEP_SECONDS = 5;

export class TempoMap {
  /**
   * Command. A map with one segment: `tick` plays at `time`, at `bpm`.
   *
   * @param {number} time - audio seconds
   * @param {number} tick
   * @param {number} bpm
   */
  constructor(time, tick, bpm) {
    this.segments = [{time, tick, spt: secondsPerTick(bpm)}];
  }

  /** Query. The newest segment. */
  get last() {
    return this.segments.at(-1);
  }

  /**
   * Query. Audio time of a tick at or after the newest segment's start.
   *
   * @param {number} tick
   * @returns {number}
   * @example new TempoMap(10, 0, 120).timeAt(96)  // 10.5
   */
  timeAt(tick) {
    const {time, tick: start, spt} = this.last;
    return time + (tick - start) * spt;
  }

  /**
   * Query. The tick playing at an audio time (the first segment's tick before it starts).
   *
   * @param {number} time
   * @returns {number}
   * @example new TempoMap(10, 0, 120).tickAt(10.5)  // 96
   * @example new TempoMap(10, 0, 120).tickAt(9)     // 0
   */
  tickAt(time) {
    let index = this.segments.length - 1;
    while (index > 0 && this.segments[index].time > time) index--;
    const {time: start, tick, spt} = this.segments[index];
    return tick + Math.max(0, time - start) / spt;
  }

  /**
   * Command. Start a new segment (tempo change or loop wrap): `tick` plays at `time` from now on, at `bpm`.
   *
   * @param {number} time
   * @param {number} tick
   * @param {number} bpm
   */
  set(time, tick, bpm) {
    this.segments.push({time, tick, spt: secondsPerTick(bpm)});
  }

  /**
   * Command. Forget segments that ended before `time` (keeps the one in force at `time`).
   *
   * @param {number} time
   */
  prune(time) {
    let keepFrom = 0;
    while (keepFrom + 1 < this.segments.length && this.segments[keepFrom + 1].time <= time) keepFrom++;
    if (keepFrom) this.segments.splice(0, keepFrom);
  }
}

/**
 * Pure function. Index of the first event with tick >= `tick` in a list sorted by tick.
 *
 * @param {{tick: number}[]} events
 * @param {number} tick
 * @returns {number}
 * @example lowerBound([{tick: 0}, {tick: 24}, {tick: 48}], 24)  // 1
 * @example lowerBound([{tick: 0}], 5)                            // 1
 */
export function lowerBound(events, tick) {
  let low = 0, high = events.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (events[middle].tick < tick) low = middle + 1; else high = middle;
  }
  return low;
}

/**
 * Pure function. Ticks at which an automation clip is sampled inside the window [lo, hi): every `step` ticks from the
 * clip start, plus the clip's last tick.
 *
 * @param {number} start - clip start
 * @param {number} end - clip end
 * @param {number} lo - window start
 * @param {number} hi - window end (excluded)
 * @param {number} step - ticks between samples (≥ 1)
 * @returns {number[]}
 * @example automationTicks(0, 100, 0, 30, 10)    // [0, 10, 20]
 * @example automationTicks(0, 100, 95, 200, 10)  // [100]
 * @example automationTicks(100, 130, 90, 125, 10)  // [100, 110, 120]
 */
export function automationTicks(start, end, lo, hi, step) {
  const ticks = [];
  const first = start + Math.max(0, Math.ceil((lo - start) / step)) * step;
  for (let tick = first; tick < Math.min(hi, end); tick += step) ticks.push(tick);
  if (end >= lo && end < hi && end > start) ticks.push(end);
  return ticks;
}

export class Scheduler {
  /**
   * Command. A scheduler that feeds a rig.
   *
   * @param {BaseAudioContext} context
   * @param {import("./rig.js").Rig} rig
   */
  constructor(context, rig) {
    this.context = context;
    this.rig = rig;
    this.stopped = true;
    this.finished = true;
  }

  /**
   * Command. Start playing: nothing is scheduled until the first pump.
   *
   * @param {{project: object, mode: "song"|"pattern", patternId: string|null, fromTick: number, startTime: number, metronome: boolean}} options
   */
  begin({project, mode, patternId, fromTick, startTime, metronome}) {
    this.project = project;
    this.mode = mode;
    this.patternId = patternId;
    this.metronome = metronome;
    this.tempo = new TempoMap(startTime, fromTick, project.bpm);
    this.frontier = fromTick;
    this.runs = new Set();
    this.stopped = false;
    this.finished = false;
    this.heldTick = fromTick;
    this.compile();
    if (!this.looping && this.endTick > 0 && fromTick >= this.endTick) {  // play from the end of the song starts over
      this.frontier = 0;
      this.tempo = new TempoMap(startTime, 0, project.bpm);
      this.heldTick = 0;
      this.idx = 0;
    }
    this.fold();
  }

  /** Command. Compile the events, automation and loop bounds of the current project, mode and pattern. */
  compile() {
    const {project, mode} = this;
    const {events, length} = compileEvents(project, mode, this.patternId);
    this.events = events;
    this.autos = mode === "song" ? compileAutomation(project).map(auto => ({...auto,
      key: `${auto.target.scope}/${auto.target.id}/${auto.target.effect ?? ""}/${auto.target.param}@${auto.start}`})) : [];
    const songLoop = mode === "song" && project.loop.enabled && project.loop.end > project.loop.start;
    this.looping = mode === "pattern" || songLoop;
    this.loopStart = songLoop ? project.loop.start : 0;
    this.endTick = songLoop ? project.loop.end : length;
    this.idx = lowerBound(events, this.frontier);
  }

  /** Command. When the loop got shorter than the position, continue at the same place within the new loop. */
  fold() {
    if (!this.looping || this.frontier <= this.endTick) return;
    const span = this.endTick - this.loopStart;
    const tick = this.loopStart + ((this.frontier - this.loopStart) % span + span) % span;
    this.tempo.set(this.tempo.timeAt(this.frontier), tick, this.project.bpm);
    this.frontier = tick;
    this.idx = lowerBound(this.events, tick);
  }

  /**
   * Command. The project changed while playing: recompile; later events follow it. A tempo change re-anchors at the frontier.
   *
   * @param {object} project
   */
  setProject(project) {
    if (this.stopped) return;
    if (project.bpm !== this.project.bpm) this.tempo.set(this.tempo.timeAt(this.frontier), this.frontier, project.bpm);
    this.project = project;
    this.compile();
    this.fold();
  }

  /**
   * Command. Switch the pattern played in pattern mode (keeps the place within the loop).
   *
   * @param {string} patternId
   */
  setPattern(patternId) {
    if (this.stopped || this.mode !== "pattern" || patternId === this.patternId) return;
    this.patternId = patternId;
    this.compile();
    this.fold();
  }

  /**
   * Command. Metronome on or off.
   *
   * @param {boolean} on
   */
  setMetronome(on) {
    this.metronome = on;
  }

  /**
   * Command. Schedule everything before `until` (audio time) that has not been scheduled yet. Wraps the loop when the
   * frontier reaches its end; finishes at the song's end when there is no loop.
   *
   * @param {number} until
   */
  pump(until) {
    if (this.stopped || this.finished) return;
    this.tempo.prune(this.context.currentTime - SEGMENT_KEEP_SECONDS);
    for (;;) {
      const hi = Math.min(this.tempo.tickAt(until), this.endTick);
      if (hi > this.frontier) { this.scheduleRange(this.frontier, hi); this.frontier = hi; }
      if (this.frontier < this.endTick) return;
      if (!this.looping) { this.finished = true; this.endTime = this.tempo.timeAt(this.endTick); return; }
      this.tempo.set(this.tempo.timeAt(this.endTick), this.loopStart, this.project.bpm);
      this.frontier = this.loopStart;
      this.idx = lowerBound(this.events, this.loopStart);
      this.runs.clear();
    }
  }

  /**
   * Command. Hand the rig the notes, automation samples and clicks whose tick is in [lo, hi).
   *
   * @param {number} lo
   * @param {number} hi
   */
  scheduleRange(lo, hi) {
    const {rig, tempo, events, project} = this;
    const spt = tempo.last.spt;
    while (this.idx < events.length && events[this.idx].tick < hi) {
      const event = events[this.idx++];
      if (event.tick < lo || !rig.channels.has(event.channelId)) continue;  // a note of a deleted channel is skipped
      rig.playNote(event.channelId, event.pitch, event.vel, tempo.timeAt(event.tick), event.dur * spt, event);
    }
    const step = Math.max(1, Math.round(AUTOMATION_SECONDS / spt));
    for (const auto of this.autos) {
      for (const tick of automationTicks(auto.start, auto.end, lo, hi, step)) {
        const value = automationValueAt(auto.points, tick - auto.start);
        if (value === null) continue;
        const first = !this.runs.has(auto.key);
        rig.automate(auto.target, value, tempo.timeAt(tick), first);
        this.runs.add(auto.key);
      }
    }
    if (this.metronome) {
      const beat = beatTicks(project.timeSig), bar = barTicks(project.timeSig);
      const delay = rig.latency();  // the music reaches the output this much after it is scheduled: the click waits the same
      for (let tick = Math.ceil(lo / beat) * beat; tick < hi; tick += beat) rig.clickAt(tempo.timeAt(tick) + delay, tick % bar === 0);
    }
  }

  /**
   * Query. The tick being heard now (audio clock minus output latency), clamped to the song or loop.
   *
   * @param {number} latency - seconds between a sample being rendered and heard
   * @returns {number}
   */
  position(latency) {
    if (this.stopped) return this.heldTick;
    return Math.min(this.tempo.tickAt(this.context.currentTime - latency), this.endTick);
  }

  /**
   * Command. Stop: silence the voices, give automated params back to the project, and hold the position.
   *
   * @param {number} latency
   * @param {object} project - the latest project (what automated params go back to)
   */
  stop(latency, project) {
    if (this.stopped) return;
    this.heldTick = this.position(latency);
    this.stopped = true;
    this.rig.allOff(this.context.currentTime);
    this.rig.releaseLocks(project);
  }
}
