/**
 * Rules-text generator. Card text is generated from the card's data so it always matches what the engine does.
 * Mana appears as `{2}{F}{F}` tokens and the tap symbol as `{TAP}`; the UI turns those into symbols.
 */
import {KEYWORDS, splitKeyword} from './cards.js';
import {COLOR_NAMES} from './mana.js';

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/**
 * Pure function. Cost string to mana tokens.
 *
 * @example manaTokens('2FF') // '{2}{F}{F}'
 */
export function manaTokens(s) {
  const m = /^(\d*)([A-Z]*)$/.exec(s || '');
  if (!m) return s;
  let out = m[1] && m[1] !== '0' ? `{${m[1]}}` : '';
  for (const ch of m[2]) out += `{${ch}}`;
  return out || '{0}';
}

/**
 * Pure function. "a"/"an" article.
 *
 * @example article('Ember creature') // 'an Ember creature'
 */
const article = (w) => (w.startsWith('other ') ? 'another ' + w.slice(6) : (/^[AEIOUaeiou]/.test(w) ? 'an ' : 'a ') + w);

/**
 * Pure function. Capitalizes the first letter.
 *
 * @example cap('draw a card') // 'Draw a card'
 */
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Pure function. Noun phrase for an object filter.
 *
 * @param {object} [f]
 * @param {boolean} [plural]
 * @returns {string}
 * @example filterNoun({type: 'creature', controller: 'opp', powMax: 2}) // 'creature an opponent controls with power 2 or less'
 */
export function filterNoun(f = {}, plural = false) {
  const pre = [];
  if (f.other) pre.push('other');
  if (f.tapped === true) pre.push('tapped');
  if (f.tapped === false) pre.push('untapped');
  if (f.attacking) pre.push('attacking');
  if (f.blocking) pre.push('blocking');
  if (f.token === true) pre.push('token');
  if (f.token === false) pre.push('nontoken');
  if (f.damaged) pre.push('damaged');
  if (f.color) pre.push(COLOR_NAMES[f.color]);
  if (f.colors) pre.push(f.colors.map((c) => COLOR_NAMES[c]).join(' or '));
  if (f.notColor) pre.push('non-' + COLOR_NAMES[f.notColor]);
  if (f.colorless) pre.push('colourless');
  if (f.multicolor) pre.push('two-colour');
  if (f.sub) pre.push(f.sub);
  if (f.subs) pre.push(f.subs.join(' or '));
  if (f.notSub) pre.push('non-' + f.notSub);
  if (f.notType) pre.push('non' + f.notType);
  let noun = f.type && f.type !== '*' ? f.type : f.types ? f.types.join(' or ') : 'permanent';
  if (f.sub || f.subs) noun = f.type && f.type !== '*' ? f.type : 'creature';
  if (f.name) noun = f.name;
  let s = [...pre, noun].filter(Boolean).join(' ');
  if (plural) s = pluralize(s);
  const post = [];
  if (f.controller === 'you') post.push('you control');
  if (f.controller === 'opp') post.push(plural ? 'your opponents control' : 'an opponent controls');
  if (f.owner === 'you') post.push('you own');
  if (f.powMax !== undefined) post.push(`with power ${f.powMax} or less`);
  if (f.powMin !== undefined) post.push(`with power ${f.powMin} or more`);
  if (f.touMax !== undefined) post.push(`with toughness ${f.touMax} or less`);
  if (f.touMin !== undefined) post.push(`with toughness ${f.touMin} or more`);
  if (f.cmc !== undefined) post.push(`with cost ${f.cmc}`);
  if (f.cmcMax !== undefined) post.push(`with cost ${f.cmcMax} or less`);
  if (f.cmcMin !== undefined) post.push(`with cost ${f.cmcMin} or more`);
  if (f.kw) post.push(`with ${KEYWORDS[f.kw] ? KEYWORDS[f.kw].name : f.kw}`);
  if (f.noKw) post.push(`without ${KEYWORDS[f.noKw] ? KEYWORDS[f.noKw].name : f.noKw}`);
  if (f.counter) post.push(`with a ${counterName(f.counter)} counter`);
  if (f.any) post.push('(' + f.any.map((g) => filterNoun(g)).join(' or ') + ')');
  return [s, ...post].join(' ');
}

/**
 * Pure function. Plural of a noun phrase's last word of type names.
 *
 * @example pluralize('Penguin creature') // 'Penguin creatures'
 */
