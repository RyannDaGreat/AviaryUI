/**
 * What each resident of the Frontier lived through: the last events they took part in, by person id. Kept apart from thoughts.js because the sim's worker builds the first index from the
 * whole history, and that worker must not load the drawing code thoughts.js reaches through schedule.js. Every number here is invented, not approved by owner.
 */
/** Story events kept per person. Technical reason: the worker sends the whole index to the page once, as a structured clone (about 300 residents here), and a person is told from their newest few events; older ones are not read. */
export const LIVES_KEEP = 8;

/**
 * Command. Adds events to the lives index: each event goes to everyone who took part in it (its actors), keeping the newest LIVES_KEEP per person. Events with no actors are nobody's.
 * Stored compactly: {day, kind, text, data, actors}.
 *
 * @param {Map<number, object[]>} lives - person id -> events, oldest first (mutated) @param {Array<{day: number, kind: string, text: string, data?: object, actors: number[]}>} events - in order
 * @returns {Map<number, object[]>} the same map
 * @example addLives(new Map(), [{day: 3, kind: "married", text: "A married B", actors: [1, 2]}]).get(2)[0].kind // "married"
 */
export function addLives(lives, events) {
  for (const e of events) {
    if (e.kind === "speech") continue; // the sim's own chatter: tens of thousands, and each one is told again as a plan or a goal
    const stored = {day: e.day, kind: e.kind, text: e.text, data: e.data, actors: e.actors};
    for (const id of e.actors) { const mine = lives.get(id) ?? []; mine.push(stored); if (mine.length > LIVES_KEEP) mine.shift(); lives.set(id, mine); }
  }
  return lives;
}
