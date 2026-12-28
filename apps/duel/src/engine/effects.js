/**
 * Effect interpreter. Cards describe effects as lists of op objects (see DSL.md). `runItem` executes the ops of
 * a stack item. When an op needs a player decision it throws NeedChoice before changing anything; the game
 * stores the answer in `item.answers` and runs the item again. Finished leaf ops are counted in
 * `item.completed` and skipped on re-run; control-flow results are remembered in `item.memo`, so a re-run
 * reproduces exactly the same path.
 */
import {chars, hasKw} from './chars.js';
import {
  resolveSel, evalVal, evalCond, matchObj, bfMatching, isP, pIdx, pName, cx,
} from './query.js';
import {
  moveTo, changeLife, drawCards, millCards, dealDamage, addCounters, destroy, sacrifice, createToken, addCont, log,
  nameOf, touch, protectedFrom, emit,
} from './core.js';
import {rand, randInt, shuffle, removeFrom, arr} from './util.js';
import {parseCost, applyCostMods} from './mana.js';
import {manaSources, payMana, canPay} from './payment.js';
import {staticParts, cardDef, hasKeyword} from './cards.js';

/** Thrown by `ask` when a decision is needed. */
export class NeedChoice extends Error {
  constructor(spec) {
    super('need choice');
    this.spec = spec;
  }
}

/**
 * Query. Builds the evaluation context for a stack item.
 *
 * @param {object} state
 * @param {object} item - stack item (spell or ability)
 * @returns {object} ctx
 */
export function itemCtx(state, item) {
  return {
    state, you: item.controller, source: item.kind === 'spell' ? item.oid : item.src, targets: item.targets || [], x: item.x || 0,
    kicked: !!item.kicked, ev: item.ev, item, it: undefined, seq: 0, mseq: 0,
  };
}

/**
 * Query. Asks a decision once; returns the stored answer on re-run. If the options force the answer, returns it
 * at once. Throws NeedChoice otherwise.
 *
 * @param {object} ctx
 * @param {string} suffix - distinguishes several asks inside one op
 * @param {{player: number, kind: 'cards'|'yesno'|'option', options: any[], min?: number, max?: number, prompt: string}} spec
 * @returns {any[]} picks (for yesno: [true] or [false]; for option: [index])
 */
export function ask(ctx, suffix, spec) {
  const item = ctx.item;
  const key = ctx.cur + ':' + suffix;
  if (item.answers && key in item.answers) return item.answers[key];
  if (spec.kind === 'cards') {
    const min = spec.min === undefined ? 1 : spec.min;
    if (spec.options.length <= min) return spec.options.slice();
  }
  if (spec.kind === 'option' && spec.options.length === 1) return [0];
  throw new NeedChoice({...spec, key});
}

/** Command. Memoizes a control-flow value so a re-run takes the same path. */
function memo(ctx, fn) {
  const key = 'm' + ctx.mseq++;
  const item = ctx.item;
  if (!item.memo) item.memo = {};
  if (!(key in item.memo)) item.memo[key] = fn();
  return item.memo[key];
}

/** Query. Existing, non-player entities of a selector. */
function objsOf(ctx, sel) {
  return resolveSel(ctx, sel).filter((e) => !isP(e) && ctx.state.objs[e]);
}

/** Query. Player indices of a selector. */
function playersOf(ctx, sel) {
  return resolveSel(ctx, sel).filter(isP).map(pIdx);
}

/** Query. Battlefield objects of a selector. */
function bfOf(ctx, sel) {
  return objsOf(ctx, sel).filter((id) => ctx.state.objs[id].zone === 'battlefield');
}

/**
 * Command. Creates a continuous effect from static-style fields (pow, tou, kw, control...) on the entities of a
 * selector. The affected set is fixed now.
 */
function continuous(ctx, ids, fields, until, repl) {
  const parts = staticParts(fields);
  if (!parts.length && !repl) return;
  addCont(ctx.state, {parts, affects: ids, controller: ctx.you, until, src: ctx.source, repl});
}

/** Query. Player that makes a decision for effect `op`. */
const chooserOf = (ctx, p, op) => (op.chooser === 'you' ? ctx.you : p);

const FOREVER = 'forever';

