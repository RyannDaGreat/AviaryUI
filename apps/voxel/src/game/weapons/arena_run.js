/**
 * Playing a Shooting Arena match (the rules are arena.js). One player starts a match and is its host: the host keeps the match, applies every kill and sends the whole match to
 * everyone else after each change (a match is a few hundred bytes). The other players answer with `join`, `die`, `cre` and `leave` messages. Alone, the same code runs with no one to send to.
 *
 * Message `warena` {t: "start"|"state"|"join"|"die"|"cre"|"leave"|"end", ...} goes through the online extras (net/sync.js Shared); only players that said `ext` get it.
 * A player is known by the transport id (`net.selfId`, what other machines see as the peer's `id`), so two players with one name stay apart.
 *   start {match, site}: a match began, join it with /arena join.  state {match}: the match now.  end {}: the host ended it.
 *   join {name}: a player enters.  die {by}: I fell, `by` is the id of who hurt me last (or "").  cre {points}: I put down a wave creature or hit a dummy.  leave {}: I left.
 * Friendly fire ("Other players can hurt me") is turned on for the match, so the shots of the guns hurt (net/pvp.js); in team deathmatch a hit from a team mate is dropped (`vetoes`).
 */
import {ITEM} from "../items.js";
import {ID} from "../blocks.js";
import {GUNS} from "../military/data.js";
import {MODES, SITES, newMatch, addPlayer, dropPlayer, applyKill, applyCreature, nextWave, rangePoints, gunFor, scoreRows, headline, arenaBoxes, startSpot, waveCrew, loadoutFor, RANGE_DUMMIES, WAVE_REST, TEAMS} from "./arena.js";

/** The id and name a player has with no one else online. */
const SOLO_ID = "solo", SOLO_NAME = "You";
/** A hit from another player counts as the cause of a fall for this many seconds (a creature or a fall after that counts as no one). */
const ASSIST_SECONDS = 8;
/** Seconds between a check that a player still holds the match's guns (a respawn may have emptied the pack). */
const GEAR_PERIOD = 1;
/** Rounds of each gun's first ammunition handed out with it. */
const ARENA_ROUNDS = 240;
/** A creature of a wave or a dummy of the range stands this far (blocks) inside the wall. */
const WALL_MARGIN = 3;
/** Blocks of height over the floor where the player is put down on entering (it falls the rest while the floor is still being laid). */
const ENTER_LIFT = 2;
/** Yaw (radians) that faces east (+x), where red looks from its start (the Front uses the same: front/places.js). */
const FACE_EAST = -Math.PI / 2;
/** Seconds the end banner stays on the board. */
const BANNER_SECONDS = 12;

export class ArenaRun {
  /** @param {object} game */
  constructor(game) {
    this.g = game; this.match = null; this.host = null; this.site = "pit"; this.inside = false; this.remote = null;
    this.prev = null; this.stash = null; this.crew = new Set(); this.dummies = []; this.gearClock = 0; this.restClock = 0; this.bannerLeft = 0; this.tier = -1; this.lastHit = null;
    game.on("die", () => this.onDie());
  }

  /** Query. This player's id in a match. */
  get me() { return this.g.net.active ? this.g.net.selfId : SOLO_ID; }

  /** Query. The name this player shows on the scoreboard. */
  get myName() { return this.g.net.active ? this.g.net.me.display : SOLO_NAME; }

  /** Query. The online session, or null when playing alone. */
  get online() { return this.g.net.active ? this.g.net.online : null; }

  /** Query. Whether this machine keeps the match. */
  get hosting() { return !!this.match && this.host === this.me; }

  /** Command. Sends a message to every other player (or to one, by id). */
  send(payload, to = null) {
    const o = this.online;
    if (!o?.shared) return;
    if (to) { if (o.hiPeers().some(q => q.id === to && q.ext)) o.net.send("warena", payload, to); } else o.shared.broadcast("warena", payload);
  }

