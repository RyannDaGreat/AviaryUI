/**
 * Online play between the players of one region (one room). There is no host: every player keeps the whole change log of the world
 * (log.js), and two players that meet swap what the other lacks. Blocks are last-writer-wins per cell, so everyone converges.
 *
 * What one player sends to the others, as messages `{type, payload}` over the room (see transport.js):
 *  - `hi` {v, name, color, author, ext, host?}: who I am (both ways, first message). `ext` says which extra messages I understand (EXTRA_LEVEL). `host: 1`: I own this world (hosted worlds, invite.js).
 *  - Hosted worlds: `want` (a guest that has no world yet asks the host), `welcome` (the host's answer: name, seed, places, mode, version: invite.js), `env` {tod, days, w, at} (the host's time and weather, sky.js).
 *  - `sum` {d}: my columns of this region as (key, hash) pairs, and my crates, packed. The other side answers with `cols` for
 *    every column that differs, `crate` for every newer crate, then `done`.
 *  - `cols` {d}: packed columns [[key, [index, id, clock, author ...]] ...]. `crate` {name, slots, clock, author}.
 *  - `edit` [x, y, z, id, clock, author ...]: live block changes.
 *  - `pose` [x, y, z, yaw, pitch, flags, item]: 12 times a second. `chat` {text, whisper?}. `snd` {n, x, y, z}.
 *  - `bring` {x, y, z}: I ask you to come to where I stand; `bring_reply` {ok, why}: how that went (warp/bring.js).
 *  - `sim` {m}: the creatures I own (the ones nearer to me than to any other player), 8 times a second.
 *  - `hit` {nid, dmg, fx, fz, knock}: I hit a creature you own. `give` [creature record]: I hand a creature to you, you are nearer.
 *  - `portal` {k: "shot"|"pair"|"clear"|"send", ...}: a Portal Gun shot, the portal pair (every few seconds), both closed, or "send": this player comes out of portal s (/portalsend, portalgun/gun.js). A portal whose wall breaks closes on every screen by itself (portals.js blockChanged); creatures, items and shots go through portals on every screen too.
 *  - `throw` {k: "snowball", p, v}: a player threw a snowball; it flies on every screen and pushes whoever it hits (throwables/runtime.js).
 *  - Extras (sync.js, only to players with `ext`): `drop` and `dropx` (items on the ground), `things` and `thingask` (boats, sleds, assemblies, planes: things.js), `boom`, `shot` and `tracer` (explosions and bullets).
 * Messages of one sender are handled in order (some need unpacking first), so `done` always comes after the columns it follows.
 *
 * Who runs what: the player nearest to a place runs the block simulation (liquids, falling blocks) and the creatures there.
 * The time of day follows the clock, so it agrees without a message. Items on the ground, boats, sleds and assemblies are shared (sync.js); machines of the light engine are not.
 */
import {
  Track, INTERP_DELAY, decodePose, PROTOCOL, POSE_RATE, SIM_RATE, EXTRA_LEVELS, PLAYER_COLORS, BATCH_CELLS, batchEdits, cellOf, positionOf, columnInRegion, uniqueName, cleanName,
} from "./codec.js";
import {packJson, unpackJson} from "./pack.js";
import {messageBytes} from "./stats.js";
import {USES} from "../farm/uses.js";
import {showSaddle} from "../farm/look.js";
import {Shared} from "./sync.js";
import {SharedSky} from "./sky.js";
import {buildWelcome} from "./invite.js";
import {puppetCurable, cureOwned} from "../plague/infection.js";

