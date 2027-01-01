/**
 * Bandit camps of the Frontier: where the sim's camps (snapshot.camps, one per road edge) stand in the world, how a camp looks standing
 * and cleared, and the bandits that defend it. The sim decides that a camp exists and how strong it is; the world only draws it. When the
 * player kills the camp's bandits, the runtime tells the sim (player.js clearedCamp), which pays the guard bounties and loots the camp.
 * Every number here is invented, not approved by owner.
 *
 * Glossary: site = where a camp stands in block space; strength = the sim's camp strength (about 4 to 10 at the demo's start); active = a
 * camp that stands, abandoned = the ashes of one that was cleared.
 */
import {MAP_SCALE} from "./layout.js";
import {townOf} from "./townof.js";
import {idOf} from "./paint.js";

/** Blocks from the road's middle to the camp's centre (the camp sits beside the road, not on it). */
const OFF_ROAD = 6;
/** Half-size (blocks) of the square a camp is drawn in. */
const HALF = 4;
/** Share of the road's length (from its first town) tried for a camp, nearest the middle first, until a dry spot is found. */
const ALONG = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7];
/** Bandits per unit of camp strength: strength / BANDIT_STRENGTH rounded up, and at least MIN_BANDITS. */
const BANDIT_STRENGTH = 2, MIN_BANDITS = 2;
/** Every other bandit of a camp is a slinger (they throw from range), the rest swing clubs (bestiary/outlaws.js kinds "bandit" and "bandit_slinger"). */
const KINDS = ["bandit", "bandit_slinger"];
/** Bandits are made while the player is within SPAWN_RADIUS blocks of the camp (they are creatures: only near ones exist). */
export const SPAWN_RADIUS = 70;

/**
 * Pure function. Where an edge's camp stands: beside the road at the first dry spot from the middle outward.
 *
 * @param {object} snap - snapshot @param {number} edgeId @param {(x: number, z: number) => boolean} wet - whether a block cell is under water
 * @returns {{edge: number, x: number, z: number}|null} null when no dry spot lies along the road
 * @example campSite({towns: [{x: 0, z: 0}, {x: 1000, z: 0}], edges: [{id: 3, a: 0, b: 1}]}, 3, () => false) // {edge: 3, x: 200, z: 6}
 */
export function campSite(snap, edgeId, wet) {
  const e = snap.edges.find(x => x.id === edgeId), A = townOf(snap, e.a), B = townOf(snap, e.b);
  const ax = A.x * MAP_SCALE, az = A.z * MAP_SCALE, bx = B.x * MAP_SCALE, bz = B.z * MAP_SCALE, len = Math.hypot(bx - ax, bz - az) || 1;
  for (const t of ALONG) {
    const x = Math.round(ax + (bx - ax) * t - (bz - az) / len * OFF_ROAD), z = Math.round(az + (bz - az) * t + (bx - ax) / len * OFF_ROAD);
    if (![[0, 0], [-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]].some(([dx, dz]) => wet(x + dx, z + dz))) return {edge: edgeId, x, z};
  }
  return null;
}

/**
 * Pure function. How many bandits defend a camp of a strength.
 * @example banditCount(10.5) // 6
 * @example banditCount(0.2) // 2
 */
export const banditCount = strength => Math.max(MIN_BANDITS, Math.ceil(strength / BANDIT_STRENGTH));

/** Pure function. The creature kind of the i-th bandit of a camp. @example banditKind(0) // "bandit" @example banditKind(1) // "bandit_slinger" */
export const banditKind = i => KINDS[i % KINDS.length];

/**
 * Command. Draws a camp: a clear square, a fire, two lean-tos, crates and a banner when standing; a cold ash patch and the stakes when
 * cleared. Each cell stands on the ground height there.
 *
 * @param {Function} put - (x, y, z, id) @param {object} ground - makeGround result @param {{x: number, z: number}} site @param {boolean} active
 */
