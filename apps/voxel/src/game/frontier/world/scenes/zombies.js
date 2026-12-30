/**
 * The zombie night as a scene: what the sim recorded (a hazard event of kind zombies: who was hurt, how much, how many came, data.victim, data.hurt, data.zombies) acted out
 * as a timeline of positions and poses. A pure function of the plan's inputs and the seconds into the scene, so a jump into it shows it part way and x1 and x1000 agree.
 *
 * What is recorded (and so shown): the victim is hurt once, by one zombie; `data.zombies` zombies come; the victim lives (a victim the sim records as dead is not acted: the person is gone from the town list, and their door with them). What is not recorded and is made up here (not approved by owner):
 * where they come in (the gate nearest a hashed bearing), the pace, the pauses, that the victim was running home when it happened, that guards (residents whose job is guard, not away) run in and
 * spear the zombies, two spear hits to drop one, that the zombies the guards do not stop turn away at the end, that the household comes out afterwards (aftermath.js). No resident but the
 * victim is ever hurt (the sim records no other harm).
 *
 * Glossary: route = the polyline [x, z] a zombie walks, from outside the town to the spot where the victim is struck; stop = the spot a zombie stands at (a strike distance before the victim); queue =
 * the zombies after the first stand one QUEUE_GAP further back on the route; side = the guard stands to one side of a zombie (the way the guard came from) and spears it across the road.
 */
import {walkAlong} from "../pathfind.js";
import {ZOMBIE} from "../../../enemies/night.js";
import {SPEAR_SPACING, HAND_SPACING, HAND_INSET, THRUST_CYCLE, THRUST_IMPACT, TAKE_SECONDS, GRASP_AT, RACK_SPACING, RACK_SIDE, strikeFor} from "./acts.js";
import {planAftermath} from "./aftermath.js";
import {lengthOf, reversed, yawOf, turnYaw, trimEnd, hash} from "./lines.js";

export {lengthOf, reversed, yawOf, turnYaw, trimEnd}; // the helpers the tests and the stage use are re-exported from here

/** Every number is invented, not approved by owner. Seconds and blocks. */
export const NIGHT = {
  lead: 3, stagger: 3, pace: ZOMBIE.speed, guardRun: 3.4, guardReact: 4, queueGap: 3, windup: 1, strike: 0.25, pause: 1, turn: 0.6, hitsToKill: 2, fall: 0.8, lie: 3,
  hold: 5, tail: 6, bell: 7, bells: 5, knock: 0.6, knockTime: 0.35, zombieKnock: 0.25, flash: 0.22, victimAlert: 4, runSpeed: 3.4, victimGo: 0.6, meet: 1, kinWait: 1.5, kinAfterRetreat: 6, groanEvery: 4,
};

/**
 * Pure function. The scene of one zombie night.
 *
 * @param {object} i - inputs
 * @param {number[][]} i.route - [x, z] points from outside the town to the spot where the victim is struck (at least two)
 * @param {{from: number[], run: number[][], hitY: number, home: number[][], door: number[], kin: number}} i.victim - from = [x, z] where the victim is when the bell rings; run = waypoints from there
 *   to the strike spot (the route's last point); hitY = blocks above the ground of the victim's chest (where the hands land); home = waypoints from the strike spot to the inside of their house (the doorway,
 *   then in); door = [x, z] of the doorway; kin = how many of the household come out afterwards
 * @param {Array<{id: number, from: number[], rack: number[]}>} i.guards - the guards that can come, where each stands when the scene begins, and the rack their spear is kept at
 * @param {number} i.pack - how many zombies come (the sim's data.zombies)
 * @param {(a: number[], b: number[]) => number[][]} i.pathTo - waypoints after `a` to reach `b` for a walker
 * @param {(x: number, z: number) => boolean} i.open - whether a walker may stand on the cell
 * @returns {{duration: number, zombies: object[], victim: object, kin: object[], guards: object[], racks: object[], cues: object[], hit: {t: number, at: number[]}, stop: number[][], aim: {lean: number, arm: number}}}
 *   each actor has `at(t)`; a zombie: {x, z, yaw, here, state: "walk"|"wind"|"reach", swing (0..1 arm strike progress or null), fall (0 standing .. 1 down), flash, smoke}; the victim and the kin:
 *   {x, z, yaw, act, actT, moving, hidden, flash}; a guard: {x, z, yaw, act, actT}; cues: [{t, name, at: [x, z], volume}] sorted by t
 * @example planZombieNight({route: [[0, 0], [40, 0]], victim: {from: [30, 5], run: [[40, 0]], hitY: 0.7, home: [[40, 8], [40, 10]], door: [40, 9], kin: 1}, guards: [], pack: 1, pathTo: (a, b) => [b], open: () => true}).zombies.length // 1
 */
