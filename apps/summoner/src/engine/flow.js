/**
 * Game flow: the driver (pump/step), questions with the answer tape, costs and targets, activations, chains,
 * summons, battle and phases. Attached to the Game class of game.js.
 *
 * How questions work: a "procedure" (a summon, an activation, a chain resolution ...) is a plain function that may call
 * `g.pick / g.choose / g.yesno`. When the answer is not known yet the function throws NeedAnswer; the driver restores the state
 * from a snapshot taken before the run, stores the question in `s.pending`, and when the answer arrives it pushes it on the
 * procedure's tape and runs the whole procedure again. So procedures must be deterministic given state and tape.
 */
import {Game, NeedAnswer, RULES, FIELD, FOREVER} from './game.js';
import {CARD} from './registry.js';
import {canSum, assign, other} from './util.js';

const P = Game.prototype;
const MAX_PUMP_STEPS = 20000;  // safety net: a loop in rules code must fail loudly, not hang
const METHOD_SUBS = ['merge', 'invoke', 'stack', 'chord'];

const trigCache = new WeakMap();
/** Query. Trigger effects of a card definition, grouped by event name. */
function triggersOf(d) {
  let map = trigCache.get(d);
  if (!map) {
    map = new Map();
    for (const e of d.effects) if (e.kind === 'trigger') map.set(e.on, [...(map.get(e.on) ?? []), e]);
    trigCache.set(d, map);
  }
  return map;
}
const asList = v => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

// ============ questions ============
/** Command (reads the tape). Returns the next recorded answer or throws NeedAnswer. */
P.ask = function ask(spec) {
  const proc = this.s.proc;
  if (!proc) throw new Error(`question outside a procedure: ${spec.title}`);
  if (this.cur < proc.tape.length) return proc.tape[this.cur++];
  throw new NeedAnswer(spec);
};

/**
 * Command. Asks player `p` to pick cards. Returns the chosen uids.
 * Skipped (no question) when the choice is forced: as many options as `min`, with no sum rule.
 * @param {number} p
 * @param {number[]} options Candidate uids.
 * @param {{min?: number, max?: number, title?: string, src?: number, sumLevel?: {target: number, atLeast?: boolean}}} [o]
 */
P.pick = function pick(p, options, o = {}) {
  const {max = o.min ?? 1, title = 'Choose', src = null, sumLevel = null, role = 'choose'} = o;
  let min = o.min ?? 1;
  // Rules: an effect that asks for more cards than exist does as much as it can (the hand ran dry after a draw, say). A cost was checked before activation, so a short cost is a card bug.
  if (options.length < min) {
    if (role === 'cost' || sumLevel) throw new Error(`pick "${title}": ${options.length} options for min ${min}`);
    min = options.length;
    if (!min) return [];
  }
  if (!sumLevel && min > 0 && options.length === min) return [...options];
  const answer = this.ask({type: 'pick', p, options: [...options], min, max: Math.min(max, options.length), title, src, sumLevel, role});
  const ok = Array.isArray(answer) && new Set(answer).size === answer.length && answer.every(u => options.includes(u)) && answer.length >= min && answer.length <= max
    && (!sumLevel || (sumLevel.atLeast ? answer.reduce((t, u) => t + this.level(u), 0) >= sumLevel.target : answer.reduce((t, u) => t + this.level(u), 0) === sumLevel.target));
  if (!ok) throw new Error(`illegal answer to "${title}": ${JSON.stringify(answer)}`);
  return answer;
};
/** Command. Asks player `p` to choose one of several labelled options. Returns the index. */
P.choose = function choose(p, labels, o = {}) {
  if (labels.length === 1) return 0;
  const answer = this.ask({type: 'choice', p, options: labels, title: o.title ?? 'Choose', src: o.src ?? null});
  if (!Number.isInteger(answer) || answer < 0 || answer >= labels.length) throw new Error(`illegal choice ${answer}`);
  return answer;
};
/** Command. Asks a yes/no question. Returns a boolean. */
P.yesno = function yesno(p, title, o = {}) {
  const answer = this.ask({type: 'yesno', p, title, src: o.src ?? null});
  if (typeof answer !== 'boolean') throw new Error(`illegal yes/no answer ${answer}`);
  return answer;
};

// ============ driver ============
/** Command. Answers the pending question and runs the game to the next question. */
P.step = function step(answer) {
  const s = this.s, pend = s.pending;
  if (!pend) throw new Error('no pending question');
  s.pending = null; s.history++;
  if (pend.type === 'ask') s.proc.tape.push(answer);
  else {
    const action = pend.options[answer];
    if (!action) throw new Error(`bad menu answer ${answer}`);
    s.proc = {kind: 'action', a: action, p: pend.p, tape: [], ev: pend.ev ?? null};
  }
  this.pump();
};

/** Command. Runs procedures and flow until a question is pending or the duel is over. */
P.pump = function pump() {
  const s = this.s;
  for (let i = 0; !s.pending && s.winner === null; i++) {
    if (i > MAX_PUMP_STEPS) throw new Error('pump did not settle (rules loop)');
    if (s.proc) this.runProc(); else this.advance();
  }
};

/** Command. Runs the current procedure from its start with its tape; on NeedAnswer rolls the state back and asks. */
P.runProc = function runProc() {
  const s = this.s, logLength = s.log.length;
  const {log, ...rest} = s;
  const snap = structuredClone(rest);
  this.cur = 0;
  try {
    PROCS[s.proc.kind](this, s.proc);
    s.proc = null;
  } catch (e) {
    if (!(e instanceof NeedAnswer)) throw e;
    for (const k of Object.keys(s)) if (k !== 'log') delete s[k];
    Object.assign(s, snap);
    s.log.length = logLength;
    s.pending = {...e.spec, type: 'ask', kind: e.spec.type, proc: s.proc.kind};
    return;
  }
  this.sba();
};