  /** Command. Starts a match and enters it. @param {string} mode - key of MODES @param {string} site - key of SITES */
  async begin(mode, site = "pit") {
    if (!MODES[mode]) throw new Error(`arena: no mode "${mode}"`);
    if (this.match) this.leave(false);
    this.site = site; this.host = this.me;
    this.match = newMatch(mode, [{id: this.me, name: this.myName}]);
    await this.enter();
    this.send({t: "start", match: this.match, site}); // from the arena's own online region: players there are told, players elsewhere meet the host on arrival (peerReady)
    if (MODES[mode].versus && !this.online?.hiPeers().length) this.g.say("Nobody else is here yet. They can join with /arena join");
    this.g.say(`${MODES[mode].name}. ${MODES[mode].text}`);
  }

  /** Command. A match another player started: this player enters it (/arena join). */
  async join() {
    if (this.inside) throw new Error("You are in a match already");
    if (!this.remote) throw new Error("No match to join here. Go to the arena first (/arena go, or Places, Arenas): the host tells you when you arrive");
    this.host = this.remote.host; this.site = this.remote.site; this.match = addPlayer(this.remote.match, this.me, this.myName); // the host deals the same team when it adds us
    this.send({t: "join", name: this.myName}, this.host);
    await this.enter();
  }

  /** Command. Walks into the arena: the spot of the team, the floor laid when it is not there, friendly fire on, the guns of the mode in the hotbar. */
  async enter() {
    const g = this.g, at = await this.goTo(this.site, this.match.players[this.me]?.team ?? TEAMS[0]);
    this.prev = {spawn: [...g.player.spawn], friendlyFire: g.settings.friendlyFire};
    g.player.spawn = at; g.settings.friendlyFire = true;
    this.inside = true; this.tier = -1; this.team = this.match.players[this.me].team; this.giveGear(true);
  }

  /**
   * Command. Takes the player to an arena (the Places rows use it too): to the start spot of a team, with the floor laid when it was not there.
   * @param {string} siteKey - key of SITES @param {string} [team] @returns {Promise<number[]>} the start spot [x, y, z]
   */
  async goTo(siteKey, team = TEAMS[0]) {
    const g = this.g, site = SITES[siteKey], at = startSpot(team, 0, site);
    g.player.teleport(at[0] + 0.5, at[1] + ENTER_LIFT, at[2] + 0.5); g.needsGround = false; g.loading = true;
    g.player.yaw = team === TEAMS[0] ? FACE_EAST : -FACE_EAST; g.player.pitch = 0; // red starts west and looks east, blue the other way
    while (g.loading) await new Promise(r => setTimeout(r, 100));
    this.build(site);
    return at;
  }

  /** Command. Lays the floor, walls and cover of an arena when its floor is not there yet (every player's game checks, the block edits are shared online). */
  build(site) {
    const g = this.g;
    if (g.world.getBlock(site.x, site.y, site.z) === ID.concrete) return;
    for (const [x0, y0, z0, x1, y1, z1, key] of arenaBoxes(site)) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g.sim.set(x, y, z, ID[key]);
  }

  /** Command. Puts the match's guns in the hotbar (the pack's own are put away and come back on leaving) with ammunition. @param {boolean} [first] - true on entering */
  giveGear(first = false) {
    const g = this.g, inv = g.inventory, mine = this.match.players[this.me];
    if (!mine) return;
    const guns = loadoutFor(this.match.mode, mine.tier);
    if (first) this.stash = guns.map((_, i) => inv.slots[i] ? {...inv.slots[i]} : null);
    guns.forEach((key, i) => {
      if (inv.slots[i]?.id !== ITEM[key]) inv.slots[i] = {id: ITEM[key], n: 1, dur: 500};
      if (inv.count(GUNS[key].ammo[0]) < ARENA_ROUNDS / 2) inv.add(ITEM[GUNS[key].ammo[0]], ARENA_ROUNDS);
      if (first) Object.assign(g.military.guns.mag(key), {ammo: GUNS[key].ammo[0], n: GUNS[key].mag}); // each gun loaded
    });
    this.tier = mine.tier; inv.selected = 0;
  }

