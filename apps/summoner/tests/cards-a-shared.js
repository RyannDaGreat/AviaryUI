/** Shared deck tests for the card archetypes written by author A: deck shape and random mirror play. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game, subsets} from '../src/engine/index.js';
import {CARD, hasCard} from '../src/engine/registry.js';

const MAX_COPIES = 3, MAIN_SIZE = 40, MAX_VAULT = 15, MIRROR_GAMES = 6, MAX_STEPS = 4000;
const expand = counts => Object.entries(counts).flatMap(([id, n]) => Array(n).fill(id));
const sum = counts => Object.values(counts).reduce((total, n) => total + n, 0);
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Command. Rebuilds the pending menu after a test changed the state directly (counters, flags ...). */
export const refresh = g => { g.s.pending = null; g.pump(); };

/** Command. Answers the pending question of a game at random (legal answers only). */
function randomAnswer(g, rng) {
  const pend = g.s.pending;
  if (pend.type === 'menu') return Math.floor(rng() * pend.options.length);
  if (pend.kind === 'yesno') return rng() < 0.7;
  if (pend.kind === 'choice') return Math.floor(rng() * pend.options.length);
  const sets = subsets(pend.options, pend.min, pend.max, 300).filter(set => {
    if (!pend.sumLevel) return true;
    const total = set.reduce((t, u) => t + g.level(u), 0);
    return pend.sumLevel.atLeast ? total >= pend.sumLevel.target : total === pend.sumLevel.target;
  });
  return sets[Math.floor(rng() * sets.length)];
}

/** Command (registers tests). The two standard tests for a prebuilt deck: its shape, and random play of the deck against itself. */
export function deckTests(deck) {
  test(`${deck.id} deck: 40 main cards, known ids, at most 3 copies, vault at most 15`, () => {
    assert.equal(sum(deck.main), MAIN_SIZE);
    assert.ok(sum(deck.vault) <= MAX_VAULT);
    for (const [id, n] of Object.entries({...deck.main, ...deck.vault})) {
      assert.ok(hasCard(id), `unknown card ${id}`);
      assert.ok(n >= 1 && n <= MAX_COPIES, `${id} has ${n} copies`);
      assert.ok(n <= CARD(id).limit, `${id} breaks its limit`);
    }
    for (const id of Object.keys(deck.main)) assert.ok(!CARD(id).vault, `${id} is a Vault card in the main deck`);
    for (const id of Object.keys(deck.vault)) assert.ok(CARD(id).vault, `${id} is not a Vault card`);
    assert.ok(deck.howToPlay && deck.blurb && deck.plan);
  });

  test(`${deck.id} deck mirror: random play never throws`, () => {
    for (let seed = 1; seed <= MIRROR_GAMES; seed++) {
      const rng = mulberry(seed);
      const side = () => ({main: expand(deck.main), vault: expand(deck.vault)});
      const g = Game.create({decks: [side(), side()], seed, noLog: true});
      let steps = 0;
      while (!g.over && steps++ < MAX_STEPS) g.step(randomAnswer(g, rng));
      assert.ok(g.over || steps >= MAX_STEPS);
    }
  });
}