function pluralize(s) {
  if (/ (Penguin|Seal|Orca|Skua|Krill|Squid|Whale|Walrus|Golem|Wyrm|Spirit|Imp|Crab|Eel|Fox|Wolf|Bear)$/.test(' ' + s)) return s;
  if (/ch$|s$|x$/.test(s)) return s + 'es';
  if (/y$/.test(s) && !/[aeiou]y$/.test(s)) return s.slice(0, -1) + 'ies';
  return s + 's';
}

/** Pure function. Display name of a counter kind. */
function counterName(k) {
  return k === 'p1' ? '+1/+1' : k === 'm1' ? '-1/-1' : k;
}

/**
 * Pure function. Text for a target spec ("target creature an opponent controls").
 *
 * @example specText({what: 'creature', filter: {controller: 'opp'}}) // 'target creature an opponent controls'
 */
export function specText(spec) {
  const up = spec.min === 0 ? 'up to one ' : 'target ';
  switch (spec.what) {
    case 'creature': return up + filterNoun({type: 'creature', ...spec.filter});
    case 'permanent': return up + filterNoun(spec.filter || {});
    case 'player': return spec.who === 'opp' ? 'target opponent' : spec.who === 'you' ? 'you' : 'target player';
    case 'any': return up.replace('target ', 'any ') .replace('any ', 'any target');
    case 'spell': return up + 'spell' + (spec.filter ? ' ' + filterNoun({type: '*', ...spec.filter}).replace(/^permanent ?/, '') : '');
    case 'gy': return up + (spec.filter ? filterNoun({type: spec.filter.type || '*', ...spec.filter}).replace(/permanent/, 'card') + ' card' : 'card') + ` in ${spec.owner === 'you' ? 'your' : spec.owner === 'opp' ? 'an opponent\'s' : 'a'} graveyard`;
    default: return 'target';
  }
}

/**
 * Pure function. Possessive of a noun phrase.
 *
 * @example poss('it') // 'its'
 * @example poss('target creature') // "target creature's"
 */
const poss = (t) => (t === 'it' ? 'its' : `${t}'s`);

/**
 * Pure function. An amount of something: a plain number reads "3 damage"; a computed amount reads "damage equal to the number of ...".
 *
 * @example amountText(3, 'damage') // '3 damage'
 * @example amountText({count: {type: 'creature'}}, 'life') // 'life equal to the number of creatures'
 */
function amountText(v, noun) {
  return typeof v === 'number' || (v && (v.x !== undefined || v.kicked)) ? `${valText(v)} ${noun}` : `${noun} equal to ${valText(v)}`;
}

/**
 * Pure function. Text for a value expression.
 *
 * @example valText({count: {type: 'creature', controller: 'you'}}) // 'the number of creatures you control'
 * @example valText({x: 1}) // 'X'
 */
export function valText(v) {
  if (typeof v === 'number') return String(v);
  if (v === undefined) return '0';
  const mul = v.mul && v.mul !== 1 ? `${valText(v.mul)} times ` : '';
  const add = v.add !== undefined && !Array.isArray(v.add) ? ` plus ${valText(v.add)}` : '';
  let r;
  if (v.x !== undefined) r = v.x === 1 ? 'X' : `${v.x}X`;
  else if (v.count) r = `the number of ${filterNoun(v.count, true)}`;
  else if (v.life) r = v.life === 'opp' ? "your opponent's life total" : 'your life total';
  else if (v.hand) r = v.hand === 'opp' ? 'the cards in your opponent\'s hand' : 'the cards in your hand';
  else if (v.lib) r = 'the cards in the library';
  else if (v.gy) r = `the number of ${v.gy.filter ? filterNoun({type: v.gy.filter.type || '*', ...v.gy.filter}, true).replace('permanents', 'cards') : 'cards'} in ${v.gy.who === 'opp' ? "your opponent's" : v.gy.who === 'each' ? 'all' : 'your'} graveyard${v.gy.who === 'each' ? 's' : ''}`;
  else if (v.pow) r = `${poss(selText(v.pow))} power`;
  else if (v.tou) r = `${poss(selText(v.tou))} toughness`;
  else if (v.cmc) r = `${poss(selText(v.cmc))} cost`;
  else if (v.ev) r = `the ${v.ev}`;
  else if (v.sumPow) r = `the total power of ${filterNoun(v.sumPow, true)}`;
  else if (v.counters) r = `the number of ${counterName(v.counters.kind)} counters on ${selText(v.counters.sel)}`;
  else if (v.cast) r = 'the spells cast this turn';
  else if (v.drawn) r = 'the cards drawn this turn';
  else if (v.kicked) r = `${valText(v.kicked[0])} (${valText(v.kicked[1])} if kicked)`;
  else if (Array.isArray(v.add)) r = v.add.map(valText).join(' plus ');
  else if (v.max) r = `the greater of ${v.max.map(valText).join(' and ')}`;
  else if (v.min) r = `the lesser of ${v.min.map(valText).join(' and ')}`;
  else if (v.prod) r = v.prod.map(valText).join(' times ');
  else if (v.half !== undefined) r = `half of ${valText(v.half)}, rounded down`;
  else if (v.halfUp !== undefined) r = `half of ${valText(v.halfUp)}, rounded up`;
  else if (v.neg !== undefined) r = `minus ${valText(v.neg)}`;
  else if (v.turn) r = 'the turn number';
  else r = '???';
  return mul + r + add;
}

