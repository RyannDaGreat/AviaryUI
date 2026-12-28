/**
 * The Tank Arena in the running game (B11): when the player comes to the arena valley (site.js) the tanks wait parked on their start
 * spots; getting into one (C beside it, or right click its console) starts a turn-based match against the bots in the others. The match
 * logic is match.js; this file mirrors it on screen: the tanks are the game's drivable tank assemblies (vehicles/), the player's controls
 * drive and aim the tank whose turn it is, the camera follows the shells (camera.js), the shells and markers are drawn by view.js, events
 * become sounds and particles, and the HUD gets a snapshot (ui/TankHud.svelte). Every block a match changes is restored when the match
 * ends, on a rematch, or when the player leaves.
 *
 * Keys in the lobby (on foot in the arena): [ and ] fewer or more bots, \ bot skill, ' limited or open arsenal.
 * Keys in your tank on your turn: W S A D drive (fuel), the mouse turns the camera and the turret, Up and Down the barrel angle, Left and
 * Right the power (Shift for fine steps), [ and ] or 1-9 the weapon, Space or left click fires. Enter: rematch. C: get out (ends the match).
 */
import {UNIVERSE_SEED} from "../universe/seed.js";
import {assemblyOrigin} from "../vehicles/drive.js";
import {quatFromYaw} from "../assembly/math.js";
import {ARENA, startSpots, maxTanks, insideArena} from "./site.js";
import {ArenaMatch, HULL, RULES, probes} from "./match.js";
import {MirrorMatch} from "../net/arena.js";
import {WEAPONS, ARSENALS} from "./weapons.js";
import {SKILLS, SKILL_ORDER} from "./bot.js";
import {trace, launchVelocity, muzzleOf} from "./ballistics.js";
import {isSolid, surfaceAt} from "./terraform.js";
import {ArenaView} from "./view.js";
import {ArenaCamera, orbit} from "./camera.js";
import {columnKey} from "../world.js";
import {colIndex} from "../constants.js";

/** The parked tanks appear when the player comes within this many flat blocks of the field's middle (inside the view distance, so the field has loaded). */
const WAKE = 150;
/** Past this many flat blocks the match ends, the tanks go and the ground is restored. */
const LEAVE = ARENA.reach + 70;
/** Barrel angle limits (radians): the gun cannot dip below the deck (vehicles/drive.js GUN_DEPRESSION) and points straight up at most. */
const PITCH_MIN = -0.17, PITCH_MAX = Math.PI / 2;
/** Aim key rates: barrel radians per second, power points per second; Shift divides both by FINE. */
const PITCH_RATE = 0.6, POWER_RATE = 30, FINE = 5;
/** The turret turns toward the camera's heading at this rate (radians per second). */
const TURRET_RATE = 2.4;
/** Camera: orbit distance and focus height over the hull floor (blocks); shell chase distance behind and height above it; seconds it holds on a blast; the bot view's distance and height. */
const CAM = {orbit: 15, focusUp: 2.5, chaseBack: 10, chaseUp: 3.5, hold: 1.3, botBack: 13, botUp: 6.5, overRate: 0.25, overDist: 22};
/** The aim preview: one dot per this many seconds of flight, over this share of the whole flight. */
const PREVIEW_EVERY = 1 / 24, PREVIEW_SHARE = 0.4;
/** Trail particles per second of a shell in flight, and of smoke from a wreck. */
const TRAIL_RATE = 45, SMOKE_RATE = 10;
/** Tank colours (marker cubes, HUD swatches): the player's is first. Past the list, colours go round the hue circle. */
const COLORS = [0x3ea0ff, 0xff5a4a, 0xffc83a, 0x5fd06a, 0xc07bff, 0xff8ad8, 0x5fe0e0, 0xff9a3a];
/** Bot names, in seat order. */
const BOT_NAMES = ["Rumble", "Clank", "Sprocket", "Gravel", "Flint", "Dozer", "Kettle", "Ridge", "Tinder", "Mortar", "Nib", "Cobble", "Pike"];
/** Hull paint by seat (vehicles/models.js palettes). */
const PALETTES = ["forest", "desert", "snow"];
/** Lines kept in the match feed on the HUD, and seconds each stays. */
const FEED_LINES = 4, FEED_SECONDS = 6;
/** The turn timer ticks over its last seconds. */
const TICK_FROM = 5;

