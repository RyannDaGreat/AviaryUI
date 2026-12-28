// Validates the card pool: DSL problems, duplicate names, banned words, counts by faction/type/rarity.
// Usage: node tools/cardcheck.mjs [--text] [faction]   (--text prints the generated rules text of each card)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ALL_CARDS} from '../src/cards/index.js';
import {validateCard} from '../src/engine/validate.js';
import {cardText} from '../src/engine/text.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const words = fs.readFileSync(path.join(root, 'agents/ai_words.txt'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((w) => w.trim());
const banned = new RegExp('\\b(' + words.map((w) => (w.includes('.*') ? w : w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\w*')).join('|') + ')', 'i');

const showText = process.argv.includes('--text');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const counts = {faction: {}, type: {}, rarity: {}};
const names = new Map();
let problems = 0;
for (const d of ALL_CARDS) {
  if (only && d.faction !== only) continue;
  for (const e of validateCard(d)) { console.log('PROBLEM', e); problems++; }
  if (names.has(d.name)) { console.log('PROBLEM duplicate name', d.name, d.id, names.get(d.name)); problems++; }
  names.set(d.name, d.id);
  const lines = cardText(d);
  const hit = banned.exec(d.name + ' ' + lines.join(' ') + ' ' + (d.flavor || ''));
  if (hit) { console.log('PROBLEM banned word', hit[0], 'in', d.id); problems++; }
  counts.faction[d.faction] = (counts.faction[d.faction] || 0) + 1;
  counts.type[d.type] = (counts.type[d.type] || 0) + 1;
  counts.rarity[d.rarity] = (counts.rarity[d.rarity] || 0) + 1;
  if (showText) console.log(`[${d.faction}] ${d.name} ${d.cost || '-'} ${d.type}${d.pow !== undefined ? ` ${d.pow}/${d.tou}` : ''} ${d.rarity}\n      ${lines.join('\n      ')}`);
}
console.log('cards', ALL_CARDS.length, JSON.stringify(counts));
console.log('problems', problems);
process.exit(problems ? 1 : 0);