/**
 * Pure function. Text for a selector, with the card's target specs for `tN`.
 *
 * @example selText('t0', [{what: 'creature'}]) // 'target creature'
 */
function selText(sel, specs = [], ctx = {}) {
  if (typeof sel === 'string') {
    switch (sel) {
      case 'self': return ctx.selfName || 'this permanent';
      case 'you': return 'you';
      case 'opp': return 'each opponent';
      case 'eachPlayer': return 'each player';
      case 'it': return 'it';
      case 'trigger': return 'that creature';
      case 'triggerPlayer': return 'that player';
      case 'attached': return 'the attached creature';
      default: {
        const m = /^t(\d)$/.exec(sel);
        if (m) {
          const sp = specs[+m[1]];
          if (!sp) return 'it';
          if (ctx.seen && ctx.seen.has(sel)) return 'it';
          if (ctx.seen) ctx.seen.add(sel);
          const seen = specs.slice(0, +m[1]).filter((x) => JSON.stringify(x) === JSON.stringify(sp)).length;
          return (seen ? 'another ' : '') + specText(sp).replace(/^target /, seen ? '' : 'target ');
        }
        return '???';
      }
    }
  }
  if (sel.all) return 'each ' + filterNoun(sel.all);
  if (sel.gy) return `each ${filterNoun({type: '*', ...sel.gy.filter})} in graveyards`;
  return '???';
}

/** Pure function. Who-phrase: "you", "each opponent", "target player". */
function whoText(w, specs) {
  return selText(w || 'you', specs);
}

/** Pure function. Subject phrase with trailing space, empty for "you" (imperative): "", "each opponent ". */
const subj = (w, specs) => (w === undefined || w === 'you' ? '' : whoText(w, specs) + ' ');

/** Pure function. "a card" / "3 cards". */
const cards = (v) => (valText(v) === '1' ? 'a card' : `${valText(v)} cards`);

/** Pure function. Verb agreement: "you draw", "each opponent draws". */
const verb = (who, v) => (who === 'you' || who === undefined ? v : v.endsWith('s') || v.endsWith('ch') ? v + 'es' : v === 'lose' ? 'loses' : v + 's');

/**
 * Pure function. Text for one effect op as a clause ("deal 3 damage to target creature").
 *
 * @param {object} op
 * @param {object[]} specs - the target specs the op's `tN` selectors refer to
 * @param {object} [ctx] - `{selfName}`
 * @returns {string}
 * @example opText({op: 'damage', to: 't0', n: 3}, [{what: 'any'}]) // 'deal 3 damage to any target'
 */