/** Command. State-based cleanup: gear whose creature left the field goes to the crypt. */
P.sba = function sba() {
  for (const c of this.s.c) {
    if (c.zone === 'sup' && c.on !== null && !this.onField(c.on)) this.moveCard(c.uid, 'crypt', {reason: 'sba'});
  }
};

/** Command. One flow step when no procedure is running: windows, chain, triggers, battle, phases. May set `s.pending`. */
P.advance = function advance() {
  const s = this.s;
  if (s.trigq.length) { s.proc = {kind: 'trigger', tape: []}; return; }
  while (s.wins.length) {
    const w = s.wins[0];
    const options = this.responses(w.p, w.ev);
    if (!options.length) { s.wins.shift(); continue; }
    s.pending = {type: 'menu', ctx: 'respond', p: w.p, ev: w.ev, options: [...options, {type: 'pass'}]};
    return;
  }
  if (s.chain.length) { s.proc = {kind: 'resolve', tape: []}; return; }
  if (s.events.length) { this.collectTriggers(); return; }
  if (s.battle) { s.proc = {kind: s.battle.step === 'declared' ? 'battleFlip' : 'battleCalc', tape: []}; return; }
  if (s.nextPhase) { this.enterPhase(s.nextPhase); s.nextPhase = null; return; }
  this.phaseStep();
};

// ============ phases ============
/** Command. Applies a phase change. */
P.enterPhase = function enterPhase(phase) {
  const s = this.s;
  s.phase = phase;
  this.log(`-- ${phase} phase --`, {kind: 'phase'});
  this.emit('phaseStart', {phase, p: s.tp});
  if (phase === 'battle') for (const uid of this.mons(s.tp)) s.c[uid].attacks = 0;
};

/** Command. The phase machine: automatic phases run, main and battle ask the turn player. */
P.phaseStep = function phaseStep() {
  const s = this.s, p = s.tp;
  switch (s.phase) {
    case 'draw':
      if (!s.started) { s.started = true; }
      this.log(`Turn ${s.turn}: ${s.players[p].name}`, {kind: 'turn', p});
      s.players[p].normals = RULES.normals;
      for (const c of s.c) c.attacks = 0;
      if (!(s.turn === 1 && p === s.first)) this.draw(p, 1);
      this.enterPhase('upkeep');
      return;
    case 'upkeep':
      this.returnBanished();
      this.enterPhase('main1');
      return;
    case 'end':
      s.proc = {kind: 'endTurn', tape: []};
      return;
    default:
      s.pending = {type: 'menu', ctx: s.phase === 'battle' ? 'battle' : 'main', p, options: s.phase === 'battle' ? this.battleActions(p) : this.mainActions(p)};
  }
};

/** Command. Banished-until cards come back during their owner's upkeep. */
P.returnBanished = function returnBanished() {
  const s = this.s;
  for (const uid of [...this.z(s.tp, 'void')]) {
    const r = s.c[uid].flags.returnTo;
    if (!r || r.turn > s.turn || r.p !== s.tp) continue;
    if (r.zone === 'mon' && this.freeSlot(s.tp, 'mon') !== null) { this.moveCard(uid, 'mon', {p: s.tp, reason: 'return'}); this.emit('summoned', {uid, kind: 'return', p: s.tp}); }
    else this.moveCard(uid, 'hand', {reason: 'return'});
  }
};

// ============ procedures ============
const PROCS = {
  action: (g, proc) => g.doAction(proc.a, proc.p, proc.ev),

  trigger(g) {
    const s = g.s, entry = s.trigq[0];
    const c = s.c[entry.uid], d = CARD(c.id), e = d.effects.find(f => f.id === entry.eff);
    const x = g.x(entry.uid, entry.p, entry.ev);
    const ok = e.fromList.includes(c.zone) && g.onceOk(entry.uid, e) && (!e.cond || e.cond(g, x)) && g.costCan(e.cost, x) && g.targetCan(e.target, x);
    if (ok && (entry.optional ? g.yesno(entry.p, `Activate ${d.name}?`, {src: entry.uid}) : true)) g.activateEffect(entry.p, entry.uid, entry.eff, entry.ev);
    s.trigq.shift();
  },

  resolve(g) {
    const s = g.s, link = s.chain[s.chain.length - 1];
    const c = s.c[link.uid], d = CARD(c.id), e = d.effects.find(f => f.id === link.eff);
    s.resolving = true;
    const x = g.x(link.uid, link.p, link.ev);
    x.targets = link.targets.filter(([u, mv]) => s.c[u].mv === mv).map(([u]) => u);
    x.paid = link.paid; x.link = link;
    const creatureNegated = d.type === 'creature' && c.flags.negated >= s.turn;
    const fizzled = e.target && (e.target.min ?? 1) > 0 && x.targets.length === 0;
    if (!link.negated && !creatureNegated && !fizzled) {
      g.log(`${d.name} resolves.`, {kind: 'resolve', uid: link.uid, p: link.p});
      e.resolve?.(g, x);
    } else g.log(`${d.name} has no effect${link.negated ? ' (negated)' : fizzled ? ' (no target left)' : ''}.`, {kind: 'negated', uid: link.uid});
    s.chain.pop();
    const spent = e.kind === 'activate' && c.mv === link.mv && c.zone === 'sup' && ((d.type === 'rite' && ['normal', 'quick'].includes(d.sub)) || (d.type === 'ambush' && d.sub !== 'lingering'));
    if (spent) g.moveCard(link.uid, 'crypt', {reason: 'used'});
    if (!s.chain.length) s.resolving = false;
  },

  battleFlip(g) {
    const s = g.s, b = s.battle;
    if (!g.attackStillValid(b)) { g.endBattle(b, true); return; }
    if (b.t !== null && !s.c[b.t].face) g.flipUp(b.t);
    b.step = 'calc';
    const ev = g.emit('damageStep', {a: b.a, t: b.t, p: b.p});
    g.window(ev, other(b.p)); g.window(ev, b.p);
  },

  battleCalc(g) {
    const s = g.s, b = s.battle;
    s.resolving = true;
    if (!b.negated && g.attackStillValid(b)) g.battleDamage(b);
    g.endBattle(b, false);
    s.resolving = false;
  },

  endTurn(g) {
    const s = g.s, p = s.tp;
    const excess = g.z(p, 'hand').length - RULES.handLimit;
    if (excess > 0) {
      const gone = g.pick(p, g.z(p, 'hand'), {min: excess, title: `Discard ${excess} card${excess > 1 ? 's' : ''} (hand limit ${RULES.handLimit})`});
      g.discard(gone, {reason: 'handLimit'});
    }
    g.emit('turnEnd', {p});
    for (const c of s.c) {
      if (c.mods.some(m => m.until === 'end')) c.mods = c.mods.filter(m => m.until !== 'end');
      const back = c.flags.giveBack;
      if (back && FIELD.includes(c.zone)) { c.flags.giveBack = undefined; g.takeControl(c.uid, back.to); }
    }
    s.turn++; s.tp = other(p); s.phase = 'draw'; s.battle = null;
  },
};