/**
 * Pure function. A tank's colour by seat: the list first, then hues spread round the circle (HSL with lightness 0.6, full saturation).
 * @example colorOf(0) === 0x3ea0ff // true
 * @example colorOf(20) > 0 // true
 */
export function colorOf(i) {
  if (i < COLORS.length) return COLORS[i];
  const h = (i * 0.137) % 1, [r, g, b] = [0, 8, 4].map(n => { const k = (n + h * 12) % 12; return Math.round(255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
  return (r << 16) | (g << 8) | b;
}

/**
 * Pure function. The saved-edit address of a world cell: its column key and a function from y to the index in that column's edit map.
 * @example cellOf(17, 3).index(2) === colIndex(1, 2, 3) // true
 */
const cellOf = (x, z) => ({key: columnKey(x >> 4, z >> 4), index: y => colIndex(x & 15, y, z & 15)});

/** Pure function. A colour number as a CSS hex string. @example cssColor(0x3ea0ff) // "#3ea0ff" */
export const cssColor = c => `#${c.toString(16).padStart(6, "0")}`;

export class TankArena {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.lobby = {bots: 2, skill: "gunner", arsenal: "limited"};
    this.parked = null; // [{asm, spot}] while the player is at the arena
    this.match = null; this.me = null; this.seats = null;
    this.net = null; // the online sync (net/arena.js) while playing online: it shares the match
    this.mirror = false; this.matchId = 0; // a match run by another player and shown here (net/arena.js MirrorMatch)
    this.originals = new Map(); this.recording = false;
    this.art = new ArenaView(game.renderer.scene); this.cam = new ArenaCamera();
    this.feed = []; this.holdUntil = 0; this.holdAt = null; this.lead = null; this.previewKey = ""; this.tickAt = 0; this.trailClock = 0;
    this.env = {getBlock: (x, y, z) => game.world.getBlock(x, y, z), setBlock: (x, y, z, id) => this.edit(x, y, z, id), emit: (type, data) => { this.onEvent(type, data); this.net?.event(type, data); }};
    game.world.on("block", (x, y, z, old) => this.recordEdit(x, y, z, old, true)); // falls of sand and other knock-on changes of the sim
  }

  /** Query. Whether this world is the universe's home world, where the arena stands. */
  get here() { const g = this.g; return !g.ages.id && (g.ages.homeSeed ?? g.seed) === UNIVERSE_SEED; }

  /** Query. The match tank the player drives, or null. */
  get mine() { return this.me; }

  /** Command. A match edit: remembers the block it replaces (and whether the cell was already an edit), then changes it through the sim. */
  edit(x, y, z, id) {
    this.recordEdit(x, y, z, this.g.world.getBlock(x, y, z), this.g.world.edits.get(cellOf(x, z).key)?.has(cellOf(x, z).index(y)) ?? false);
    this.g.sim.set(x, y, z, id);
  }

  /** Command. Keeps the first block a match replaced in a cell. */
  recordEdit(x, y, z, old, hadEdit) {
    if (!this.recording || old < 0 || !insideArena(x, z, 16)) return;
    const key = `${x},${y},${z}`;
    if (!this.originals.has(key)) this.originals.set(key, {old, hadEdit});
  }

  /** Command. Puts back every block the match changed (into the saved edits too, for columns that are not loaded). */
  restore() {
    const w = this.g.world, was = this.recording;
    this.recording = false;
    for (const [key, {old, hadEdit}] of this.originals) {
      const [x, y, z] = key.split(",").map(Number), c = cellOf(x, z), edits = w.edits.get(c.key);
      if (w.setBlock(x, y, z, old) < 0) { if (hadEdit) { if (!edits) w.edits.set(c.key, new Map()); w.edits.get(c.key).set(c.index(y), old); } else edits?.delete(c.index(y)); continue; }
      if (!hadEdit) edits?.delete(c.index(y)); // the cell is as generated again: no edit to save
    }
    this.originals.clear();
    this.recording = was;
  }

  /* ---------- lobby ---------- */

  /** Command. One frame: parks or packs away the tanks as the player comes and goes, runs the lobby keys or the match. */
  update(dt) {
    if (!this.here) return;
    const g = this.g, b = g.player.body, d = Math.hypot(b.x - ARENA.x, b.z - ARENA.z);
    if (!this.parked && d < WAKE && !g.loading && this.landLoaded()) this.park();
    if (this.parked && d > LEAVE) { this.packUp(); this.say("You left the Tank Arena"); return; }
    if (!this.parked) return;
    const driven = g.military.vehicles.driven, seat = this.parked.findIndex(p => p.asm === driven);
    if (!this.match) {
      if (this.net?.remote) this.startMirror();
      else if (seat >= 0) this.begin(seat);
      else this.lobbyKeys();
      return;
    }
    if (this.mirror) { this.mirrorSeat(seat); this.step(dt); return; }
    if (seat < 0 || this.parked[seat].asm !== this.me?.asm) { this.endMatch("You left your tank: the match is over"); return; }
    this.step(dt);
  }

  /** Query. Whether the columns under every start spot have loaded. */
  landLoaded() { return startSpots(this.lobby.bots + 1).every(s => this.g.world.topY(Math.floor(s.x), Math.floor(s.z)) >= 0); }

  /** Command. The lobby keys: bot count, skill, arsenal (the parked tanks change to match). */
  lobbyKeys() {
    const p = this.g.input.pressed, l = this.lobby;
    if (p.has("BracketRight") && l.bots < maxTanks() - 1) { l.bots += 1; this.repark(); }
    if (p.has("BracketLeft") && l.bots > 1) { l.bots -= 1; this.repark(); }
    if (p.has("Backslash")) { l.skill = SKILL_ORDER[(SKILL_ORDER.indexOf(l.skill) + 1) % SKILL_ORDER.length]; this.say(`Bots: ${SKILLS[l.skill].name}`); }
    if (p.has("Quote")) { l.arsenal = l.arsenal === "limited" ? "open" : "limited"; this.say(`Arsenal: ${ARSENALS[l.arsenal]}`); }
  }

  /** Query. The ground height under a tank footprint at a spot (the highest probe), from the loaded world. */
  groundAt(x, z, yaw) {
    let g = -Infinity;
    for (const [lx, lz] of probes()) g = Math.max(g, surfaceAt(this.env, x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw), ARENA.floor + ARENA.peak, ARENA.peak + 40));
    return g;
  }

  /** Command. Parks a tank on every start spot (not saved with the world: the arena makes them each visit). */
  park() {
    const spots = startSpots(this.lobby.bots + 1);
    this.parked = spots.map((s, i) => {
      const asm = this.g.military.vehicles.spawn("tank", [s.x, this.groundAt(s.x, s.z, s.yaw), s.z], s.yaw, PALETTES[i % PALETTES.length]);
      asm.owner = "tankarena"; asm.name = i === 0 ? "Your tank" : `${BOT_NAMES[(i - 1) % BOT_NAMES.length]}'s tank`;
      asm.controller.drive = (dt, input) => this.driveInput(asm, dt, input);
      return {asm, spot: s};
    });
    this.art.syncTanks(this.lobbyTanks(), null, 0);
  }

  /** Query. Plain records of the parked tanks for the markers while no match runs. */
  lobbyTanks() { return this.parked.map((p, i) => ({pos: p.asm.controller.centre, yaw: p.asm.controller.yaw, color: colorOf(i), alive: true, ward: 0})); }

  /** Command. Parks again with the lobby's bot count. */
  repark() { this.removeTanks(); this.park(); this.say(`${this.lobby.bots} bot${this.lobby.bots === 1 ? "" : "s"}`); }

  /** Command. Takes the parked tanks away. */
  removeTanks() {
    if (!this.parked) return;
    for (const p of this.parked) if (!p.asm.dead) this.g.assemblies.remove(p.asm);
    this.parked = null;
  }

  /** Command. Ends any match, restores the ground and takes the tanks away (leaving the arena, or the world). */
  packUp() {
    if (this.match) this.endMatch(null);
    this.removeTanks(); this.art.clear();
  }

  /* ---------- match ---------- */

  /**
   * Command. Starts a match: the tank the player sits in is theirs (seat), the bots take the others.
   * @param {number} seat
   */
  begin(seat) {
    const l = this.lobby;
    this.seats = this.parked.map((p, i) => ({asm: p.asm, spot: p.spot, i}));
    const roster = this.seats.map(({asm}, i) => ({id: i, name: i === seat ? "You" : BOT_NAMES[(i - (i > seat ? 1 : 0)) % BOT_NAMES.length], color: colorOf(i === seat ? 0 : i + (i < seat ? 1 : 0)),
      bot: i !== seat, skill: l.skill, x: asm.controller.centre[0], y: asm.controller.centre[1], z: asm.controller.centre[2], yaw: asm.controller.yaw}));
    this.match = new ArenaMatch(this.env, roster, {arsenal: l.arsenal, seed: Math.floor(Math.random() * 2 ** 31), fallGap: 5, bounds: {x: ARENA.x, z: ARENA.z, r: ARENA.reach * 2.5, floorY: ARENA.floor - 60}});
    this.match.tanks.forEach((t, i) => { t.asm = this.seats[i].asm; });
    this.me = this.match.tanks[seat];
    this.originals.clear(); this.recording = true; this.feed = []; this.cam.reset(); this.lead = null; this.holdUntil = 0;
    this.mirror = false;
    if (this.net) { this.net.hostStart(); this.matchId = this.net.id; }
    this.say(`Match: you against ${roster.length - 1} bot${roster.length > 2 ? "s" : ""} (${SKILLS[l.skill].name}, ${l.arsenal} arsenal)`);
    this.match.start();
  }

  /**
   * Command. Shows the match another player runs (net/arena.js): the parked tanks are the same everywhere, the host's snapshots move them. This player
   * watches, and takes a bot's seat by sitting in that tank.
   */
  startMirror() {
    const msg = this.net.remote, l = this.lobby;
    if (this.parked.length !== msg.tanks.length) { l.bots = msg.tanks.length - 1; this.repark(); }
    this.seats = this.parked.map((p, i) => ({asm: p.asm, spot: p.spot, i}));
    const roster = msg.tanks.map((r, i) => ({id: i, name: r.name, color: r.color, bot: r.bot, skill: r.skill, x: r.x, y: r.y, z: r.z, yaw: r.yaw}));
    this.match = new MirrorMatch(this.env, roster, {arsenal: msg.arsenal, fallGap: msg.fallGap, bounds: msg.bounds}, {fire: t => this.net.fire(t)});
    this.match.tanks.forEach((t, i) => { t.asm = this.seats[i].asm; t.remote = msg.tanks[i].human; });
    this.me = this.match.tanks.find(t => t.remote === this.net.self) ?? null; this.match.mine = this.me;
    this.mirror = true; this.matchId = msg.id; this.recording = false; this.originals.clear();
    this.feed = []; this.cam.reset(); this.lead = null; this.holdUntil = 0;
    this.say(this.me ? "You are in a Tank Arena match" : "A Tank Arena match is on: sit in a bot's tank to play");
  }

  /** Command. In a mirrored match: sitting in a tank asks the host for that seat; getting out gives it back. */
  mirrorSeat(seat) {
    if (this.me && (seat < 0 || this.parked[seat].asm !== this.me.asm)) { this.net.leave(); this.match.mine = this.me = null; this.say("You left your tank"); }
    if (seat < 0) this.net.joining = null;
    else if (!this.me) this.net.join(seat);
  }

  /** Command. Rematch: the ground comes back, the tanks go back to their spots at full health, a new match starts with the same seats. */
  rematch() {
    const seat = this.match.tanks.indexOf(this.me);
    this.endMatch(null, true);
    for (const p of this.parked) {
      const c = p.asm.controller, s = p.spot;
      c.centre = [s.x, this.groundAt(s.x, s.z, s.yaw), s.z]; c.yaw = s.yaw; c.speed = 0; c.vy = 0;
      p.asm.setPose(assemblyOrigin(c.centre, c.yaw), quatFromYaw(c.yaw));
    }
    this.g.military.vehicles.enter(this.parked[seat].asm);
    this.begin(seat);
  }

  /** Command. Ends the match: the ground is restored; `text` (when given) goes to the chat. Keeps the tanks parked. */
  endMatch(text, quiet = false) {
    if (this.net && this.match && !this.mirror) this.net.hostEnd();
    this.recording = false; this.restore();
    this.match = null; this.me = null; this.mirror = false; this.matchId = 0; this.art.clear(); this.cam.reset();
    if (this.parked) this.art.syncTanks(this.lobbyTanks(), null, 0);
    if (text && !quiet) this.say(text);
  }

  /**
   * Command. The player's controls while in an arena tank (the vehicle code calls it instead of its own drive): on your turn W S A D drive
   * while fuel lasts, the turret follows the camera, the arrow keys set angle and power, [ ] and 1-9 pick the weapon, Space or left click fire.
   */
  driveInput(asm, dt, input) {
    const c = asm.controller, m = this.match, t = this.me;
    c.occupied = true;
    const mine = m && t && t.asm === asm && m.phase === "aim" && m.current === t && t.alive;
    if (!mine) { c.keys = {fwd: 0, turn: 0}; return; }
    const down = a => input.isDown(a) ? 1 : 0, raw = code => input.down.has(code), hit = code => input.pressed.has(code);
    c.keys = t.fuel > 0 ? {fwd: down("forward") - down("back"), turn: down("left") - down("right")} : {fwd: 0, turn: 0};
    const fine = raw("ShiftLeft") || raw("ShiftRight") ? 1 / FINE : 1;
    t.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, t.pitch + ((raw("ArrowUp") ? 1 : 0) - (raw("ArrowDown") ? 1 : 0)) * PITCH_RATE * fine * dt));
    t.power = Math.max(0, Math.min(100, t.power + ((raw("ArrowRight") ? 1 : 0) - (raw("ArrowLeft") ? 1 : 0)) * POWER_RATE * fine * dt));
    const want = this.g.player.yaw, diff = Math.atan2(Math.sin(want - t.turretYaw), Math.cos(want - t.turretYaw));
    t.turretYaw += Math.sign(diff) * Math.min(Math.abs(diff), TURRET_RATE * dt);
    if (hit("BracketRight")) m.choose(t, m.nextWeapon(t, 1));
    if (hit("BracketLeft")) m.choose(t, m.nextWeapon(t, -1));
    for (let k = 1; k <= 9; k++) if (hit(`Digit${k}`)) m.choose(t, k - 1);
    if (input.wasPressed("attack") || hit("Space")) m.fire(t);
  }

  /** Command. One frame of a match: tanks from the vehicles into the match, the match step, the match back onto the vehicles, the view. */
  step(dt) {
    const m = this.match, g = this.g;
    if (!this.mirror) this.net?.applyReports(); // the tank of a player online moves as they drove it
    for (const t of m.tanks) {
      const c = t.asm.controller;
      if ((t === this.me || t.remote) && m.current === t && m.phase === "aim") t.fuel = Math.max(0, t.fuel - Math.hypot(c.centre[0] - t.pos[0], c.centre[2] - t.pos[2]));
      if (!this.mirror || t === this.me) { t.pos = [...c.centre]; t.yaw = c.yaw; } // a mirrored tank of another player stands where the host says
    }
    if (!this.mirror && m.phase === "over" && g.input.pressed.has("Enter")) { this.rematch(); return; }
    m.step(dt);
    for (const t of m.tanks) {
      const c = t.asm.controller;
      if (t.pos.some((v, i) => Math.abs(v - c.centre[i]) > 1e-6)) c.centre = [...t.pos];
      c.turretYaw = t.turretYaw; c.aim = {yaw: t.turretYaw, pitch: t.pitch};
      if (c.turretPivot) { c.turretPivot.rotation.y = t.turretYaw - c.yaw; c.barrelPivot.rotation.x = t.alive ? t.pitch : -0.12; }
      if (t !== this.me) { c.keys = {fwd: 0, turn: 0}; c.occupied = false; }
    }
    this.effects(dt);
    this.art.syncShots(m.shots, dt, this.g.settings.fxStreaks);
    this.art.syncTanks(m.tanks, m.phase === "over" ? null : m.current, m.time);
    this.art.update(dt);
    this.preview();
    if (m.phase === "aim" && m.timer <= TICK_FROM && Math.ceil(m.timer) !== this.tickAt) { this.tickAt = Math.ceil(m.timer); if (m.current === this.me) g.sound("ta_tick"); }
    this.feed = this.feed.filter(f => f.until > m.time);
  }

  /** Command. Trails behind the shells, smoke from wrecks, embers over burning ground. */
  effects(dt) {
    const m = this.match, P = this.g.particles;
    this.trailClock += dt;
    const n = Math.floor(this.trailClock * TRAIL_RATE);
    if (n > 0) {
      this.trailClock -= n / TRAIL_RATE;
      for (const s of m.shots) if (s.alive && s.mode !== "dig" && s.w.look.size) for (let k = 0; k < n; k++) P.add([s.pos[0], s.pos[1], s.pos[2]], [(Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4], s.w.look.trail, 0.14 + s.w.look.size * 0.2, 0.55, -0.4);
    }
    if (Math.random() < SMOKE_RATE * dt) for (const t of m.tanks) if (!t.alive) P.add([t.pos[0], t.pos[1] + 3, t.pos[2]], [(Math.random() - 0.5) * 0.6, 1.6, (Math.random() - 0.5) * 0.6], [0.2, 0.2, 0.22], 0.5, 2.6, -0.5);
    for (const z of m.zones) if (Math.random() < z.r * 2 * dt) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * z.r;
      P.add([z.pos[0] + Math.cos(a) * r, z.pos[1] + 0.3, z.pos[2] + Math.sin(a) * r], [0, 1.4 + Math.random(), 0], [1, 0.45 + Math.random() * 0.3, 0.1], 0.16, 0.9, -0.6);
    }
  }

  /** Command. The dotted start of the aim arc on your turn (traced again only when the aim, the weapon, the wind or the tank changed). */
  preview() {
    const m = this.match, t = this.me, w = t && WEAPONS[t.weapon];
    if (!t || m.phase !== "aim" || m.current !== t || !t.alive || w.shot === "self") { if (this.previewKey) { this.art.setPreview([]); this.previewKey = ""; } return; }
    const key = [t.turretYaw, t.pitch, t.power, t.weapon, ...m.wind, ...t.pos].map(v => v.toFixed(3)).join(",");
    if (key === this.previewKey) return;
    this.previewKey = key;
    const solid = (x, y, z) => isSolid(this.env, Math.floor(x), Math.floor(y), Math.floor(z)), hitTank = p => { const h = m.tankAt(p, t); return h ? 0 : -1; };
    const r = trace(muzzleOf(t), launchVelocity(t.turretYaw, t.pitch, t.power, w.speed), w, m.wind, solid, hitTank, {every: PREVIEW_EVERY, floorY: m.bounds.floorY, maxTime: 12});
    this.art.setPreview(r.points.slice(1, Math.max(2, Math.ceil(r.points.length * PREVIEW_SHARE))));
  }

  /* ---------- events, camera, HUD ---------- */

  /** Command. Writes a line to the chat. */
  say(text) { this.g.say(text); }

  /** Command. Adds a line to the match feed on the HUD. */
  note(text) {
    this.feed.push({text, until: (this.match?.time ?? 0) + FEED_SECONDS});
    if (this.feed.length > FEED_LINES) this.feed.shift();
  }

  /** Command. What a match event looks and sounds like. */
  onEvent(type, d) {
    const g = this.g, P = g.particles, at = (p, name, o) => g.sound(name, p[0], p[1], p[2], o);
    switch (type) {
      case "turn": this.note(d.tank === this.me ? "Your turn" : `${d.tank.name}'s turn`); if (d.tank === this.me) g.sound("ta_turn"); break;
      case "fire": {
        const t = d.tank, mz = muzzleOf(t);
        at(mz, d.weapon.sounds.fire); at(mz, "tank_fire", {volume: 0.6});
        P.burst(mz, [1, 0.8, 0.4], 14, 5, 0.2, 0.3, 2); P.burst(mz, [0.55, 0.55, 0.58], 16, 3, 0.35, 1.2, -0.6);
        if (t === this.me) { g.kick.pitch += 0.04; }
        this.lead = null;
        break;
      }
      case "shot": if (!this.lead || !this.lead.alive) this.lead = d.shot; break;
      case "split": at(d.pos, d.shot.w.sounds.split); P.burst(d.pos, [1, 0.6, 0.3], 24, 6, 0.18, 0.4, 0); break;
      case "impact": {
        const w = d.shot.w;
        at(d.pos, w.sounds.hit);
        this.holdAt = d.pos; this.holdUntil = this.match.time + CAM.hold;
        if (this.lead === d.shot) this.lead = null;
        break;
      }
      case "blast": {
        const r = Math.max(d.blast.r, d.blast.crater, 1.5);
        if (d.blast.r > 0 || d.blast.crater > 0) {
          g.flash = 0.35; g.flashAt = d.pos; g.flashRadius = r * 4;
          P.burst(d.pos, [1, 0.72, 0.3], Math.round(18 + r * 8), r * 2, 0.2, 0.6, 3);
          P.burst(d.pos, [0.36, 0.33, 0.31], Math.round(12 + r * 6), r * 1.3, 0.35, 1.4, -0.5);
          P.burst(d.pos, [0.45, 0.34, 0.22], Math.round(10 + r * 5), r * 1.8, 0.14, 1, 12);
          const cam = this.cam.pos ?? d.pos, near = Math.max(0, 1 - Math.hypot(...cam.map((c, i) => c - d.pos[i])) / (r * 10));
          g.kick.pitch += 0.02 * r * near; g.kick.yaw += (Math.random() - 0.5) * 0.02 * r * near;
        }
        if (d.weapon?.effect === "mound" || d.weapon?.effect === "wall") P.burst(d.pos, [0.55, 0.45, 0.32], 30, 4, 0.25, 1.2, 4);
        if (!d.weapon) at(d.pos, "ta_mid_boom");
        break;
      }
      case "hurt":
        at(d.tank.pos, "ta_tank_hit", {volume: 0.8});
        this.note(`${d.tank.name} -${d.amount}${d.cause === "fall" ? " (fall)" : d.cause === "burn" ? " (burn)" : ""}`);
        break;
      case "destroyed": at(d.tank.pos, "ta_tank_destroyed"); this.note(d.tank === this.me ? "Your tank is destroyed" : `${d.tank.name} is destroyed${d.by ? ` by ${d.by.name}` : ""}`); break;
      case "rolling": at(d.shot.pos, d.shot.w.sounds.roll, {volume: 0.7}); break;
      case "dig": at(d.shot.pos, d.shot.w.sounds.dig); break;
      case "digging":
        if (d.top) P.burst(d.top, [0.5, 0.38, 0.26], 6, 2, 0.18, 0.7, 6);
        if (d.sound) at(d.shot.pos, d.shot.w.sounds.dig, {volume: 0.7});
        break;
      case "lock": at(d.shot.pos, d.shot.w.sounds.lock); break;
      case "mark": at([d.pos[0], d.pos[1] + 20, d.pos[2]], d.shot.w.sounds.mark); P.burst(d.pos, [1, 0.9, 0.3], 20, 3, 0.2, 1.2, -2); this.holdAt = d.pos; this.holdUntil = this.match.time + CAM.hold + 1.6; break;
      case "blink": at(d.from, "ta_blink"); P.burst([d.from[0], d.from[1] + 1.5, d.from[2]], [0.7, 0.5, 1], 30, 4, 0.2, 0.8, 0); P.burst([d.to[0], d.to[1] + 1.5, d.to[2]], [0.7, 0.5, 1], 30, 4, 0.2, 0.8, 0); this.moveTank(d.tank); break;
      case "blink_fail": at(d.pos, "gun_empty"); this.note("No room for the tank there"); break;
      case "ward": at(d.tank.pos, "ta_ward_up"); this.note(`${d.tank.name} raises a ward`); break;
      case "ward_hit": at(d.tank.pos, "ta_ward_hit"); if (d.broken) this.note(`${d.tank.name}'s ward breaks`); break;
      case "ward_end": this.note(`${d.tank.name}'s ward fades`); break;
      case "arc": this.art.addArc(d.points, Math.random); break;
      case "zone": for (const c of d.cells) if (Math.random() < 0.3) P.add([c[0] + 0.5, c[1] + 1.1, c[2] + 0.5], [0, 2, 0], [1, 0.5, 0.1], 0.2, 1, -1); break;
      case "land": at(d.tank.pos, "ta_land"); break;
      case "timeout": this.note(`${d.tank.name} ran out of time`); break;
      case "empty": g.sound("gun_empty"); break;
      case "over": {
        const won = d.winner === this.me && !!this.me;
        g.sound(won ? "ta_win" : "ta_lose");
        this.note(won ? "You win" : d.winner ? `${d.winner.name} wins` : "Nobody is left");
        break;
      }
      default: break;
    }
  }

  /** Command. Puts a tank's assembly where the match moved it at once (a blink): the hull jumps, and the player with it when it is theirs. */
  moveTank(t) {
    const asm = t.asm, c = asm.controller;
    c.centre = [...t.pos]; c.vy = 0; c.speed = 0;
    asm.setPose(assemblyOrigin(c.centre, c.yaw), quatFromYaw(c.yaw));
    if (t === this.me) this.g.military.vehicles.enter(asm);
  }

  /**
   * Command. The arena camera for this frame while the player sits in a match tank, else null (the game's own camera).
   * @returns {{position: number[], yaw: number, pitch: number, third: boolean}|null}
   */
  view(dt) {
    const m = this.match;
    if (!m || !this.me || !m.current) return null;
    const p = this.g.player, solid = (x, y, z) => isSolid(this.env, Math.floor(x), Math.floor(y), Math.floor(z));
    const focusOf = t => [t.pos[0], t.pos[1] + CAM.focusUp, t.pos[2]];
    let want;
    const lead = this.lead?.alive ? this.lead : m.shots.find(s => s.alive && s.mode !== "dig") ?? m.shots.find(s => s.alive);
    if (lead) {
      const h = Math.hypot(lead.vel[0], lead.vel[2]) || 1, back = lead.mode === "dig" || lead.mode === "roll" ? [-Math.sin(p.yaw), -Math.cos(p.yaw)] : [lead.vel[0] / h, lead.vel[2] / h];
      want = {mode: `shot${lead.id}`, pos: [lead.pos[0] - back[0] * CAM.chaseBack, lead.pos[1] + CAM.chaseUp, lead.pos[2] - back[1] * CAM.chaseBack], look: lead.pos, rate: 7};
    } else if (this.holdAt && m.time < this.holdUntil) want = {mode: "hold", pos: this.cam.pos ?? this.holdAt, look: this.holdAt, rate: 4};
    else if (m.phase === "over") {
      const t = m.winner ?? this.me, a = m.time * CAM.overRate;
      want = {mode: "over", pos: [t.pos[0] + Math.sin(a) * CAM.overDist, t.pos[1] + 9, t.pos[2] + Math.cos(a) * CAM.overDist], look: focusOf(t), rate: 2};
    } else if (m.current === this.me && this.me.alive) {
      const pitch = Math.max(-1.2, Math.min(0.5, p.pitch)), o = orbit(focusOf(this.me), p.yaw, pitch, CAM.orbit, solid);
      want = {mode: "aim", ...o};
    } else {
      const t = m.current, yaw = t.turretYaw;
      want = {mode: `bot${t.id}`, pos: [t.pos[0] + Math.sin(yaw) * CAM.botBack, t.pos[1] + CAM.botUp, t.pos[2] + Math.cos(yaw) * CAM.botBack], look: [t.pos[0] - Math.sin(yaw) * 12, t.pos[1] + 1, t.pos[2] - Math.cos(yaw) * 12], rate: 3};
    }
    const out = this.cam.update(dt, want);
    this.camYaw = out.yaw;
    return {...out, third: true};
  }

  /** Query. The HUD snapshot: the lobby line on foot at the arena, the match panel in a match, or null away from the arena. */
  hud() {
    if (!this.parked) return null;
    const m = this.match, l = this.lobby;
    if (m && !this.me) return null; // watching a match online: no panel
    if (!m) return {lobby: {bots: l.bots, max: maxTanks() - 1, skill: SKILLS[l.skill].name, arsenal: l.arsenal}};
    const t = this.me, cur = m.current, camYaw = this.camYaw ?? this.g.player.yaw;
    const windDir = Math.atan2(-m.wind[0], -m.wind[1]), windStrength = Math.hypot(...m.wind);
    return {match: {
      phase: m.phase, mine: cur === t && m.phase === "aim", turn: cur?.name ?? "", round: m.round, timer: Math.max(0, Math.ceil(m.timer)),
      wind: {strength: windStrength, max: RULES.windMax, turn: windDir - camYaw},
      aim: {angle: Math.round(t.pitch * 180 / Math.PI), power: Math.round(t.power), heading: Math.round(((-t.turretYaw * 180 / Math.PI) % 360 + 360) % 360), fuel: t.fuel, fuelMax: RULES.fuel},
      weapon: t.weapon, weapons: WEAPONS.map((w, i) => ({name: w.name, group: w.group, blurb: w.blurb, left: t.ammo[i]})),
      tanks: m.tanks.map(o => ({name: o.name, color: cssColor(o.color), health: o.health, max: RULES.health, score: o.score, alive: o.alive, ward: Math.round(o.ward), current: o === cur, you: o === t})),
      feed: this.feed.map(f => f.text),
      over: m.phase === "over" ? {won: m.winner === t, winner: m.winner?.name ?? null, ranking: m.ranking().map(o => ({name: o.name, color: cssColor(o.color), score: o.score, kills: o.kills, alive: o.alive}))} : null,
    }};
  }

  /** Command. Leaving the world: the ground goes back, the tanks and the drawn things go. */
  clear() { this.packUp(); this.art.dispose(); }
}

export {HULL};