export function paintCamp(put, ground, site, active) {
  const h = (dx, dz) => ground.heightAt(site.x + dx, site.z + dz), at = (dx, dz, up, key) => put(site.x + dx, h(dx, dz) + up, site.z + dz, key ? idOf(key) : 0);
  for (let dz = -HALF; dz <= HALF; dz++) for (let dx = -HALF; dx <= HALF; dx++) for (let up = 1; up <= 4; up++) at(dx, dz, up, null); // clear what stands there (trees, an old camp)
  for (const [dx, dz] of [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]]) at(dx, dz, 1, "fence");
  if (!active) { at(0, 0, 0, "gravel"); at(1, 0, 0, "gravel"); at(0, 1, 0, "gravel"); return; }
  at(0, 0, 1, "campfire");
  for (const [cx, cz] of [[-3, -2], [3, -2]]) { // a lean-to: a ring of thatch with an open middle, a cap on top
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dz) at(cx + dx, cz + dz, 1, "thatch");
    at(cx, cz, 2, "thatch");
  }
  at(2, 2, 1, "crate"); at(3, 2, 1, "crate"); at(-2, 3, 1, "barrel"); at(2, 2, 2, "barrel");
  at(0, -4, 1, "banner_post_s");
}

/**
 * Pure function. The repaint items for the camps of a snapshot (live.js setCamps), plus the ones of camps that stood and are gone.
 *
 * @param {object} snap @param {object} ground @param {Map<number, object>} seen - sites of camps seen so far (edge -> site); updated: a camp that vanished stays in it, drawn as ashes
 * @returns {Array<{id: string, sig: string, isBase: false, rect: number[], paint: Function}>}
 */
export function campItems(snap, ground, seen) {
  const standing = new Set((snap.camps ?? []).map(c => c.edge));
  for (const c of snap.camps ?? []) if (!seen.has(c.edge)) { const site = campSite(snap, c.edge, (x, z) => ground.waterAt(x, z)); if (site) seen.set(c.edge, site); }
  return [...seen.values()].map(site => {
    const active = standing.has(site.edge);
    return {id: `camp:${site.edge}`, sig: active ? "active" : "ashes", isBase: false, rect: [site.x - HALF, site.z - HALF, site.x + HALF, site.z + HALF], paint: put => paintCamp(put, ground, site, active)};
  });
}

/** Events of a bandit's own story walked back from the one that made them join: the cause chain shown in one line. */
const CHAIN_LENGTH = 4;

/**
 * Pure function. One line of a camp member's history from the sim: who they were and the chain of events that led them to the camp, oldest first (the sim's own events, walked back from the
 * one where they joined through each event's cause).
 *
 * @param {{name: string, job: string, joined: number, story?: Array<{event: number, text: string, cause: number}>}} member - snapshot camps[i].members[j] (story attached by the worker)
 * @param {string} townName - the town they came from
 * @returns {string}
 * @example banditLine({name: "Ivo Carter", job: "idle", joined: 3, story: [{event: 1, text: "Ivo Carter lost his savings", cause: -1}, {event: 3, text: "Ivo Carter took to the road", cause: 1}]}, "Coldfield")
 *   // "Ivo Carter, once an idler of Coldfield: Ivo Carter lost his savings, then Ivo Carter took to the road."
 */
export function banditLine(member, townName) {
  const story = member.story ?? [], byIndex = new Map(story.map(e => [e.event, e])), chain = [];
  for (let e = byIndex.get(member.joined); e && chain.length < CHAIN_LENGTH; e = byIndex.get(e.cause)) chain.unshift(e.text);
  const was = member.job === "idle" ? "an idler" : /^[aeiou]/.test(member.job) ? `an ${member.job}` : `a ${member.job}`;
  return `${member.name}, once ${was} of ${townName}: ${chain.length ? chain.join(", then ") : "the sim does not say why"}.`;
}

