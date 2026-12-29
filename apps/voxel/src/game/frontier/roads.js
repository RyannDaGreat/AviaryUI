/**
 * Road damage for the Frontier sim iterations that have roads built in segments (v3 and later). The sims have no road decay, no repair job and
 * no blocked state: a road edge is `built[i] = 0|1` per segment, and the sim's own road building (the busiest unfinished road, one stretch at a
 * time) lays any segment that is 0. So the smallest honest damage is to set segments back to 0: trips on the road get slower (tripDays) and the
 * towns build the stretch again. Nothing else changes.
 */

/**
 * Command (mutates the world). Sets segments of a road back to unbuilt (the play-god "destroy this stretch", or the demo telling the sim that real
 * blocks of the road were dug up). Segments already unbuilt stay so.
 *
 * @param {object} w - sim world (edges, towns, day, events)
 * @param {{edge: number, segments: number[]}} cmd - edge id and segment indices (0 = the `a` end of the road)
 * @returns {{edge: number, reset: number[], progress: number}} reset = the segments that were built and are now not; progress = share built after
 * @throws {Error} on an unknown edge or a segment index outside the road
 * @example damageRoad(world, {edge: 3, segments: [10, 11]}) // {edge: 3, reset: [10, 11], progress: 0.96}
 */
export function damageRoad(w, cmd) {
  const e = w.edges[cmd.edge];
  if (!e || e.id !== cmd.edge) throw new Error(`frontier damage_road: no road ${cmd.edge}`);
  const reset = [];
  for (const i of cmd.segments) {
    if (!Number.isInteger(i) || i < 0 || i >= e.built.length) throw new Error(`frontier damage_road: road ${e.id} has no segment ${i} (0 to ${e.built.length - 1})`);
    if (e.built[i]) { e.built[i] = 0; reset.push(i); }
  }
  const progress = e.built.reduce((a, b) => a + b, 0) / e.built.length;
  if (reset.length) w.events.push({day: w.day, kind: "road_damaged", town: e.a, actors: [], cause: -1, data: {edge: e.id, segments: reset},
    text: `${reset.length} stretch${reset.length > 1 ? "es" : ""} of the road between ${w.towns[e.a].name} and ${w.towns[e.b].name} ${reset.length > 1 ? "were" : "was"} torn up`});
  return {edge: e.id, reset, progress};
}

/**
 * Pure function. The road stretches the towns are laying right now: one entry per road project, for the snapshot field `roadworks`. A stretch is
 * worked in the order the town chose (from its own end of the road); `done` is builder-days of labor done of `labor`, `ready` whether the stone has
 * arrived (no work before that), `crew` the residents who have worked on it.
 *
 * @param {object} w - sim world (towns with projects)
 * @returns {Array<{edge: number, segment: number, town: number, done: number, labor: number, ready: boolean, crew: number[]}>}
 * @example roadworksOf({towns: [{id: 2, projects: [{kind: "road", edge: 4, seg: 11, done: 1, labor: 2, ready: true, crew: {17: 1}}]}]}) // [{edge: 4, segment: 11, town: 2, done: 1, labor: 2, ready: true, crew: [17]}]
 */
export function roadworksOf(w) {
  const out = [];
  for (const t of w.towns) for (const p of t.projects) if (p.kind === "road") out.push({edge: p.edge, segment: p.seg, town: t.id, done: +p.done.toFixed(2), labor: p.labor, ready: p.ready, crew: Object.keys(p.crew).map(Number)});
  return out;
}