// ============ costs and targets ============
const costItems = cost => asList(cost);

/** Query. Candidate uids for a cost or target spec {zones, who, filter, face, self}. */
P.candidates = function candidates(spec, x, targeting) {
  const who = spec.who ?? 'me', out = [];
  const players = who === 'me' ? [x.me] : who === 'opp' ? [x.opp] : [x.me, x.opp];
  for (const p of players) for (const zone of spec.zones ?? ['mon']) for (const uid of this.list(p, zone)) {
    if (uid === x.uid && !spec.self) continue;
    const info = this.info(uid);
    if (spec.face === 'up' && !info.face) continue;
    if (spec.face === 'down' && info.face) continue;
    if (spec.filter && !spec.filter(info, this, x)) continue;
    if (targeting && p !== x.me && FIELD.includes(zone) && this.has(uid, 'cantBeTargeted')) continue;
    out.push(uid);
  }
  return out;
};
const needed = spec => spec.n ?? 1;

/** Query. Whether all cost items can be paid by this effect now. */
P.costCan = function costCan(cost, x) {
  const c = this.s.c[x.uid];
  return costItems(cost).every(item => {
    if (item.life !== undefined) return this.life(x.me) > item.life;
    if (item.detach !== undefined) return c.charges.length >= item.detach;
    if (item.self) return true;
    if (item.discard !== undefined) return this.candidates({zones: ['hand'], filter: item.filter, self: false}, x).length >= item.discard;
    const spec = item.send ?? item.banish;
    if (spec) return this.candidates(spec, x).length >= needed(spec);
    return true;
  });
};
/** Command (may ask). Pays the cost items; records the moved cards in `x.paid`. */
P.payCost = function payCost(cost, x) {
  const c = this.s.c[x.uid];
  for (const item of costItems(cost)) {
    if (item.life !== undefined) this.payLife(x.me, item.life);
    else if (item.detach !== undefined) x.paid.push(...this.detach(x.uid, item.detach));
    else if (item.self) { this.moveCard(x.uid, item.self, {reason: 'cost'}); }
    else if (item.discard !== undefined) {
      const picked = this.pick(x.me, this.candidates({zones: ['hand'], filter: item.filter}, x), {min: item.discard, title: `Discard ${item.discard} as cost`, src: x.uid, role: 'cost'});
      this.discard(picked, {reason: 'cost'}); x.paid.push(...picked);
    } else {
      const spec = item.send ?? item.banish;
      const picked = this.pick(x.me, this.candidates(spec, x), {min: needed(spec), title: `${item.banish ? 'Banish' : 'Send'} ${needed(spec)} as cost`, src: x.uid, role: 'cost'});
      if (item.banish) this.banish(picked, {reason: 'cost'}); else this.moveAll(picked, spec.to ?? 'crypt', {reason: 'cost'});
      x.paid.push(...picked);
    }
  }
  void c;
};
/** Query. Whether a target spec has enough candidates. */
P.targetCan = function targetCan(spec, x) {
  if (!spec) return true;
  return this.candidates(spec, x, true).length >= (spec.min ?? 1);
};
/** Command (may ask). Chooses targets for an activation. */
P.chooseTargets = function chooseTargets(spec, x) {
  if (!spec) return [];
  const cands = this.candidates(spec, x, true);
  const min = spec.min ?? 1, max = spec.max ?? Math.max(min, 1);
  if (!cands.length) return [];
  return this.pick(x.me, cands, {min, max, title: spec.title ?? 'Choose target', src: x.uid, role: 'target'});
};

// ============ activations ============
P.onceKey = function onceKey(uid, e) { return `${e.perCard ? uid : this.s.c[uid].id}:${e.id}`; };
/** Query. False when the effect's once-per-turn / once-per-duel limit is used up. */
P.onceOk = function onceOk(uid, e) {
  if (!e.once) return true;
  const v = this.s.used[this.onceKey(uid, e)];
  return e.once === 'turn' ? v !== this.s.turn : v === undefined;
};