export function planZombieNight({route, victim: v, guards, pack, pathTo, open}) {
  const N = NIGHT, stopRoute = i => trimEnd(route, HAND_SPACING + i * N.queueGap), strike = route.at(-1);
  const heading = walkAlong(route[0], route.slice(1), 1e9), d = [heading.dx, heading.dz], perp = [-d[1], d[0]];
  const polys = Array.from({length: pack}, (_, i) => stopRoute(i)), stops = polys.map(p => p.at(-1));
  const runLength = lengthOf([v.from, ...v.run]), victimMeets = N.victimGo + runLength / N.runSpeed;
  const lead = Math.max(N.lead, victimMeets + N.meet - lengthOf(polys[0]) / N.pace); // the first zombie arrives a beat after the victim has stopped
  const startOf = i => lead + i * N.stagger, arriveOf = i => startOf(i) + lengthOf(polys[i]) / N.pace;
  const windStart = arriveOf(0), hitT = windStart + N.windup + N.strike;
  const fights = planFights({guards, stops, perp, d, hitT, arriveOf, pathTo, open});
  const killed = i => fights.kill[i] ?? null;
  const lastEnd = Math.max(hitT, ...Array.from({length: pack}, (_, i) => killed(i) ?? arriveOf(i)));
  const retreatT = guards.length ? Infinity : lastEnd + N.hold;
  const retreatEnd = guards.length ? 0 : retreatT + Math.max(...polys.map(lengthOf)) / N.pace;
  const downAt = guards.length ? Math.max(...fights.kill.filter(x => x != null)) + N.fall : retreatT + N.kinAfterRetreat - N.kinWait;
  const lie = [strike[0] + d[0] * N.knock, strike[1] + d[1] * N.knock], face = yawOf(-d[0], -d[1]);
  const after = planAftermath({lie, face, route: v.home, door: v.door, kin: v.kin, from: downAt + N.kinWait});
  const duration = Math.max(guards.length ? fights.end : retreatEnd, after.end) + N.tail;
  const aim = strikeFor(v.hitY, HAND_SPACING - HAND_INSET);
  const zombies = polys.map((poly, i) => ({at: t => zombieAt({t, i, poly, start: startOf(i), arrive: arriveOf(i), stop: stops[i], d, hitT, windStart, fights, retreatT, victim: strike, perp})}));
  return {duration, zombies, aim, victim: {at: t => victimAt({t, v, strike, lie, face, d, meets: victimMeets, hitT, after})}, kin: after.kin, after: {from: after.from, gathered: after.gathered, liftAt: after.liftAt, helpAt: after.helpAt, end: after.end}, guards: fights.guards, racks: fights.racks, stop: stops, hit: {t: hitT, at: strike},
    cues: cuesOf({pack, polys, startOf, arriveOf, hitT, fights, stops, victim: strike, route, after})};
}

