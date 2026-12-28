/**
 * Co-op on the Front: players in the shared world share the campaign. What is shared is plain progress: which missions are done, how far each mission's steps got, and which posts
 * are down (a soldier one player shoots is down for the other, so a `clear` step counts both players' kills). Where a player is, and the reward, stay each player's own: both
 * players get the mission reward when they finish it themselves.
 *
 * One message type, `front` (net/sync.js `Shared.handle` -> vast `FrontPart.onRemote`): {done, steps, dead}, each part optional. Merging only ever adds (union, max), so messages may
 * arrive in any order, twice, or after a save, and every player ends with the same progress.
 */

/** Pure function. A blank campaign state. */
export const blankState = () => ({mission: -1, step: 0, done: [], dead: [], steps: {}});

/**
 * Pure function. The shared progress of a campaign state: done missions, the step reached per mission id, and the dead posts. Merging two of them is `mergeProgress`.
 * @param {{done?: string[], steps?: object, dead?: string[]}} s
 * @returns {{done: string[], steps: object, dead: string[]}}
 * @example shareOf({mission: 2, step: 1, done: ["landing"], steps: {harrow: 3}, dead: ["k"]}).done // ["landing"]
 */
export const shareOf = s => ({done: [...(s.done ?? [])], steps: {...(s.steps ?? {})}, dead: [...(s.dead ?? [])]});

/**
 * Pure function. Two shared progresses made one: missions done and dead posts are unions, the step reached in a mission is the larger.
 * @param {{done?: string[], steps?: object, dead?: string[]}} a @param {{done?: string[], steps?: object, dead?: string[]}} b
 * @returns {{done: string[], steps: object, dead: string[]}}
 * @example mergeProgress({done: ["landing"], steps: {harrow: 1}}, {done: ["bridge"], steps: {harrow: 2}}).steps.harrow // 2
 * @example mergeProgress({done: ["a"]}, {done: ["a", "b"]}).done // ["a", "b"]
 * @example mergeProgress({dead: ["k1"]}, {dead: ["k2"]}).dead.length // 2
 */
export function mergeProgress(a, b) {
  const steps = {...(a.steps ?? {})};
  for (const [id, n] of Object.entries(b.steps ?? {})) steps[id] = Math.max(steps[id] ?? 0, n);
  return {done: [...new Set([...(a.done ?? []), ...(b.done ?? [])])], steps, dead: [...new Set([...(a.dead ?? []), ...(b.dead ?? [])])]};
}

/**
 * Pure function. A whole campaign state with a remote progress merged in (for a Front whose runtime is not running: the saved state).
 * @param {object|null} state @param {object} remote @returns {object}
 * @example mergeState(null, {done: ["landing"]}).done // ["landing"]
 */
export const mergeState = (state, remote) => ({...(state ?? blankState()), ...mergeProgress(state ?? {}, remote)});

/** Command. Sends progress to the other players online (nothing when playing alone). @param {object} g - the game @param {object} payload - {done?, steps?, dead?} */
export function broadcastFront(g, payload) { g.net?.online?.shared?.broadcast("front", payload); }
