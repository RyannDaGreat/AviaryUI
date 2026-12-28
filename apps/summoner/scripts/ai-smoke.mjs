// Quick AI check on the test card pool: node scripts/ai-smoke.mjs [levelA] [levelB] [games]
import '../tests/pool.js';
import {Game} from '../src/engine/index.js';
import {createAgent} from '../src/ai/index.js';

const [levelA = 'greedy', levelB = 'novice', gamesArg = '6'] = process.argv.slice(2);
const ids = ['grunt', 'pup', 'mid', 'giant', 'mite', 'wall', 'lead', 'voice', 'echo', 'drawer', 'flipper', 'burner', 'lord', 'piercer', 'taunter', 'flyer', 'shield', 'zapper', 'ghost',
  'leaver', 'thief', 'booster', 'banisher', 'draw-two', 'quick-boost', 'blade', 'arena', 'smite', 'cage', 'revive', 'fetch', 'halt', 'snare', 'hush', 'pit', 'mirror', 'lock', 'bind', 'calling', 'ritualist'];
const vault = ['chimera', 'swarmlord', 'tower', 'chordal'];
const deck = k => ({main: Array.from({length: 40}, (_, i) => ids[(i * 7 + k * 3) % ids.length]), vault});

let wins = [0, 0, 0];
const started = Date.now();
for (let i = 0; i < Number(gamesArg); i++) {
  const g = Game.create({decks: [deck(i), deck(i + 5)], seed: i + 1, noLog: true});
  const agents = i % 2 ? [createAgent(levelB, i), createAgent(levelA, i)] : [createAgent(levelA, i), createAgent(levelB, i)];
  let steps = 0;
  while (!g.over && steps++ < 3000) g.step(agents[g.s.pending.p].decide(g).answer);
  const winner = g.s.winner;
  const aSeat = i % 2 ? 1 : 0;
  if (winner === 'draw' || winner === null) wins[2]++; else wins[winner === aSeat ? 0 : 1]++;
  console.log(`game ${i}: winner ${winner === 'draw' ? 'draw' : winner === aSeat ? levelA : levelB}, turns ${g.s.turn}, steps ${steps}, ${((Date.now() - started) / 1000).toFixed(1)}s`);
}
console.log(`${levelA} ${wins[0]} - ${wins[1]} ${levelB} (draws ${wins[2]})`);
