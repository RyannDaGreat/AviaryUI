/**
 * The life of one performance as a pure state machine:
 *
 *   idle -> arrive (walk to the stage) -> gather (wait while an audience forms and the song loads) -> sing (the song plays) -> finish (a bow, then the applause) -> leave (walk away)
 *        -> rest (the cooldown) -> idle
 *
 * The one rule that shapes it: ONCE THE SONG HAS STARTED IT IS NEVER CUT. Nothing in `sing` ends the song but the song itself (the audio says `songEnded`) or the world ending
 * (`worldEnding`). The player walking away, the performer's chunk unloading, the performer being lost: the performance goes on at the stage, positioned there, and finishes. Every
 * give-up (a stage that cannot be reached, a song that will not load) happens BEFORE the song starts. The runtime (performers/runtime.js) reads `step`'s commands and does the work.
 *
 * `step` never mutates: it returns the new state and the commands. Time is `dt` seconds per call, so a test can run a whole performance on a fake clock.
 */
import {CROWD_RADIUS} from "./crowd.js";

export const PHASE = {IDLE: "idle", ARRIVE: "arrive", GATHER: "gather", SING: "sing", FINISH: "finish", LEAVE: "leave", REST: "rest"};

/** A walking performer goes at this share of a gnome's speed (the same pace as the Rec Hall staff, leisure/staff.js), and a walk is called stuck after STUCK_FACTOR times its own time plus STUCK_SLACK seconds. */
export const PACE = 0.85, STUCK_FACTOR = 2, STUCK_SLACK = 8;
/** Seconds the audience must stay the same size before the song starts: longer than the gap between two gnomes who set out together (a ring of spots is about 1.2 blocks apart, a walk of 1.9 blocks a second). */
export const GATHER_STABLE = 3;
/** Seconds a performer waits for a song that is not loaded yet, after the audience has settled, before it gives up (still before the song). A 1 to 3 MB file on a slow connection needs about this long. */
export const LOAD_PATIENCE = 30;
/** Seconds of the bow after the song, then of the applause (the audience cheers, the performer stands) before the performer leaves. */
export const BOW_SECONDS = 2.5, APPLAUSE_SECONDS = 4;
/** Blocks from the stage a leaving performer walks before the performance lets it go (past the first rings of the audience). */
export const LEAVE_DISTANCE = 8;
/** Seconds of the cooldown before the same performer may sing again: a quarter of a day (720 s), so the sites' slots are sung by different gnomes. */
export const REST_SECONDS = 180;

/**
 * Pure function. Seconds a walk of `distance` blocks may take before it is called stuck.
 *
 * @param {number} distance - blocks @param {number} speed - the gnome's speed in blocks per second
 * @returns {number}
 * @example walkSeconds(20, 2.2).toFixed(1) // "29.4" (20 blocks at 1.87 blocks a second, twice, plus 8)
 * @example walkSeconds(0, 2.2) // 8
 */
export const walkSeconds = (distance, speed) => distance / (speed * PACE) * STUCK_FACTOR + STUCK_SLACK;

/**
 * Pure function. Seconds the gather phase lasts at most: the time the farthest listener of the crowd radius needs to walk in, plus the settle time.
 *
 * @param {number} speed - a gnome's speed in blocks per second
 * @returns {number}
 * @example gatherSeconds(2.2).toFixed(1) // "13.7"
 */
export const gatherSeconds = speed => CROWD_RADIUS / (speed * PACE) + GATHER_STABLE;

/** Pure function. A state that has not started: nothing sings. @example newState().phase // "idle" */
export const newState = () => ({phase: PHASE.IDLE, t: 0, stage: null, song: null, speed: 0, arriveBy: 0, gatherBy: 0, leaveBy: 0, stable: 0, audience: -1, silent: false, result: null});

