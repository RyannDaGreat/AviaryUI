// Random playouts over the real card pool: finds engine crashes and cards that never get cast.
// Usage: node tools/fuzz.mjs [games=200] [faction letters to use, e.g. FT] [seed0=1]
import {ALL_CARDS} from '../src/cards/index.js';
import {startGame} from '../src/engine/game.js';
import {apply, legalActions} from '../src/engine/rules.js';
import {cardDef} from '../src/engine/cards.js';
import {rand, shuffle} from '../src/engine/util.js';

const games = +(process.argv[2] || 200);
const letters = (process.argv[3] || 'FTAEK').split('');
const seed0 = +(process.argv[4] || 1);
const MAX_STEPS = 6000;
const DECK_SIZE = 40;
const SPRINGS = 17;

const rng = {rng: seed0 * 2654435761};
const pickDeck = () => {
  const cols = shuffle(rng, letters.slice()).slice(0, 2);
  const pool = ALL_CARDS.filter((d) => d.type !== 'spring' && (cols.includes(d.faction) || d.faction === 'N' || (d.faction === 'M' && d.colors.every((c) => cols.includes(c)))));
  const deck = [];
  for (let i = 0; i < SPRINGS; i++) deck.push('spring_' + cols[i % 2]);
  while (deck.length < DECK_SIZE) deck.push(pool[Math.floor(rand(rng) * pool.length)].id);
  return deck;
};

const cast = new Map();
let crashes = 0;
let ended = 0;
for (let g = 0; g < games; g++) {
  const decks = [pickDeck(), pickDeck()];
  const s = startGame({decks, seed: seed0 + g, logOn: true});
  let steps = 0;
  try {
    while (s.winner === null && steps < MAX_STEPS) {
      const acts = legalActions(s);
      if (!acts.length) throw new Error('no legal actions for ' + JSON.stringify(s.pending).slice(0, 200));
      const nonPass = acts.filter((a) => a.t !== 'pass');
      const pool = nonPass.length && rand(s) < 0.8 ? nonPass : acts;
      const a = pool[Math.floor(rand(s) * pool.length)];
      if (a.t === 'cast') cast.set(s.objs[a.oid].card, (cast.get(s.objs[a.oid].card) || 0) + 1);
      apply(s, a, {trusted: true});
      steps++;
    }
    if (s.winner !== null) ended++;
  } catch (e) {
    crashes++;
    console.log(`CRASH game ${g} seed ${seed0 + g} turn ${s.turn} step ${s.step}: ${e.message}`);
    console.log(e.stack.split('\n').slice(1, 6).join('\n'));
    console.log('  recent log:\n    ' + s.log.slice(-12).map((l) => l.text).join('\n    '));
    console.log('  stack:', JSON.stringify(s.stack.map((i) => (i.kind === 'spell' ? s.objs[i.oid].card : i.srcName))));
    if (crashes >= 5) break;
  }
}
const never = ALL_CARDS.filter((d) => d.type !== 'spring' && !cast.has(d.id) && d.type !== 'creature' ? true : false).map((d) => d.id);
console.log(`games ${games}, ended ${ended}, crashes ${crashes}`);
console.log(`spells never cast (non-creature): ${never.length}`, never.slice(0, 40).join(' '));
process.exit(crashes ? 1 : 0);
