// Tunes the evaluation weights by self-play hill climbing.
//   node scripts/tune.mjs iterations=60 rounds=2 out=../../agents/.scratchpad/summoner/weights.json [start=file.json]
// A candidate table plays the greedy baseline (hand-set table) on the same games as the current best (same decks, seeds and seats), so the
// comparison is paired and far less noisy than two separate runs. A candidate that wins more games replaces the best.
import {readFileSync, writeFileSync} from 'node:fs';
import {playMatches} from './match-lib.mjs';
import {DEFAULT_WEIGHTS} from '../src/ai/eval.js';
import {nextRandom} from '../src/engine/util.js';

const args = Object.fromEntries(process.argv.slice(2).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const iterations = Number(args.iterations ?? 60), rounds = Number(args.rounds ?? 2), out = args.out;
const FACTORS = [0.5, 0.7, 0.85, 1.2, 1.45, 2];
const ADDITIVE = {creatureFlat: [-300, -150, 150, 300, 600], oppScale: [-0.2, -0.1, 0.1, 0.2]};  // weights that may be zero or are ratios
let seed = 7;
const random = () => { const r = nextRandom(seed); seed = r.seed; return r.value; };
const pick = list => list[Math.floor(random() * list.length)];

let best = args.start ? JSON.parse(readFileSync(args.start, 'utf8')) : {...DEFAULT_WEIGHTS};
const score = async weights => (await playMatches({strong: 'greedy', base: 'greedy', strongWeights: weights, rounds})).summary;
let bestScore = await score(best);
console.log(`start: ${bestScore.strongWins}-${bestScore.baseWins} (${bestScore.games} games)`);
for (let i = 1; i <= iterations; i++) {
  const key = pick(Object.keys(best));
  const candidate = {...best, [key]: ADDITIVE[key] ? best[key] + pick(ADDITIVE[key]) : best[key] * pick(FACTORS)};
  const result = await score(candidate);
  const better = result.strongWins - result.baseWins > bestScore.strongWins - bestScore.baseWins;
  console.log(`${i}/${iterations} ${key} ${best[key].toFixed(2)} -> ${candidate[key].toFixed(2)}: ${result.strongWins}-${result.baseWins} ${better ? 'ACCEPT' : 'no'} (best ${bestScore.strongWins}-${bestScore.baseWins})`);
  if (better) { best = candidate; bestScore = result; if (out) writeFileSync(out, JSON.stringify(best, null, 1)); }
}
console.log(JSON.stringify(best, null, 1));
