/**
 * Tank Arena matches shared online. One machine (the host: the player who started the match) runs the real match (tankarena/match.js, with its
 * bots). Everyone else at the arena runs a MirrorMatch: the same data, filled from the host's snapshots, with the host's events (shots, blasts,
 * hurt, turns) replayed so they hear and see the same. A guest takes a bot's seat by sitting in that tank; from then on the host treats the
 * seat as a human (no bot plays it), reads that player's drive, aim and weapon from `arenain` reports during their turn, and fires when they ask.
 * Block changes of the match travel as ordinary block edits (the host edits the world), so nothing about the ground is sent here.
 *
 * Messages (only to players that said `ext`):
 *  - `arenastart` {id, host, arsenal, fallGap, bounds, tanks: [{name, color, bot, human, x, y, z, yaw, skill}]}: a match begins (also sent to a late player).
 *  - `arenasnap` {id, ph, tn, tm, w, r, wi, tr: tank rows, sh: shot rows, am?: ammo, ev: events}: the state, about 5 a second, 15 while shells fly.
 *  - `arenaseat` {id, seat, name, bot, human}: a seat changed hands.  `arenaend` {id}: the host ended the match.
 *  - guest to host: `arenajoin` {id, seat}, `arenain` {id, seat, row}, `arenafire` {id, seat, row}, `arenaleave` {id}, `arenaask` {}.
 * The sizes: a tank row is 14 numbers, a shot row 10; four tanks and ten shells are about 1.2 KB a snapshot.
 */
import {WEAPONS} from "../tankarena/weapons.js";
import {ArenaMatch} from "../tankarena/match.js";
import {ARENA} from "../tankarena/site.js";

/** Seconds between snapshots with nothing in flight, and while shells fly (a shell moves about 50 blocks a second, the guest extrapolates between snapshots). */
const SNAP_IDLE_S = 0.2, SNAP_SHOTS_S = 1 / 15;
/** Seconds between a guest's reports of its own tank during its turn. */
const REPORT_S = 0.1;
/** A tank the host moved (a blink, a fall, a blast) by more than this many blocks from where its own player has it is put where the host says. */
const ADOPT_DIST = 2;
/** Snapshots go only to players this close to the arena's middle (blocks): the distance at which the arena packs up (tankarena/runtime.js LEAVE). */
const LISTEN = ARENA.reach + 70;
/** Seconds a seat is kept for a player who dropped out of the room (not one who got up): only that player (by author) can take it back. */
const SEAT_HOLD_S = 30;
/** Rounding of every number sent: hundredths of a block or of a radian. */
const SCALE = 100;
/** Ammo of an unlimited weapon (Infinity does not survive JSON). */
const UNLIMITED = -1;

/** Pure function. A number rounded to hundredths. @example r2(1.23456) // 1.23 */
export const r2 = v => Math.round(v * SCALE) / SCALE;

/**
 * Pure function. The numbers of one tank that change during a match: x y z, yaw, turretYaw, pitch, power, weapon, health, alive, score, kills, ward, fuel.
 * @example tankRow({pos: [1, 2, 3], yaw: 0.5, turretYaw: 1, pitch: 0.7, power: 55, weapon: 0, health: 100, alive: true, score: 0, kills: 0, ward: 0, fuel: 14}).length // 14
 */
export const tankRow = t => [...t.pos, t.yaw, t.turretYaw, t.pitch, t.power, t.weapon, t.health, +t.alive, t.score, t.kills, t.ward, t.fuel].map(r2);

/** Pure function. A shot as numbers: id, weapon index, position (3), velocity (3), mode ("" when none), alive. @example shotRow({id: 4, w: WEAPONS[0], pos: [1, 2, 3], vel: [4, 5, 6], alive: true}) // [4, 0, 1, 2, 3, 4, 5, 6, "", 1] */
export const shotRow = s => [s.id, WEAPONS.indexOf(s.w), ...s.pos.map(r2), ...s.vel.map(r2), s.mode ?? "", +s.alive];

/** Pure function. The ammo of every tank as plain numbers (unlimited as -1). @example ammoRows([{ammo: [Infinity, 2]}]) // [[-1, 2]] */
export const ammoRows = tanks => tanks.map(t => t.ammo.map(n => n === Infinity ? UNLIMITED : n));