export function opText(op, specs = [], ctx = {}) {
  const S = (s) => selText(s, specs, ctx);
  const n = (v, unit, plural) => `${valText(v)} ${unit}${valText(v) === '1' ? '' : plural || 's'}`;
  switch (op.op) {
    case 'damage': return `deal ${amountText(op.n, 'damage')} to ${S(op.to)}`;
    case 'gain': return `${subj(op.who, specs)}${verb(op.who, 'gain')} ${amountText(op.n, 'life')}`;
    case 'lose': return `${subj(op.who || 'opp', specs)}${verb(op.who || 'opp', 'lose')} ${amountText(op.n, 'life')}`;
    case 'draw': return `${subj(op.who, specs)}${verb(op.who, 'draw')} ${cards(op.n === undefined ? 1 : op.n)}`;
    case 'discard': {
      const who = op.who || 'you';
      const what = op.n === 'all' ? 'their hand' : cards(op.n === undefined ? 1 : op.n) + (op.filter ? ' (' + filterNoun(op.filter) + ')' : '');
      if (op.chooser === 'you' && who !== 'you') return `look at ${S(who)}'s hand; they discard ${what} of your choice`;
      return `${subj(who, specs)}${verb(who, 'discard')} ${what}${op.random ? ' at random' : ''}`;
    }
    case 'mill': return `${subj(op.who || 'opp', specs)}${verb(op.who || 'opp', 'put')} the top ${n(op.n, 'card')} of their library into their graveyard`;
    case 'scry': return `look at the top ${n(op.n, 'card')} of your library, then put any of them on the bottom`;
    case 'dig': return `look at the top ${valText(op.n)} cards of your library. Put ${op.count && op.count > 1 ? NUMBER_WORDS[op.count] : 'a'} ${filterNoun(op.filter || {}, false)} card${op.count > 1 ? 's' : ''} from among them into your ${op.to || 'hand'} and the rest ${op.rest === 'graveyard' ? 'into your graveyard' : 'on the bottom'}`;
    case 'tutor': return `search your library for ${article(filterNoun(op.filter || {}))} card, put it ${op.to === 'battlefield' ? 'onto the battlefield' + (op.tapped ? ' tapped' : '') : op.to === 'top' ? 'on top of your library' : 'into your hand'}, then shuffle`;
    case 'return': return `return ${S(op.sel || 'it')} ${op.zone === 'battlefield' ? 'to the battlefield' : op.zone === 'library' ? 'to your library' : "to its owner's hand"}`;
    case 'tuck': return `put ${S(op.sel)} on the ${op.pos === 'bottom' ? 'bottom' : 'top'} of its owner's library`;
    case 'destroy': return `destroy ${S(op.sel)}`;
    case 'exile': return `exile ${S(op.sel)}`;
    case 'bounce': return `return ${S(op.sel)} to its owner's hand`;
    case 'sacrifice':
      if (op.sel) return `sacrifice ${S(op.sel)}`;
      return `${subj(op.who || 'opp', specs)}${verb(op.who || 'opp', 'sacrifice')} ${op.n > 1 ? NUMBER_WORDS[op.n] : article(filterNoun(op.filter || {}))}`;
    case 'tap': return `tap ${S(op.sel)}`;
    case 'untap': return `untap ${S(op.sel)}`;
    case 'freeze': return `tap ${S(op.sel)}. It does not untap during its controller's next untap step`;
    case 'counters': {
      const k = counterName(op.kind || 'p1');
      const c = op.n === undefined ? 1 : op.n;
      return typeof c === 'number' && c < 0 ? `remove ${n(-c, k + ' counter')} from ${S(op.sel || 'self')}` : `put ${valText(c) === '1' ? 'a' : valText(c)} ${k} counter${valText(c) === '1' ? '' : 's'} on ${S(op.sel || 'self')}`;
    }
    case 'token': {
      const t = op.token;
      const cnt = op.n === undefined ? 1 : op.n;
      const colors = (t.colors || []).map((c) => COLOR_NAMES[c]).join(' and ');
      const kw = (t.kw || []).map(kwName).join(' and ');
      return `create ${typeof cnt === 'number' ? (cnt === 1 ? 'a' : NUMBER_WORDS[cnt] || cnt) : valText(cnt)} ${t.pow}/${t.tou} ${colors ? colors + ' ' : ''}${(t.subtypes || []).join(' ')} creature token${cnt === 1 ? '' : 's'}${kw ? ' with ' + kw : ''} named ${t.name}`.replace(/  +/g, ' ');
    }
    case 'pump': {
      const parts = [];
      if (op.pow || op.tou) parts.push(`gets ${sign(op.pow)}/${sign(op.tou)}`);
      if (op.kw && op.kw.length) parts.push(`gains ${op.kw.map(kwName).join(' and ')}`);
      const who = S(op.to || op.sel);
      const plural = selIsPlural(op.to || op.sel) && !/^each /i.test(who);  // "each creature" is singular
      return `${who} ${parts.join(' and ')}${op.until === 'forever' ? '' : ' until end of turn'}`.replace(/(?:gets|gains)/g, (m) => (plural ? (m === 'gets' ? 'get' : 'gain') : m));
    }
    case 'grant': return `${S(op.sel)} gains ${(op.kw || []).map(kwName).join(' and ')}${op.until === 'forever' ? '' : ' until end of turn'}`;
    case 'setPT': return `${S(op.sel)} becomes ${op.pow}/${op.tou}${op.until === 'forever' ? '' : ' until end of turn'}`;
    case 'continuous': return `${S(op.sel)} ${continuousText(op)}${op.until === 'forever' ? '' : ' until end of turn'}`;
    case 'control': return `gain control of ${S(op.sel)}${op.until === 'forever' ? '' : ' until end of turn'}`;
    case 'becomeCopy': return `${S(op.sel)} becomes a copy of ${S(op.of)}`;
    case 'replaceFor': return `${op.sel ? S(op.sel) : 'you'}: ${replText(op.repl)} this turn`;
    case 'fight': return `${S(op.a)} fights ${S(op.b)}`;
    case 'counter': return `counter ${S(op.sel)}`;
    case 'counterUnless': return `counter ${S(op.sel)} unless its controller pays ${manaTokens(String(valText(op.pay)))}`;
    case 'mana': return `add ${manaTokens(op.produce)}`;
    case 'extraTurn': return 'take an extra turn after this one';
    case 'extraSpring': return `you may play ${op.n > 1 ? NUMBER_WORDS[op.n] : 'an'} additional spring this turn`;
    case 'shuffle': return `${subj(op.who, specs)}${verb(op.who, 'shuffle')} ${op.who === 'you' || !op.who ? 'your' : 'their'} library`;
    case 'delayed': return `at the beginning of ${op.when === 'end' ? 'the next end step' : 'your next upkeep'}, ${effectText(op.effect, specs, ctx)}`;
    case 'attach': return `attach ${S(op.sel || 'self')} to ${S(op.to)}`;
    case 'loseGame': return `${S(op.who || 'opp')} loses the game`;
    case 'note': return op.text;
    case 'if': {
      const th = effectText(op.then, specs, ctx);
      const el = op.else ? effectText(op.else, specs, ctx) : '';
      return `if ${condText(op.cond)}, ${th}${el ? `. Otherwise, ${el}` : ''}`;
    }
    case 'repeat': return `${effectText(op.do, specs, ctx)} ${valText(op.n)} times`;
    case 'forEach': return `for each ${S(op.sel).replace(/^each /, '')}, ${effectText(op.do, specs, ctx)}`;
    case 'may': return `you may ${effectText(op.do, specs, ctx)}`;
    case 'choose': return 'choose one: ' + op.options.map((o) => `${o.label} (${effectText(o.do, specs, ctx)})`).join('; ');
    case 'unlessPays': return `${effectText(op.do, specs, ctx)} unless your opponent pays ${manaTokens(String(valText(op.pay)))}`;
    default: return '???' + op.op;
  }
}