/**
 * Query. Whether player p can activate effect `e` of card `uid` now.
 * @param {{mode: 'main'|'respond', speedMin: number, ev?: object}} ctx
 */
P.canActivate = function canActivate(p, uid, e, ctx) {
  const s = this.s, c = s.c[uid], d = CARD(c.id);
  if (c.zone === 'charge' || e.kind === 'static' || e.kind === 'replace' || e.kind === 'trigger') return false;
  if (!e.fromList.includes(c.zone)) return false;
  const field = FIELD.includes(c.zone);
  if ((field ? c.ctrl : c.owner) !== p) return false;
  if (e.speed < ctx.speedMin) return false;
  if (ctx.mode === 'main' && e.on) return false;
  if (ctx.mode === 'respond' && e.on && ctx.ev?.name !== e.on) return false;
  if (field) {
    if (e.kind === 'activate') { if (c.face) return false; if (c.setTurn === s.turn && !e.flash) return false; }
    else if (!c.face && !e.faceDown) return false;
    if (d.type === 'creature' && c.flags.negated >= s.turn) return false;
  }
  if (c.zone === 'hand' && e.kind === 'activate') {
    if (d.sub === 'terrain' ? false : this.freeSlot(p, 'sup') === null) return false;
  }
  if (e.kind === 'activate' && d.type === 'rite' && this.locked(p, 'noRite', this.info(uid))) return false;
  if (e.kind === 'activate' && d.type === 'ambush' && this.locked(p, 'noAmbush', this.info(uid))) return false;
  if (!this.onceOk(uid, e)) return false;
  const x = this.x(uid, p, ctx.ev ?? null);
  if (e.cond && !e.cond(this, x)) return false;
  return this.costCan(e.cost, x) && this.targetCan(e.target, x);
};

/** Query. All activations player p could choose right now as menu actions. */
P.activations = function activations(p, ctx) {
  const out = [];
  for (const zone of ['hand', 'mon', 'sup', 'terrain', 'crypt', 'void', 'deck', 'vault']) {
    for (const uid of this.list(p, zone)) {
      const d = this.def(uid);
      for (const e of d.effects) if (this.canActivate(p, uid, e, ctx)) out.push({type: 'activate', uid, eff: e.id});
    }
  }
  return out;
};

/** Query. The activations available to player p when a response window opens for event `ev`. */
P.responses = function responses(p, ev) {
  const s = this.s;
  const top = s.chain.length ? s.chain[s.chain.length - 1].speed : 1;
  const speedMin = Math.max(2, ev.name === 'chainLink' ? ev.speed : top);
  return this.activations(p, {mode: 'respond', speedMin, ev});
};

/**
 * Command (may ask). Activates an effect: places the card, pays costs, chooses targets, puts a chain link on the chain
 * and opens the other player's response window.
 */
P.activateEffect = function activateEffect(p, uid, effId, ev = null) {
  const s = this.s, c = s.c[uid], d = CARD(c.id), e = d.effects.find(f => f.id === effId);
  const x = this.x(uid, p, ev);
  const from = c.zone;
  if (e.kind === 'activate') {
    if (from === 'hand') { this.moveCard(uid, d.sub === 'terrain' ? 'terrain' : 'sup', {p, face: true}); c.setTurn = s.turn; }
    else if (from === 'sup' && !c.face) { c.face = true; this.emit('revealed', {uid, p}); }
  }
  this.payCost(e.cost, x);
  x.targets = this.chooseTargets(e.target, x);
  const link = {uid, eff: effId, p, targets: x.targets.map(u => [u, s.c[u].mv]), paid: x.paid, ev, speed: e.speed, negated: false, from, mv: c.mv, name: d.name, n: s.chain.length};
  s.chain.push(link);
  if (e.once) s.used[this.onceKey(uid, e)] = e.once === 'turn' ? s.turn : true;
  this.log(`${s.players[p].name} activates ${d.name}${x.targets.length ? ` targeting ${x.targets.map(u => this.name(u)).join(', ')}` : ''}.`, {kind: 'activate', uid, p, targets: x.targets});
  this.emit('activated', {uid, p, speed: e.speed, type: d.type, sub: d.sub, link: link.n, effKind: e.kind});
  s.wins = [{ev: {name: 'chainLink', link: link.n, uid, p, speed: e.speed, type: d.type, sub: d.sub}, p: other(p)}];
};

/** Command. Finds queued events' triggers, orders them (turn player first), and queues them. */
P.collectTriggers = function collectTriggers() {
  const s = this.s, events = s.events;
  s.events = [];
  const found = [];
  for (const ev of events) {
    for (const c of s.c) {
      if (c.zone === 'charge') continue;
      const d = CARD(c.id), list = triggersOf(d).get(ev.name);
      if (!list) continue;
      for (const e of list) {
        if (!e.fromList.includes(c.zone)) continue;
        if (FIELD.includes(c.zone) && !c.face && !e.faceDown) continue;
        if (d.type === 'creature' && FIELD.includes(c.zone) && c.flags.negated >= s.turn) continue;
        const p = FIELD.includes(c.zone) ? c.ctrl : c.owner;
        if (!this.onceOk(c.uid, e)) continue;
        const x = this.x(c.uid, p, ev);
        if (e.cond && !e.cond(this, x)) continue;
        found.push({uid: c.uid, eff: e.id, p, ev, optional: !e.mandatory});
      }
    }
  }
  const rank = t => (t.p === s.tp ? 0 : 2) + (t.optional ? 1 : 0);
  found.sort((a, b) => rank(a) - rank(b));
  s.trigq.push(...found);
};