/**
 * Pure function. An event's data made plain for a message: tanks become {$t: seat}, weapons {$w: index}, shots {$s: row}, anything else is copied.
 *
 * @param {*} v @param {object[]} tanks - the match's tanks
 * @example encode({tank: tanks[1], weapon: WEAPONS[2], pos: [1, 2, 3]}, tanks) // {tank: {$t: 1}, weapon: {$w: 2}, pos: [1, 2, 3]}
 */
export function encode(v, tanks) {
  if (Array.isArray(v)) return v.map(x => encode(x, tanks));
  if (!v || typeof v !== "object") return v;
  const seat = tanks.indexOf(v);
  if (seat >= 0) return {$t: seat};
  if (WEAPONS.includes(v)) return {$w: WEAPONS.indexOf(v)};
  if (v.w && v.pos && v.vel) return {$s: shotRow(v)};
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x, tanks)]));
}

/** Pure function. The reverse of `encode` for a MirrorMatch (shots come from its table, so one shot is one object). */
export function decode(v, mirror) {
  if (Array.isArray(v)) return v.map(x => decode(x, mirror));
  if (!v || typeof v !== "object") return v;
  if ("$t" in v) return mirror.tanks[v.$t];
  if ("$w" in v) return WEAPONS[v.$w];
  if ("$s" in v) return mirror.shotFrom(v.$s);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x, mirror)]));
}

/** The match on a guest's machine: the host's state, filled in from snapshots. It has the data and the questions of an ArenaMatch, and no rules of its own. */
export class MirrorMatch extends ArenaMatch {
  /** @param {object} env - {getBlock, setBlock, emit} @param {object[]} roster @param {object} o - as ArenaMatch @param {{fire: Function}} link */
  constructor(env, roster, o, link) {
    super(env, roster, o);
    this.link = link; this.table = new Map(); this.mine = null;
  }

  /** Command. Nothing: the host starts the turns. */
  start() {}

  /** Command. Time passes: the clock and the shells move on between snapshots. */
  step(dt) {
    this.time += dt;
    if (this.phase === "aim") this.timer -= dt;
    for (const s of this.shots) s.pos = s.pos.map((p, i) => p + s.vel[i] * dt);
  }

  /** Command. This player's tank asks to fire: the aim goes to the host, which fires. Returns false when it cannot be asked (not its turn, nothing left in that weapon). */
  fire(t) {
    if (this.phase !== "aim" || t !== this.current || !t.alive) return false;
    if (!(t.ammo[t.weapon] > 0)) { this.emit("empty", {tank: t, weapon: WEAPONS[t.weapon]}); return false; }
    this.link.fire(t);
    return true;
  }

  /** Command. The shot object of a row: the one already known, moved, or a new one. */
  shotFrom(row) {
    const [id, wi, x, y, z, vx, vy, vz, mode, alive] = row;
    let s = this.table.get(id);
    if (!s) this.table.set(id, s = {id, w: WEAPONS[wi], kind: WEAPONS[wi].shot, owner: null, age: 0});
    Object.assign(s, {pos: [x, y, z], vel: [vx, vy, vz], mode: mode || undefined, alive: !!alive});
    return s;
  }

  /** Command. Takes a snapshot of the host's match: the state first, then its events in order. */
  apply(snap) {
    const turnChanged = snap.tn !== this.turn;
    this.phase = snap.ph; this.turn = snap.tn; this.timer = snap.tm; this.wind = snap.w; this.round = snap.r;
    this.winner = snap.wi >= 0 ? this.tanks[snap.wi] : null;
    snap.tr.forEach((row, i) => this.applyRow(this.tanks[i], row, turnChanged));
    if (snap.am) snap.am.forEach((a, i) => { this.tanks[i].ammo = a.map(n => n === UNLIMITED ? Infinity : n); });
    const live = snap.sh.map(row => this.shotFrom(row));
    for (const [id, s] of this.table) if (!live.includes(s)) { s.alive = false; this.table.delete(id); }
    this.shots = live;
    for (const [type, data] of snap.ev ?? []) {
      const d = decode(data, this);
      if (type === "blink") d.tank.pos = [...d.to];
      this.emit(type, d);
    }
  }