/**
 * Pure function. Who spears whom and when. Each guard that has a zombie walks to the rack where their spear and torch are kept (the post of their workplace), takes them off it, walks to a stand to
 * the side of the zombie (zombies go to guards in the order they arrive: zombie i to guard i mod G), waits until the zombie is there (for zombie 0 until the victim has been struck) and thrusts
 * NIGHT.hitsToKill times, THRUST_CYCLE apart; when their zombies are down they carry the spear and torch back to the rack and put them back. A guard with no zombie to fight stays out of the scene.
 * @returns {{guards: object[], kill: Array<number|null>, impacts: Array<number[]>, fights: object[], racks: object[], end: number}} kill[i] = the time zombie i falls (the last impact), impacts[i] = times
 *   of the spear hits on zombie i, racks = [{guard, at: [x, z], stand: [x, z], yaw, takenAt, backAt}] (the spear and torch are off the rack from takenAt to backAt), end = when the last guard has put them back
 */
function planFights({guards, stops, perp, hitT, arriveOf, pathTo, open}) {
  const N = NIGHT, pack = stops.length, kill = Array(pack).fill(null), impacts = stops.map(() => []), fights = [], tracks = guards.map(() => []), racks = [];
  const standOf = (stop, from) => {
    const sign = Math.sign((from[0] - stop[0]) * perp[0] + (from[1] - stop[1]) * perp[1]) || 1;
    for (const s of [sign, -sign]) { const p = [stop[0] + perp[0] * s * SPEAR_SPACING, stop[1] + perp[1] * s * SPEAR_SPACING]; if (open(Math.floor(p[0]), Math.floor(p[1]))) return p; }
    return [stop[0] + perp[0] * sign * SPEAR_SPACING, stop[1] + perp[1] * sign * SPEAR_SPACING];
  };
  const walkSeg = (s, to, act) => { const path = pathTo(s.pos, to), t1 = s.free + lengthOf([s.pos, ...path]) / N.guardRun; s.track.push({kind: "walk", t0: s.free, t1, from: s.pos, path, act}); s.pos = to; s.free = t1; };
  const stay = (s, seconds, act, face) => { s.track.push({kind: "stay", t0: s.free, t1: s.free + seconds, at: s.pos, face, act}); s.free += seconds; };
  const state = guards.map((g, j) => ({g, j, pos: g.from, free: hash(g.id) * N.guardReact, track: tracks[j], armed: false}));
  const rackOf = s => { // the rack and the spot a guard stands at to take from it: RACK_SPACING from the spear, on the side the rack faces (toward the middle of the town)
    const [rx, rz] = s.g.rack, [ux, uz] = s.g.rackFace, face = [-ux, -uz]; // the right hand is RACK_SIDE to the right of the body: the guard stands that far to the left so the hand meets the shaft
    return {at: s.g.rack, stand: [rx + ux * RACK_SPACING + face[1] * RACK_SIDE, rz + uz * RACK_SPACING - face[0] * RACK_SIDE], face};
  };
  const arm = s => {
    const r = rackOf(s); walkSeg(s, r.stand, null);
    const takeAt = s.free; stay(s, TAKE_SECONDS, "take", r.face);
    racks.push({guard: s.j, id: s.g.id, at: r.at, stand: r.stand, yaw: yawOf(...r.face), takenAt: takeAt + GRASP_AT * TAKE_SECONDS, backAt: Infinity, face: r.face});
    s.armed = true; s.rack = racks.at(-1);
  };
  for (let i = 0; i < pack && guards.length; i++) {
    const s = state[i % guards.length];
    if (!s.armed) arm(s);
    const stand = standOf(stops[i], s.pos), face = [stops[i][0] - stand[0], stops[i][1] - stand[1]];
    walkSeg(s, stand, "march");
    const f = Math.max(s.free, arriveOf(i), i === 0 ? hitT + N.pause : 0);
    stay(s, f - s.free, "guard", face);
    s.track.push({kind: "stay", t0: f, t1: f + N.hitsToKill * THRUST_CYCLE, at: stand, face, act: "thrust"}); s.free = f + N.hitsToKill * THRUST_CYCLE;
    for (let k = 0; k < N.hitsToKill; k++) impacts[i].push(f + (k + THRUST_IMPACT) * THRUST_CYCLE);
    kill[i] = impacts[i].at(-1); fights.push({i, guard: s.j, f, stand});
  }
  let end = 0;
  for (const s of state) { // the spears go back
    if (!s.armed) continue;
    const r = rackOf(s);
    walkSeg(s, r.stand, "march"); const putAt = s.free; stay(s, TAKE_SECONDS, "stow", r.face); s.rack.backAt = putAt + GRASP_AT * TAKE_SECONDS;
    end = Math.max(end, s.free);
  }
  return {guards: guards.map((g, j) => ({id: g.id, busy: tracks[j].length > 0, at: t => guardAt(g, tracks[j], t)})), kill, impacts, fights, racks, end};
}