/** Creature flag bits in a snapshot. */
export const MOB = {friend: 1, sitting: 2, flash: 4, flee: 8, sliding: 16, ground: 32, bark: 64, saddled: 128, sick: 256, turned: 512};
/** Times the creature description (look, shop, name) goes with every snapshot after a creature appears, and then every this many snapshots (so a player who comes later gets it). */
const INFO_REPEATS = 4, INFO_EVERY = 16;
/** Fewest seconds between two shared sounds of the same name, so a swarm does not flood the room. */
const SOUND_GAP_S = 0.12;
/** Seconds without a pose message after which one is sent anyway, so the others never lose a standing player. */
const POSE_KEEPALIVE_S = 0.5;
/** Seconds between checks whether a creature belongs to another player now, and how much nearer (blocks) that player must be: stops a creature on the line between two players from being handed back and forth. */
const HANDOFF_PERIOD_S = 1, HANDOFF_MARGIN = 8;
/** Seconds a hit creature stays red on a puppet's screen. */
const FLASH_S = 0.22;
/** Block-change sounds for a remote edit play only this close to the player (blocks) and at most this many per message. */
const EDIT_SOUND_RANGE = 24, EDIT_SOUND_MAX = 6;
/** Sound names that are shared with the other players (prefix match): creatures, guns and explosions. */
const SHARED_SOUNDS = ["mob_", "gun_", "mil_", "explo", "impact_flesh"];
/** What this game understands beyond the first version: 1 is drops, things (boats, sleds, assemblies), blasts and shots (sync.js). Sent in `hi`; a player without it is sent none of the extra messages. */
export const EXTRA_LEVEL = Math.max(...Object.values(EXTRA_LEVELS));
/** Delta creature snapshots (`sim` with `d: 1`): level 1 players are always sent the whole list. */
const DELTA_LEVEL = EXTRA_LEVELS.delta;
/** Seconds between pings to each player (only while the network readout is on), the share of a new round trip taken into the smoothed ping, and the level that answers pings. */
const PING_EVERY_S = 2, PING_SMOOTHING = 0.3, PING_LEVEL = EXTRA_LEVELS.ping;
/** Snapshots between two whole creature lists (one second): the list is what removes a creature that is gone, and tells a creature that came into range. */
const SIM_FULL_EVERY = SIM_RATE;
/** Columns beyond the view distance within which a creature of another player is still shown. */
const PUPPET_EXTRA_COLUMNS = 2;
/** Blocks in a column, and blocks beyond what a player shows within which creatures are still sent: their position is up to half a second old and they walk, so a creature must be on their side of the line a moment before it is drawn. */
const COLUMN_BLOCKS = 16, SIM_RANGE_MARGIN = 16;
/** The level at which a player says how far it sees (`view`), so creatures beyond it are not sent to it. */
const VIEW_LEVEL = EXTRA_LEVELS.view;
/** A creature with no record for this many snapshot gaps was standing still: a held position is put in the track just before its next record. */
const HOLD_AFTER = 1.5;
/** Numbers per cell in a column list: index, id, clock, author. */
const CELL_STRIDE = 4;
/** Numbers per live edit: x, y, z, id, clock, author. */
const EDIT_STRIDE = 6;

/** Pure function. The creature flag bits for a snapshot. */
export function mobBits(m) {
  return (m.friend ? MOB.friend : 0) | (m.sitting ? MOB.sitting : 0) | (m.flash > 0 ? MOB.flash : 0) | (m.fleeTimer > 0 ? MOB.flee : 0)
    | (m.sliding ? MOB.sliding : 0) | (m.body.onGround ? MOB.ground : 0) | (m.bark > 0 ? MOB.bark : 0) | (m.saddled ? MOB.saddled : 0) | (m.plague ? MOB.sick : 0) | (m.def.carrier && m.was ? MOB.turned : 0);
}

const round = (v, d) => Math.round(v * d) / d;

export class Online {
  /**
   * @param {import("./net.js").Net} net
   * @param {import("./log.js").ChangeLog} log
   */
  constructor(net, log) {
    this.net = net; this.g = net.g; this.log = log;
    /** @type {Map<string, object>} transport id -> {id, name, display, color, author, hi, sentHi, pose, queue} */
    this.peers = new Map();
    /** @type {Map<string, {mob: object, track: Track, owner: string, state: string, bits: number, puff: number}>} creatures of other players, by network id */
    this.puppets = new Map();
    this.synced = new Set(); this.lastSync = null;
    this.outEdits = []; this.poseAcc = 0; this.simAcc = 0; this.pingAcc = 0; this.handAcc = 0; this.sincePose = 0; this.lastPose = ""; this.nextMobNumber = 1;
    this.soundAt = new Map(); this.restore = []; this.shared = null;
  }

  /* ---------------- peers ---------------- */

  /** Query. The peer record for a transport id, made on first use. */
  peer(id) {
    if (!this.peers.has(id)) this.peers.set(id, {id, name: "?", display: "?", color: PLAYER_COLORS[0], author: null, hi: false, sentHi: false, pose: null, queue: Promise.resolve()});
    return this.peers.get(id);
  }

  /** Query. The players that have said hi. */
  hiPeers() { return [...this.peers.values()].filter(p => p.hi); }

  /** Command. A player's connection opened: say hi. */
  peerJoin(id) { this.sendHi(this.peer(id)); }