  /** Command. Leaves the match: the pack's own guns come back, the spawn point and friendly fire setting too. The host's leaving ends it for everyone. @param {boolean} [say] */
  leave(say = true) {
    const g = this.g;
    if (this.inside) {
      this.stash?.forEach((s, i) => { g.inventory.slots[i] = s; });
      g.player.spawn = this.prev.spawn; g.settings.friendlyFire = this.prev.friendlyFire;
    }
    if (this.hosting) this.send({t: "end"}); else if (this.match) this.send({t: "leave"}, this.host);
    for (const m of [...this.crew, ...this.dummies]) g.mobs.remove(m);
    this.crew.clear(); this.dummies.length = 0;
    this.inside = false; this.match = null; this.host = null; this.stash = null; this.prev = null;
    if (say) g.say("You left the arena match");
  }

  /** Query. Whether a hit from this player on me must be dropped: a team mate in team deathmatch. @param {string} by - id of the hitter */
  vetoes(by) {
    const m = this.match;
    return !!m && this.inside && m.mode === "tdm" && !!m.players[by] && m.players[by].team === m.players[this.me]?.team;
  }

  /** Command. Another player's shot hurt me (net/pvp.js): remembered, so a fall soon after counts as theirs. @param {string} by - id of the hitter */
  noteHit(by) { this.lastHit = {by, at: performance.now() / 1000}; }

  /** Command. The player went down: the host is told who hurt them last, if a player did within a few seconds (a creature or a fall counts as no one). */
  onDie() {
    if (!this.inside || !this.match) return;
    const hit = this.lastHit, recent = hit && performance.now() / 1000 - hit.at < ASSIST_SECONDS && hit.by in this.match.players;
    this.lastHit = null;
    this.report({t: "die", by: recent ? hit.by : ""});
  }

  /** Command. A message to the host, or applied here when this is the host. */
  report(payload) {
    if (this.hosting) this.apply(this.me, payload); else this.send(payload, this.host);
  }

  /** Command. A shot of the local player hit a creature: a dummy of the range scores, a wave creature put down counts. */
  onHit(mob, {head, distance, killed}) {
    const m = this.match;
    if (!this.inside || !m) return;
    if (m.mode === "range" && this.dummies.includes(mob)) this.report({t: "cre", points: rangePoints(distance, head)});
    else if (m.mode === "waves" && killed && this.crew.has(mob)) { this.crew.delete(mob); this.report({t: "cre", points: 0}); }
  }

  /** Command. The host changes the match for one player's message and sends the new match round. */
  apply(from, msg) {
    if (!this.hosting) return;
    let m = this.match;
    if (msg.t === "join") m = addPlayer(m, from, String(msg.name ?? "Player"));
    else if (msg.t === "leave") m = dropPlayer(m, from);
    else if (msg.t === "die") m = applyKill(m, msg.by || null, from);
    else if (msg.t === "cre") m = applyCreature(m, from, Number.isFinite(msg.points) ? msg.points : 0);
    else throw new Error(`arena: bad message ${msg.t}`);
    this.set(m);
  }

  /** Command. The host makes `m` the match and tells everyone. */
  set(m) {
    const was = this.match; this.match = m;
    if (m.over && !was.over) { this.bannerLeft = BANNER_SECONDS; this.g.say(headline(m)); this.g.sound("level"); }
    this.send({t: "state", match: m});
  }

  /** Command. A `warena` message from another player (net/sync.js). @param {{id: string, display: string}} p - the sender */
  onMessage(p, msg) {
    if (msg.t === "start") { this.remote = {host: p.id, match: msg.match, site: msg.site}; this.g.say(`${p.display} started ${MODES[msg.match.mode].name}. Join with /arena join`); }
    else if (msg.t === "state") { if (p.id === this.host) { const over = this.match?.over; this.match = msg.match; this.changeTeam(); if (msg.match.over && !over) { this.bannerLeft = BANNER_SECONDS; this.g.say(headline(msg.match)); this.g.sound("level"); } } }
    else if (msg.t === "end") { if (this.remote?.host === p.id) this.remote = null; if (p.id === this.host) { this.g.say("The host ended the match"); this.leave(false); } }
    else this.apply(p.id, msg);
  }