/** Pure function. A guard at a time, from the segments of their track: standing where they began, walking (with the spear and torch or without), taking, waiting, thrusting, putting back, then standing at the rack. */
function guardAt(g, track, t) {
  if (!track.length || t < track[0].t0) return {x: g.from[0], z: g.from[1], yaw: 0, act: "idle", actT: t, moving: false};
  for (const seg of track) {
    if (t >= seg.t1 && seg !== track.at(-1)) continue;
    if (seg.kind === "walk") {
      if (t >= seg.t1) { const w = walkAlong(seg.from, seg.path, 1e9); return {x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz), act: "idle", actT: t, moving: false}; }
      const w = walkAlong(seg.from, seg.path, (t - seg.t0) * NIGHT.guardRun);
      return {x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz), act: seg.act, actT: t - seg.t0, moving: true};
    }
    const done = t >= seg.t1, act = done ? "idle" : seg.act;
    return {x: seg.at[0], z: seg.at[1], yaw: yawOf(...seg.face), act, actT: act === "guard" ? t : t - seg.t0, moving: false};
  }
}

/** Pure function. A zombie at a time. */
function zombieAt({t, i, poly, start, arrive, stop, d, hitT, windStart, fights, retreatT, victim, perp}) {
  const N = NIGHT, none = {here: false, x: poly[0][0], z: poly[0][1], yaw: 0, state: "walk", swing: null, fall: 0, flash: false, smoke: false};
  const kill = fights.kill[i], fight = fights.fights.find(f => f.i === i), impacts = fights.impacts[i];
  if (t < start) return none;
  const gone = kill != null ? kill + N.fall + N.lie : Infinity;
  if (t >= gone) return {...none, smoke: t - gone < 1};
  const flash = impacts.some(x => t >= x && t < x + N.flash);
  if (t >= retreatT) {
    const w = walkAlong(stop, reversed(poly).slice(1), (t - retreatT) * N.pace), outAt = retreatT + lengthOf(poly) / N.pace;
    return {...none, here: t < outAt, x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz), state: "walk"};
  }
  if (t < arrive) { const w = walkAlong(poly[0], poly.slice(1), (t - start) * N.pace); return {...none, here: true, x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz)}; }
  // standing at the stop: faces the victim, turns to the guard before the fight, winds up its arms for the strike (zombie 0) or for the guard
  let yaw = yawOf(...d), state = "reach", swing = null, fall = 0, x = stop[0], z = stop[1];
  if (i === 0) {
    if (t >= windStart && t < hitT - N.strike) state = "wind";
    else if (t >= hitT - N.strike && t < hitT) swing = (t - (hitT - N.strike)) / N.strike;
  }
  if (fight) {
    const gy = yawOf(fight.stand[0] - stop[0], fight.stand[1] - stop[1]);
    yaw = turnYaw(yaw, gy, (t - (fight.f - N.turn - 0.4)) / N.turn);
    if (t >= fight.f - 0.8 && t < impacts[0]) state = "wind";
    const lastHit = impacts.filter(x0 => t >= x0).at(-1);
    if (lastHit !== undefined && t < lastHit + N.knockTime) { // the spear pushes it away from the guard and it comes back (the last hit it falls instead)
      const k = (t - lastHit) / N.knockTime, push = N.zombieKnock * Math.sin(Math.PI * k) / Math.hypot(stop[0] - fight.stand[0], stop[1] - fight.stand[1]);
      x += (stop[0] - fight.stand[0]) * push; z += (stop[1] - fight.stand[1]) * push;
    }
    if (kill != null && t >= kill) fall = Math.min(1, (t - kill) / N.fall);
  }
  return {...none, here: true, x, z, yaw, state, swing, fall, flash};
}