// ============ actions ============
/** Query. Offers needed to Normal Summon or Set a creature from the hand. */
P.offersFor = function offersFor(uid) {
  const d = this.def(uid);
  if (d.offers !== undefined) return d.offers;
  const level = this.level(uid);
  for (const [at, n] of RULES.offerAt) if (level >= at) return n;
  return 0;
};
/** Query. Whether a creature from the hand can be Normal Summoned or Set now. */
P.canNormal = function canNormal(p, uid) {
  const d = this.def(uid);
  if (d.type !== 'creature' || METHOD_SUBS.includes(d.sub) || d.noNormal) return false;
  const need = this.offersFor(uid), mons = this.mons(p);
  return need > 0 ? mons.length >= need : this.freeSlot(p, 'mon') !== null;
};

/** Query. Vault summons (stack and chord) player p could do now. */
P.vaultSummons = function vaultSummons(p) {
  const out = [];
  for (const uid of this.list(p, 'vault')) {
    const d = this.def(uid);
    if (this.locked(p, 'noSpecial', this.info(uid))) continue;
    if (d.sub === 'stack' && this.stackOptions(p, uid).length >= (d.mats ?? 2)) out.push({type: 'stack', uid});
    if (d.sub === 'chord' && this.chordLeads(p, uid).length) out.push({type: 'chord', uid});
  }
  return out;
};
/** Query. Field creatures that can be materials of a stack creature. */
P.stackOptions = function stackOptions(p, uid) {
  const d = this.def(uid);
  return this.find(p, 'mon', c => c.face && c.level === d.level && (!d.stackFilter || d.stackFilter(c, this)));
};
/** Query. Lead creatures for a chord summon for which a full set of other materials exists. */
P.chordLeads = function chordLeads(p, uid) {
  const d = this.def(uid), spec = d.chord;
  return this.find(p, 'mon', c => c.face && c.lead && (!spec.lead || spec.lead(c, this))).filter(lead => {
    const others = this.chordOthers(p, uid, lead);
    return canSum(others.map(u => this.level(u)), d.level - this.level(lead), {min: spec.min ?? 1, max: spec.max ?? 3});
  });
};
P.chordOthers = function chordOthers(p, uid, lead) {
  const spec = this.def(uid).chord;
  return this.find(p, 'mon', c => c.face && !c.lead && c.uid !== lead && (!spec.others || spec.others(c, this)));
};

/** Query. The turn player's options in a main phase. */
P.mainActions = function mainActions(p) {
  const s = this.s, out = [], pl = s.players[p];
  if (pl.normals > 0 && !this.locked(p, 'noNormal')) {
    for (const uid of this.z(p, 'hand')) if (this.canNormal(p, uid)) { out.push({type: 'summon', uid}); out.push({type: 'set', uid}); }
  }
  if (this.freeSlot(p, 'sup') !== null) for (const uid of this.z(p, 'hand')) if (this.def(uid).type !== 'creature') out.push({type: 'set', uid});
  for (const uid of this.mons(p)) {
    const c = s.c[uid];
    if (!c.face && c.setTurn < s.turn && c.moved !== s.turn) out.push({type: 'reveal', uid});
    if (c.face && c.summonTurn !== s.turn && c.setTurn !== s.turn && c.moved !== s.turn && c.attacks === 0 && !this.has(uid, 'cantChangePos')) out.push({type: 'pos', uid});
  }
  out.push(...this.vaultSummons(p));
  out.push(...this.activations(p, {mode: 'main', speedMin: 1}));
  const canBattle = s.phase === 'main1' && !(s.turn === 1 && p === s.first);
  if (canBattle) out.push({type: 'phase', to: 'battle'});
  out.push({type: 'phase', to: 'end'});
  return out;
};

/** Query. Attack targets of a creature: opposing creatures, or null for a direct attack. */
P.attackTargets = function attackTargets(p, uid) {
  const opp = other(p), mons = this.mons(opp), out = [];
  const taunts = mons.filter(u => this.s.c[u].face && this.has(u, 'taunt'));
  const targets = (taunts.length ? taunts : mons).filter(u => !this.has(u, 'cantBeAttacked'));
  out.push(...targets);
  if (!mons.length || (this.has(uid, 'direct') && !taunts.length)) out.push(null);
  return out;
};
/** Query. The turn player's options in the battle phase. */
P.battleActions = function battleActions(p) {
  const s = this.s, out = [];
  if (!this.locked(p, 'noBattle')) {
    for (const uid of this.mons(p)) {
      const c = s.c[uid];
      if (!c.face || c.pos !== 'atk' || c.attacks >= this.attacksAllowed(uid) || this.has(uid, 'cantAttack')) continue;
      for (const target of this.attackTargets(p, uid)) out.push({type: 'attack', uid, target});
    }
  }
  out.push(...this.activations(p, {mode: 'main', speedMin: 1}).filter(a => this.def(a.uid).effects.find(e => e.id === a.eff).speed >= 2));
  out.push({type: 'phase', to: 'main2'}, {type: 'phase', to: 'end'});
  return out;
};