/** Op handlers: leaf ops (state changes) and control ops (take `ctx` and run children). */
const OPS = {
  damage(ctx, op) {
    const n = evalVal(ctx, op.n);
    const from = op.from ? objsOf(ctx, op.from)[0] : ctx.source;
    const src = from !== undefined && ctx.state.objs[from] ? from : null;
    for (const e of resolveSel(ctx, op.to)) {
      if (isP(e)) dealDamage(ctx.state, src, e, n);
      else if (ctx.state.objs[e] && ctx.state.objs[e].zone === 'battlefield') dealDamage(ctx.state, src, e, n);
    }
  },
  gain(ctx, op) {
    const n = evalVal(ctx, op.n);
    for (const p of playersOf(ctx, op.who || 'you')) changeLife(ctx.state, p, n, ctx.source);
  },
  lose(ctx, op) {
    const n = evalVal(ctx, op.n);
    for (const p of playersOf(ctx, op.who || 'opp')) changeLife(ctx.state, p, -n, ctx.source);
  },
  draw(ctx, op) {
    const n = evalVal(ctx, op.n === undefined ? 1 : op.n);
    for (const p of playersOf(ctx, op.who || 'you')) drawCards(ctx.state, p, n);
  },
  mill(ctx, op) {
    const n = evalVal(ctx, op.n);
    for (const p of playersOf(ctx, op.who || 'opp')) millCards(ctx.state, p, n);
  },
  discard(ctx, op) {
    const s = ctx.state;
    const picks = [];
    for (const p of playersOf(ctx, op.who || 'you')) {
      const options = s.players[p].hand.filter((id) => matchObj({...ctx, you: p}, id, op.filter));
      const n = op.n === 'all' ? options.length : evalVal(ctx, op.n === undefined ? 1 : op.n);
      if (op.random) {
        const pool = options.slice();
        const chosen = [];
        for (let i = 0; i < n && pool.length; i++) chosen.push(pool.splice(randInt(s, pool.length), 1)[0]);
        picks.push(...chosen);
      } else if (n >= options.length) picks.push(...options);
      else {
        const who = chooserOf(ctx, p, op);
        picks.push(...ask(ctx, 'd' + p, {player: who, kind: 'cards', options, min: n, max: n, prompt: who === p ? `Discard ${n} card${n > 1 ? 's' : ''}` : `Choose ${n} card${n > 1 ? 's' : ''} to discard`}));
      }
    }
    for (const id of picks) {
      const o = s.objs[id];
      if (!o || o.zone !== 'hand') continue;
      log(s, `${s.players[o.owner].name} discards ${nameOf(s, id)}.`, {p: o.owner});
      moveTo(s, id, 'graveyard');
      emit(s, {type: 'discard', player: o.owner, oid: id});
    }
  },
  scry(ctx, op) {
    const s = ctx.state;
    const n = evalVal(ctx, op.n);
    const p = ctx.you;
    const lib = s.players[p].library;
    const top = lib.slice(-n).reverse();
    if (!top.length) return;
    const bottom = ask(ctx, 's', {player: p, kind: 'cards', options: top, min: 0, max: top.length, prompt: `Scry ${n}: pick cards to put on the bottom`, reveal: true});
    for (const id of bottom) {
      removeFrom(lib, id);
      lib.unshift(id);
    }
    log(s, `${s.players[p].name} scries ${top.length}.`, {p});
  },
  dig(ctx, op) {
    const s = ctx.state;
    const p = ctx.you;
    const lib = s.players[p].library;
    const n = evalVal(ctx, op.n);
    const top = lib.slice(-n).reverse();
    const options = top.filter((id) => matchObj(ctx, id, op.filter));
    const count = op.count || 1;
    const chosen = ask(ctx, 'dg', {player: p, kind: 'cards', options, min: 0, max: Math.min(count, options.length), prompt: `Take up to ${count} card${count > 1 ? 's' : ''}`, reveal: true});
    for (const id of top) {
      if (chosen.includes(id)) moveTo(s, id, op.to || 'hand', {controller: p});
      else if (op.rest === 'graveyard') moveTo(s, id, 'graveyard');
      else moveTo(s, id, 'library', {pos: 'bottom'});
    }
    log(s, `${s.players[p].name} looks at the top ${top.length} cards and takes ${chosen.length}.`, {p});
  },
  tutor(ctx, op) {
    const s = ctx.state;
    const p = ctx.you;
    const lib = s.players[p].library;
    const options = lib.filter((id) => matchObj(ctx, id, op.filter));
    const picks = ask(ctx, 't', {player: p, kind: 'cards', options, min: options.length ? 1 : 0, max: 1, prompt: 'Search your library', reveal: true});
    for (const id of picks) {
      if (op.to === 'top') {
        removeFrom(lib, id);
        lib.push(id);
      } else moveTo(s, id, op.to || 'hand', {controller: p, tapped: op.tapped});
    }
    shuffle(s, lib);
    if (op.to === 'top') for (const id of picks) { removeFrom(lib, id); lib.push(id); }
    log(s, `${s.players[p].name} searches their library.`, {p});
  },
  return(ctx, op) {
    const s = ctx.state;
    for (const id of objsOf(ctx, op.sel || 'it')) {
      const o = s.objs[id];
      if (!o || o.zone === 'battlefield' && op.zone === 'battlefield') continue;
      if (op.zone === 'battlefield') {
        moveTo(s, id, 'battlefield', {controller: ctx.you, tapped: op.tapped});
        log(s, `${nameOf(s, id)} returns to the battlefield.`, {p: ctx.you});
      } else moveTo(s, id, op.zone || 'hand', {pos: op.zone === 'bottom' ? 'bottom' : 'top'});
    }
  },
  tuck(ctx, op) {
    for (const id of objsOf(ctx, op.sel)) moveTo(ctx.state, id, 'library', {pos: op.pos === 'bottom' ? 'bottom' : 'top'});
  },
  destroy(ctx, op) {
    for (const id of bfOf(ctx, op.sel)) {
      const nm = nameOf(ctx.state, id);
      if (destroy(ctx.state, id)) log(ctx.state, `${nm} is destroyed.`);
    }
  },
  exile(ctx, op) {
    const s = ctx.state;
    for (const id of objsOf(ctx, op.sel)) {
      const o = s.objs[id];
      if (o.zone === 'stack') {
        s.stack = s.stack.filter((it) => it.oid !== id);
      }
      log(s, `${nameOf(s, id)} is exiled.`);
      moveTo(s, id, 'exile', {noReplace: true});
    }
  },
  bounce(ctx, op) {
    for (const id of bfOf(ctx, op.sel)) moveTo(ctx.state, id, 'hand');
  },
  sacrifice(ctx, op) {
    const s = ctx.state;
    if (op.sel) {
      for (const id of bfOf(ctx, op.sel)) sacrifice(s, id);
      return;
    }
    const picks = [];
    for (const p of playersOf(ctx, op.who || 'opp')) {
      const options = s.bf.filter((id) => chars(s, id).controller === p && matchObj({...ctx, you: p}, id, op.filter));
      const n = Math.min(evalVal(ctx, op.n === undefined ? 1 : op.n), options.length);
      if (n >= options.length) picks.push(...options);
      else picks.push(...ask(ctx, 'sa' + p, {player: p, kind: 'cards', options, min: n, max: n, prompt: `Sacrifice ${n} permanent${n > 1 ? 's' : ''}`}));
    }
    for (const id of picks) {
      log(s, `${nameOf(s, id)} is sacrificed.`);
      sacrifice(s, id);
    }
  },
  tap(ctx, op) {
    for (const id of bfOf(ctx, op.sel)) ctx.state.objs[id].tapped = true;
    touch(ctx.state);
  },
  untap(ctx, op) {
    for (const id of bfOf(ctx, op.sel)) ctx.state.objs[id].tapped = false;
    touch(ctx.state);
  },
  freeze(ctx, op) {
    for (const id of bfOf(ctx, op.sel)) {
      const o = ctx.state.objs[id];
      o.tapped = true;
      o.flags.frozen = true;
    }
    touch(ctx.state);
  },
  counters(ctx, op) {
    const n = evalVal(ctx, op.n === undefined ? 1 : op.n);
    for (const id of bfOf(ctx, op.sel || 'self')) addCounters(ctx.state, id, op.kind || 'p1', n);
  },
  token(ctx, op) {
    const n = evalVal(ctx, op.n === undefined ? 1 : op.n);
    const tdef = op.tdef;
    for (const p of playersOf(ctx, op.who || 'you')) for (let i = 0; i < n; i++) {
      const id = createToken(ctx.state, p, tdef);
      log(ctx.state, `${ctx.state.players[p].name} creates a ${tdef.name} token.`, {p});
      ctx.created = (ctx.created || []).concat([id]);
    }
  },
  pump(ctx, op) {
    const ids = bfOf(ctx, op.to || op.sel);
    continuous(ctx, ids, {pow: evalVal(ctx, op.pow || 0), tou: evalVal(ctx, op.tou || 0), kw: op.kw, grant: op.grant}, op.until || 'eot');
  },
  grant(ctx, op) {
    continuous(ctx, bfOf(ctx, op.sel), {kw: op.kw, grant: op.abilities, lose: op.lose}, op.until || 'eot');
  },
  setPT(ctx, op) {
    continuous(ctx, bfOf(ctx, op.sel), {setPow: op.pow, setTou: op.tou}, op.until || 'eot');
  },
  continuous(ctx, op) {
    const {op: _o, sel, until, ...fields} = op;
    continuous(ctx, bfOf(ctx, sel), fields, until || 'eot');
  },
  control(ctx, op) {
    const ids = bfOf(ctx, op.sel);
    continuous(ctx, ids, {control: ctx.you}, op.until || FOREVER);
    for (const id of ids) ctx.state.objs[id].entered = ctx.state.turn;
    for (const id of ids) log(ctx.state, `${ctx.state.players[ctx.you].name} takes control of ${nameOf(ctx.state, id)}.`, {p: ctx.you});
  },
  becomeCopy(ctx, op) {
    const src = objsOf(ctx, op.of)[0];
    if (src === undefined) return;
    const copyOf = ctx.state.objs[src].tdef ? undefined : ctx.state.objs[src].card;
    if (copyOf) continuous(ctx, bfOf(ctx, op.sel), {copyOf}, op.until || FOREVER);
  },
  replaceFor(ctx, op) {
    const ids = op.sel ? bfOf(ctx, op.sel) : undefined;
    const repl = {...op.repl, subject: ids ? {ids} : op.repl.subject};
    addCont(ctx.state, {parts: [], affects: [], controller: ctx.you, until: op.until || 'eot', src: ctx.source, repl});
  },
  fight(ctx, op) {
    const [a] = bfOf(ctx, op.a);
    const [b] = bfOf(ctx, op.b);
    if (a === undefined || b === undefined) return;
    const pa = Math.max(0, chars(ctx.state, a).pow);
    const pb = Math.max(0, chars(ctx.state, b).pow);
    dealDamage(ctx.state, a, b, pa);
    dealDamage(ctx.state, b, a, pb);
    log(ctx.state, `${nameOf(ctx.state, a)} fights ${nameOf(ctx.state, b)}.`);
  },
  counter(ctx, op) {
    const s = ctx.state;
    for (const id of objsOf(ctx, op.sel)) counterSpell(s, id);
  },
  counterUnless(ctx, op) {
    const s = ctx.state;
    for (const id of objsOf(ctx, op.sel)) {
      const it = s.stack.find((x) => x.oid === id);
      if (!it) continue;
      const payer = it.controller;
      const cost = applyCostMods(parseCost(''), {add: evalVal(ctx, op.pay)});
      if (canPay(s, payer, cost)) {
        const [yes] = ask(ctx, 'cu', {player: payer, kind: 'yesno', options: [true, false], prompt: `Pay ${cost.generic} to keep ${nameOf(s, id)}?`});
        if (yes) {
          payMana(s, payer, cost);
          log(s, `${s.players[payer].name} pays ${cost.generic} and keeps ${nameOf(s, id)}.`, {p: payer});
          continue;
        }
      }
      counterSpell(s, id);
    }
  },
  mana(ctx, op) {
    const pool = ctx.state.players[ctx.you].pool;
    for (const ch of op.produce) pool[ch] = (pool[ch] || 0) + 1;
  },
  extraTurn(ctx) {
    ctx.state.extraTurns.push(ctx.you);
    log(ctx.state, `${ctx.state.players[ctx.you].name} takes an extra turn after this one.`, {p: ctx.you});
  },
  extraSpring(ctx, op) {
    ctx.state.players[ctx.you].springLimit += op.n || 1;
  },
  shuffle(ctx, op) {
    for (const p of playersOf(ctx, op.who || 'you')) shuffle(ctx.state, ctx.state.players[p].library);
  },
  delayed(ctx, op) {
    ctx.state.delayed.push({when: op.when, controller: ctx.you, src: ctx.source, srcName: nameOf(ctx.state, ctx.source), ops: op.effect, targets: ctx.targets.slice(), turn: ctx.state.turn});
  },
  attach(ctx, op) {
    const [at] = bfOf(ctx, op.to);
    for (const id of bfOf(ctx, op.sel || 'self')) {
      ctx.state.objs[id].attached = at === undefined ? null : at;
    }
    touch(ctx.state);
  },
  loseGame(ctx, op) {
    for (const p of playersOf(ctx, op.who || 'opp')) ctx.state.players[p].forcedLoss = true;
  },
  note(ctx, op) {
    log(ctx.state, op.text);
  },
};

