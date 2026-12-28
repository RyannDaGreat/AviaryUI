/**
 * Card data validation: catches typos in the DSL (unknown ops, selectors, filter keys, events) before a game
 * hits them. Returns a list of problem strings; an empty list means the card is well formed.
 */
import {OP_NAMES} from './effects.js';
import {KEYWORDS, splitKeyword, TYPES, RARITIES} from './cards.js';
import {cardText} from './text.js';

const FILTER_KEYS = new Set(['type', 'types', 'notType', 'sub', 'subs', 'notSub', 'color', 'colors', 'notColor', 'colorless', 'multicolor', 'faction', 'controller', 'owner', 'other', 'self', 'powMin', 'powMax', 'touMin', 'touMax', 'cmc', 'cmcMin', 'cmcMax', 'tapped', 'attacking', 'blocking', 'token', 'kw', 'noKw', 'damaged', 'counter', 'name', 'id', 'not', 'any', 'ids']);
const EVENTS = new Set(['etb', 'leaves', 'dies', 'attacks', 'blocks', 'blocked', 'dealsDamage', 'damaged', 'damagedPlayer', 'cast', 'draw', 'discard', 'gainLife', 'loseLife', 'step']);
const STEP_NAMES = new Set(['upkeep', 'draw', 'main1', 'combat_begin', 'main2', 'end']);
const ABILITY_TYPES = new Set(['static', 'trigger', 'activated', 'mana', 'replace', 'costmod', 'restrict']);
const TARGET_WHAT = new Set(['creature', 'permanent', 'player', 'any', 'spell', 'gy']);
const SELECTOR_KEYS = ['sel', 'to', 'who', 'a', 'b', 'of'];
const PLAIN_SELECTORS = new Set(['self', 'you', 'opp', 'eachPlayer', 'it', 'trigger', 'triggerPlayer', 'attached']);

/**
 * Query. Problems found in a normalized card definition.
 *
 * @param {object} def - from `cardDef`
 * @returns {string[]} empty when the card is fine
 * @example validateCard(cardDef('some_card')) // []
 */
export function validateCard(def) {
  const errs = [];
  const err = (m) => errs.push(`${def.id}: ${m}`);
  if (!TYPES.includes(def.type)) err('bad type');
  if (!RARITIES.includes(def.rarity)) err('bad rarity ' + def.rarity);
  if (def.type === 'creature' && (typeof def.pow !== 'number' || typeof def.tou !== 'number')) err('creature needs pow and tou');
  if (def.type !== 'creature' && (def.pow !== undefined || def.tou !== undefined)) err('only creatures have pow/tou');
  if ((def.type === 'instant' || def.type === 'ritual') && !def.effect && !def.modes) err('spell needs effect or modes');
  if (def.type === 'spring' && def.cost) err('springs have no cost');
  if (def.type !== 'spring' && def.type !== 'creature' && !def.token && !def.cost && def.cost !== '0') err('missing cost');
  for (const k of def.kw) {
    const [name] = splitKeyword(k);
    if (!KEYWORDS[name]) err('unknown keyword ' + k);
  }
  const specs = def.attach ? [def.attach] : def.targets || [];
  if (def.targets) for (const s of def.targets) checkSpec(s, err);
  if (def.attach) checkSpec(def.attach, err);
  if (def.effect) checkOps(def.effect, specs.length, err);
  if (def.modes) for (const m of def.modes) {
    if (!m.label || !m.effect) err('mode needs label and effect');
    for (const s of m.targets || []) checkSpec(s, err);
    if (m.effect) checkOps(m.effect, (m.targets || []).length, err);
  }
  if (def.kicker && !def.kicker.cost) err('kicker needs cost');
  for (const ab of def.abilities) {
    if (ab.keyword) continue;
    if (!ABILITY_TYPES.has(ab.type)) {
      err('bad ability type ' + ab.type);
      continue;
    }
    const abSpecs = ab.targets || [];
    for (const s of abSpecs) checkSpec(s, err);
    if (ab.type === 'trigger') {
      if (!EVENTS.has(ab.on)) err('bad trigger event ' + ab.on);
      if (ab.on === 'step' && !STEP_NAMES.has(ab.step)) err('bad trigger step ' + ab.step);
      if (ab.subject && ab.subject !== 'self') checkFilter(ab.subject, err);
      checkOps(ab.effect || [], abSpecs.length, err);
    }
    if (ab.type === 'activated') {
      if (!ab.effect) err('activated needs effect');
      if (!ab.cost) err('activated needs cost');
      checkOps(ab.effect || [], abSpecs.length, err);
    }
    if (ab.type === 'static' && ab.affects && typeof ab.affects === 'object') checkFilter(ab.affects, err);
    if (ab.type === 'static' && !ab.parts.length) err('static ability does nothing');
    if (ab.type === 'costmod' && ab.filter) checkFilter(ab.filter, err);
    if (ab.type === 'replace' && ab.instead) checkOps(ab.instead, 0, err);
  }
  const text = cardText(def).join(' ');
  if (text.includes('???')) err('text generator could not describe: ' + text);
  return errs;
}

function checkSpec(s, err) {
  if (!TARGET_WHAT.has(s.what)) err('bad target kind ' + s.what);
  if (s.filter) checkFilter(s.filter, err);
}

function checkFilter(f, err) {
  for (const k of Object.keys(f)) if (!FILTER_KEYS.has(k)) err('unknown filter key ' + k);
  if (f.not) checkFilter(f.not, err);
  if (f.any) for (const g of f.any) checkFilter(g, err);
}

function checkSel(sel, nSpecs, err) {
  if (typeof sel === 'string') {
    const m = /^t(\d)$/.exec(sel);
    if (m) {
      if (+m[1] >= nSpecs) err(`selector ${sel} but only ${nSpecs} target specs`);
    } else if (!PLAIN_SELECTORS.has(sel)) err('unknown selector ' + sel);
  } else if (sel && typeof sel === 'object') {
    if (sel.all) checkFilter(sel.all, err);
    else if (sel.gy) checkFilter(sel.gy.filter || {}, err);
    else err('bad selector ' + JSON.stringify(sel));
  }
}

function checkOps(ops, nSpecs, err) {
  for (const op of ops) {
    if (!OP_NAMES.has(op.op)) {
      err('unknown op ' + op.op);
      continue;
    }
    for (const k of SELECTOR_KEYS) if (op[k] !== undefined && !(k === 'to' && (op.op === 'tutor' || op.op === 'dig'))) checkSel(op[k], nSpecs, err);
    if (op.filter) checkFilter(op.filter, err);
    if (op.op === 'token' && !op.tdef) err('token op without token');
    if (op.op === 'if' && (!op.cond || !op.then)) err('if needs cond and then');
    for (const key of ['then', 'else', 'do', 'effect']) if (Array.isArray(op[key])) checkOps(op[key], nSpecs, err);
    if (op.op === 'choose') for (const o of op.options) checkOps(o.do, nSpecs, err);
  }
}
