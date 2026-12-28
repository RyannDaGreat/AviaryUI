/**
 * Read-only queries over a game state: object filters, selectors (who/what an effect refers to), values
 * (amounts that depend on the board) and conditions. Everything here is a Query: no mutation.
 *
 * A context `ctx` is `{state, you, source, cf?, ev?, x?, targets?, it?, kicked?}`: `you` is the controller's index,
 * `source` the object the effect belongs to, `cf` an optional characteristics lookup (used while the layers are
 * being built), `ev` the trigger event, `x` the X value, `targets` the chosen targets, `it` the current forEach item.
 */
import {chars} from './chars.js';
import {hasKeyword} from './cards.js';

/** Query. Player entity name: 'P0' / 'P1'. */
export const pName = (i) => 'P' + i;
/** Query. True for player entities. */
export const isP = (e) => typeof e === 'string';
/** Query. Index of a player entity. */
export const pIdx = (e) => +e.slice(1);

/**
 * Query. Characteristics through the context's lookup (layer-in-progress) or the final table.
 */
export function cx(ctx, oid) {
  return ctx.cf ? ctx.cf(oid) : chars(ctx.state, oid);
}

/**
 * Query. Does the object's characteristics have `kw` (parameter ignored)?
 */
function kwHas(c, name) {
  return hasKeyword(c.kw, name);
}

/**
 * Query. Whether an object matches a filter. Missing filter matches everything.
 * Filter keys: type, types, notType, sub, subs, notSub, color, colors, notColor, colorless, multicolor, faction,
 * controller ('you'|'opp'), owner, other, self, powMin/powMax, touMin/touMax, cmc/cmcMin/cmcMax, tapped, attacking,
 * blocking, token, kw, noKw, damaged, counter, name, id, not (filter), any (filters).
 *
 * @param {object} ctx
 * @param {number} oid
 * @param {object} [f]
 * @returns {boolean}
 * @example matchObj(ctx, 12, {type: 'creature', controller: 'opp', powMax: 2})
 */
export function matchObj(ctx, oid, f) {
  if (!f) return true;
  const s = ctx.state;
  const o = s.objs[oid];
  if (!o) return false;
  const c = cx(ctx, oid);
  if (f.any && !f.any.some((g) => matchObj(ctx, oid, g))) return false;
  if (f.not && matchObj(ctx, oid, f.not)) return false;
  if (f.type && f.type !== '*' && !c.types.includes(f.type)) return false;
  if (f.types && !f.types.some((t) => c.types.includes(t))) return false;
  if (f.notType && c.types.includes(f.notType)) return false;
  if (f.sub && !c.subtypes.includes(f.sub)) return false;
  if (f.subs && !f.subs.some((t) => c.subtypes.includes(t))) return false;
  if (f.notSub && c.subtypes.includes(f.notSub)) return false;
  if (f.color && !c.colors.includes(f.color)) return false;
  if (f.colors && !f.colors.some((t) => c.colors.includes(t))) return false;
  if (f.notColor && c.colors.includes(f.notColor)) return false;
  if (f.colorless && c.colors.length) return false;
  if (f.multicolor && c.colors.length < 2) return false;
  if (f.faction && c.def.faction !== f.faction) return false;
  if (f.controller) {
    const want = f.controller === 'you' ? ctx.you : 1 - ctx.you;
    if (c.controller !== want) return false;
  }
  if (f.owner) {
    const want = f.owner === 'you' ? ctx.you : 1 - ctx.you;
    if (o.owner !== want) return false;
  }
  if (f.other && oid === ctx.source) return false;
  if (f.self && oid !== ctx.source) return false;
  if (f.powMin !== undefined && !(c.pow >= f.powMin)) return false;
  if (f.powMax !== undefined && !(c.pow <= f.powMax)) return false;
  if (f.touMin !== undefined && !(c.tou >= f.touMin)) return false;
  if (f.touMax !== undefined && !(c.tou <= f.touMax)) return false;
  if (f.cmc !== undefined && c.cmc !== f.cmc) return false;
  if (f.cmcMin !== undefined && c.cmc < f.cmcMin) return false;
  if (f.cmcMax !== undefined && c.cmc > f.cmcMax) return false;
  if (f.tapped !== undefined && !!o.tapped !== f.tapped) return false;
  if (f.attacking !== undefined && isAttacking(s, oid) !== f.attacking) return false;
  if (f.blocking !== undefined && isBlocking(s, oid) !== f.blocking) return false;
  if (f.token !== undefined && c.token !== f.token) return false;
  if (f.kw && !kwHas(c, f.kw)) return false;
  if (f.noKw && kwHas(c, f.noKw)) return false;
  if (f.damaged !== undefined && (o.dmg > 0) !== f.damaged) return false;
  if (f.counter && !(o.counters[f.counter] > 0)) return false;
  if (f.name && c.name !== f.name) return false;
  if (f.id && o.card !== f.id) return false;
  if (f.ids && !f.ids.includes(oid)) return false;
  return true;
}

