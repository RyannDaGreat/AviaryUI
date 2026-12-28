// Trace one game on real decks: node scripts/ai-trace.mjs <levelA> <levelB> <deckA> <deckB> <seed> [maxLines]
// Prints each decision of seat 0 with the AI's reason, then the end of the log.
import {Game} from '../src/engine/index.js';
import {DECKS, expandDeck} from '../src/cards/index.js';
import {createAgent} from '../src/ai/index.js';

const [levelA = 'veteran', levelB = 'greedy', deckA = 'tidecallers', deckB = 'cinderkin', seedArg = '1', maxArg = '80'] = process.argv.slice(2);
const deck = id => expandDeck(DECKS.find(d => d.id === id));
const seed = Number(seedArg);
const g = Game.create({decks: [deck(deckA), deck(deckB)], seed});
const agents = [createAgent(levelA, seed), createAgent(levelB, seed + 1)];
let shown = 0, steps = 0;
while (!g.over && steps++ < 4000) {
  const p = g.s.pending.p;
  const d = agents[p].decide(g);
  if (shown < Number(maxArg) && p === 0) {
    const text = g.s.pending.type === 'menu' ? g.describe(g.s.pending.options[d.answer]) : agents[p].say(g, d.answer);
    console.log(`T${g.s.turn} ${g.s.phase} life ${g.s.players[0].life}/${g.s.players[1].life} ${text} :: ${d.why}`);
    shown++;
  }
  g.step(d.answer);
}
console.log(g.s.log.slice(-40).map(l => `T${l.turn} ${l.text}`).join('\n'));
console.log('winner', g.s.winner, g.s.reason);