  /** Command. One tank's row. The player's own tank keeps its own place, aim and weapon (it drives and aims here) unless the host moved it far (never during its own turn: the host follows its reports then). */
  applyRow(t, [x, y, z, yaw, turretYaw, pitch, power, weapon, health, alive, score, kills, ward, fuel], turnChanged) {
    const mine = t === this.mine, driving = mine && this.phase === "aim" && this.current === t;
    if (!mine || !driving && Math.hypot(t.pos[0] - x, t.pos[1] - y, t.pos[2] - z) > ADOPT_DIST) { t.pos = [x, y, z]; t.yaw = yaw; }
    if (!mine) { t.turretYaw = turretYaw; t.pitch = pitch; t.power = power; t.weapon = weapon; }
    Object.assign(t, {health, alive: !!alive, score, kills, ward});
    t.fuel = mine && !turnChanged ? Math.min(t.fuel, fuel) : fuel;
  }
}

/** Command. One seat's part of the sync with the runtime: what the runtime keeps in `net` (see tankarena/runtime.js). */
export class ArenaSync {
  /** @param {import("./online.js").Online} online @param {import("./sync.js").Shared} shared */
  constructor(online, shared) {
    this.online = online; this.shared = shared;
    this.arena = online.g.tankArena;
    this.arena.net = this;
    this.id = 0; this.humans = new Map(); this.held = new Map(); // host: seat -> peer id; seat -> {author, until} of a player who dropped
    this.events = []; this.sendClock = 0; this.ammoKey = ""; this.reports = new Map();
    this.remote = null; this.host = null; this.reportClock = 0; this.joining = null; this.asked = 0; // guest
  }

  /** Query. This machine's player id. */
  get self() { return this.online.net.selfId; }

  /** Query. Whether this machine runs the match. */
  get hosting() { return !!this.arena.match && !this.arena.mirror; }

  /** Query. A message for the players with the extras. */
  send(type, payload, to) { if (to) this.online.net.send(type, payload, to); else this.shared.broadcast(type, payload); }

  /** Command. A message for the players with the extras who are at the arena (the others have no tanks to move). */
  sendNear(type, payload) {
    for (const p of this.online.hiPeers()) if (p.ext && p.pose && Math.hypot(p.pose.x - ARENA.x, p.pose.z - ARENA.z) < LISTEN) this.online.net.send(type, payload, p.id);
  }

  /* ---------------- host ---------------- */

  /** Command. A match began here: the seats of players already in are kept (a rematch), then everyone is told. */
  hostStart() {
    const m = this.arena.match;
    this.id = Math.floor(Math.random() * 2 ** 31); this.events = []; this.reports.clear(); this.ammoKey = ""; this.held.clear();
    for (const [seat, id] of this.humans) { const p = this.online.peers.get(id), t = m.tanks[seat]; if (p?.hi && t) this.seat(t, id, p.display); else this.humans.delete(seat); }
    this.send("arenastart", this.startMessage());
  }

  /** Query. The start message of the running match (the host's own tank is called "You" on its screen, so it goes out under the player's name). */
  startMessage() {
    const a = this.arena, m = a.match;
    return {id: this.id, host: this.self, arsenal: m.arsenal, fallGap: m.fallGap, bounds: m.bounds,
      tanks: m.tanks.map(t => ({name: t === a.me ? this.online.net.me.display : t.name, color: t.color, bot: t.bot, skill: t.skill, human: t.remote ?? null, x: t.pos[0], y: t.pos[1], z: t.pos[2], yaw: t.yaw}))};
  }

  /** Command. A seat belongs to a remote player: no bot plays it. */
  seat(t, peer, name) {
    t.botName ??= t.name; t.bot = false; t.remote = peer; t.name = name;
    t.plan = null; t.planner = null; t.planned = undefined;
  }

  /** Command. A seat goes back to a bot. */
  unseat(t) { t.bot = true; t.remote = null; t.name = t.botName ?? t.name; }

  /** Command. A match event happened (the runtime calls this from the match's `emit`): it goes out with the next snapshot. */
  event(type, data) { if (this.hosting && type !== "plan") this.events.push([type, encode(data, this.arena.match.tanks)]); } // a bot's plan is for the bot alone: nothing draws it

  /** Command. The match is over here. */
  hostEnd() { if (this.id) this.send("arenaend", {id: this.id}); this.id = 0; this.events = []; this.held.clear(); }