/** Command (may ask). Performs one chosen action. */
P.doAction = function doAction(a, p, ev) {
  const s = this.s, pl = s.players[p];
  switch (a.type) {
    case 'pass': s.wins.shift(); return;
    case 'phase': this.log(`${pl.name} moves to the ${a.to} phase.`, {kind: 'phaseMove', p}); s.nextPhase = a.to; this.window(this.emit('phaseEnd', {phase: s.phase, p}), other(p)); return;
    case 'summon': return this.normalSummon(p, a.uid, true);
    case 'set': return this.normalSummon(p, a.uid, false);
    case 'reveal': {
      const c = s.c[a.uid]; c.face = true; c.pos = 'atk'; c.summonKind = 'reveal'; c.summonTurn = s.turn;
      this.log(`${pl.name} reveals ${this.name(a.uid)}.`, {kind: 'reveal', uid: a.uid, p});
      this.emit('flipped', {uid: a.uid, p});
      const sev = this.emit('summoned', {uid: a.uid, kind: 'reveal', p});
      this.window(sev, other(p));
      return;
    }
    case 'pos': { const c = s.c[a.uid]; this.setPos(a.uid, c.pos === 'atk' ? 'def' : 'atk'); this.log(`${pl.name} turns ${this.name(a.uid)} to ${c.pos === 'atk' ? 'attack' : 'guard'}.`, {kind: 'pos', uid: a.uid, p}); return; }
    case 'stack': return this.stackSummon(p, a.uid);
    case 'chord': return this.chordSummon(p, a.uid);
    case 'activate': return this.activateEffect(p, a.uid, a.eff, ev);
    case 'attack': return this.declareAttack(p, a.uid, a.target);
    default: throw new Error(`unknown action ${a.type}`);
  }
};

/** Command (may ask). Normal Summon or Set from the hand (creatures use an offer for high levels; rites and ambushes are only set). */
P.normalSummon = function normalSummon(p, uid, faceUp) {
  const s = this.s, c = s.c[uid], d = CARD(c.id), pl = s.players[p];
  if (d.type !== 'creature') {
    this.moveCard(uid, 'sup', {p, face: false}); c.setTurn = s.turn;
    this.log(`${pl.name} sets a card.`, {kind: 'set', p, uid});
    this.window(this.emit('set', {uid, p}), other(p));
    return;
  }
  const need = this.offersFor(uid);
  if (need > 0) {
    const offers = this.pick(p, this.mons(p), {min: need, title: `Offer ${need} creature${need > 1 ? 's' : ''} for ${d.name}`, src: uid, role: 'cost'});
    for (const t of offers) this.moveCard(t, 'crypt', {reason: 'offer', by: uid});
  }
  pl.normals--;
  this.moveCard(uid, 'mon', {p, face: faceUp, pos: faceUp ? 'atk' : 'def', reason: 'summon'});
  c.summonKind = faceUp ? 'normal' : 'set'; c.summonTurn = s.turn; c.setTurn = s.turn;
  if (faceUp) {
    this.log(`${pl.name} Normal Summons ${d.name}${need ? ` (offering ${need})` : ''}.`, {kind: 'summon', p, uid, how: 'normal'});
    this.finishSummon(uid, 'normal', p);
  } else {
    this.log(`${pl.name} sets a creature.`, {kind: 'set', p, uid});
    this.window(this.emit('set', {uid, p}), other(p));
  }
};

/** Command. Emits `summoned` and opens the opponent's window. */
P.finishSummon = function finishSummon(uid, kind, p) {
  const ev = this.emit('summoned', {uid, kind, p});
  this.window(ev, other(p));
};

/**
 * Command (may ask). Special Summons ("Call") a card from anywhere.
 * @param {number} uid
 * @param {{p?: number, pos?: 'atk'|'def'|'choose', face?: boolean, kind?: string, by?: number}} [o] kind: 'call' (effects), or a method name.
 * @returns {boolean} false when it cannot be summoned (no room, lock, or a method creature never summoned properly).
 */
P.call = function call(uid, o = {}) {
  const s = this.s, c = s.c[uid], d = CARD(c.id);
  const p = o.p ?? c.owner, kind = o.kind ?? 'call';
  if (d.type !== 'creature' || this.locked(p, 'noSpecial', this.info(uid))) return false;
  if (kind === 'call' && METHOD_SUBS.includes(d.sub) && !c.proper) return false;
  if (this.freeSlot(p, 'mon') === null) return false;
  let pos = o.pos ?? 'atk';
  if (pos === 'choose') pos = this.choose(p, ['Attack position', 'Guard position'], {title: `Position for ${d.name}`, src: uid}) === 0 ? 'atk' : 'def';
  const face = o.face ?? true;
  if (!this.moveCard(uid, 'mon', {p, face, pos: face ? pos : 'def', reason: 'summon', by: o.by})) return false;
  c.summonKind = kind; c.summonTurn = s.turn; c.setTurn = s.turn;
  if (kind !== 'call') c.proper = true;
  const verb = {call: 'Calls', merge: 'Merge Summons', invoke: 'Invoke Summons', stack: 'Stack Summons', chord: 'Chord Summons'}[kind] ?? 'Summons';
  this.log(face ? `${s.players[p].name} ${verb} ${d.name}.` : `${s.players[p].name} sets a creature face-down.`, {kind: 'summon', p, uid, how: kind});
  if (face) this.finishSummon(uid, kind, p);
  return true;
};

// ---- method summons ----
const slotPredicate = slot => info => (slot.name ? info.name === slot.name : true) && (slot.kind ? info.kind === slot.kind : true) && (slot.element ? info.element === slot.element : true)
  && (slot.arch ? info.arch === slot.arch : true) && (slot.filter ? slot.filter(info) : true);