/** Command. Counters a spell on the stack: it goes to its owner's graveyard. */
export function counterSpell(state, oid) {
  const idx = state.stack.findIndex((x) => x.oid === oid && x.kind === 'spell');
  if (idx < 0) return;
  const it = state.stack[idx];
  state.stack.splice(idx, 1);
  log(state, `${nameOf(state, oid)} is countered.`);
  moveTo(state, oid, it.flashback ? 'exile' : 'graveyard');
}

/** Control ops: run children; results of choices and conditions are memoized for re-runs. */
const CONTROL = {
  if(ctx, op) {
    const yes = memo(ctx, () => evalCond(ctx, op.cond));
    execOps(ctx, yes ? op.then : op.else || []);
  },
  repeat(ctx, op) {
    const n = memo(ctx, () => evalVal(ctx, op.n));
    for (let i = 0; i < n; i++) execOps(ctx, op.do);
  },
  forEach(ctx, op) {
    const list = memo(ctx, () => resolveSel(ctx, op.sel));
    const saved = ctx.it;
    for (const e of list) {
      ctx.it = e;
      execOps(ctx, op.do);
    }
    ctx.it = saved;
  },
  may(ctx, op) {
    const k = ctx.mseq++;
    ctx.cur = 'may' + k;
    const [yes] = ask(ctx, 'y', {player: op.who === 'opp' ? 1 - ctx.you : ctx.you, kind: 'yesno', options: [true, false], prompt: op.prompt || 'Do it?'});
    if (yes) execOps(ctx, op.do);
  },
  choose(ctx, op) {
    const k = ctx.mseq++;
    ctx.cur = 'ch' + k;
    const [i] = ask(ctx, 'o', {player: ctx.you, kind: 'option', options: op.options.map((o) => o.label), prompt: op.prompt || 'Choose one'});
    execOps(ctx, op.options[i].do);
  },
  unlessPays(ctx, op) {
    // the opponent may pay a generic cost to stop the effect
    const k = ctx.mseq++;
    ctx.cur = 'up' + k;
    const payer = 1 - ctx.you;
    const cost = applyCostMods(parseCost(''), {add: evalVal(ctx, op.pay)});
    if (canPay(ctx.state, payer, cost)) {
      const [yes] = ask(ctx, 'y', {player: payer, kind: 'yesno', options: [true, false], prompt: `Pay ${cost.generic} to stop this?`});
      if (yes) {
        memo(ctx, () => payMana(ctx.state, payer, cost));
        return;
      }
    }
    execOps(ctx, op.do);
  },
};

