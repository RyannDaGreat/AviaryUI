// Worker thread of match-lib.mjs: plays the games it is given and posts each result back.
import {parentPort, workerData} from 'node:worker_threads';
import {Game} from '../src/engine/index.js';
import {DECKS, expandDeck} from '../src/cards/index.js';
import {createAgent} from '../src/ai/index.js';
import {LEVELS} from '../src/ai/planner.js';

const MAX_STEPS = 4000;  // answers per game; a loop of rules must end as a draw, not hang the run

/** Command (runs a whole game). Seat `strongSeat` is the strong player (the first deck listed), the other seat is the base player. */
function playGame({deckA, deckB, strong, base, strongWeights, baseWeights, seed, strongSeat}) {
  const decks = strongSeat === 0 ? [deckA, deckB] : [deckB, deckA];
  const players = strongSeat === 0 ? [[strong, strongWeights], [base, baseWeights]] : [[base, baseWeights], [strong, strongWeights]];
  const g = Game.create({decks: decks.map(d => expandDeck(DECKS.find(x => x.id === d))), seed, noLog: true});
  const agents = players.map(([level, weights], i) => createAgent(level, seed * 2 + i, {weights}));
  const started = Date.now();
  let steps = 0;
  while (!g.over && steps++ < MAX_STEPS) g.step(agents[g.s.pending.p].decide(g).answer);
  const winner = g.s.winner === null || g.s.winner === 'draw' ? 'draw' : g.s.winner === strongSeat ? 'strong' : 'base';
  return {winner, turns: g.s.turn, steps, ms: Date.now() - started};
}

for (const [level, change] of Object.entries(workerData.override)) Object.assign(LEVELS[level], change);  // experiments
for (const job of workerData.jobs) {
  let result;
  try { result = playGame(job); } catch (error) { throw new Error(`game ${JSON.stringify(job)} failed: ${error.message}`, {cause: error}); }
  parentPort.postMessage({job, result});
}