/**
 * Pure function. The story of the camp on an edge, from the sim's own events (no invented names: the sim does not name its bandits): when and where it formed,
 * how many caravans it has robbed since (events caused by its formation) and the latest robbery.
 *
 * @param {number} edge @param {Array<{index: number, day: number, kind: string, cause: number, text: string, data?: object}>} events - the sim's events
 * @param {number} daysPerYear @param {number} strength - the camp's strength now
 * @returns {string|null} null when the camp's formation is not in the events
 * @example campStory(3, [{index: 0, day: 600, kind: "camp_formed", cause: -1, text: "Bandits made camp on the road between A and B", data: {edge: 3}}, {index: 1, day: 700, kind: "raid", cause: 0, text: "Bandits robbed Tam of A on the road to B"}], 12, 6)
 *   // "Bandits made camp on the road between A and B in year 50. Since then they have robbed 1 trader (latest in year 58: Bandits robbed Tam of A on the road to B). The camp is at strength 6."
 */
export function campStory(edge, events, daysPerYear, strength) {
  const here = events.filter(e => (e.kind === "camp_formed" || e.kind === "camp_moved") && e.data?.edge === edge).at(-1);
  const root = here && (here.kind === "camp_formed" ? here : events.find(e => e.index === here.cause));
  if (!root) return null;
  const raids = events.filter(e => e.kind === "raid" && e.cause === root.index), year = e => Math.floor(e.day / daysPerYear), last = raids.at(-1);
  const moved = here.kind === "camp_moved" ? ` They moved to this road in year ${year(here)}: ${here.text}.` : "";
  return `${root.text} in year ${year(root)}.${moved} Since then they have robbed ${raids.length} trader${raids.length === 1 ? "" : "s"}${last ? ` (latest in year ${year(last)}: ${last.text})` : ""}. The camp is at strength ${strength}.`;
}

export class Bandits {
  /**
   * @param {object} rt - the FrontierRuntime (game, ground, state, player)
   */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.seen = new Map(); // edge -> site of every camp seen so far (campItems)
    this.camps = new Map(); // edge -> {site, total, killed, mobs: []} for camps whose bandits are made or killed
  }

  /** Command. A new snapshot: the camps' repaint items go to the live world; camps that are gone lose their bandits. */
  setSnapshot(snap, live) {
    live.setCamps(campItems(snap, this.rt.ground, this.seen));
    const standing = new Set((snap.camps ?? []).map(c => c.edge));
    for (const [edge, c] of this.camps) if (!standing.has(edge)) { for (const m of c.mobs) this.g.mobs.remove(m); this.camps.delete(edge); }
  }

  /** Command. One game step: makes bandits for camps near the player, counts the ones killed, and tells the sim when a camp has none left. */
  update() {
    const snap = this.rt.state?.snap, b = this.g.player.body;
    if (!snap) return;
    for (const camp of snap.camps ?? []) {
      const site = this.seen.get(camp.edge);
      if (!site) continue;
      let c = this.camps.get(camp.edge);
      if (!c) { c = {site, total: banditCount(camp.strength), killed: 0, mobs: [], clearing: false}; this.camps.set(camp.edge, c); }
      for (const m of [...c.mobs]) if (m.removed) { c.mobs.splice(c.mobs.indexOf(m), 1); if (m.health <= 0) c.killed++; } // removed with health left = it wandered off the world's edge of care (despawn)
      if (c.killed >= c.total && !c.clearing) { c.clearing = true; this.rt.player.clearedCamp(camp.edge); continue; }
      if (c.clearing || Math.hypot(b.x - site.x, b.z - site.z) > SPAWN_RADIUS) continue;
      for (let i = c.killed + c.mobs.length; i < c.total; i++) {
        const x = site.x + 0.5 + (i % 3 - 1) * 2, z = site.z + 0.5 + (Math.floor(i / 3) - 0.5) * 3, y = this.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1;
        const m = this.g.mobs.spawn(banditKind(i), x, y, z, {home: [site.x, site.z]});
        m.frontierCamp = camp.edge; c.mobs.push(m);
        const member = camp.members?.[i]; // v7 names the people of a camp: the i-th bandit is its i-th member (the rest of a big camp are not named by the sim)
        if (member) { m.gnomeName = member.name; m.frontierMember = member.id; }
      }
    }
  }

  /** Command. Removes every bandit (leaving the world). */
  clear() { for (const c of this.camps.values()) for (const m of c.mobs) this.g.mobs.remove(m); this.camps.clear(); }
}
