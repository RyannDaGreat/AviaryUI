/**
 * The Portal Gun at run time (`game.portalGun`). Left click fires the red portal, right click the blue one (sneak and right click closes
 * both). A shot is planned the moment it is fired (where it lands, whether a portal fits there), a glowing bolt flies from the muzzle to
 * that face, and when it arrives the portal opens there (shaders/portal.js plays the opening) or the shot fizzles on a surface that
 * takes none. There is no range limit: the ray runs until it leaves the loaded world (nothing past that has blocks to land on), and then
 * meets the far bodies in the sky (space/index.js raycastBodies: the Moon and the other cube worlds of the belt).
 *
 * A shot that meets a far body opens its portal standing on that body's ground (a far link, portalgun/far.js), facing the way the shot
 * flew. The portal here then shows that place, streamed into a second world, and walking into it takes you there (an Ages link) out of
 * the far portal; that world gets the pair the other way round (its portal, and a far link back), so you can walk home again.
 *
 * Inside the test facility the facility's rule applies (portals open on white panels only, testlab/runtime.js `gateRule`) and its reset
 * fields let shots through. Online, shots and portals are shared with the other players (one portal pair per world, last shot wins).
 */
import {ID, blocks} from "../blocks.js";
import {MAX_Y, CS} from "../constants.js";
import {PORTAL_COLORS, PORTAL_H, makePortal, horizontalAxis, snapCentre, passage, colourOf} from "../portals.js";
import {portalCue} from "./cues.js";
import {labCue} from "../testlab/cues.js";
import {ShotFx} from "./shot.js";
import {setGunGlow} from "./model.js";
import {FarSide} from "./far.js";
import {carryCrew} from "../tardis/crew.js"; // the Tardis crew who follow the player come through the door with them

/** Item keys that are a Portal Gun (the test facility's old Gate Emitter is one too, so saves that hold it keep a working gun). */
export const PORTAL_GUN_KEYS = new Set(["portal_gun", "gate_emitter"]);
/** Bolt speed, blocks per second: fast, but a shot across a room is still seen in flight. */
export const SHOT_SPEED = 150;
/** Seconds between two shots of one gun. */
const FIRE_COOLDOWN = 0.3;
/** The core flares this much brighter for FLARE_SECONDS after a shot, and breathes by BREATH at BREATH_RATE (radians per second) at rest. */
const FLARE = 1.6, FLARE_SECONDS = 0.35, BREATH = 0.18, BREATH_RATE = 2.6;
/** Open portals hum within this many blocks; the hum (a 3.2 s sound) is played again every HUM_PERIOD seconds. */
const HUM_RANGE = 12, HUM_PERIOD = 3;
/** Seconds between two re-sends of the portal pair online (a player who joins late gets it within this time). */
const SHARE_PERIOD = 5;
/** A shot from a third-person view (no hand model) starts this far below and ahead of the eye. */
const EYE_DROP = 0.25, EYE_AHEAD = 0.4;
/** The view kicks up this much (radians) when the gun fires; the game eases it back (game.js kick). */
const FIRE_KICK = 0.012;
/** Dynamic lights (game.js dynamicLights): a bolt lights what it passes (radius, blocks), a new portal flares for FLARE_LIGHT_SECONDS. */
const BOLT_LIGHT = 6, OPEN_LIGHT = 9, FLARE_LIGHT_SECONDS = 0.45;
/** Neutral core colour before the first shot. */
const IDLE_GLOW = [0.55, 0.7, 0.85];
/**
 * Most raycast calls one shot makes. world.raycast stops after 512 cell steps; each call goes on from where the last stopped, so this
 * bounds a shot to about 512 * 64 cell steps, far beyond any loaded world (a view distance of 32 chunks spans about 1450 cells).
 */
const MAX_RAY_CALLS = 64;
/** A shot that passes a block goes on from this far (blocks) past the face where it leaves that block's cell. */
const PASS_EPSILON = 1e-4;
/** Share of stepsReach a call is trusted to have covered (it is a little less near the start cell); calls overlap, never leave a gap. */
const STEPS_SHARE = 0.9;
/**
 * A shot at a far body (the Moon is 31000 blocks away) is drawn out to this share of the camera's far plane: nothing beyond the far plane
 * is drawn, and the bodies themselves are drawn shrunk inside it (space/view.js). It flies there in FAR_FLIGHT_SECONDS.
 */
