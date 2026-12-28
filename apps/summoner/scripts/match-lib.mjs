// Plays many AI games in parallel worker threads (used by tournament.mjs and tune.mjs).
import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {DECKS} from '../src/cards/index.js';

/**
 * Command (runs games). Every ordered pair of decks (strong player on the first, base player on the second) is played `rounds` times; who moves first alternates.
 * @param {{strong: string, base: string, strongWeights?: object, baseWeights?: object, rounds?: number, decks?: string[], workers?: number, override?: object, onGame?: Function, seedBase?: number}} o
 * @returns {Promise<{results: object[], summary: object, perDeck: object}>}
 */
export async function playMatches({strong, base, strongWeights = null, baseWeights = null, rounds = 1, decks = DECKS.map(d => d.id), workers = Math.max(1, availableParallelism() - 2), override = {}, onGame = null, seedBase = 1000}) {
  const jobs = [];
  for (let r = 0; r < rounds; r++) for (const a of decks) for (const b of decks) {
    const n = jobs.length;
    jobs.push({deckA: a, deckB: b, strong, base, strongWeights, baseWeights, seed: seedBase + n, strongSeat: n % 2});
  }
  const chunks = Array.from({length: workers}, (_, w) => jobs.filter((_, n) => n % workers === w)).filter(chunk => chunk.length);
  const results = [];
  const started = Date.now();
  await Promise.all(chunks.map(chunk => new Promise((resolve, reject) => {
    const w = new Worker(new URL('./match-worker.mjs', import.meta.url), {workerData: {jobs: chunk, override}});
    w.on('message', ({job, result}) => { results.push({...job, ...result}); onGame?.(job, result, results.length, jobs.length); });
    w.on('error', reject);
    w.on('exit', code => code ? reject(new Error(`worker exited with ${code}`)) : resolve());
  })));
  const tally = key => results.filter(r => r.winner === key).length;
  const summary = {strong, base, games: results.length, strongWins: tally('strong'), baseWins: tally('base'), draws: tally('draw'), seconds: (Date.now() - started) / 1000,
    avgTurns: results.reduce((t, r) => t + r.turns, 0) / results.length};
  summary.strongRate = summary.strongWins / (summary.strongWins + summary.baseWins || 1);
  const perDeck = Object.fromEntries(decks.map(id => {
    const mine = results.filter(r => r.deckA === id), theirs = results.filter(r => r.deckB === id);
    return [id, {asStrong: `${mine.filter(r => r.winner === 'strong').length}-${mine.filter(r => r.winner === 'base').length}`, asBase: `${theirs.filter(r => r.winner === 'base').length}-${theirs.filter(r => r.winner === 'strong').length}`}];
  }));
  return {results, summary, perDeck};
}