/** Query. Material slots of a merge creature as predicates over card info (a plain {count, filter} spec gives `variable`). */
P.materialSlots = function materialSlots(spec) {
  if (Array.isArray(spec)) return {fixed: spec.map(slotPredicate)};
  return {variable: {min: spec.count?.[0] ?? 2, max: spec.count?.[1] ?? spec.count?.[0] ?? 2, pred: slotPredicate(spec)}};
};
/** Query. Pool of uids for method materials: the listed zones of player p. */
P.materialPool = function materialPool(p, zones) { return zones.flatMap(zone => this.list(p, zone)); };
P.materialsPossible = function materialsPossible(p, uid, pool) {
  const spec = this.materialSlots(this.def(uid).materials), infos = pool.map(u => this.info(u));
  if (spec.fixed) return assign(spec.fixed.map(pred => info => pred(info)), infos) !== null;
  return infos.filter(spec.variable.pred).length >= spec.variable.min;
};
/** Command (may ask). Chooses the materials for a merge creature. */
P.chooseMaterials = function chooseMaterials(p, uid, pool) {
  const spec = this.materialSlots(this.def(uid).materials), name = this.name(uid);
  if (spec.variable) {
    const {min, max, pred} = spec.variable;
    return this.pick(p, pool.filter(u => pred(this.info(u))), {min, max, title: `Choose materials for ${name}`, src: uid});
  }
  const chosen = [], infos = new Map(pool.map(u => [u, this.info(u)]));
  spec.fixed.forEach((pred, i) => {
    const rest = spec.fixed.slice(i + 1);
    const opts = pool.filter(u => !chosen.includes(u) && pred(infos.get(u)) && assign(rest, pool.map(w => infos.get(w)), [...chosen, u].map(w => infos.get(w))) !== null);
    chosen.push(this.pick(p, opts, {title: `Material ${i + 1} for ${name}`, src: uid})[0]);
  });
  return chosen;
};

/**
 * Command (may ask). Merge Summon from the Vault, using materials from `pool` zones (default field and hand). For rite effects.
 * @param {number} p
 * @param {{pool?: string[], filter?: (info: object, g: Game) => boolean, pos?: string}} [o]
 * @returns {number|null} The summoned uid, or null when no merge creature is possible.
 */
P.mergeSummon = function mergeSummon(p, o = {}) {
  const pool = this.materialPool(p, o.pool ?? ['mon', 'hand']);
  const options = this.list(p, 'vault').filter(u => this.def(u).sub === 'merge' && (!o.filter || o.filter(this.info(u), this)) && this.materialsPossible(p, u, pool));
  if (!options.length) return null;
  const uid = this.pick(p, options, {title: 'Choose a Merge creature to summon', src: o.src})[0];
  const mats = this.chooseMaterials(p, uid, pool);
  this.toCrypt(mats, {reason: 'material', by: uid});
  return this.call(uid, {p, kind: 'merge', pos: o.pos ?? 'atk'}) ? uid : null;
};
/** Query. Whether a merge summon is possible (for rite conditions). */
P.canMerge = function canMerge(p, o = {}) {
  const pool = this.materialPool(p, o.pool ?? ['mon', 'hand']);
  return this.list(p, 'vault').some(u => this.def(u).sub === 'merge' && (!o.filter || o.filter(this.info(u), this)) && this.materialsPossible(p, u, pool));
};

/** Query. Invoke candidates: hand creatures of sub 'invoke' whose level can be met by the pool. */
P.invokeOptions = function invokeOptions(p, o = {}) {
  const pool = this.materialPool(p, o.pool ?? ['hand', 'mon']);
  return this.list(p, 'hand').filter(u => this.def(u).sub === 'invoke' && (!o.filter || o.filter(this.info(u), this))
    && canSum(pool.filter(w => w !== u).map(w => this.level(w)), this.level(u), {atLeast: true, min: 1}));
};
/** Command (may ask). Invoke Summon: offer cards whose levels add up to at least the creature's level. */
P.invokeSummon = function invokeSummon(p, o = {}) {
  const options = this.invokeOptions(p, o);
  if (!options.length) return null;
  const uid = this.pick(p, options, {title: 'Choose a creature to invoke', src: o.src})[0];
  const pool = this.materialPool(p, o.pool ?? ['hand', 'mon']).filter(w => w !== uid);
  const mats = this.pick(p, pool, {min: 1, max: pool.length, title: `Offer cards with total level ${this.level(uid)} or more`, src: uid, sumLevel: {target: this.level(uid), atLeast: true}});
  this.toCrypt(mats, {reason: 'material', by: uid});
  return this.call(uid, {p, kind: 'invoke', pos: o.pos ?? 'atk'}) ? uid : null;
};

/** Command (may ask). Stack Summon: same-level creatures go under the Vault creature as charges. */
P.stackSummon = function stackSummon(p, uid) {
  const d = this.def(uid), n = d.mats ?? 2;
  const mats = this.pick(p, this.stackOptions(p, uid), {min: n, max: n, title: `Choose ${n} creatures of level ${d.level} to stack`, src: uid});
  for (const m of mats) { this.addCharge(uid, m); const mc = this.s.c[m]; mc.mods = []; mc.flags = {}; mc.counters = {}; }
  this.call(uid, {p, kind: 'stack'});
};
/** Command (may ask). Chord Summon: a lead creature plus others whose levels add up to the target level. */
P.chordSummon = function chordSummon(p, uid) {
  const d = this.def(uid), spec = d.chord;
  const lead = this.pick(p, this.chordLeads(p, uid), {title: `Choose the lead for ${d.name}`, src: uid})[0];
  const others = this.chordOthers(p, uid, lead);
  const target = d.level - this.level(lead);
  const rest = this.pick(p, others, {min: spec.min ?? 1, max: spec.max ?? 3, title: `Choose others (levels add to ${target})`, src: uid, sumLevel: {target}});
  this.toCrypt([lead, ...rest], {reason: 'material', by: uid});
  this.call(uid, {p, kind: 'chord'});
};