const FAR_DRAWN = 0.9, FAR_FLIGHT_SECONDS = 0.6;
/** Names of the two portals, for the line that says where a far shot opened its portal. */
const SLOT_NAMES = ["Red", "Blue"];

/**
 * Pure function. Distance along a ray from a point inside a box to where it leaves the box (slab test); 0 when the point is outside.
 *
 * @param {number[]} origin - [x, y, z]
 * @param {number[]} dir - unit direction
 * @param {number[]} lo - box minimum [x, y, z]
 * @param {number[]} hi - box maximum
 * @returns {number}
 *
 * @example rayExit([0, 0, 0], [1, 0, 0], [-5, -5, -5], [10, 5, 5]) // 10
 * @example rayExit([0, 0, 0], [0, -1, 0], [-5, -2, -5], [10, 5, 5]) // 2
 * @example rayExit([20, 0, 0], [1, 0, 0], [-5, -5, -5], [10, 5, 5]) // 0
 */
export function rayExit(origin, dir, lo, hi) {
  let t = Infinity;
  for (let a = 0; a < 3; a++) {
    if (origin[a] < lo[a] || origin[a] > hi[a]) return 0;
    if (dir[a] > 0) t = Math.min(t, (hi[a] - origin[a]) / dir[a]);
    else if (dir[a] < 0) t = Math.min(t, (lo[a] - origin[a]) / dir[a]);
  }
  return t;
}

/**
 * Pure function. Where a ray from a point in a cell leaves the cell: the distance and the axis of the face it leaves by.
 *
 * @param {number[]} p - point in the cell
 * @param {number[]} dir - unit direction
 * @param {number[]} cell - [x, y, z] integer corner
 * @returns {{t: number, axis: number}}
 *
 * @example cellExit([0.5, 0.5, 0.5], [1, 0, 0], [0, 0, 0]) // {t: 0.5, axis: 0}
 * @example cellExit([0.5, 0.9, 0.5], [0, 0.6, -0.8], [0, 0, 0]).axis // 1 (out through the top first)
 */
export function cellExit(p, dir, cell) {
  let t = Infinity, axis = 0;
  for (let a = 0; a < 3; a++) {
    const ta = dir[a] > 0 ? (cell[a] + 1 - p[a]) / dir[a] : dir[a] < 0 ? (cell[a] - p[a]) / dir[a] : Infinity;
    if (ta < t) { t = ta; axis = a; }
  }
  return {t, axis};
}

/**
 * Pure function. How far (blocks) one world.raycast call sees along a ray before its 512 cell steps run out (about; a little less
 * near the start cell, see STEPS_SHARE).
 * @param {number[]} dir - unit direction
 * @returns {number}
 * @example stepsReach([1, 0, 0]) // 512
 * @example Math.round(stepsReach([0.6, 0, 0.8])) // 366
 */
export const stepsReach = dir => 512 / (Math.abs(dir[0]) + Math.abs(dir[1]) + Math.abs(dir[2]));

