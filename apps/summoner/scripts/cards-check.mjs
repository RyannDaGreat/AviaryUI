// Card lint and smoke test. Usage: node scripts/cards-check.mjs <card file or "all"> [games] [archetype]
//   node scripts/cards-check.mjs src/cards/tide.js 60
// Loads the card files (registering the cards), validates them, then plays random games between decks built from the
// archetype and reports exceptions and how often each card was activated or summoned.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {Game, allCards, subsets} from '../src/engine/index.js';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname);
const WORDS_FILE = path.join(SCRIPT_DIR, '../../../agents/ai_words.txt');
const STAT_STEP = 100;
const MAX_STEPS = 3000;
const [target, gamesArg, archArg] = process.argv.slice(2);
const games = Number(gamesArg ?? 40);

await import(pathToFileURL(path.resolve(target === 'all' ? 'src/cards/index.js' : target)).href);
const cards = allCards().filter(card => !archArg || card.arch === archArg);
const problems = [];
const bannedWords = readFileSync(WORDS_FILE, 'utf8').split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => line.trim());
const banned = new RegExp(`\\b(${bannedWords.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'i');

for (const card of cards) {
  const label = `${card.name} [${card.arch}]`;
  if (card.type === 'creature') {
    if (card.atk % STAT_STEP || card.def % STAT_STEP) problems.push(`${label}: ATK/DEF not a multiple of ${STAT_STEP}`);
    if (card.level < 1 || card.level > 12) problems.push(`${label}: level ${card.level}`);
  }
  const hit = (card.name + ' ' + card.text + ' ' + (card.flavor ?? '')).match(banned);
  if (hit) problems.push(`${label}: banned word "${hit[0]}"`);
  if (card.text.length > 330) problems.push(`${label}: text is ${card.text.length} characters (limit for the frame: 330)`);
  for (const e of card.effects) if (e.kind === 'activate' && !e.resolve && !(card.type === 'rite' && ['aura', 'gear', 'terrain'].includes(card.sub)) && card.sub !== 'lingering') problems.push(`${label}: activate effect without resolve`);
}

const count = (list, f) => list.filter(f).length;
console.log(`${cards.length} cards: ${count(cards, c => c.type === 'creature')} creatures, ${count(cards, c => c.type === 'rite')} rites, ${count(cards, c => c.type === 'ambush')} ambushes, ${count(cards, c => c.vault)} vault`);

const archetypes = [...new Set(cards.map(c => c.arch))];
const seenActivated = new Map(), seenSummoned = new Map();
const errors = [];

/** A random 40-card deck from an archetype's cards (two copies each, vault separate). */
function makeDeck(arch, rng) {
  const pool = cards.filter(c => c.arch === arch);
  const main = pool.filter(c => !c.vault).flatMap(c => [c.id, c.id]).sort(() => rng() - 0.5).slice(0, 40);
  const vault = pool.filter(c => c.vault).map(c => c.id).slice(0, 15);
  return {main, vault};
}
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function randomAnswer(g, rng) {
  const pend = g.s.pending;
  if (pend.type === 'menu') {
    const options = pend.options, nonPhase = options.map((a, i) => i).filter(i => options[i].type !== 'phase');
    return nonPhase.length && rng() < 0.92 ? nonPhase[Math.floor(rng() * nonPhase.length)] : Math.floor(rng() * options.length);
  }
  if (pend.kind === 'yesno') return rng() < 0.7;
  if (pend.kind === 'choice') return Math.floor(rng() * pend.options.length);
  const sets = subsets(pend.options, pend.min, pend.max, 300).filter(set => {
    if (!pend.sumLevel) return true;
    const sum = set.reduce((t, u) => t + g.level(u), 0);
    return pend.sumLevel.atLeast ? sum >= pend.sumLevel.target : sum === pend.sumLevel.target;
  });
  return sets[Math.floor(rng() * sets.length)];
}

let finished = 0, turns = 0;
for (let i = 0; i < games; i++) {
  const rng = mulberry(i + 1);
  const a = archetypes[i % archetypes.length], b = archetypes[Math.floor(rng() * archetypes.length)];
  const g = Game.create({decks: [makeDeck(a, rng), makeDeck(b, rng)], seed: i + 1});
  let steps = 0;
  try {
    while (!g.over && steps++ < MAX_STEPS) g.step(randomAnswer(g, rng));
  } catch (error) {
    errors.push(`game ${i} (${a} vs ${b}) step ${steps}: ${error.stack.split('\n').slice(0, 4).join(' | ')}`);
    continue;
  }
  if (g.over) finished++;
  turns += g.s.turn;
  for (const entry of g.s.log) {
    if (entry.kind === 'activate') seenActivated.set(g.def(entry.uid).id, (seenActivated.get(g.def(entry.uid).id) ?? 0) + 1);
    if (entry.kind === 'summon' && entry.uid !== undefined) seenSummoned.set(g.def(entry.uid).id, (seenSummoned.get(g.def(entry.uid).id) ?? 0) + 1);
  }
}

const never = cards.filter(c => c.effects.some(e => e.kind !== 'static' && e.kind !== 'replace') && !seenActivated.has(c.id) && !(c.type === 'creature' && seenSummoned.has(c.id) && c.effects.every(e => e.kind === 'trigger'))).map(c => c.name);
console.log(`games: ${games}, finished ${finished}, average last turn ${(turns / Math.max(1, games - errors.length)).toFixed(1)}`);
console.log(`cards whose effects never activated in random play (informational, check them with a scenario test): ${never.length ? never.join(', ') : 'none'}`);
console.log(`creatures never summoned: ${cards.filter(c => c.type === 'creature' && !seenSummoned.has(c.id)).map(c => c.name).join(', ') || 'none'}`);
if (problems.length) console.log(`LINT PROBLEMS (${problems.length}):\n  ${problems.join('\n  ')}`);
if (errors.length) console.log(`ENGINE ERRORS (${errors.length}):\n  ${errors.slice(0, 10).join('\n  ')}`);
process.exit(problems.length || errors.length ? 1 : 0);
