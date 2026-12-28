/**
 * Derived characteristics (name, types, colours, keywords, abilities, power/toughness, controller) of every
 * object, computed through the continuous-effect layers:
 *
 *   copy -> control -> type -> color -> ability -> base (set P/T) -> pt (counters, then +N/+N) -> switch
 *
 * Inside a layer, effects apply in timestamp order. Filters of a static effect are tested against the table as
 * built so far, so an earlier layer's changes (a creature that became a Penguin) are visible to later layers.
 * Dependencies other than that are not tracked (see RULES.md, "Layers").
 */
import {cardDef} from './cards.js';
import {matchObj, evalVal, evalCond} from './query.js';

export const LAYERS = ['copy', 'control', 'type', 'color', 'ability', 'base', 'pt', 'switch'];

/**
 * Query. Definition for an object: its token definition or its card definition.
 *
 * @param {object} o - game object
 */
export function defOf(o) {
  return o.tdef || cardDef(o.card);
}

/**
 * Query. Base characteristics of an object, straight from its definition.
 *
 * @param {object} o - game object `{id, card, owner, controller, ...}`
 * @param {object} [def] - override definition (copy effects)
 * @returns {{oid:number,name:string,types:string[],subtypes:string[],colors:string[],kw:string[],abilities:object[],pow:number|undefined,tou:number|undefined,controller:number,owner:number,cmc:number,token:boolean,def:object}}
 */
export function baseChars(o, def = defOf(o)) {
  return {
    oid: o.id,
    name: def.name,
    types: [def.type],
    subtypes: def.subtypes.slice(),
    colors: def.colors.slice(),
    kw: def.kw.slice(),
    abilities: def.abilities.slice(),
    pow: def.pow,
    tou: def.tou,
    controller: o.controller,
    owner: o.owner,
    cmc: def.cmc,
    token: !!def.token,
    unique: !!def.unique,
    def,
  };
}

/**
 * Command. Applies one layered part to one table entry.
 *
 * @param {object} c - table entry (mutated)
 * @param {object} part - `{layer, ...}` from `staticParts`
 * @param {object} ctx - evaluation context
 */
function applyPart(c, part, ctx) {
  switch (part.layer) {
    case 'copy': {
      const base = baseChars({id: c.oid, controller: c.controller, owner: c.owner}, cardDef(part.copyOf));
      Object.assign(c, {name: base.name, types: base.types, subtypes: base.subtypes, colors: base.colors, kw: base.kw, abilities: base.abilities, pow: base.pow, tou: base.tou, def: base.def, cmc: base.cmc});
      break;
    }
    case 'control':
      c.controller = part.control === 'you' ? ctx.srcController : part.control;
      break;
    case 'type':
      if (part.setTypes) c.types = part.setTypes.slice();
      if (part.addTypes) for (const t of part.addTypes) if (!c.types.includes(t)) c.types.push(t);
      if (part.removeTypes) c.types = c.types.filter((t) => !part.removeTypes.includes(t));
      if (part.setSubtypes) c.subtypes = part.setSubtypes.slice();
      if (part.addSubtypes) for (const t of part.addSubtypes) if (!c.subtypes.includes(t)) c.subtypes.push(t);
      break;
    case 'color':
      if (part.setColors) c.colors = part.setColors.slice();
      if (part.addColors) for (const t of part.addColors) if (!c.colors.includes(t)) c.colors.push(t);
      break;
    case 'ability':
      if (part.lose === true || part.lose === 'all') {
        c.kw = [];
        c.abilities = c.abilities.filter((a) => a.type === 'static' || a.type === 'mana');
      } else if (part.lose) c.kw = c.kw.filter((k) => !part.lose.includes(k.split(':')[0]));
      if (part.kw) for (const k of part.kw) if (!c.kw.includes(k)) c.kw.push(k);
      if (part.grant) c.abilities = c.abilities.concat(part.grant.map((a, i) => ({...a, i: 100 + i, granted: true})));
      break;
    case 'base':
      if (part.setPow !== undefined) c.pow = evalVal(ctx, part.setPow);
      if (part.setTou !== undefined) c.tou = evalVal(ctx, part.setTou);
      break;
    case 'pt':
      if (c.pow === undefined) break;
      c.pow += evalVal(ctx, part.pow);
      c.tou += evalVal(ctx, part.tou);
      break;
    case 'switch':
      [c.pow, c.tou] = [c.tou, c.pow];
      break;
    default:
      throw new Error('Unknown layer ' + part.layer);
  }
}