const selIsPlural = (sel) => typeof sel === 'object' && !!sel.all;

/** Pure function. "+2/+1", "-1/-1", "+0/+3". */
const sign = (v) => {
  const t = typeof v === 'number' ? v : v === undefined ? 0 : NaN;
  if (Number.isNaN(t)) return '+' + valText(v);
  return (t >= 0 ? '+' : '-') + Math.abs(t);
};

/** Pure function. Display text of one keyword string. */
export function kwName(k) {
  const [name, param] = splitKeyword(k);
  const d = KEYWORDS[name];
  if (!d) return k;
  if (name === 'shield') return `${d.name} ${COLOR_NAMES[param] || param}`;
  if (name === 'recycle' || name === 'revive') return `${d.name} ${manaTokens(param)}`;
  return param !== undefined ? `${d.name} ${param}` : d.name;
}

/** Pure function. Text for static-style continuous fields. */
function continuousText(o) {
  const parts = [];
  if (o.pow !== undefined || o.tou !== undefined) parts.push(`gets ${sign(o.pow)}/${sign(o.tou)}`);
  if (o.kw && o.kw.length) parts.push(`has ${o.kw.map(kwName).join(' and ')}`);
  if (o.lose) parts.push('loses all abilities');
  if (o.setPow !== undefined) parts.push(`has base power and toughness ${valText(o.setPow)}/${valText(o.setTou)}`);
  if (o.addTypes) parts.push(`is also ${article(o.addTypes.join(' '))}`);
  if (o.addSubtypes) parts.push(`is also ${article(o.addSubtypes.join(' '))}`);
  if (o.setColors) parts.push(`is ${o.setColors.map((c) => COLOR_NAMES[c]).join(' and ')}`);
  if (o.switch) parts.push("has its power and toughness switched");
  if (o.copyOf) parts.push('is a copy of another card');
  return parts.join(' and ');
}