/** Query. Is the object currently an attacking creature? */
export function isAttacking(state, oid) {
  return !!state.combat && state.combat.attackers.some((a) => a.oid === oid);
}

/** Query. Is the object currently a blocking creature? */
export function isBlocking(state, oid) {
  return !!state.combat && state.combat.attackers.some((a) => a.blockers.includes(oid));
}

/**
 * Query. Battlefield objects matching a filter, in battlefield order.
 *
 * @param {object} ctx
 * @param {object} [f]
 * @returns {number[]}
 */
export function bfMatching(ctx, f) {
  return ctx.state.bf.filter((id) => matchObj(ctx, id, f));
}

/**
 * Query. Cards in graveyards matching a filter. `who` is 'you', 'opp' or 'each' (graveyard owner).
 *
 * @returns {number[]}
 */
export function gyMatching(ctx, who, f) {
  const out = [];
  for (const p of [0, 1]) {
    if (who === 'you' && p !== ctx.you) continue;
    if (who === 'opp' && p === ctx.you) continue;
    for (const id of ctx.state.players[p].graveyard) if (matchObj(ctx, id, f)) out.push(id);
  }
  return out;
}

/**
 * Query. Resolves a selector into entities (object ids and 'P0'/'P1' player names).
 * Selectors: 'self', 'you', 'opp', 'eachPlayer', 't0'.., 'it', 'trigger', 'triggerPlayer', 'attached',
 * 'enchanted', `{all: filter}` (battlefield), `{gy: {who, filter}}`, `{ids: [...]}`.
 *
 * @param {object} ctx
 * @param {string|object} sel
 * @returns {(number|string)[]}
 */
export function resolveSel(ctx, sel) {
  if (typeof sel === 'string') {
    switch (sel) {
      case 'self': return ctx.source === undefined ? [] : [ctx.source];
      case 'you': return [pName(ctx.you)];
      case 'opp': return [pName(1 - ctx.you)];
      case 'eachPlayer': return [pName(ctx.state.active), pName(1 - ctx.state.active)];
      case 'it': return ctx.it === undefined ? [] : [ctx.it];
      case 'trigger': return ctx.ev && ctx.ev.oid !== undefined ? [ctx.ev.oid] : [];
      case 'triggerPlayer': return ctx.ev && ctx.ev.player !== undefined ? [pName(ctx.ev.player)] : [];
      case 'attached': {
        const o = ctx.state.objs[ctx.source];
        return o && o.attached !== null && o.attached !== undefined && ctx.state.objs[o.attached] ? [o.attached] : [];
      }
      default: {
        const m = /^t(\d)$/.exec(sel);
        if (m) {
          const t = ctx.targets && ctx.targets[+m[1]];
          return t === undefined || t === null ? [] : [t];
        }
        throw new Error('Unknown selector ' + sel);
      }
    }
  }
  if (sel.all) return bfMatching(ctx, sel.all);
  if (sel.gy) return gyMatching(ctx, sel.gy.who || 'you', sel.gy.filter);
  if (sel.ids) return sel.ids;
  throw new Error('Unknown selector ' + JSON.stringify(sel));
}

/**
 * Query. Evaluates a value expression (number or object, see DSL.md) to a number.
 *
 * @param {object} ctx
 * @param {number|object} v
 * @returns {number}
 * @example evalVal({state, you: 0}, {count: {type: 'creature', controller: 'you'}})
 */