/** Query. The set of valid op names (for validation of card data). */
export const OP_NAMES = new Set([...Object.keys(OPS), ...Object.keys(CONTROL)]);

/**
 * Command. Runs a list of ops with the replay rules described at the top of this file.
 *
 * @param {object} ctx
 * @param {object[]} ops
 */
function execOps(ctx, ops) {
  for (const op of ops) {
    if (CONTROL[op.op]) {
      CONTROL[op.op](ctx, op);
      continue;
    }
    const h = OPS[op.op];
    if (!h) throw new Error('Unknown op ' + op.op);
    const k = ctx.seq++;
    if (k < (ctx.item.completed || 0)) continue;
    ctx.cur = k;
    h(ctx, op);
    ctx.item.completed = k + 1;
  }
}

/**
 * Command. Runs (or continues) the effect ops of a stack item. Throws NeedChoice if a decision is needed.
 *
 * @param {object} state
 * @param {object} item - stack item with `ops` resolved by the caller via `ops`
 * @param {object[]} ops - effect ops to run
 * @returns {object} ctx used (useful for `created` tokens)
 */
export function runItem(state, item, ops) {
  if (!item.answers) item.answers = {};
  if (item.completed === undefined) item.completed = 0;
  const ctx = itemCtx(state, item);
  execOps(ctx, ops);
  return ctx;
}