export class PortalGun {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.fx = new ShotFx(game.renderer.scene);
    this.cooldown = 0; this.flare = 0; this.color = IDLE_GLOW; this.time = 0;
    this.humIn = 0; this.shareIn = SHARE_PERIOD;
    /** Portals that just opened, for their flare of light: {at, t}. */
    this.flares = [];
    /** Shots in flight: {slot, from, to, t, length, speed, plan: {portal}|{far}|{reason}|null, remote}. */
    this.shots = [];
    /** Far sides being streamed per slot (far.js), kept in step with game.portals.far by syncFar. */
    this.farSides = [null, null];
    /** True from a far trip's start until the next world has started (one trip at a time). */
    this.travelling = false;
    game.portals.onFar = (A, link, slot) => this.travel(A, link, slot);
  }

  /** Query. Whether an item stack definition is a Portal Gun. */
  isGun(held) { return !!held && PORTAL_GUN_KEYS.has(held.key); }

  /** Command. Left button with the gun: fires the red portal. Returns whether the gun took the click. */
  attack(held) {
    if (!this.isGun(held)) return false;
    if (this.g.input.wasPressed("attack")) this.fire(0);
    return true;
  }

  /**
   * Command. Right button with the gun: fires the blue portal, or closes both while sneaking. Returns whether the gun took the click
   * (not when aiming at a lantern, mirror or lamp of the light engine, which are turned by hand).
   */
  use(target, held) {
    const g = this.g;
    if (!this.isGun(held)) return false;
    if (target && g.light?.net.partAt(target.x, target.y, target.z)) return false;
    if (g.player.sneaking) { this.close(); return true; }
    this.fire(1);
    return true;
  }

  /** Command. Closes both portals (and tells the other players). */
  close() {
    const g = this.g, open = g.portals.list.filter(Boolean);
    if (!open.length) return;
    for (const P of open) portalCue(g, "portal_close", P.c, {P, rgb: colourOf(P, g.portals.list.indexOf(P))});
    g.portals.clear();
    this.share({k: "clear"});
  }

  /**
   * Query. The first block face a ray meets, with no range limit: raycasts go on from where the last stopped until the ray leaves the
   * loaded world (columns within the view distance, the world's floor to its sky ceiling). Things that are not solid (plants, torches,
   * the test facility's reset fields) let it pass.
   * @param {number[]} eye @param {number[]} dir - unit
   * @returns {object|null} a world.raycast hit with `t` measured from `eye`, or null
   */
  aim(eye, dir) {
    const w = this.g.world, R = w.viewDistance, cx = Math.floor(eye[0] / CS), cz = Math.floor(eye[2] / CS);
    const lo = [(cx - R) * CS, w.minY ?? 0, (cz - R) * CS], hi = [(cx + R + 1) * CS, MAX_Y, (cz + R + 1) * CS];
    const reach = rayExit(eye, dir, lo, hi);
    let travelled = 0, entered = null; // entered: the face normal by which the ray left a passed block's cell into the next one
    for (let calls = 0; calls < MAX_RAY_CALLS && travelled < reach; calls++) {
      const origin = eye.map((v, i) => v + dir[i] * travelled), hit = w.raycast(origin, dir, reach - travelled);
      if (hit && blocks[hit.id].solid && hit.id !== ID.lab_field) {
        const e = entered ?? [0, 0, 0], n = hit.nx || hit.ny || hit.nz ? {} : {nx: e[0], ny: e[1], nz: e[2]}; // a block right where a call starts has no face from the raycast
        return {...hit, ...n, t: hit.t + travelled};
      }
      if (hit) { // a block the shot passes: go on from where the ray leaves its cell
        const at = origin.map((v, i) => v + dir[i] * hit.t), out = cellExit(at, dir, [hit.x, hit.y, hit.z]);
        entered = [0, 1, 2].map(a => a === out.axis ? -Math.sign(dir[a]) : 0);
        travelled += hit.t + out.t + PASS_EPSILON;
      } else travelled += Math.max(1, stepsReach(dir) * STEPS_SHARE); // no hit in this call's 512 cell steps: go on from a little short of where they ended
    }
    return null;
  }

  /** Query. World position the shot leaves from: the muzzle of the gun in the hand, or a point below the eye when no hand is shown. */
  muzzle() {
    const g = this.g, m = g.hand.model?.gun?.muzzle, p = g.player, eye = p.eye, d = p.dir;
    if (m && g.hand.group.visible) { const v = m.getWorldPosition(this.fx.scratch); return [v.x, v.y, v.z]; }
    return [eye[0] + d[0] * EYE_AHEAD, eye[1] - EYE_DROP + d[1] * EYE_AHEAD, eye[2] + d[2] * EYE_AHEAD];
  }

  /** Command. Fires a portal shot for `slot` along the crosshair. */
  fire(slot) {
    const g = this.g, p = g.player;
    if (this.cooldown > 0) return;
    this.cooldown = FIRE_COOLDOWN;
    const eye = p.eye, dir = p.dir, hit = this.aim(eye, dir);
    if (hit && g.finds.shrines?.shotAt(hit)) return; // a shot that lands on a portal shrine wakes it instead of opening a portal
    const body = hit ? null : this.farBody(eye, dir);
    const rule = hit ? g.testlab.gateRule?.(hit.x, hit.y, hit.z) ?? null : null;
    g.portals.accept = rule;
    const plan = hit ? g.portals.plan(hit, eye, dir, p.yaw, slot) : body ? {far: this.farLink(body, p.yaw)} : null;
    g.portals.accept = null;
    const reach = hit ? hit.t : body ? Math.min(body.distance, g.renderer.camera.far * FAR_DRAWN) : stepsReach(dir);
    const from = this.muzzle(), to = eye.map((v, i) => v + dir[i] * reach);
    const speed = body ? Math.hypot(...to.map((v, i) => v - from[i])) / FAR_FLIGHT_SECONDS : SHOT_SPEED;
    this.launch({slot, from, to, plan, speed, remote: false, refused: rule ? hit.id : null}); // refused: the block a facility shot met (SADOS may remark on it)
    this.color = PORTAL_COLORS[slot]; this.flare = FLARE_SECONDS;
    g.hand.swingNow();
    g.kick = {pitch: g.kick.pitch + FIRE_KICK, yaw: g.kick.yaw};
    g.sound(slot ? "pgun_fire_b" : "pgun_fire_a");
    this.share({k: "shot", s: slot, f: from.map(round2), t: to.map(round2), P: plan?.portal ?? null});
  }

  /**
   * Query. The far body a ray meets past the loaded world (space/index.js raycastBodies), or null. Not the body the player stands on: in
   * space that is the cube under the ship, whose ground is this world's own (a portal there is a block shot, not a far link).
   * @returns {{body: string, name: string, face: number, u: number, v: number, distance: number}|null}
   */
  farBody(eye, dir) {
    const space = this.g.space, hit = space.raycastBodies(eye, dir);
    return hit && hit.body !== space.body?.id ? hit : null;
  }

  /**
   * Query. The far link of a shot that met a far body: the portal stands on that body's nearest portal pedestal (space/pedestals.js,
   * space/index.js snapToSite), or on clear ground at the point met when it has none in reach (surfaceSpec), facing `yaw` (the way the shot
   * flew, so walking on through keeps your heading).
   * @param {{body: string, face: number, u: number, v: number, name: string}} hit
   * @param {number} yaw - the shooter's yaw
   * @returns {{world: string, P: object, hit: object}}
   */
  farLink(hit, yaw) {
    const at = this.g.space.snapToSite(hit), s = this.g.space.surfaceSpec(at), c = [snapCentre(s.x, 1), s.y + PORTAL_H / 2, snapCentre(s.z, 1)]; // over the middle of the cell
    return {world: s.id, P: makePortal(c, horizontalAxis(yaw), [0, 1, 0]), hit: {body: at.body, face: at.face, u: at.u, v: at.v, name: at.name, ...(at.site ? {site: true} : {})}};
  }

  /** Command. Starts a bolt's flight. */
  launch(shot) {
    const length = Math.hypot(...shot.to.map((v, i) => v - shot.from[i])), speed = shot.speed ?? SHOT_SPEED;
    this.shots.push({...shot, t: 0, length, speed});
    this.fx.spawn(shot.slot, shot.from, shot.to, speed);
  }

  /** Command. A bolt arrived: opens its portal (here, or on a far body) or fizzles. */
  land(shot) {
    const g = this.g, at = shot.to, rgb = PORTAL_COLORS[shot.slot];
    if (shot.plan?.far) {
      const link = shot.plan.far;
      g.portals.setFar(shot.slot, link);
      portalCue(g, "portal_open", null, {P: null, rgb});
      g.say(`${SLOT_NAMES[shot.slot]} portal opened on ${link.hit.name.replace(/^The /, "the ")}`); // "on the Moon"
      return;
    }
    if (shot.remote ? shot.P : shot.plan?.portal) {
      const P = shot.remote ? shot.P : shot.plan.portal;
      g.portals.commit(shot.slot, P);
      portalCue(g, "portal_open", P.c, {P, rgb});
      this.flares.push({at: P.c.map((v, i) => v + P.n[i] * 0.6), t: FLARE_LIGHT_SECONDS});
      return;
    }
    if (!shot.plan && !shot.remote) return; // flew off into the sky
    portalCue(g, "portal_fizzle", at, {rgb});
    if (shot.plan?.reason && !shot.remote) { g.say(shot.plan.reason); if (shot.refused !== null) { labCue(g, "refuse", null); g.testlab.refused(shot.refused); } }
  }

  /** Command. One frame: bolts fly and land, the core glows, open portals hum, the pair is re-shared online now and then. */
  update(dt) {
    const g = this.g;
    this.time += dt; this.cooldown = Math.max(0, this.cooldown - dt); this.flare = Math.max(0, this.flare - dt);
    for (const s of this.shots) s.t += dt;
    for (const f of this.flares) f.t -= dt;
    this.flares = this.flares.filter(f => f.t > 0);
    const done = this.shots.filter(s => s.t * s.speed >= s.length);
    this.shots = this.shots.filter(s => s.t * s.speed < s.length);
    for (const s of done) this.land(s);
    this.fx.update(dt);
    if (!g.loading) this.syncFar();
    for (const f of this.farSides) f?.update();
    const glow = g.hand.model?.gun?.glow;
    if (glow) setGunGlow(glow, this.color, 1 + BREATH * Math.sin(this.time * BREATH_RATE) + FLARE * this.flare / FLARE_SECONDS);
    this.hum(dt);
    this.shareIn -= dt;
    if (this.shareIn <= 0) { this.shareIn = SHARE_PERIOD; if (g.portals.list.some(Boolean)) this.share({k: "pair", L: g.portals.list}); }
  }

  /** Command. Plays the hum of the nearest open portal within HUM_RANGE every HUM_PERIOD seconds. */
  hum(dt) {
    this.humIn -= dt;
    if (this.humIn > 0) return;
    this.humIn = HUM_PERIOD;
    const eye = this.g.player.eye;
    let best = null, bestD = HUM_RANGE;
    for (const P of this.g.portals.list) if (P) { const d = Math.hypot(...P.c.map((v, i) => v - eye[i])); if (d < bestD) { bestD = d; best = P; } }
    if (best) this.g.sound(best.gate ? "gate_hum" : "pgun_hum", ...best.c, {volume: 1 - bestD / HUM_RANGE});
  }

  /** Query. Dynamic lights [x, y, z, radius]: bolts in flight and the flare of portals that just opened. */
  lights() {
    return [...this.fx.heads().map(h => [...h, BOLT_LIGHT]), ...this.flares.map(f => [...f.at, OPEN_LIGHT * f.t / FLARE_LIGHT_SECONDS])];
  }

  /** Command. Sends a portal message to the other players when online. */
  share(payload) {
    const net = this.g.net;
    if (net?.online && net.transport) net.online.broadcast("portal", payload);
  }

  /** Command. A portal message from another player: their shot flies here too and opens its portal; a pair or a clear replaces ours. */
  onRemote(payload) {
    const g = this.g;
    if (payload.k === "shot") { this.launch({slot: payload.s, from: payload.f, to: payload.t, P: payload.P, remote: true}); g.sound(payload.s ? "pgun_fire_b" : "pgun_fire_a", ...payload.f); }
    else if (payload.k === "clear") g.portals.clear();
    else if (payload.k === "pair") { for (let i = 0; i < 2; i++) if (payload.L[i] && JSON.stringify(payload.L[i]) !== JSON.stringify(g.portals.list[i]) && g.portals.wallIntact(payload.L[i])) g.portals.commit(i, payload.L[i]); } // not a portal whose wall broke here already
    else if (payload.k === "send") { // another player sends this player out of portal s
      if (!g.portals.list[payload.s] && payload.P && g.portals.wallIntact(payload.P)) g.portals.commit(payload.s, payload.P);
      g.portals.emerge(payload.s);
    }
  }

  /**
   * Command. Sends another player out of one of the open portals (portals are shared online, so they hold the same pair): they come out of it a step
   * from its opening, facing out. Throws when that portal is not open.
   * @param {string} id - transport id of the player (net.players())
   * @param {number} slot - 0 red, 1 blue
   */
  sendPlayer(id, slot) {
    const P = this.g.portals.list[slot];
    if (!P) throw new Error(`The ${SLOT_NAMES[slot]} portal is not open here`);
    this.g.net.send("portal", {k: "send", s: slot, P}, id);
  }

  /**
   * Command. Keeps the far sides (far.js) in step with the far links: a new link starts streaming its world, a gone one is freed. A link
   * to "home" streams the stashed home world; a link with a body point the land round that point; any other the world's stashed snapshot.
   */
  syncFar() {
    const g = this.g, views = g.renderer.portalViews;
    for (let i = 0; i < 2; i++) {
      const link = g.portals.far[i];
      if (this.farSides[i]?.link === link) continue;
      this.farSides[i]?.dispose();
      const spec = !link ? null : link.world === "home" ? g.ages.homeSpec ?? g.ages.freshHome() : link.hit ? g.space.surfaceSpec(link.hit) : g.ages.saved[link.world] ?? g.ages.unvisited(link.world); // a world never visited (the Tardis's inside, seen from its door) has no stash yet
      if (link && !spec) throw new Error(`portal far link to ${link.world}: no stashed world to show`);
      this.farSides[i] = link ? new FarSide(g, link, spec) : null;
      views.setFar(i, this.farSides[i]);
    }
  }

  /**
   * Command. The player went into portal A (slot `slot`) whose partner is a far link: takes them to that world (an Ages link), out of the
   * far portal as a walk through would (`passage`: place, speed and look turned through the pair). That world gets the pair the other way
   * round: the far portal open there, and in A's slot a far link back to A.
   */
  async travel(A, link, slot) {
    const g = this.g, p = g.player, b = p.body;
    if (this.travelling) return;
    this.travelling = true;
    const {feet, v, look} = passage(A, link.P, p.eye, p.eye[1] - b.y, [b.vx, b.vy, b.vz], p.dir);
    const pair = [null, null];
    pair[slot] = {far: {world: g.ages.id ?? "home", P: A, hit: null}}; pair[1 - slot] = link.P;
    const land = link.hit && link.world !== "home" ? g.space.surfaceSpec(link.hit) : null; // a cube world: the chart round the far portal
    g.sound("pgun_pass", ...p.eye, {occlude: false});
    await g.ages.link(link.world, {arrive: (spec, raw) => carryCrew({
      ...spec, ...(land ? {extras: land.extras, edits: land.edits} : {}), portals: pair,
      player: {...spec.player, x: feet[0], y: feet[1], z: feet[2], yaw: look.yaw, pitch: look.pitch, spawn: spec.player?.spawn ?? feet},
    }, raw)});
    Object.assign(g.player.body, {vx: v[0], vy: v[1], vz: v[2]}); g.player.flung = true; // g.start made a new player
    this.travelling = false;
  }

  /** Query. The pair for the save file: per slot a portal frame, {far: link} (far.js) or null. */
  toJSON() { const P = this.g.portals; return P.list.map((x, i) => x?.door ? null : x ?? (P.far[i] ? {far: P.far[i]} : null)); } // the door of a Tardis is the Tardis's own (tardis/manager.js opens it again)

  /** Command. Opens a saved pair (see toJSON; null or missing: none). */
  restore(list) {
    const g = this.g;
    g.portals.clear();
    if (Array.isArray(list)) for (let i = 0; i < 2; i++) if (list[i]?.far) g.portals.setFar(i, list[i].far); else if (list[i]) g.portals.commit(i, list[i]);
  }

  /** Command. The world ends: bolts vanish, the far sides are freed. */
  stop() {
    this.shots = []; this.flares = []; this.fx.clear(); this.color = IDLE_GLOW;
    for (let i = 0; i < 2; i++) { this.farSides[i]?.dispose(); this.farSides[i] = null; this.g.renderer.portalViews.setFar(i, null); }
  }
}

/** Pure function. A number rounded to 1/100 (network payloads). @example round2(1.23456) // 1.23 */
const round2 = v => Math.round(v * 100) / 100;