  /** Query. The snapshot of the running match. */
  snapshot() {
    const m = this.arena.match, snap = {id: this.id, ph: m.phase, tn: m.turn, tm: r2(m.timer), w: m.wind.map(r2), r: m.round, wi: m.winner ? m.tanks.indexOf(m.winner) : -1,
      tr: m.tanks.map(tankRow), sh: m.shots.filter(s => s.alive).map(shotRow), ev: this.events};
    const ammo = ammoRows(m.tanks), key = JSON.stringify(ammo);
    if (key !== this.ammoKey) { snap.am = ammo; this.ammoKey = key; }
    return snap;
  }

  /** Command. A player asks for a seat: a seat held by a bot is theirs. */
  onJoin(p, {id, seat}) {
    const m = this.arena.match;
    if (!this.hosting || id !== this.id) return;
    const t = m.tanks[seat];
    const held = this.held.get(seat), keptForOther = held && held.until > this.now() && held.author !== p.author; // a player who dropped has the first call on their seat for a while
    if (!t || !t.bot || !t.alive && m.phase === "over" || keptForOther) { this.send("arenaseat", {id, seat, name: t?.name ?? "", bot: !!t?.bot, human: t?.remote ?? null, refused: p.id}, p.id); return; }
    this.held.delete(seat); this.humans.set(seat, p.id); this.seat(t, p.id, p.display);
    this.send("arenaseat", {id, seat, name: t.name, bot: false, human: p.id});
    this.ammoKey = ""; // the new player gets the ammo with the next snapshot
  }

  /** Command. A player gets up (or left): their seats go back to bots. Returns the seats. */
  onLeave(p) {
    const m = this.arena.match, seats = [];
    if (!m) return seats;
    for (const [seat, id] of [...this.humans]) if (id === p.id) {
      this.humans.delete(seat); this.unseat(m.tanks[seat]); this.reports.delete(seat); seats.push(seat);
      this.send("arenaseat", {id: this.id, seat, name: m.tanks[seat].name, bot: true, human: null});
    }
    return seats;
  }

  /** Query. The time in seconds. */
  now() { return performance.now() / 1000; }

  /** Command. A player's report of their own tank (position and aim) during their turn. */
  onIn(p, {id, seat, row}) { if (id === this.id && this.humans.get(seat) === p.id) this.reports.set(seat, row); }

  /** Command. A player fires: the aim in the message is used, then the shot goes. */
  onFire(p, {id, seat, row}) {
    const m = this.arena.match, t = m?.tanks[seat];
    if (!this.hosting || id !== this.id || this.humans.get(seat) !== p.id || t !== m.current) return;
    this.applyRow(t, row);
    m.fire(t);
  }

  /** Command. Puts a reported row on a remote player's tank (its controller, so the hull moves; and the aim). */
  applyRow(t, [x, y, z, yaw, turretYaw, pitch, power, weapon]) {
    const c = t.asm.controller;
    c.centre = [x, y, z]; c.yaw = yaw;
    t.turretYaw = turretYaw; t.pitch = pitch; t.power = power;
    if (t.ammo[weapon] > 0) t.weapon = weapon;
  }

  /** Command. Before the match steps: the reports of the players whose turn it is move their tanks. */
  applyReports() {
    const m = this.arena.match;
    if (m.phase !== "aim") return;
    const seat = m.turn, row = this.reports.get(seat);
    if (row && m.current.remote) { this.applyRow(m.current, row); this.reports.delete(seat); }
  }

  /** Command. A player left the room: their seats go back to bots (kept for them for SEAT_HOLD_S), and a match whose host left ends here. */
  peerLeft(id, author) {
    if (this.hosting) for (const seat of this.onLeave({id})) if (author) this.held.set(seat, {author, until: this.now() + SEAT_HOLD_S});
    if (this.host === id) { this.host = null; this.remote = null; if (this.arena.mirror) this.arena.endMatch("The match host left", true); }
  }

  /** Command. A player is ready: a running match is described to them. */
  peerReady(p) { if (this.hosting) { this.send("arenastart", this.startMessage(), p.id); this.ammoKey = ""; } }

  /* ---------------- guest ---------------- */

