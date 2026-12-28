// AI tournament, headless. Plays AI levels against each other on the real archetype decks, in parallel worker threads.
//   node scripts/tournament.mjs strong=veteran base=greedy rounds=1 out=../../agents/.scratchpad/summoner/t1.json [workers=6] [decks=a,b,c] [seed=50000] [override=veteran:{"replies":2}]
// Every ordered pair of decks (strong AI plays the first, base AI the second) is played `rounds` times; who moves first alternates.
// A game stops after 4000 answers and counts as a draw. Results do not depend on the clock: the AI is limited by positions searched, not time.
import {writeFileSync} from 'node:fs';
import {playMatches} from './match-lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const {strong = 'veteran', base = 'greedy', rounds = '1', out = null} = args;
const override = args.override ? Object.fromEntries(args.override.split(';').map(part => [part.slice(0, part.indexOf(':')), JSON.parse(part.slice(part.indexOf(':') + 1))])) : {};
const {results, summary, perDeck} = await playMatches({strong, base, rounds: Number(rounds), decks: args.decks ? args.decks.split(',') : undefined, workers: args.workers ? Number(args.workers) : undefined, override, seedBase: args.seed ? Number(args.seed) : undefined,
  onGame: (job, result, done, total) => console.log(`${done}/${total} ${job.deckA} (${strong}) vs ${job.deckB} (${base}): ${result.winner} in ${result.turns} turns, ${(result.ms / 1000).toFixed(1)}s`)});
console.log(JSON.stringify({summary, perDeck}, null, 1));
if (out) writeFileSync(out, JSON.stringify({summary, perDeck, results}, null, 1));
