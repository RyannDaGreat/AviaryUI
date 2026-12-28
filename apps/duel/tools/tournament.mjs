// AI tournaments, headless in Node.
// Usage: node tools/tournament.mjs --a=hard --b=medium --games=40 [--workers=6] [--decks=real|test] [--mirror=1] [--seed=1]
// Every game is played twice with the two seats swapped (same decks, same seed), so seat and deck luck cancel.
// Prints the win rate of A over B with a 95% interval, average turns, and time per decision.
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {fileURLToPath} from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const MAX_TURNS = 60; // simulation guard: a game this long is scored as a draw (stalled boards)
const MAX_DECISIONS = 3000;

/**
 * Command. Plays one game; returns winner (0, 1, 'draw'), turns, decisions, and ms spent deciding per seat.
 */
async function playGame(decks, levels, seed, first) {
  const {startGame} = await import('../src/engine/game.js');
  const {apply} = await import('../src/engine/rules.js');
  const {decide} = await import('../src/ai/index.js');
  const {LEVELS} = await import('../src/ai/describe.js');
  // experiments: DUEL_CUSTOM='{"iterations":300,"horizonTurns":3}' defines level "custom" (worker threads do not inherit argv)
  if (process.env.DUEL_CUSTOM) LEVELS.custom = {name: 'Custom', kind: 'mcts', ...JSON.parse(process.env.DUEL_CUSTOM)};
  const s = startGame({decks, seed, first, logOn: false});
  const ms = [0, 0];
  const n = [0, 0];
  let decisions = 0;
  while (s.winner === null && decisions++ < MAX_DECISIONS && s.turn <= MAX_TURNS) {
    const p = s.pending.player;
    const t0 = performance.now();
    const {action} = decide(s, levels[p]);
    ms[p] += performance.now() - t0;
    n[p]++;
    apply(s, action, {trusted: true});
  }
  return {winner: s.winner === null ? 'draw' : s.winner, turns: s.turn, decisions, ms, n};
}

/**
 * Query. Decks for the tournament: the prebuilt decks (real) or test-card decks.
 */
async function loadDecks(kind) {
  if (kind === 'test') {
    const {TEST_CARDS} = await import('../tests/fixtures.js');
    const nonSpring = TEST_CARDS.filter((c) => c.type !== 'spring' && c.id !== 't_hexcopy' && c.type === 'creature').map((c) => c.id);
    const mk = (i) => [...Array(16).fill(['t_spE', 't_spF', 't_spA', 't_spT', 't_spK'][i % 5]), ...Array.from({length: 24}, (_, k) => nonSpring[(k * 3 + i * 5) % nonSpring.length])];
    return Array.from({length: 6}, (_, i) => ({name: 'test' + i, cards: mk(i)}));
  }
  await import('../src/cards/index.js');  // registers every card in this thread
  const {PREBUILT} = await import('../src/decks/decks.js');
  return PREBUILT.map((d) => ({name: d.name, cards: d.cards}));
}

if (!isMainThread) {
  const {jobs, a, b, deckKind} = workerData;
  const decks = await loadDecks(deckKind);
  const out = [];
  for (const j of jobs) {
    const levels = j.swap ? [b, a] : [a, b];
    const r = await playGame([decks[j.d0].cards, decks[j.d1].cards], levels, j.seed, j.first);
    const aSeat = j.swap ? 1 : 0;
    out.push({...j, winnerIsA: r.winner === 'draw' ? 0.5 : r.winner === aSeat ? 1 : 0, turns: r.turns, msA: r.ms[aSeat], nA: r.n[aSeat], msB: r.ms[1 - aSeat], nB: r.n[1 - aSeat], draw: r.winner === 'draw'});
  }
  parentPort.postMessage(out);
} else {
  const a = args.a || 'hard';
  const b = args.b || 'medium';
  const games = +(args.games || 40);
  const workers = +(args.workers || 6);
  const deckKind = args.decks || 'real';
  const seed0 = +(args.seed || 1);
  const decks = await loadDecks(deckKind);
  const jobs = [];
  let x = seed0 * 977;
  const rnd = (n) => ((x = (x * 1103515245 + 12345) & 0x7fffffff) % n);
  for (let g = 0; g < games; g++) {
    const d0 = rnd(decks.length);
    const d1 = args.mirror ? d0 : rnd(decks.length);
    const seed = seed0 * 1000 + g;
    const first = rnd(2);
    jobs.push({d0, d1, seed, first, swap: false}, {d0: d1, d1: d0, seed, first, swap: true});
  }
  const chunks = Array.from({length: workers}, () => []);
  jobs.forEach((j, i) => chunks[i % workers].push(j));
  const t0 = Date.now();
  const results = (await Promise.all(chunks.filter((c) => c.length).map((jobsChunk) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), {workerData: {jobs: jobsChunk, a, b, deckKind}});
    w.on('message', resolve);
    w.on('error', reject);
  })))).flat();
  const total = results.length;
  const wins = results.reduce((s, r) => s + r.winnerIsA, 0);
  const rate = wins / total;
  const se = Math.sqrt((rate * (1 - rate)) / total);
  const draws = results.filter((r) => r.draw).length;
  const msA = results.reduce((s, r) => s + r.msA, 0) / Math.max(1, results.reduce((s, r) => s + r.nA, 0));
  const msB = results.reduce((s, r) => s + r.msB, 0) / Math.max(1, results.reduce((s, r) => s + r.nB, 0));
  const turns = results.reduce((s, r) => s + r.turns, 0) / total;
  // per deck-matchup table
  const byDeck = {};
  for (const r of results) {
    const key = `${decks[r.swap ? r.d1 : r.d0].name}`;
    byDeck[key] = byDeck[key] || [0, 0];
    byDeck[key][0] += r.winnerIsA;
    byDeck[key][1] += 1;
  }
  console.log(`A=${a} vs B=${b}: ${wins}/${total} games won by A = ${(rate * 100).toFixed(1)}% (+-${(1.96 * se * 100).toFixed(1)}), draws ${draws}, avg turns ${turns.toFixed(1)}, decision ms A ${msA.toFixed(1)} B ${msB.toFixed(1)}, wall ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  console.log('A win rate by the deck A played: ' + Object.entries(byDeck).map(([k, [w, n]]) => `${k} ${(100 * w / n).toFixed(0)}%`).join(', '));
  process.exit(0);
}