  /** Command. A match is on at the host: remembered, and built when this player is at the arena. */
  onStart(p, msg) {
    if (!Array.isArray(msg.tanks)) throw new Error("bad arenastart");
    this.remote = msg; this.host = p.id;
    this.joining = null;
    if (this.arena.mirror) this.arena.endMatch(null, true); // a rematch: the runtime builds the mirror again from this message
  }

  /** Command. The host's match is over. */
  onEnd(p, {id}) {
    if (this.remote?.id !== id) return;
    this.remote = null; this.host = null; this.joining = null;
    if (this.arena.mirror) this.arena.endMatch("The match is over", true);
  }

  /** Command. A snapshot: it goes to the mirror; one of a match this machine has not seen asks for the start. */
  onSnap(p, snap) {
    const m = this.arena.match;
    if (this.remote?.id !== snap.id && this.asked !== snap.id) { this.asked = snap.id; this.send("arenaask", {}, p.id); }
    if (this.arena.mirror && this.arena.matchId === snap.id) m.apply(snap);
  }

  /** Command. A seat changed hands: the mirror's tank takes the new name, and this player's own seat becomes theirs when it is theirs. */
  onSeat(p, {id, seat, name, bot, human, refused}) {
    const a = this.arena, m = a.match;
    if (!a.mirror || a.matchId !== id) return;
    const t = m.tanks[seat];
    if (!t) return;
    t.name = name; t.bot = bot; t.remote = human;
    if (refused === this.self) { a.say("That seat is taken"); return; } // `joining` stays set: no second ask until this player gets out of the tank
    if (human === this.self) { m.mine = a.me = t; this.joining = null; a.say("You are in the match"); }
    else if (t === a.me) { m.mine = a.me = null; }
  }

  /** Command. This player sits in the tank of a seat during a mirrored match: ask the host for it (once). */
  join(seat) {
    if (this.joining === seat) return;
    this.joining = seat;
    this.send("arenajoin", {id: this.arena.matchId, seat}, this.host);
  }

  /** Command. This player gets out of their tank. */
  leave() { this.joining = null; this.send("arenaleave", {id: this.arena.matchId}, this.host); }

  /** Command. This player fires: the aim goes with it. */
  fire(t) {
    const a = this.arena;
    this.send("arenafire", {id: a.matchId, seat: a.match.tanks.indexOf(t), row: this.row(t)}, this.host);
  }

  /** Query. A tank's place and aim: x y z, yaw, turretYaw, pitch, power, weapon. */
  row(t) { return [...t.pos, t.yaw, t.turretYaw, t.pitch, t.power, t.weapon].map(r2); }

  /* ---------------- both ---------------- */

  /** Command. A message of the arena family. Returns false when the type is not one of them. */
  handle(p, type, payload) {
    switch (type) {
      case "arenastart": this.onStart(p, payload); return true;
      case "arenasnap": this.onSnap(p, payload); return true;
      case "arenaseat": this.onSeat(p, payload); return true;
      case "arenaend": this.onEnd(p, payload); return true;
      case "arenajoin": this.onJoin(p, payload); return true;
      case "arenain": this.onIn(p, payload); return true;
      case "arenafire": this.onFire(p, payload); return true;
      case "arenaleave": this.onLeave(p); return true;
      case "arenaask": if (this.hosting) this.send("arenastart", this.startMessage(), p.id); return true;
      default: return false;
    }
  }

  /** Command. One frame: the host sends snapshots, a guest sends reports of its own tank. */
  update(dt) {
    const a = this.arena, m = a.match;
    if (!m) return;
    if (this.hosting) {
      this.sendClock -= dt;
      if (this.events.length || this.sendClock <= 0) { this.sendNear("arenasnap", this.snapshot()); this.events = []; this.sendClock = m.shots.length ? SNAP_SHOTS_S : SNAP_IDLE_S; }
    } else if (a.mirror && a.me && m.current === a.me && m.phase === "aim") {
      this.reportClock -= dt;
      if (this.reportClock <= 0) { this.reportClock = REPORT_S; this.send("arenain", {id: a.matchId, seat: m.tanks.indexOf(a.me), row: this.row(a.me)}, this.host); }
    }
  }

  /** Command. The session ends. */
  detach() { if (this.arena.net === this) this.arena.net = null; }
}