  /** Command. A player's connection closed: their avatar, creatures and sync state go. */
  peerLeave(id) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    this.synced.delete(id);
    this.net.avatars?.remove(id);
    this.dropPuppets(id);
    this.shared?.peerLeft(id, p.author, p);
    if (p.hi) this.net.say(p.host && this.net.guest ? `${p.display} (the host) left. The world stays on this computer: use Save to keep a copy of it.` : `${p.display} left.`);
    this.net.refresh();
  }

  /** Command. Everyone is gone (the room changes): forget every peer. */
  forgetPeers() {
    for (const id of [...this.peers.keys()]) { this.net.avatars?.remove(id); this.dropPuppets(id); }
    this.peers.clear(); this.synced.clear();
    this.net.refresh();
  }

  /** Command. Sends hi once to one player. `again` sends it a second time, as the answer to a player who had lost us (`re: 1`: an answer, which is never answered). */
  sendHi(p, again = false) {
    if (p.sentHi && !again) return;
    p.sentHi = true;
    this.net.send("hi", {v: PROTOCOL, name: this.net.me.name, color: this.net.me.color, author: this.log.author, ext: EXTRA_LEVEL, ...(this.net.hosting ? {host: 1} : {}), ...(again ? {re: 1} : {})}, p.id);
  }

  /** Command. A reply to a ping: the round trip in ms, smoothed over the last few. */
  onPong(p, {t}) {
    if (!Number.isFinite(t)) throw new Error("bad pong message");
    const ms = (this.net.clock() - t) * 1000;
    p.ping = Math.round(p.ping == null ? ms : p.ping + (ms - p.ping) * PING_SMOOTHING);
    this.net.refresh();
  }

  /** Command. Handles a message. Messages of one sender run one after the other, in order, even when one needs unpacking. */
  message(id, type, payload) {
    const p = this.peer(id);
    if (this.net.statsOn()) this.net.stats.add("down", type, messageBytes(type, payload), this.net.clock());
    p.queue = p.queue.then(() => this.handle(p, type, payload)).catch(err => this.net.report(err, `a "${type}" message from ${p.display}`));
  }

  /** Command. Runs one message. */
  async handle(p, type, payload) {
    if (type === "hi") { this.onHi(p, payload); return; }
    if (type === "want") { this.onWant(p); return; } // a guest that has not started the world yet asks for it: it cannot say hi before
    if (!p.hi) { console.warn(`online: "${type}" from ${p.id} before hi (a player on another version?)`); return; }
    switch (type) {
      case "sum": await this.onSum(p, payload); break;
      case "cols": await this.onCols(payload); break;
      case "crate": this.onCrate(payload); break;
      case "done": this.onDone(p); break;
      case "edit": this.onEdit(payload); break;
      case "pose": this.onPose(p, payload); break;
      case "env": this.sky?.receive(p, payload); break; // the host's time and weather (sky.js)
      case "view": this.onView(p, payload); break; // how far this player sees: creatures beyond it are not sent (rowsFor)
      case "ping": this.net.send("pong", payload, p.id); break;
      case "pong": this.onPong(p, payload); break;
      case "chat": this.net.chatLine(p, payload.text, payload.whisper ? "whisper" : undefined); break;
      case "snd": this.g.audio.play(payload.n, {x: payload.x, y: payload.y, z: payload.z}); break;
      case "sim": this.onSim(p, payload.m, payload.d === 1); break;
      case "hit": this.onHit(p, payload); break;
      case "cure": this.onCure(payload); break;
      case "give": this.onGive(payload); break;
      case "gear": this.g.arsenal?.net.onGear(p, payload); break; // what a player wears (arsenal/netfx.js)
      case "fx": this.g.arsenal?.net.onFx(p, payload); break; // a shot or the beam of a player (arsenal/netfx.js)
      case "portal": this.g.portalGun.onRemote(payload); break;
      case "throw": this.g.throwables.onRemote(payload); break;
      case "bring": this.net.bring.onRequest(p, payload); break; // another player asks this one to come to them (warp/bring.js)
      case "bring_reply": this.net.bring.onReply(p, payload); break;
      case "play": this.g.leisure?.onRemote(p, payload); break; // bowling and pool: who sits, each shot (leisure/match.js)
      default: if (!this.shared?.handle(p, type, payload)) throw new Error(`unknown message type "${type}"`);
    }
  }

  /** Command. A player introduced themselves: they get an avatar and the two sides start swapping what they lack. */
  onHi(p, {v, name, color, author, ext = 0, re = 0, host = 0}) {
    if (v !== PROTOCOL) { this.net.say(`A player on another version of the game (${v}) was ignored.`, "error"); return; }
    if (p.hi) { if (!re) this.metAgain(p); return; }
    p.name = cleanName(name) || "Penguin";
    p.color = PLAYER_COLORS.includes(color) ? color : PLAYER_COLORS[0];
    p.author = author; p.hi = true; p.ext = ext; p.host = host === 1; // host: the owner of a hosted world (the link holders trust it: its hi is believed)
    p.display = uniqueName(p.name, [this.net.me.display, ...this.hiPeers().filter(o => o !== p).map(o => o.display)]);
    this.sendHi(p);
    this.net.ensureAvatars().add(p.id, {name: p.display, color: p.color});
    this.net.say(p.host ? `${p.display} (the host) is here.` : `${p.display} joined.`);
    this.sendSummary(p).catch(err => this.net.report(err, "sending the world summary"));
    this.shared?.peerReady(p);
    this.sky?.peerReady(p);
    this.sendView(p);
    this.net.refresh();
  }

  /**
   * Command. A guest that has not started the world yet asks for it: the host answers with the `welcome` of its own world (invite.js). Throws when this player
   * is not hosting.
   */
  onWant(p) {
    const net = this.net, g = this.g;
    if (!net.hosting) throw new Error(`${p.display} asked for the world, but this player is not hosting one`);
    net.send("welcome", buildWelcome({name: g.name, seed: g.seed, era: g.world.era, extras: g.spec.extras ?? [], mode: g.player.mode, host: net.me.display, version: net.appVersion, tod: g.timeOfDay, days: g.sundries?.days ?? 0}), p.id);
  }

  /**
   * Command. A player we already know says hi again: their side lost us (the local transport drops a player that was silent for a few seconds and finds them again, and
   * the player who dropped us starts from nothing while we still hold theirs), so they ignore everything we send until they hear hi. Answer it and send what a new player gets.
   */
  metAgain(p) {
    this.sendHi(p, true);
    this.sendSummary(p).catch(err => this.net.report(err, "sending the world summary"));
    this.shared?.peerReady(p);
    this.sky?.peerReady(p);
    this.sendView(p);
  }

  /* ---------------- syncing the world ---------------- */

  /** Command. Tells a player how far this player sees (in columns), if they understand it: they stop sending creatures beyond it. Sent when they say hi and whenever the view distance changes. */
  sendView(p) { if (p.ext >= VIEW_LEVEL) { this.lastView = this.g.world.viewDistance; this.net.send("view", {c: this.lastView}, p.id); } }

  /** Command. A player says how far they see (columns). Throws on a damaged message. */
  onView(p, {c}) {
    if (!Number.isFinite(c) || c < 0) throw new Error("bad view message");
    p.view = c;
  }

  /** Query. Which columns are swapped: those of the region room in Penguin Commons; every column in a hosted world (its room is the whole world). */
  columnFilter() { const region = this.net.region; return region ? key => columnInRegion(key, region) : () => true; }

  /** Command. Tells one player which columns and crates I hold in this region (hashes only). */
  async sendSummary(p) {
    const data = await packJson({cols: this.log.summary(this.columnFilter()), crates: this.log.crateSummary()});
    this.net.send("sum", {d: data}, p.id);
  }

  /** Command. A player's summary arrived: send them every column that differs and every newer crate, then `done`. */
  async onSum(p, {d}) {
    const theirs = await unpackJson(d);
    const keys = this.log.differing(theirs.cols, this.columnFilter());
    for (const batch of batchEdits(keys.map(key => [key, this.log.flat(key)]), BATCH_CELLS, CELL_STRIDE)) this.net.send("cols", {d: await packJson(batch)}, p.id);
    for (const name of this.log.crateDiffering(theirs.crates)) this.net.send("crate", {name, ...this.log.crates.get(name)}, p.id);
    this.net.send("done", {}, p.id);
  }

  /** Command. Columns arrived: the newer cells go into the log and into the world. */
  async onCols({d}) {
    for (const [key, flat] of await unpackJson(d)) this.applyTaken(key, this.log.mergeFlat(key, flat));
  }

  /** Command. Puts cells that won into the world. */
  applyTaken(key, taken) {
    for (const [index, id] of taken) { const {x, y, z} = positionOf(key, index); this.net.applyRemote(x, y, z, id); }
  }

  /** Command. A crate arrived: if it is newer it replaces the one here. */
  onCrate({name, slots, clock, author}) {
    if (this.log.mergeCrate(name, slots, clock, author)) this.g.containers.set(name, slots);
  }

  /** Command. The other side has sent everything that differed: we are in step with them (until the next change). */
  onDone(p) {
    this.synced.add(p.id); this.lastSync = Date.now();
    this.net.refresh();
  }

  /* ---------------- block changes ---------------- */

  /** Command. A block change made here (by the player, a machine, a liquid): written to the log and sent at the next frame. Called by the world's `onEdit`. */
  localEdit(x, y, z, id) {
    const {key, index} = cellOf(x, y, z), rec = this.log.local(key, index, id);
    this.outEdits.push(x, y, z, id, rec.clock, rec.author);
  }

  /** Command. Live block changes from a player. */
  onEdit(flat) {
    if (!Array.isArray(flat) || flat.length % EDIT_STRIDE) throw new Error("bad edit message");
    let sounds = 0;
    for (let i = 0; i < flat.length; i += EDIT_STRIDE) {
      const [x, y, z, id, clock, author] = flat.slice(i, i + EDIT_STRIDE), {key, index} = cellOf(x, y, z);
      if (!this.log.merge(key, index, id, clock, author)) continue;
      const old = this.net.applyRemote(x, y, z, id);
      if (sounds < EDIT_SOUND_MAX && this.net.editSound(x, y, z, id, old, EDIT_SOUND_RANGE)) sounds++;
    }
  }

  /** Command. The pack screen changed a crate: everyone gets the new contents. */
  crateChanged(c = this.g.openCrate) {
    if (!c || c.personal) return; // the Backpack is the player's own, not a block (gaps/keeps/runtime.js)
    const name = `${c.x},${c.y},${c.z}`, record = this.log.localCrate(name, c.slots);
    this.broadcast("crate", record);
  }

  /* ---------------- players ---------------- */

  /** Command. A player's pose. */
  onPose(p, a) {
    p.pose = decodePose(a);
    this.net.avatars.pose(p.id, p.pose, performance.now() / 1000);
  }

  /** Command. A chat line from the local player goes to everyone. */
  chat(text) { this.broadcast("chat", {text}); }

  /** Command. A private message to one player. */
  whisper(p, text) { this.net.send("chat", {text, whisper: true}, p.id); }

  /** Command. This player made a sound that others should hear (creature, gun, explosion). Not more often than SOUND_GAP_S per name. */
  shareSound(name, x, y, z) {
    if (!SHARED_SOUNDS.some(prefix => name.startsWith(prefix))) return;
    const now = performance.now() / 1000;
    if (now - (this.soundAt.get(name) ?? -1) < SOUND_GAP_S) return;
    this.soundAt.set(name, now);
    this.broadcast("snd", {n: name, x, y, z});
  }

  /** Command. Sends a message to every player that has said hi. */
  broadcast(type, payload) { for (const p of this.hiPeers()) this.net.send(type, payload, p.id); }

  /* ---------------- who runs what ---------------- */

  /**
   * Query. Whether this player is the nearest of everyone to a place (ties go to the smaller transport id), so this player runs the
   * block simulation and the creatures there. Players whose position is not known yet do not count.
   *
   * @param {number} x @param {number} z - world position
   */
  owns(x, z) {
    const b = this.g.player.body, mine = Math.hypot(b.x - x, b.z - z), self = this.net.selfId;
    for (const p of this.peers.values()) { // a plain loop: the block simulation asks this for every block it schedules
      if (!p.hi || !p.pose) continue;
      const d = Math.hypot(p.pose.x - x, p.pose.z - z);
      if (d < mine || (d === mine && p.id < self)) return false;
    }
    return true;
  }

  /** Query. The player nearest to a place among the others, with the distance, or null. */
  nearestPeer(x, z) {
    let best = null;
    for (const p of this.hiPeers()) {
      if (!p.pose) continue;
      const d = Math.hypot(p.pose.x - x, p.pose.z - z);
      if (!best || d < best.d) best = {peer: p, d};
    }
    return best;
  }

  /* ---------------- creatures ---------------- */

  /** Query. The network id of a creature (made on first use): author and a number, unique across players. */
  nid(m) { return m.nid ??= `${this.log.author}:${m.id}`; }

  /**
   * Command. Sends the creatures this player owns (everything that is not a puppet). A player with delta snapshots gets a creature's record only when it
   * changed (or its description is due, or they have not seen it yet), and the whole list once a second (SIM_FULL_EVERY); the others get the whole list every time.
   */
  broadcastSim() {
    const peers = this.hiPeers();
    if (!peers.length) return;
    this.simTick = (this.simTick ?? 0) + 1;
    const whole = this.simTick % SIM_FULL_EVERY === 0;
    const rows = this.g.mobs.list.filter(m => !m.puppet).map(m => {
      const b = m.body, a = [this.nid(m), m.kind, round(b.x, 100), round(b.y, 100), round(b.z, 100), round(m.yaw, 1000), m.state, mobBits(m), Math.ceil(m.health), round(b.vy, 10), round(m.puff ?? 0, 100)];
      m._netTick = (m._netTick ?? 0) + 1;
      return {m, a, key: JSON.stringify(a), infoRepeat: m._netTick <= INFO_REPEATS, infoPeriodic: m._netTick % INFO_EVERY === 0};
    });
    for (const p of peers) {
      const delta = p.ext >= DELTA_LEVEL && p.simKeys, full = !delta || whole, out = [];
      p.simKeys ??= new Map();
      const seen = this.rowsFor(p, rows);
      for (const r of seen) {
        const nid = r.a[0], first = !p.simKeys.has(nid), infoDue = r.infoPeriodic || (!delta && r.infoRepeat); // a delta player was sent it with the first record: the repeats are for older versions
        if (!(full || first || infoDue || p.simKeys.get(nid) !== r.key)) continue;
        out.push(first || infoDue ? [...r.a, {v: r.m.variant, s: r.m.shop, n: r.m.name ?? null, k: r.m.spawnKey, b: this.shared?.buddies.numberOf(r.m)}] : r.a);
        p.simKeys.set(nid, r.key);
      }
      if (full) { const live = new Set(seen.map(r => r.a[0])); for (const nid of p.simKeys.keys()) if (!live.has(nid)) p.simKeys.delete(nid); }
      if (out.length || full) this.net.send("sim", full ? {m: out} : {m: out, d: 1}, p.id);
    }
  }

  /**
   * Query. The creature rows (`broadcastSim`) a player can see: all of them while their view distance or position is not known yet (an older game never says), else only those
   * within what they draw (their view distance plus the puppet margin, `onSim`) and SIM_RANGE_MARGIN. Hard reason: measured, 99 percent of what a host sent a guest was creatures the guest threw away (agents/reports/host295.md).
   */
  rowsFor(p, rows) {
    if (!(p.view >= 0) || !p.pose) return rows;
    const range = (p.view + PUPPET_EXTRA_COLUMNS) * COLUMN_BLOCKS + SIM_RANGE_MARGIN;
    return rows.filter(r => Math.hypot(r.a[2] - p.pose.x, r.a[4] - p.pose.z) <= range);
  }

  /** Command. A player's creatures: puppets are made, moved and removed to match. A creature far beyond the view is not shown. A delta snapshot (`delta`) holds only what changed: nothing is removed by it. */
  onSim(p, records, delta = false) {
    const g = this.g, now = performance.now() / 1000, me = g.player.body, range = (g.world.viewDistance + PUPPET_EXTRA_COLUMNS) * 16, seen = new Set();
    for (const a of records) {
      const [nid, kind, x, y, z, yaw, state, bits, health, vy, puff, info] = a;
      if (Math.hypot(x - me.x, z - me.z) > range) continue;
      if (g.mobs.list.some(m => m.nid === nid && !m.puppet)) continue; // handed over to this player a moment ago
      seen.add(nid);
      let pm = this.puppets.get(nid);
      if (!pm) {
        if (!info) continue; // the description follows within a few snapshots
        const twin = info.k ? this.twinOf(info.k) : null; // a creature of a place (a village gnome) is made on every machine: there is one, run by the player nearest to it
        if (twin && this.owns(twin.body.x, twin.body.z)) { seen.delete(nid); continue; }
        const mob = twin ?? g.mobs.spawn(kind, x, y, z, {variant: info.v, tunic: info.v?.tunic, shop: info.s, spawnKey: info.k});
        mob.nid = nid; mob.id = Number(nid.split(":")[1]); mob.puppet = true; // the owner's number, so shop offers (seeded by it) match
        if (info.b !== undefined) this.shared?.buddies.showPuppet(mob, info.b, info.n); // a Buddy out: its collar, and the Buddy mark
        pm = {mob, track: new Track([3]), owner: p.id, state, bits, puff};
        this.puppets.set(nid, pm);
      }
      pm.owner = p.id; pm.state = state; pm.bits = bits; pm.puff = puff;
      if (pm.mob.buddy?.puppet) pm.mob.health = health; // a Buddy's health shows (a duel)
      const last = pm.track.samples[pm.track.samples.length - 1];
      if (last && now - last.time > HOLD_AFTER * (1 / SIM_RATE)) pm.track.push(now - 1 / SIM_RATE, last.values); // it stood still (no records): it must not glide from where it stood when it starts again
      pm.track.pushOrJump(now, [x, y, z, yaw, vy]);
      if (info?.n) pm.mob.name = info.n;
    }
    if (!delta) for (const [nid, pm] of [...this.puppets]) if (pm.owner === p.id && !seen.has(nid)) this.dropPuppet(nid);
  }

  /** Query. The creature of this machine that has a spawn key (`key`) and is not a puppet: the same creature another machine made from the same place. */
  twinOf(key) { return this.g.mobs.list.find(m => !m.puppet && !m.removed && m.spawnKey === key) ?? null; }

  /** Command. Removes one puppet. */
  dropPuppet(nid) {
    const pm = this.puppets.get(nid);
    if (pm && !pm.mob.removed) this.g.mobs.remove(pm.mob);
    this.puppets.delete(nid);
  }

  /** Command. Removes every puppet of one player (they left). */
  dropPuppets(owner) { for (const [nid, pm] of [...this.puppets]) if (pm.owner === owner) this.dropPuppet(nid); }

  /** Command. Moves and poses the puppets. */
  moveMobs(dt) {
    const t = performance.now() / 1000 - INTERP_DELAY, mobs = this.g.mobs;
    for (const {mob: m, track, state, bits, puff} of this.puppets.values()) {
      const v = track.at(t), b = m.body, px = b.x, pz = b.z;
      [b.x, b.y, b.z, m.yaw, b.vy] = v;
      b.onGround = (bits & MOB.ground) !== 0;
      const speed = dt > 0 ? Math.hypot(b.x - px, b.z - pz) / dt : 0;
      m.speedNow += (speed - m.speedNow) * Math.min(1, dt * 10);
      m.state = state; m.friend = (bits & MOB.friend) !== 0; m.sitting = m.sit = (bits & MOB.sitting) !== 0;
      m.flash = (bits & MOB.flash) !== 0 ? FLASH_S : Math.max(m.flash - dt, 0);
      m.fleeTimer = (bits & MOB.flee) !== 0 ? 1 : 0; m.sliding = (bits & MOB.sliding) !== 0; m.bark = (bits & MOB.bark) !== 0 ? 1 : 0; m.puff = puff;
      m.plague = (bits & MOB.sick) !== 0 ? m.plague ?? {puppet: true} : null; // a sick creature of another player shows its symptoms (plague/infection.js plagueTint); the owner runs the sickness
      m.was = (bits & MOB.turned) !== 0 ? m.was ?? {puppet: true} : null; // a zombie that used to be a gnome or an animal can be cured (the owner holds what it was)
      const saddled = (bits & MOB.saddled) !== 0;
      if (saddled !== !!m.saddled && USES[m.kind]?.ride) { m.saddled = saddled; showSaddle(m, saddled, USES[m.kind].ride); } // the saddle another player put on (farm/)
      m.age += dt;
      mobs.animate(m, dt);
    }
  }

  /** Command. Hands creatures to a player that is clearly nearer to them than this player is. Friends (befriended dogs) stay with their friend. */
  handoff() {
    const g = this.g, me = g.player.body;
    for (const m of [...g.mobs.list]) {
      if (m.puppet || m.friend || m.owned || m.removed) continue; // an owned animal (farm/) stays with its owner
      const near = this.nearestPeer(m.body.x, m.body.z);
      if (!near || near.d + HANDOFF_MARGIN > Math.hypot(m.body.x - me.x, m.body.z - me.z)) continue;
      const b = m.body;
      this.net.send("give", [this.nid(m), m.kind, round(b.x, 100), round(b.y, 100), round(b.z, 100), round(m.yaw, 1000), m.state, mobBits(m), Math.ceil(m.health), round(b.vy, 10), round(m.puff ?? 0, 100), {v: m.variant, s: m.shop, n: m.name ?? null, k: m.spawnKey}], near.peer.id);
      g.mobs.remove(m);
    }
  }

  /** Command. Another player gave the Antidote to a creature that this player owns: the cure starts here, where the sickness runs (plague/infection.js). */
  onCure({nid}) {
    const m = this.g.mobs.list.find(o => o.nid === nid && !o.puppet);
    if (m) cureOwned(this.g.mobs, m);
  }

  /** Command. A creature is handed to this player: a puppet of it becomes a real creature here, or a new one is made. */
  onGive(a) {
    const g = this.g, [nid, kind, x, y, z, yaw, state, , health, , , info] = a;
    const pm = this.puppets.get(nid);
    let mob;
    if (pm) { this.puppets.delete(nid); mob = pm.mob; mob.puppet = false; }
    else {
      mob = g.mobs.spawn(kind, x, y, z, {variant: info?.v, tunic: info?.v?.tunic, shop: info?.s, spawnKey: info?.k});
      mob.nid = nid;
    }
    mob.health = health; mob.yaw = yaw; mob.state = state; mob._netTick = 0;
    if (info?.n) mob.name = info.n;
  }

  /** Command. A player hit a creature that this player owns. */
  onHit(p, {nid, dmg, fx, fz, knock}) {
    if (![dmg, fx, fz, knock].every(Number.isFinite)) throw new Error("bad hit message");
    const m = this.g.mobs.list.find(o => o.nid === nid && !o.puppet);
    if (!m) return;
    if (m.buddy) this.shared?.buddies.onHit(p, m, {dmg, fx, fz, knock}); // a Buddy is hurt only in a duel with the one who hit it
    else this.g.mobs.hurt(m, dmg, fx, fz, knock);
  }

  /* ---------------- the game, patched for online play ---------------- */

  /** Command. Puts online rules into the game: a hit on another player's creature goes to its owner, and a changed crate goes to everyone. Undone by `cleanup`. */
  patchGame() {
    const g = this.g, mobs = g.mobs;
    const set = (object, name, fn) => { const had = Object.hasOwn(object, name), old = object[name]; object[name] = fn; this.restore.push(() => { if (had) object[name] = old; else delete object[name]; }); };
    const hurt = mobs.hurt.bind(mobs), interact = mobs.interact.bind(mobs);
    set(mobs, "hurt", (m, amount, fromX, fromZ, knock = 4.5) => {
      if (!m.puppet) return hurt(m, amount, fromX, fromZ, knock);
      this.net.send("hit", {nid: m.nid, dmg: amount, fx: fromX, fz: fromZ, knock}, this.puppets.get(m.nid).owner);
      m.flash = FLASH_S;
      return false;
    });
    set(mobs, "interact", (m, heldKey) => {
      if (!m.puppet) return interact(m, heldKey);
      if (!puppetCurable(m, heldKey)) return false;
      mobs.hooks.consumeHeld();
      this.net.send("cure", {nid: m.nid}, this.puppets.get(m.nid).owner);
      return true;
    });
    for (const name of ["clickSlot", "quickMove"]) {
      const original = g[name].bind(g);
      set(g, name, (...args) => { original(...args); this.crateChanged(); });
    }
    g.sim.owns = (x, z) => this.owns(x, z);
    this.restore.push(() => { if (g.sim) g.sim.owns = null; });
    g.chat.onSend = ({text}) => this.chat(text);
    this.restore.push(() => { g.chat.onSend = null; });
    this.shared = new Shared(this);
    this.sky = new SharedSky(this);
  }

  /** Command. Undoes every patch and removes the puppets. */
  cleanup() {
    this.shared?.detach(); this.shared = null; this.sky = null;
    for (const undo of this.restore.splice(0).reverse()) undo();
    for (const nid of [...this.puppets.keys()]) this.dropPuppet(nid);
  }

  /** Command. The world is being stopped: the puppets go with it (the creature list is cleared anyway). */
  worldStopped() { this.puppets.clear(); this.shared?.detach(); this.shared = null; this.sky = null; }

  /* ---------------- every frame ---------------- */

  /** Command. One frame: pose, block changes and creatures out, puppets moved. */
  update(dt) {
    this.pingAcc += dt;
    if (this.pingAcc >= PING_EVERY_S && this.net.statsOn()) { this.pingAcc = 0; for (const p of this.hiPeers()) if (p.ext >= PING_LEVEL) this.net.send("ping", {t: this.net.clock()}, p.id); } // only measured while the readout is on
    this.poseAcc += dt; this.simAcc += dt; this.handAcc += dt; this.sincePose += dt;
    if (this.poseAcc >= 1 / POSE_RATE) {
      this.poseAcc = 0;
      const pose = JSON.stringify(this.net.localPose());
      if (pose !== this.lastPose || this.sincePose > POSE_KEEPALIVE_S) { this.lastPose = pose; this.sincePose = 0; this.broadcast("pose", JSON.parse(pose)); }
    }
    if (this.outEdits.length) { this.broadcast("edit", this.outEdits); this.outEdits = []; }
    if (this.simAcc >= 1 / SIM_RATE) { this.simAcc = 0; this.broadcastSim(); }
    if (this.handAcc >= HANDOFF_PERIOD_S) { this.handAcc = 0; this.handoff(); }
    this.shared?.update(dt);
    this.sky?.update(dt);
    const watchers = this.hiPeers().filter(p => p.ext >= VIEW_LEVEL);
    if (watchers.length && this.g.world.viewDistance !== this.lastView) for (const p of watchers) this.sendView(p); // the player changed the view distance
    this.moveMobs(dt);
  }
}