  /** Command. The host dealt this player into another team than the one they walked in as (two joined at once): they move to their team's start. */
  changeTeam() {
    const team = this.match.players[this.me]?.team;
    if (!this.inside || !team || team === this.team) return;
    this.team = team;
    const at = startSpot(team, 0, SITES[this.site]);
    this.g.player.spawn = at; this.g.player.teleport(at[0] + 0.5, at[1], at[2] + 0.5);
  }

  /** Command. A player came online: told about a running match. */
  peerReady(p) { if (this.hosting) this.send({t: "start", match: this.match, site: this.site}, p.id); }

  /** Command. A player left the room (by transport id): a match whose host left ends here, a player who left is dropped from a match this machine hosts. */
  peerLeft(id) {
    if (this.hosting) this.apply(id, {t: "leave"});
    else if (this.host === id) { this.g.say("The host left the match"); this.leave(false); }
    if (this.remote?.host === id) this.remote = null;
  }

  /** Command. One frame: the guns follow the tier, the host runs the clock, waves and dummies. @param {number} dt */
  update(dt) {
    const m = this.match;
    this.bannerLeft = Math.max(0, this.bannerLeft - dt);
    if (!m || !this.inside) return;
    this.gearClock -= dt;
    if (this.gearClock <= 0 || m.players[this.me]?.tier !== this.tier) { this.gearClock = GEAR_PERIOD; this.giveGear(); }
    if (!this.hosting || m.over) return;
    if (m.mode === "range") this.updateRange(dt);
    if (m.mode === "waves") this.updateWaves(dt);
  }

  /** Command. The range: the clock runs down, dummies stand up to RANGE_DUMMIES. */
  updateRange(dt) {
    const m = this.match, g = this.g;
    this.dummies = this.dummies.filter(d => g.mobs.list.includes(d) && d.health > 0);
    const site = SITES[this.site];
    while (this.dummies.length < RANGE_DUMMIES) this.dummies.push(this.spawnAt("buddy_dummy", site, 0.55));
    const time = m.time - dt;
    this.match = time > 0 ? {...m, time} : {...m, time: 0, over: {winner: this.me, text: `time up, ${m.players[this.me].score} points`}};
    if (this.match.over) { for (const d of this.dummies) g.mobs.remove(d); this.dummies.length = 0; this.bannerLeft = BANNER_SECONDS; g.say(headline(this.match)); }
    this.send({t: "state", match: this.match});
  }

  /** Command. Waves: a wave is made when the last is down and the rest is over; it is made of the kinds waveCrew names. */
  updateWaves(dt) {
    const m = this.match, g = this.g;
    for (const c of this.crew) if (!g.mobs.list.includes(c) || c.health <= 0) this.crew.delete(c);
    if (m.wave > 0 && this.crew.size === 0 && m.left > 0) this.match = {...m, left: 0}; // the rest were put down by creatures' own hand or left the world
    if (this.crew.size > 0) return;
    this.restClock = m.wave === 0 ? 0 : this.restClock + dt;
    if (this.restClock < WAVE_REST && m.wave > 0) return;
    this.restClock = 0;
    const next = nextWave(this.match), site = SITES[this.site];
    for (const kind of waveCrew(next.wave, next.left)) this.crew.add(this.spawnAt(kind, site, 0));
    g.say(`Wave ${next.wave}: ${next.left} coming`);
    this.set(next);
  }

  /** Command. Makes a creature standing on the floor at a random spot inside the wall. @returns {object} the creature */
  spawnAt(kind, site, yawSpread) {
    const span = site.half - WALL_MARGIN, x = site.x + (Math.random() * 2 - 1) * span, z = site.z + (Math.random() * 2 - 1) * span;
    const mob = this.g.mobs.spawn(kind, x, site.y + 1, z);
    mob.yaw = Math.random() * Math.PI * 2 * yawSpread;
    return mob;
  }

  /** Query. What the HUD shows: the headline, the scoreboard rows with who is you, and the banner while a finished match is shown; null outside a match. */
  hud() {
    const m = this.match;
    if (!m || !this.inside) return null;
    return {headline: headline(m), rows: scoreRows(m), me: this.me, tdm: m.mode === "tdm", over: m.over && this.bannerLeft > 0 ? m.over.text : null, gun: m.mode === "gungame" ? gunFor(m.players[this.me]?.tier ?? 0) : null};
  }
}