// ============ battle ============
/** Command. Declares an attack. */
P.declareAttack = function declareAttack(p, uid, target) {
  const s = this.s, c = s.c[uid];
  c.attacks++;
  s.battle = {a: uid, t: target, step: 'declared', p, negated: false};
  this.log(`${s.players[p].name} attacks ${target === null ? 'directly' : this.name(target)} with ${this.name(uid)}.`, {kind: 'attack', p, uid, target});
  const ev = this.emit('attackDeclared', {uid, target, p});
  this.window(ev, other(p));
};
/** Query. Whether the declared attack can still go on. */
P.attackStillValid = function attackStillValid(b) {
  const a = this.s.c[b.a];
  if (b.negated || !FIELD.includes(a.zone) || a.ctrl !== b.p || !a.face || a.pos !== 'atk') return false;
  if (b.t !== null && (this.s.c[b.t].zone !== 'mon' || this.s.c[b.t].ctrl === b.p)) return false;
  return true;
};
/** Command. Ends the current battle; an attack whose target vanished may be declared again. */
P.endBattle = function endBattle(b, replay) {
  const s = this.s;
  if (replay && !b.negated && FIELD.includes(s.c[b.a].zone) && b.t !== null && s.c[b.t].zone !== 'mon') s.c[b.a].attacks--;
  this.emit('battleEnd', {a: b.a, t: b.t, p: b.p});
  s.battle = null;
};
/** Command (may ask). Damage calculation and destruction for one attack. */
P.battleDamage = function battleDamage(b) {
  const a = b.a, t = b.t, p = b.p, opp = other(p), A = this.atk(a);
  if (t === null) { this.damage(opp, A, 'battle'); this.emit('battleDamage', {p: opp, n: A, attacker: a, target: null}); return; }
  const tp = this.s.c[t].pos;
  this.emit('battled', {a, t, p});
  if (tp === 'atk') {
    const T = this.atk(t), diff = A - T;
    this.log(`${this.name(a)} (${A}) clashes with ${this.name(t)} (${T}).`, {kind: 'clash', a, t});
    if (diff > 0) { this.destroy(t, {reason: 'battle', by: a}); this.damage(opp, diff, 'battle'); }
    else if (diff < 0) { this.destroy(a, {reason: 'battle', by: t}); this.damage(p, -diff, 'battle'); }
    else { this.destroy([a, t], {reason: 'battle'}); }
  } else {
    const D = this.dfn(t), diff = A - D;
    this.log(`${this.name(a)} (${A}) strikes the guarding ${this.name(t)} (DEF ${D}).`, {kind: 'clash', a, t});
    if (diff > 0) { this.destroy(t, {reason: 'battle', by: a}); if (this.has(a, 'pierce')) this.damage(opp, diff, 'battle'); }
    else if (diff < 0) this.damage(p, -diff, 'battle');
  }
};

// ============ negation helpers for effects ============
/** Command. Negates a chain link by index (its effect will not resolve). */
P.negateLink = function negateLink(index, o = {}) {
  const link = this.s.chain[index];
  if (!link) return false;
  link.negated = true;
  if (o.destroy && this.onField(link.uid)) this.destroy(link.uid, {by: o.by});
  return true;
};
/** Command (may ask). Negates a summon that just happened: it never triggers and the creature is destroyed. */
P.negateSummon = function negateSummon(ev, o = {}) {
  this.cancelEvents('summoned', ev.uid);
  this.cancelEvents('flipped', ev.uid);
  if (this.onField(ev.uid)) this.destroy(ev.uid, {by: o.by});
};
/** Command. Negates the attack being resolved. */
P.negateAttack = function negateAttack() { if (this.s.battle) this.s.battle.negated = true; };

// ============ search / pick helpers for effect authors ============
/**
 * Command (may ask). Adds a card from the deck (or another zone) to the hand.
 * @param {number} p
 * @param {(info: object, g: Game) => boolean} filter
 * @param {{n?: number, from?: string, title?: string, src?: number}} [o]
 * @returns {number[]} uids added.
 */
P.search = function search(p, filter, o = {}) {
  if (this.locked(p, 'noSearch')) return [];
  const zone = o.from ?? 'deck', n = o.n ?? 1;
  const options = this.find(p, zone, filter);
  if (!options.length) { if (zone === 'deck') this.shuffle(p); return []; }
  const picked = this.pick(p, options, {min: 0, max: n, title: o.title ?? 'Choose a card to add to your hand', src: o.src});
  this.toHand(picked, {reason: 'search'});
  if (zone === 'deck') this.shuffle(p);
  if (picked.length) this.log(`${this.s.players[p].name} adds ${picked.length} card${picked.length > 1 ? 's' : ''} to hand.`, {kind: 'search', p});
  return picked;
};

/** Query. A readable line for a menu action (used by logs and the UI). */
P.describe = function describe(a) {
  const n = u => this.name(u);
  switch (a.type) {
    case 'summon': return `Summon ${n(a.uid)}`;
    case 'set': return `Set ${this.def(a.uid).type === 'creature' ? 'creature' : 'card'} ${n(a.uid)}`;
    case 'reveal': return `Reveal ${n(a.uid)}`;
    case 'pos': return `Change position of ${n(a.uid)}`;
    case 'stack': return `Stack Summon ${n(a.uid)}`;
    case 'chord': return `Chord Summon ${n(a.uid)}`;
    case 'activate': return `Activate ${n(a.uid)}${this.def(a.uid).effects.length > 1 ? ` (${a.eff})` : ''}`;
    case 'attack': return `Attack ${a.target === null ? 'directly' : n(a.target)} with ${n(a.uid)}`;
    case 'phase': return `Go to ${a.to} phase`;
    case 'pass': return 'Pass';
    default: return a.type;
  }
};

export {FOREVER};