/** Pure function. Text for a replacement effect. */
function replText(r) {
  const who = r.who === 'you' ? 'you' : r.who === 'opp' ? 'an opponent' : 'a player';
  switch (r.event) {
    case 'damage': {
      const tgt = r.subject === 'self' ? 'this creature' : r.who ? who : r.subject ? article(filterNoun(r.subject)) : 'a creature or player';
      const src = r.source ? ` from ${article(filterNoun(r.source))}` : '';
      const comb = r.combat === true ? ' combat' : r.combat === false ? ' noncombat' : '';
      if (r.prevent === true) return `prevent all${comb} damage that would be dealt to ${tgt}${src}`;
      if (typeof r.prevent === 'number') return `if${comb} damage would be dealt to ${tgt}${src}, prevent ${r.prevent} of it`;
      if (r.halve) return `if${comb} damage would be dealt to ${tgt}${src}, it is halved (rounded down)`;
      if (r.double) return `if${comb} damage would be dealt to ${tgt}${src}, it is doubled`;
      if (r.plus) return `if${comb} damage would be dealt to ${tgt}${src}, it is that much plus ${r.plus}`;
      return 'replace damage';
    }
    case 'dies': return `if ${r.subject === 'self' ? 'this creature' : article(filterNoun(r.subject || {type: 'creature'}))} would die, ${r.to === 'hand' ? "return it to its owner's hand" : r.to === 'library' ? 'put it into its owner\'s library' : 'exile it'} instead`;
    case 'toGraveyard': return `if ${r.subject === 'self' ? 'this card' : article(filterNoun(r.subject || {}))} would be put into a graveyard, exile it instead`;
    case 'draw': return `if ${who} would draw a card, ${r.prevent ? 'they do not' : effectText(r.instead || [], [], {})}`;
    case 'gain': return `if ${who} would gain life, ${r.prevent ? 'they do not' : r.double ? 'they gain twice that much instead' : r.plus ? `they gain ${r.plus} more` : 'change it'}`;
    case 'lose': return `if ${who} would lose life, ${r.prevent ? 'they do not' : r.halve ? 'they lose half that much, rounded down, instead' : r.plus ? `they lose ${r.plus} more` : 'change it'}`;
    case 'enter': return `${r.subject === 'self' ? 'this permanent' : filterNoun(r.subject || {}, true)} enter${r.subject === 'self' ? 's' : ''} ${r.tapped ? 'tapped' : ''}${r.counters ? ' with ' + Object.entries(r.counters).map(([k, v]) => `${v} ${counterName(k)} counter${v > 1 ? 's' : ''}`).join(' and ') : ''}`.trim();
    case 'destroy': return `if ${r.subject === 'self' ? 'this creature' : article(filterNoun(r.subject || {}))} would be destroyed, ${r.regenerate ? 'tap it, remove all damage from it, and remove it from combat instead' : 'it is not'}`;
    default: return 'replacement';
  }
}

/** Pure function. Text for a condition. */
export function condText(c) {
  if (c.all) return c.all.map(condText).join(' and ');
  if (c.any) return c.any.map(condText).join(' or ');
  if (c.not) return `not (${condText(c.not)})`;
  const cmp = (arr, op) => `${valText(arr[0])} ${op} ${valText(arr[1])}`;
  if (c.gte) return cmp(c.gte, 'is at least');
  if (c.lte) return cmp(c.lte, 'is at most');
  if (c.gt) return cmp(c.gt, 'is more than');
  if (c.lt) return cmp(c.lt, 'is less than');
  if (c.eq) return cmp(c.eq, 'is');
  if (c.has) return `you control ${c.n > 1 ? NUMBER_WORDS[c.n] + ' or more ' + filterNoun(c.has, true) : article(filterNoun(c.has))}`;
  if (c.kicked) return 'this spell was kicked';
  if (c.myTurn) return 'it is your turn';
  if (c.step) return `it is the ${c.step} step`;
  if (c.targetIs) return `the target is ${article(filterNoun(c.targetIs))}`;
  return '???';
}

/** Pure function. A list of ops as one sentence-ish text joined with ", then" / ". ". */
export function effectText(ops, specs = [], ctx = {}) {
  const c = {...ctx, seen: new Set()};
  return ops.map((o) => opText(o, specs, c)).join(', then ');
}

/** Pure function. Ops as capitalized sentences ("Deal 3 damage to target creature. It gains Rush.") without the final period. */
export function effectSentences(ops, specs = [], ctx = {}) {
  const c = {...ctx, seen: new Set()};
  return ops.map((o) => cap(opText(o, specs, c))).join('. ');
}

