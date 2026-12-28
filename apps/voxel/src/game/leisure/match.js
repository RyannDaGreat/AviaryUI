/**
 * A match at one table: who sits, whose turn it is, and the messages that keep two players' copies the same. Pure functions over plain objects; the
 * game inside (bowling.js, pool.js) is opaque here: a match holds its `game` state and a shot counter.
 *
 * Online, nothing is decided by a server. Every player who has a seat or is watching runs the same fixed-step simulation from the same start, and the
 * only things that travel are who joined or left and the numbers of each shot. Any change of who sits starts a fresh game, so a late player never needs
 * the history. Players are kept sorted by their transport id, so everybody agrees who is player 0 even when two sit down at the same moment.
 *
 * Online message `play` (net/online.js routes it to `Leisure.onRemote`):
 *   {a: "join",  g, t, name, re?}     a player sat down at table `t` of kind `g` (`re`: the answer to a join, so the answer is not answered again)
 *   {a: "leave", g, t}                a player stood up
 *   {a: "full",  g, t}                the table already has two players (the answer to a join)
 *   {a: "shot",  g, t, n, s}          the player to move took shot number `n`; `s` are its launch numbers (already rounded)
 */

/** Two players: bowling and pool at one table are a game for two (a hard rule of both games, not a limit of the code). */
export const SEATS = 2;
/** How many numbers a shot carries: four for pool and the small lane, five for the full-size lane (alley.js: where, along, across, spin, ball). Anything else is another version's message. */
const SHOT_SIZES = [4, 5];
/** Kinds of messages. */
const ACTIONS = new Set(["join", "leave", "full", "shot"]);

/**
 * Pure function. A table key from the position of its anchor block.
 *
 * @example tableKey(10, 64, -3) // "10,64,-3"
 */
export const tableKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Pure function. A match with nobody in it.
 *
 * @param {string} kind - "bowl" or "pool" @param {string} key - tableKey
 * @param {Function} makeGame - (players) => the game state for that many players
 *
 * @example newMatch("bowl", "1,2,3", n => ({players: n})) // {kind: "bowl", key: "1,2,3", players: [], shot: 0, game: {players: 1}}
 */
export const newMatch = (kind, key, makeGame) => ({kind, key, players: [], shot: 0, game: makeGame(1)});

/**
 * Pure function. The match with a player seated, and a fresh game (every change of who sits starts the game again). A player already seated changes nothing.
 *
 * @param {object} match @param {{id: string, name: string}} who @param {Function} makeGame
 * @returns {{match: object, status: "joined"|"already"|"full"}}
 *
 * @example const m = newMatch("bowl", "k", n => ({players: n})); const r = seat(m, {id: "b", name: "Bea"}, n => ({players: n})); r.status // "joined"
 * @example seat(seat(m, {id: "b", name: "Bea"}, n => ({players: n})).match, {id: "b", name: "Bea"}, n => ({players: n})).status // "already"
 * @example seat(seat(seat(m, {id: "b", name: "B"}, n => ({players: n})).match, {id: "a", name: "A"}, n => ({players: n})).match, {id: "c", name: "C"}, n => ({players: n})).status // "full"
 */
export function seat(match, who, makeGame) {
  if (match.players.some(p => p.id === who.id)) return {match, status: "already"};
  if (match.players.length >= SEATS) return {match, status: "full"};
  const players = [...match.players, {id: who.id, name: who.name}].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return {match: {...match, players, shot: 0, game: makeGame(players.length)}, status: "joined"};
}

/**
 * Pure function. The match after a player stood up: a fresh game for whoever is left.
 *
 * @example const m = seat(newMatch("bowl", "k", n => ({players: n})), {id: "a", name: "A"}, n => ({players: n})).match; leave(m, "a", n => ({players: n})).players // []
 */
export function leave(match, id, makeGame) {
  const players = match.players.filter(p => p.id !== id);
  return players.length === match.players.length ? match : {...match, players, shot: 0, game: makeGame(Math.max(1, players.length))};
}

/**
 * Pure function. The player whose turn it is, or undefined when nobody sits.
 *
 * @example whoseTurn({players: [{id: "a"}, {id: "b"}], game: {turn: 1}}).id // "b"
 */
export const whoseTurn = match => match.players[match.game.turn];

/**
 * Pure function. Whether a shot message may be played now: it must come from the player to move and carry the next shot number. Returns the reason it
 * may not, or null.
 *
 * @example mayShoot({players: [{id: "a"}], shot: 4, game: {turn: 0}}, "a", 4) // null
 * @example mayShoot({players: [{id: "a"}, {id: "b"}], shot: 4, game: {turn: 0}}, "b", 4) // "it is not b's turn"
 * @example mayShoot({players: [{id: "a"}], shot: 4, game: {turn: 0}}, "a", 3) // "shot 3 is not the next shot (4)"
 */
export function mayShoot(match, id, n) {
  const mover = whoseTurn(match);
  if (!mover || mover.id !== id) return `it is not ${id}'s turn`;
  if (n !== match.shot) return `shot ${n} is not the next shot (${match.shot})`;
  return null;
}

/**
 * Pure function. Checks the payload of a `play` message and returns it. Throws on anything that is not one: a message from a player on another version
 * must fail loudly, not be half-applied.
 *
 * @example parsePlay({a: "join", g: "bowl", t: "1,2,3", name: "Bea"}).a // "join"
 * @example parsePlay({a: "shot", g: "pool", t: "1,2,3", n: 0, s: [0.5, 0.5, 1, 0]}).s.length // 4
 * @example parsePlay({a: "dance"}) // throws: bad play message
 */
export function parsePlay(m) {
  const ok = m && ACTIONS.has(m.a) && typeof m.g === "string" && typeof m.t === "string"
    && (m.a !== "shot" || (Number.isInteger(m.n) && Array.isArray(m.s) && SHOT_SIZES.includes(m.s.length) && m.s.every(Number.isFinite)))
    && (m.a !== "join" || typeof m.name === "string");
  if (!ok) throw new Error(`bad play message: ${JSON.stringify(m)}`);
  return m;
}