/**
 * Query. Builds the derived table for every battlefield permanent. Result is cached on `state._d` until the
 * state's `rev` changes (every characteristic-affecting change bumps `rev`).
 *
 * @param {object} state
 * @returns {Object<number, object>} oid -> characteristics
 */
function derive(state) {
  const table = {};
  for (const oid of state.bf) table[oid] = baseChars(state.objs[oid]);
  const effects = [];
  for (const oid of state.bf) {
    const o = state.objs[oid];
    for (const ab of table[oid].abilities) {
      if (ab.type !== 'static') continue;
      for (const part of ab.parts) effects.push({layer: LAYERS.indexOf(part.layer), part, src: oid, ab, ts: o.ts * 256 + ab.i});
    }
  }
  for (const ce of state.cont) {
    for (const part of ce.parts) effects.push({layer: LAYERS.indexOf(part.layer), part, cont: ce, ts: ce.ts * 256 + 255});
  }
  effects.sort((a, b) => a.layer - b.layer || a.ts - b.ts);
  const cf = (oid) => table[oid];
  let lastLayer = -1;
  for (const e of effects) {
    if (e.layer !== lastLayer) {
      if (lastLayer < LAYERS.indexOf('pt') && e.layer >= LAYERS.indexOf('pt')) applyCounters(state, table);
      lastLayer = e.layer;
    }
    const src = e.src !== undefined ? table[e.src] : null;
    const base = {state, cf, source: e.src, you: src ? src.controller : e.cont.controller, srcController: src ? src.controller : e.cont.controller};
    if (e.ab && e.ab.cond && !evalCond(base, e.ab.cond)) continue;
    let targets;
    if (e.cont) {
      targets = e.cont.affects ? e.cont.affects.filter((id) => table[id]) : state.bf.filter((id) => matchObj(base, id, e.cont.filter));
    } else if (e.ab.affects === undefined || e.ab.affects === 'self') targets = [e.src];
    else if (e.ab.affects === 'attached') {
      const at = state.objs[e.src].attached;
      targets = at !== null && at !== undefined && table[at] ? [at] : [];
    } else targets = state.bf.filter((id) => matchObj(base, id, e.ab.affects));
    for (const id of targets) applyPart(table[id], e.part, base);
  }
  if (lastLayer < LAYERS.indexOf('pt')) applyCounters(state, table);
  return table;
}

/**
 * Command. Adds +1/+1 and -1/-1 counters to the table's power and toughness (start of the pt layer).
 */
function applyCounters(state, table) {
  for (const oid of state.bf) {
    const c = table[oid];
    if (c.pow === undefined) continue;
    const k = state.objs[oid].counters;
    const d = (k.p1 || 0) - (k.m1 || 0);
    c.pow += d;
    c.tou += d;
  }
}

/**
 * Query. Characteristics of any object in any zone. Battlefield permanents go through the layers (cached);
 * other zones use the base definition.
 *
 * @param {object} state
 * @param {number} oid
 * @returns {object} see `baseChars`
 */
export function chars(state, oid) {
  const o = state.objs[oid];
  if (o.zone !== 'battlefield') return baseChars(o);
  if (!state._d || state._d.rev !== state.rev) state._d = {rev: state.rev, table: derive(state)};
  return state._d.table[oid];
}

/**
 * Query. True when the object has the keyword (with or without a parameter) after layers.
 *
 * @param {object} state
 * @param {number} oid
 * @param {string} name - e.g. 'glide' or 'shield'
 */
export function hasKw(state, oid, name) {
  const kw = chars(state, oid).kw;
  for (let i = 0; i < kw.length; i++) if (kw[i] === name || kw[i].startsWith(name + ':')) return true;
  return false;
}