export function evalVal(ctx, v) {
  if (typeof v === 'number') return v;
  if (v === undefined) return 0;
  const s = ctx.state;
  const mul = v.mul === undefined ? 1 : evalVal(ctx, v.mul);
  const add = v.add === undefined || Array.isArray(v.add) ? 0 : evalVal(ctx, v.add);
  const who = (w) => (w === 'opp' ? 1 - ctx.you : ctx.you);
  let r;
  if (v.x !== undefined) r = (ctx.x || 0) * v.x;
  else if (v.count) r = bfMatching(ctx, v.count).length;
  else if (v.life) r = s.players[who(v.life)].life;
  else if (v.hand) r = s.players[who(v.hand)].hand.length;
  else if (v.lib) r = s.players[who(v.lib)].library.length;
  else if (v.gy) r = gyMatching(ctx, v.gy.who || 'you', v.gy.filter).length;
  else if (v.pow) r = firstNum(ctx, v.pow, (id) => cx(ctx, id).pow);
  else if (v.tou) r = firstNum(ctx, v.tou, (id) => cx(ctx, id).tou);
  else if (v.cmc) r = firstNum(ctx, v.cmc, (id) => cx(ctx, id).cmc);
  else if (v.ev) r = ctx.ev ? ctx.ev[v.ev] || 0 : 0;
  else if (v.sumPow) r = bfMatching(ctx, v.sumPow).reduce((a, id) => a + Math.max(0, cx(ctx, id).pow), 0);
  else if (v.counters) r = resolveSel(ctx, v.counters.sel).reduce((a, id) => a + ((s.objs[id].counters || {})[v.counters.kind] || 0), 0);
  else if (v.cast) r = s.players[who(v.cast)].cast;
  else if (v.drawn) r = s.players[who(v.drawn)].drawn;
  else if (v.kicked) r = ctx.kicked ? evalVal(ctx, v.kicked[1]) : evalVal(ctx, v.kicked[0]);
  else if (Array.isArray(v.add)) r = v.add.reduce((a, e) => a + evalVal(ctx, e), 0);
  else if (v.max) r = Math.max(...v.max.map((e) => evalVal(ctx, e)));
  else if (v.min) r = Math.min(...v.min.map((e) => evalVal(ctx, e)));
  else if (v.prod) r = v.prod.reduce((a, e) => a * evalVal(ctx, e), 1);
  else if (v.half !== undefined) r = Math.floor(evalVal(ctx, v.half) / 2);
  else if (v.halfUp !== undefined) r = Math.ceil(evalVal(ctx, v.halfUp) / 2);
  else if (v.neg !== undefined) r = -evalVal(ctx, v.neg);
  else if (v.turn) r = s.turn;
  else throw new Error('Unknown value ' + JSON.stringify(v));
  return r * mul + add;
}

function firstNum(ctx, sel, f) {
  const e = resolveSel(ctx, sel).find((x) => !isP(x));
  return e === undefined ? 0 : f(e);
}

/**
 * Query. Evaluates a condition object. Forms: `{all:[]}`, `{any:[]}`, `{not:c}`, `{gte:[a,b]}`, `{lte}`, `{gt}`,
 * `{lt}`, `{eq}` (values), `{has: filter, n?: 1}` (battlefield count at least n), `{kicked: true}`,
 * `{myTurn: true}`, `{targetIs: filter}` (first target matches), `{step: 'name'}`.
 *
 * @param {object} ctx
 * @param {object} c
 * @returns {boolean}
 */
export function evalCond(ctx, c) {
  if (!c) return true;
  if (c.all) return c.all.every((x) => evalCond(ctx, x));
  if (c.any) return c.any.some((x) => evalCond(ctx, x));
  if (c.not) return !evalCond(ctx, c.not);
  if (c.gte) return evalVal(ctx, c.gte[0]) >= evalVal(ctx, c.gte[1]);
  if (c.lte) return evalVal(ctx, c.lte[0]) <= evalVal(ctx, c.lte[1]);
  if (c.gt) return evalVal(ctx, c.gt[0]) > evalVal(ctx, c.gt[1]);
  if (c.lt) return evalVal(ctx, c.lt[0]) < evalVal(ctx, c.lt[1]);
  if (c.eq) return evalVal(ctx, c.eq[0]) === evalVal(ctx, c.eq[1]);
  if (c.has) return bfMatching(ctx, c.has).length >= (c.n || 1);
  if (c.kicked) return !!ctx.kicked;
  if (c.myTurn) return ctx.state.active === ctx.you;
  if (c.step) return ctx.state.step === c.step;
  if (c.targetIs) {
    const t = ctx.targets && ctx.targets[0];
    return t !== undefined && t !== null && !isP(t) && matchObj(ctx, t, c.targetIs);
  }
  throw new Error('Unknown condition ' + JSON.stringify(c));
}