/** Pure function. Text for the trigger condition ("When this enters"). */
function triggerHead(ab, ctx) {
  const selfWord = ctx.selfName || 'this permanent';
  const subj = ab.subject === undefined || ab.subject === 'self' ? selfWord : article(filterNoun(ab.subject));
  const who = ab.who === 'opp' ? 'an opponent' : ab.who === 'any' ? 'a player' : 'you';
  switch (ab.on) {
    case 'etb': return `When ${subj} enters`;
    case 'leaves': return `When ${subj} leaves the battlefield`;
    case 'dies': return `When ${subj} dies`;
    case 'attacks': return `Whenever ${subj} attacks`;
    case 'blocks': return `Whenever ${subj} blocks`;
    case 'blocked': return `Whenever ${subj} becomes blocked`;
    case 'dealsDamage': return `Whenever ${subj} deals ${ab.combat ? 'combat ' : ''}damage${ab.toPlayer ? ' to a player' : ''}`;
    case 'damaged': return `Whenever ${subj} is dealt damage`;
    case 'damagedPlayer': return `Whenever ${who} ${who === 'you' ? 'are' : 'is'} dealt damage`;
    case 'cast': return `Whenever ${who} cast${who === 'you' ? '' : 's'} ${ab.subject ? article(filterNoun(ab.subject)) : 'a'} spell`;
    case 'draw': return `Whenever ${who} draw${who === 'you' ? '' : 's'} a card`;
    case 'discard': return `Whenever ${who} discard${who === 'you' ? '' : 's'} a card`;
    case 'gainLife': return `Whenever ${who} gain${who === 'you' ? '' : 's'} life`;
    case 'loseLife': return `Whenever ${who} lose${who === 'you' ? '' : 's'} life`;
    case 'step': {
      const names = {upkeep: 'upkeep', draw: 'draw step', main1: 'first main phase', main2: 'second main phase', combat_begin: 'combat', end: 'end step'};
      const owner = ab.whose === 'opp' ? "each opponent's" : ab.whose === 'each' ? "each player's" : 'your';
      return `At the beginning of ${owner} ${names[ab.step] || ab.step}`;
    }
    default: return 'When ???';
  }
}

/**
 * Pure function. Text of one ability (not keyword-generated ones).
 *
 * @param {object} ab
 * @param {{selfName?: string}} [ctx]
 * @returns {string}
 */
export function abilityText(ab, ctx = {}) {
  const specs = ab.targets || [];
  switch (ab.type) {
    case 'trigger': {
      const body = effectSentences(ab.effect, specs, ctx).replace(/^(.)/, (m) => m.toLowerCase());
      const head = triggerHead(ab, ctx);
      const tgt = specs.length ? '' : '';
      return `${head}, ${ab.cond ? 'if ' + condText(ab.cond) + ', ' : ''}${body}${tgt}.`;
    }
    case 'activated': {
      const c = ab.cost || {};
      const parts = [];
      if (c.mana) parts.push(manaTokens(c.mana));
      if (c.tap) parts.push('{TAP}');
      if (c.sacSelf) parts.push('Sacrifice ' + (ctx.selfName || 'this permanent'));
      if (c.sac) parts.push(`Sacrifice ${article(filterNoun(c.sac.filter || {}))}`);
      if (c.discard) parts.push(`Discard ${c.discard.n > 1 ? NUMBER_WORDS[c.discard.n] + ' cards' : 'a card'}`);
      if (c.discardSelf) parts.push('Discard this card');
      if (c.exileSelf) parts.push('Exile this card from your graveyard');
      if (c.life) parts.push(`Pay ${c.life} life`);
      if (c.removeCounter) parts.push(`Remove ${(c.removeCounter.n || 1) > 1 ? c.removeCounter.n : 'a'} ${counterName(c.removeCounter.kind)} counter${(c.removeCounter.n || 1) > 1 ? 's' : ''} from this`);
      const zone = ab.zone === 'graveyard' ? ' (from your graveyard)' : ab.zone === 'hand' ? ' (from your hand)' : '';
      const lim = ab.timing === 'sorcery' ? ' Activate only at sorcery speed.' : '';
      const per = ab.limit ? ` Activate only ${ab.limit === 1 ? 'once' : NUMBER_WORDS[ab.limit] + ' times'} each turn.` : '';
      return `${parts.join(', ')}${zone}: ${effectSentences(ab.effect, specs, ctx)}.${lim}${per}`;
    }
    case 'mana': return `{TAP}: Add ${ab.produces.length === 5 ? 'one energy of any colour' : ab.produces.map((c) => `{${c}}`).join(' or ')}${ab.amount > 1 ? ' ' + ab.amount + ' times' : ''}.`.replace('Add {', 'Add {');
    case 'static': {
      const aff = ab.affects === 'attached' ? 'Attached creature' : ab.affects === 'self' || ab.affects === undefined ? cap(ctx.selfName || 'this creature') : cap('each ' + filterNoun(ab.affects).replace(/^each /, ''));
      const plural = ab.affects && typeof ab.affects === 'object';
      let body = continuousText(ab);
      if (plural) body = body.replace(/also an? /g, 'also ').replace(/\bgets\b/g, 'get').replace(/\bhas\b/g, 'have').replace(/\bis\b/g, 'are').replace(/\bloses\b/g, 'lose');
      const line = plural ? aff.replace(/^Each (.*)$/, (_, rest) => cap(allPlural(rest))) : aff;
      return `${line} ${body}${ab.cond ? ' as long as ' + condText(ab.cond) : ''}.`;
    }
    case 'replace': return cap(replText(ab)) + '.';
    case 'costmod': {
      const who = (ab.who || 'you') === 'you' ? 'Spells you cast' : (ab.who === 'opp' ? 'Spells your opponents cast' : 'Spells');
      const what = ab.filter && Object.keys(ab.filter).length ? ` (${filterNoun(ab.filter)})` : '';
      return `${who}${what} cost ${manaTokens(String(ab.reduce || ab.add))} ${ab.reduce ? 'less' : 'more'} to cast.`.replace(/^Spells you cast \(creature\)/, 'Creature spells you cast');
    }
    case 'restrict': {
      const who = (ab.who || 'opp') === 'opp' ? 'Your opponents' : ab.who === 'you' ? 'You' : 'Players';
      if (ab.what === 'spring') return `${who} cannot play springs.`;
      if (ab.what === 'cast') return `${who} cannot cast ${ab.filter ? filterNoun(ab.filter, true).replace(/permanents$/, 'spells').replace(/(creatures?)$/, 'creature spells') : 'spells'}.`;
      return `${who} cannot ${ab.what}.`;
    }
    default: return '???';
  }
}