/**
 * Pure function. The victim at a time: standing where the bell found them, running for home, stopped and turned to the dead as the first zombie nears, struck at the hit and down; from the moment the
 * household comes out, aftermath.js has them (lying, rising, walking home on their arm, or lying dead).
 */
function victimAt({t, v, strike, lie, face, d, meets, hitT, after}) {
  const N = NIGHT, flash = t >= hitT && t < hitT + N.flash;
  if (t >= hitT && t >= after.from) return {...after.victim.at(t), flash: false};
  if (t < N.victimGo) return {x: v.from[0], z: v.from[1], yaw: v.run.length ? yawOf(v.run[0][0] - v.from[0], v.run[0][1] - v.from[1]) : face, act: "idle", actT: t, moving: false, hidden: false, flash};
  if (t < meets) { const w = walkAlong(v.from, v.run, (t - N.victimGo) * N.runSpeed); return {x: w.x, z: w.z, yaw: yawOf(w.dx, w.dz), act: "flee", actT: t - N.victimGo, moving: true, hidden: false, flash}; }
  if (t < hitT) return {x: strike[0], z: strike[1], yaw: face, act: "alarmed", actT: t - meets, moving: false, hidden: false, flash};
  const back = Math.min(1, (t - hitT) / N.knockTime), x = strike[0] + d[0] * N.knock * back, z = strike[1] + d[1] * N.knock * back;
  return {x, z, yaw: face, act: "struck", actT: t - hitT, moving: false, hidden: false, flash};
}

/** Pure function. The sounds of the scene, each at the moment of the thing it is the sound of (the impact frame, not the swing). */
function cuesOf({pack, polys, startOf, arriveOf, hitT, fights, stops, victim, route, after}) {
  const N = NIGHT, cues = [];
  for (let k = 0; k < N.bells; k++) cues.push({t: k * N.bell, name: "town_bell", at: null, volume: 0.8});
  for (let i = 0; i < pack; i++) for (let t = startOf(i) + 0.5; t < arriveOf(i); t += N.groanEvery) { // the dead groan as they come
    const w = walkAlong(polys[i][0], polys[i].slice(1), (t - startOf(i)) * N.pace);
    cues.push({t, name: "cr_undead_call", at: [w.x, w.z], volume: 0.6, who: "zombie" + i});
  }
  cues.push({t: hitT, name: "cr_undead_attack", at: victim, volume: 0.9}, {t: hitT, name: "impact_flesh", at: victim, volume: 0.9}, {t: hitT + 0.05, name: "bst_person_hurt", at: victim, volume: 0.9});
  fights.impacts.forEach((list, i) => list.forEach((t, k) => {
    cues.push({t, name: "impact_flesh", at: stops[i], volume: 0.9, who: "zombie" + i}, {t, name: "cr_undead_hurt", at: stops[i], volume: 0.7, who: "zombie" + i});
    if (k === list.length - 1) cues.push({t: t + 0.1, name: "cr_undead_die", at: stops[i], volume: 0.8, who: "zombie" + i});
  }));
  for (const r of fights.racks) cues.push({t: r.takenAt, name: "hit_wood", at: r.at, volume: 0.5, who: "rack" + r.id}, {t: r.backAt, name: "hit_wood", at: r.at, volume: 0.5, who: "rack" + r.id});
  cues.push(...after.cues);
  return cues.sort((a, b) => a.t - b.t);
}
