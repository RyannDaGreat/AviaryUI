/**
 * Builds a duel from a described position (used by tests, puzzles and the tutorial).
 * Cards are listed by id per zone. The duel starts in the given phase with the given turn player, without a draw.
 */
import {Game} from './game.js';
import './flow.js';
import {CARD} from './registry.js';

const FIELD_ZONES = ['mon', 'sup', 'terrain'];
const norm = entry => (typeof entry === 'string' ? {id: entry} : entry);

/**
 * Command (builds a state). Creates a game in a described position.
 * @param {{fill?: string, fillCount?: number, tp?: number, phase?: string, turn?: number, life?: number[], seed?: number, names?: string[], players: Array<{hand?: string[], mon?: Array<string|object>, sup?: Array<string|object>, terrain?: string|object, crypt?: string[], void?: string[], deck?: string[], vault?: string[], normals?: number}>}} spec
 *   mon/sup entries are an id or {id, pos: 'atk'|'def', face: boolean, charges: string[]}.
 * @returns {Game} paused at the turn player's first menu.
 */
export function position(spec) {
  const {tp = 0, phase = 'main1', turn = 3, life = [8000, 8000], seed = 1, names = ['Player 1', 'Player 2'], fill = null, fillCount = 30} = spec;
  const decks = spec.players.map(pl => {
    const placed = [...(pl.hand ?? []), ...(pl.mon ?? []).map(e => norm(e).id), ...(pl.mon ?? []).flatMap(e => norm(e).charges ?? []), ...(pl.sup ?? []).map(e => norm(e).id),
      ...(pl.terrain ? [norm(pl.terrain).id] : []), ...(pl.crypt ?? []), ...(pl.void ?? [])];
    const all = [...placed, ...(pl.deck ?? []), ...(fill ? Array(pl.fill === undefined ? fillCount : pl.fill).fill(fill) : [])];
    return {main: all.filter(id => !CARD(id).vault), vault: [...all.filter(id => CARD(id).vault), ...(pl.vault ?? [])]};
  });
  const g = Game.create({decks, seed, first: tp, names, handSize: 0, autoPump: false});
  const s = g.s;
  const take = (p, id) => {
    const uid = [...g.z(p, 'deck'), ...g.z(p, 'vault')].find(u => s.c[u].id === id);
    if (uid === undefined) throw new Error(`position: no ${id} left for player ${p}`);
    return uid;
  };
  spec.players.forEach((pl, p) => {
    const put = (id, zone, o = {}) => {
      const uid = take(p, id);
      g.moveCard(uid, zone, {p, face: o.face ?? true, pos: o.pos ?? 'atk'});
      const c = s.c[uid];
      c.summonTurn = turn - 1; c.setTurn = turn - 1; c.proper = zone !== 'hand';
      return uid;
    };
    for (const id of pl.hand ?? []) put(id, 'hand');
    for (const e of (pl.mon ?? []).map(norm)) { const uid = put(e.id, 'mon', e); for (const ch of e.charges ?? []) g.addCharge(uid, take(p, ch)); }
    for (const e of (pl.sup ?? []).map(norm)) put(e.id, 'sup', {face: e.face ?? false});
    if (pl.terrain) put(norm(pl.terrain).id, 'terrain');
    for (const id of pl.crypt ?? []) put(id, 'crypt');
    for (const id of pl.void ?? []) put(id, 'void');
    if (pl.normals !== undefined) s.players[p].normals = pl.normals;
    // the listed deck order: cards named in `deck` go to the top in that order
    (pl.deck ?? []).slice().reverse().forEach(id => { const uid = take(p, id); g.moveCard(uid, 'deck', {}); });
    s.players[p].life = life[p];
  });
  s.events = []; s.wins = []; s.trigq = []; s.seq = 0; s.log = [];
  s.turn = turn; s.tp = tp; s.first = tp; s.phase = phase; s.started = true;
  s.players[tp].normals = spec.players[tp].normals ?? 1;
  g.pump();
  return g;
}

export {FIELD_ZONES};