/** Pure function. Plural wording of "each X you control" subjects used by statics. */
function allPlural(rest) {
  const m = /^(.*?)(creature|permanent|relic|enchantment|spring)(.*)$/.exec(rest);
  if (!m) return rest;
  return m[1] + pluralize(m[2]) + m[3].replace('an opponent controls', 'your opponents control');
}

/**
 * Pure function. The keyword line for a card ("Glide, Rush, Scorch 2"), or ''.
 *
 * @example keywordLine({kw: ['glide', 'scorch:2']}) // 'Glide, Scorch 2'
 */
export function keywordLine(def) {
  return def.kw.map(kwName).join(', ');
}

/**
 * Pure function. All rules text lines of a card definition, in print order. A `text` field overrides everything.
 *
 * @param {object} def - normalized definition
 * @returns {string[]} lines (mana as `{F}` tokens)
 * @example cardText(cardDef('some_bolt')) // ['Deal 3 damage to any target.']
 */
export function cardText(def) {
  if (def.text) return Array.isArray(def.text) ? def.text : [def.text];
  const ctx = {selfName: def.type === 'creature' ? 'this creature' : def.type === 'spring' ? 'this spring' : def.type === 'relic' ? 'this relic' : 'this enchantment'};
  const lines = [];
  const kw = keywordLine(def);
  if (kw) lines.push(kw);
  if (def.enters && def.enters.tapped) lines.push(`${cap(ctx.selfName)} enters tapped.`);
  if (def.enters && def.enters.xCounters) lines.push(`${cap(ctx.selfName)} enters with X ${counterName(def.enters.xCounters)} counters.`);
  for (const ab of def.abilities) {
    if (ab.keyword || (ab.type === 'mana' && def.type === 'spring')) continue;
    lines.push(abilityText(ab, ctx));
  }
  if (def.modes) {
    lines.push('Choose one:');
    for (const m of def.modes) lines.push(`- ${m.label}: ${effectSentences(m.effect, m.targets || [], ctx)}.`);
  } else if (def.effect) {
    lines.push(effectSentences(def.effect, def.targets || [], ctx) + '.');
  }
  if (def.kicker) lines.push(`Kicker ${manaTokens(def.kicker.cost)} (you may pay this extra cost as you cast it).`);
  if (def.flashback) lines.push(`Flashback ${manaTokens(def.flashback)} (you may cast this from your graveyard for its flashback cost; then exile it).`);
  if (def.addCost) {
    const a = def.addCost;
    const bits = [];
    if (a.sac) bits.push(`sacrifice ${article(filterNoun(a.sac.filter || {}))}`);
    if (a.discard) bits.push(`discard ${a.discard.n > 1 ? NUMBER_WORDS[a.discard.n] + ' cards' : 'a card'}`);
    if (a.life) bits.push(`pay ${a.life} life`);
    lines.push(`As an additional cost to cast this spell, ${bits.join(' and ')}.`);
  }
  if (def.type === 'enchantment' && def.attach) lines.unshift(`Attach to ${specText(def.attach)}.`);
  return lines;
}
