// Why a project of a town is not being built (v7 c02e5b3f4, ported to v8): the demo's town sign reads it from the snapshot (buildings.progress[i].stalled).
import {J} from "./data.js";
import {peopleOf, canBuild} from "./sim.js";

/** What a short good is called in a reason a player reads ("no planks"). */
const GOOD_WORDS = {plank: "planks", stone: "stone", wood: "wood", tools: "tools", ore: "ore", fireworks: "fireworks", paper: "paper"};

/**
 * Query. Why project p of town t makes no progress right now, in words a player reads, or null when it is being built or only waits its turn: "no planks" (materials not all
 * in the store yet), "no builders" (the town has none), "no builder knows how" (it has builders, none can work on this recipe).
 * @param {object} w - world @param {object} t - town @param {object} p - one of t.projects
 * @returns {string|null}
 * @example stallOf(w, t, {ready: false, need: {plank: 300, stone: 0}}) // "no planks"
 */
export function stallOf(w, t, p) {
  if (!p.ready) return "no " + Object.keys(p.need).filter(g => p.need[g] > 0).map(g => GOOD_WORDS[g] ?? g).join(" or ");
  const builders = peopleOf(w, t.id).filter(n => n.job === J.builder && n.away < 0);
  if (!builders.length) return "no builders";
  return builders.some(n => canBuild(w, t, p, n)) ? null : "no builder knows how";
}
