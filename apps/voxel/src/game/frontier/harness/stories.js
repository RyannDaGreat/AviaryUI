// Story detectors: find the owner's example stories in any iteration's generic event list (adapter.js EVENT).
// They read only EVENT_KINDS and the data fields listed in STORY_DATA, so v2, v3 are scored the same way.

/**
 * Event data fields the detectors rely on, by event kind. An iteration that wants its stories found must fill these.
 * (Part of the adapter contract; kept here beside the detectors that read them.)
 */
export const STORY_DATA = {
  hazard: ["hazard"], bounty_posted: ["kind"], bounty_filled: ["kind"], job_change: ["to"],
  hired: ["role"], skill_milestone: ["job"], festival: ["phase"],
};

/** Days a cause may lie before an effect for the loose (same-town, time-window) detectors. */
const WINDOW_DAYS = 60;

/**
 * Pure function. True when event i has an event matching pred among its causes (following cause links back).
 *
 * @param {object[]} events - full event history (index = position)
 * @param {number} i - index of the effect event
 * @param {function} pred - (event) => boolean
 * @returns {boolean}
 *
 * @example causedBy([{kind: "hazard", cause: -1}, {kind: "bounty_posted", cause: 0}], 1, e => e.kind === "hazard") // true
 * @example causedBy([{kind: "raid", cause: -1}, {kind: "born", cause: -1}], 1, e => e.kind === "raid") // false
 */
export function causedBy(events, i, pred) {
  const seen = new Set();
  for (let c = events[i].cause; c >= 0 && c < i && !seen.has(c); c = events[c].cause) {
    seen.add(c);
    if (pred(events[c])) return true;
  }
  return false;
}

/**
 * Pure function. Story detectors. Each takes the event list and returns the indices of events that complete one
 * instance of the story (the "payoff" event).
 *
 * @example STORIES.tornado_builders.find(events) // [412, 980] (repair bounties caused by a tornado or storm)
 */
export const STORIES = {
  fireworks_trip: {
    owner: "A family goes on a trip to see fireworks in another town",
    find: ev => ev.flatMap((e, i) => e.kind === "trip_start" && causedBy(ev, i, c => c.kind === "festival") ? [i] : []),
  },
  raid_guards: {
    owner: "Pirates or bandits raid; the town posts for guards and someone becomes a guard",
    find: ev => ev.flatMap((e, i) => {
      if (e.kind !== "job_change" || e.data?.to !== "guard") return [];
      const post = ev.findLastIndex((p, k) => k < i && p.kind === "bounty_posted" && p.data?.kind === "guard" && p.town === e.town && e.day - p.day <= WINDOW_DAYS);
      if (post < 0) return [];
      const raid = ev.findLastIndex((r, k) => k < post && r.kind === "raid" && r.town === e.town && ev[post].day - r.day <= WINDOW_DAYS);
      return raid >= 0 ? [i] : [];
    }),
  },
  tornado_builders: {
    owner: "A tornado or storm wrecks buildings and the town posts bounties for builders",
    find: ev => ev.flatMap((e, i) => e.kind === "bounty_posted" && e.data?.kind === "repair"
      && causedBy(ev, i, c => c.kind === "hazard" && (c.data?.hazard === "tornado" || c.data?.hazard === "storm")) ? [i] : []),
  },
  musician_hired: {
    owner: "A musician gets better and is hired to play",
    find: ev => ev.flatMap((e, i) => {
      if (e.kind !== "hired" || e.data?.role !== "musician") return [];
      const who = e.actors[0];
      return ev.some((m, k) => k < i && m.kind === "skill_milestone" && m.data?.job === "musician" && m.actors[0] === who) ? [i] : [];
    }),
  },
  book_speedup: {
    owner: "Someone writes a book and a reader learns faster from it",
    find: ev => ev.flatMap((e, i) => e.kind === "book_read_gain" ? [i] : []),
  },
  library_demand: {
    owner: "A library wants books and a writer fills the order",
    find: ev => ev.flatMap((e, i) => e.kind === "bounty_filled" && e.data?.kind === "book" ? [i] : []),
  },
  old_town_borders: {
    owner: "An old town fills its plots and builds a new wall ring outward",
    find: ev => ev.flatMap((e, i) => e.kind === "wall_done" ? [i] : []),
  },
};

/**
 * Pure function. Counts every story in one event list.
 *
 * @param {object[]} events - full event history
 * @returns {object} {story: count}
 *
 * @example countStories(sim.events(0)) // {fireworks_trip: 3, raid_guards: 0, tornado_builders: 2, ...}
 */
export function countStories(events) {
  return Object.fromEntries(Object.entries(STORIES).map(([k, s]) => [k, s.find(events).length]));
}