/**
 * Pure function. One step of a performance.
 *
 * @param {object} state - from newState or a previous step
 * @param {object} input - what the world says now:
 *   plan        {stage: {x, y, z, face}, song: <SONGS row>, distance, speed}, only to start from idle (distance: blocks the performer has to walk; speed: its speed)
 *   present     whether the performer's body is in the world (its chunk is loaded and it is alive); a performance goes on without it
 *   atStage     the performer stands at the stage
 *   audience    how many gnomes stand listening in their places
 *   arriving    how many listeners are still walking to their places (0 when none)
 *   songReady   the song is buffered (or there is no file: the music is muted)
 *   silent      no file is played: the music is muted at the moment the song starts, so the performance runs silently for the song's length
 *   songEnded   the audio reports that the song played to its end
 *   away        the leaving performer is LEAVE_DISTANCE from the stage
 *   worldEnding the world is being left: the only thing that stops a song
 * @param {number} dt - seconds since the last step
 * @returns {{state: object, commands: Array<{cmd: string}>}} commands: open (start loading the song), startSong, songDone, giveUp (before the song: free the unstarted audio and the performer),
 *   release (the performer is free), stopSong (only with worldEnding)
 *
 * @example const a = step(newState(), {plan: {stage: {x: 0, y: 0, z: 0, face: 0}, song: {id: "x", seconds: 60}, distance: 10, speed: 2.2}}, 0); [a.state.phase, a.commands[0].cmd] // ["arrive", "open"]
 * @example step({...newState(), phase: "sing", t: 5, song: {seconds: 60}}, {present: true, songEnded: true}, 0.1).state.phase // "finish"
 * @example step({...newState(), phase: "sing", t: 5, song: {seconds: 60}}, {present: false}, 0.1).state.phase // "sing" (a lost performer does not stop the song)
 */
export function step(state, input, dt) {
  const s = {...state, t: state.t + dt}, commands = [], go = (phase, extra = {}) => { Object.assign(s, {phase, t: 0, ...extra}); };
  if (s.phase !== PHASE.IDLE && input.worldEnding) {
    if (s.phase === PHASE.SING) commands.push({cmd: "stopSong"});
    else if (s.phase === PHASE.ARRIVE || s.phase === PHASE.GATHER) commands.push({cmd: "giveUp"});
    else if (s.phase === PHASE.FINISH || s.phase === PHASE.LEAVE) commands.push({cmd: "release"});
    go(PHASE.IDLE, {result: s.phase === PHASE.SING ? "stopped" : s.result ?? "ended"});
    return {state: s, commands};
  }
  switch (s.phase) {
    case PHASE.IDLE: {
      if (!input.plan) return {state, commands};
      const {stage, song, distance, speed} = input.plan;
      go(PHASE.ARRIVE, {stage, song, speed, arriveBy: walkSeconds(distance, speed), gatherBy: gatherSeconds(speed), stable: 0, audience: -1, silent: false, result: null});
      commands.push({cmd: "open"});
      break;
    }
    case PHASE.ARRIVE:
      if (input.atStage) go(PHASE.GATHER);
      else if (!input.present || s.t >= s.arriveBy) { commands.push({cmd: "giveUp"}); go(PHASE.REST, {result: "gaveUp"}); } // before the song: the stage cannot be reached
      break;
    case PHASE.GATHER: {
      if (input.audience !== s.audience) { s.audience = input.audience; s.stable = 0; } else s.stable += dt;
      const settled = (s.stable >= GATHER_STABLE && !input.arriving) || s.t >= s.gatherBy; // the crowd is all in its places and has stopped growing, or the farthest listener has had time to walk in
      if (settled && input.songReady) { commands.push({cmd: "startSong"}); go(PHASE.SING, {silent: !!input.silent}); }
      else if (settled && s.t >= s.gatherBy + LOAD_PATIENCE) { commands.push({cmd: "giveUp"}); go(PHASE.REST, {result: "gaveUp"}); } // before the song: it never loaded
      break;
    }
    case PHASE.SING: // nothing here may end the song but the song
      if (input.songEnded || (s.silent && s.t >= s.song.seconds)) { commands.push({cmd: "songDone"}); go(PHASE.FINISH); }
      break;
    case PHASE.FINISH:
      if (s.t >= BOW_SECONDS + APPLAUSE_SECONDS) {
        if (!input.present) { commands.push({cmd: "release"}); go(PHASE.REST, {result: "sang"}); }
        else go(PHASE.LEAVE, {leaveBy: walkSeconds(LEAVE_DISTANCE, s.speed)});
      }
      break;
    case PHASE.LEAVE:
      if (input.away || !input.present || s.t >= s.leaveBy) { commands.push({cmd: "release"}); go(PHASE.REST, {result: "sang"}); }
      break;
    case PHASE.REST:
      if (s.t >= REST_SECONDS) go(PHASE.IDLE, {result: s.result});
      break;
    default: throw new Error(`performers: unknown phase "${s.phase}"`);
  }
  return {state: s, commands};
}