/**
 * Command. Runs replacement-effect `instead` ops immediately (no decisions allowed; choices fall back to the
 * first options).
 *
 * @param {object} state
 * @param {{ops: object[], controller: number, src: number}} r
 */
export function runInstead(state, r) {
  const item = {kind: 'ability', controller: r.controller, src: r.src, targets: [], answers: {}, completed: 0};
  const ctx = itemCtx(state, item);
  try {
    execOps(ctx, r.ops);
  } catch (e) {
    if (!(e instanceof NeedChoice)) throw e;
    throw new Error('Replacement effects cannot ask questions: ' + JSON.stringify(e.spec.prompt));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Targeting

/**
 * Query. Characteristics-based colour list of a spell/ability source, for protection checks.
 */
export function sourceColors(state, oid) {
  const o = state.objs[oid];
  return o ? chars(state, oid).colors : [];
}

/**
 * Query. Legal targets for one target spec, as entities (object ids and 'P0'/'P1').
 *
 * @param {object} state
 * @param {{what: string, filter?: object, who?: string, owner?: string}} spec
 * @param {number} you - the controller choosing the target
 * @param {number|undefined} source - source object id (spell card or permanent)
 * @param {string[]} srcColors - colours of the source, for Shield checks
 * @returns {(number|string)[]}
 */
export function targetOptions(state, spec, you, source, srcColors) {
  const ctx = {state, you, source};
  const out = [];
  const addObj = (id) => {
    const c = chars(state, id);
    if (c.controller !== you && hasKeyword(c.kw, 'veil') && state.objs[id].zone === 'battlefield') return;
    for (const k of c.kw) if (k.startsWith('shield:') && srcColors.includes(k.slice(7))) return;
    out.push(id);
  };
  const w = spec.what;
  if (w === 'creature' || w === 'permanent' || w === 'any') {
    for (const id of state.bf) {
      if (w === 'creature' || w === 'any') if (!chars(state, id).types.includes('creature')) continue;
      if (spec.filter && !matchObj(ctx, id, spec.filter)) continue;
      addObj(id);
    }
  }
  if (w === 'player' || w === 'any') {
    for (const p of [0, 1]) {
      const who = spec.who || 'any';
      if (who === 'you' && p !== you) continue;
      if (who === 'opp' && p === you) continue;
      out.push(pName(p));
    }
  }
  if (w === 'spell') {
    for (const it of state.stack) {
      if (it.kind !== 'spell' || it.oid === source) continue;
      if (spec.filter && !matchObj(ctx, it.oid, spec.filter)) continue;
      out.push(it.oid);
    }
  }
  if (w === 'gy') {
    for (const p of [0, 1]) {
      const owner = spec.owner || 'any';
      if (owner === 'you' && p !== you) continue;
      if (owner === 'opp' && p === you) continue;
      for (const id of state.players[p].graveyard) if (!spec.filter || matchObj(ctx, id, spec.filter)) out.push(id);
    }
  }
  return out;
}

/**
 * Query. All legal target combinations for a list of specs (cartesian product, no entity twice), limited to
 * `cap` combinations. An optional spec (`min: 0`) may also be left empty (null).
 *
 * @param {object} state
 * @param {object[]} specs
 * @param {number} you
 * @param {number|undefined} source
 * @param {string[]} srcColors
 * @param {number} [cap]
 * @returns {(number|string|null)[][]} combos; `[[]]` when there are no specs; `[]` when a required spec has none
 */
export function targetCombos(state, specs, you, source, srcColors, cap = 400) {
  let combos = [[]];
  for (const spec of specs) {
    const opts = targetOptions(state, spec, you, source, srcColors);
    const choices = spec.min === 0 ? [null, ...opts] : opts;
    const next = [];
    for (const c of combos) for (const o of choices) {
      if (o !== null && c.includes(o)) continue;
      next.push([...c, o]);
      if (next.length >= cap) break;
    }
    combos = next;
    if (!combos.length) return [];
  }
  return combos;
}

/**
 * Query. Re-checks chosen targets at resolution. Returns the targets with illegal ones replaced by null.
 *
 * @param {object} state
 * @param {object[]} specs
 * @param {(number|string|null)[]} targets
 * @param {number} you
 * @param {number|undefined} source
 * @param {string[]} srcColors
 * @returns {(number|string|null)[]}
 */
export function revalidateTargets(state, specs, targets, you, source, srcColors) {
  return targets.map((t, i) => {
    if (t === null || t === undefined) return null;
    return targetOptions(state, specs[i], you, source, srcColors).includes(t) ? t : null;
  });
}

export {rand, arr, hasKw, cx, bfMatching, protectedFrom, cardDef};
