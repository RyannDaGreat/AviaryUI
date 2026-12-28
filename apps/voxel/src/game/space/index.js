/**
 * Space: the runtime of the belt (one per game, loaded on demand by game.js). It
 * - keeps a cube world's chart centred on the face the player is on (cube.js, charts.js), so walking over an edge is walking on flat ground;
 * - flies spaceships (ship.js): up through the air, out into space when they pass the top of the air, across the belt, and down onto any face of
 *   any world, the same world or another (Ages.link carries the ship and the riders);
 * - draws the belt in the sky and the sky fading to space with height (view.js, sky.js), and the ship's instruments (hud.js);
 * - keeps the home world's launch yard stocked with a ship (launch.js), docks ships at the orbital station.
 *
 * Game hooks (game.js): `start(spec)` after a world starts, `stop()` before it goes, `update(dt)` each step after the player moved, `draw(view)`
 * just before the renderer draws, `renderArgs(timeOfDay)` merged last into the renderer's frame arguments.
 *
 * A spectator flies through all of this as a ghost ship (ghost.js): the same crossing, the same belt, the same landing, with a craft that is nothing.
 *
 * Glossary: regime = air (in a world's air, the hull moves) or space (out in the belt, the belt moves round a still hull); entry height = how high
 * over a world's sea level a ship leaves for space, and how low over a world's face it comes down into it; anchor = where in the endless home
 * world the ship left from (the middle of the home cube's top face).
 */
import {SEA} from "../constants.js";
import {skyState} from "../render.js";
import {quatFromYaw} from "../assembly/math.js";
import {develop, makeChart, chartFromExtras, chartToExtra, recentre, cornerDistance, locate, canonFrame, centreFace} from "./cube.js";
import {BODIES, bodyById, bodyCentre, bodyQuat, overBody, worldToBelt, groundFrame, shipQuatAt, shipYawIn, nearestBody, arrivalChart, homeFaceOffset, rayBody, rayStation, HOME_FRAME,
  qrot, qconj, qmul, qaxis, qfromBasis, sub, add, len, scale, vdot, norm} from "./belt.js";
import {CUBE_WORLDS, HOME_BODY, STATION, SUN_DIR, cubeWorld} from "./worlds.js";
import {ChartChange, remapEdits} from "./charts.js";
import {smoothFrame} from "./rounded.js";
import {buildShip, shipType, shuttleBlocks} from "./ship.js";
import {blocks, ID} from "../blocks.js";
import {spaceStep, freeStep, angleDiff, pilotSteering, cruiseAim, enteredWorld, STEER} from "./flight.js";
import {spaceSky, airlessSky, dustSky, spaceShare, groundShare, cloudShare, dayFromSun, turnSkyToSun, ownBodyShare, landVanish, cubeFold, settleShare, wrapAngle, blendSun} from "./sky.js";
import {BeltView, streakShare, FACE_TEXELS} from "./view.js";
import {smoothstep} from "../noise.js";
import {SpaceHud, radarBlips, panelInfo, etaSeconds} from "./hud.js";
import {Hints, landingCard} from "./hints.js";
import {Radiation} from "./radiation.js";
import {Dust} from "./dust.js";
import {StaticFx} from "./staticfx.js";
import {fogLeft} from "./dustrules.js";
import {NavPanel, navEntries} from "./nav.js";
import {escapeLayer, CARD} from "../../aviary/javascript/escape.js";
import {EngineVoice, engineMix, remoteMix, panAt, OVERHEAD_REACH} from "./engine.js";
import {LaunchYard} from "./launch.js";
import {restingY} from "./yard.js";
import {poleShare, poleSun, heldSun, poleLight, shadowSky} from "./shackleton.js";
import {DECK_Y} from "./orbitalPlan.js";
import {Traffic} from "./traffic.js";
import {Combat} from "./combat.js";
import {CombatView} from "./combatview.js";
import {DEFENCE} from "./combatrules.js";
import {createTerrain} from "../terrain.js";
import {ERA_OLD, eraOf} from "../world/era.js";
import {GenWorld} from "../genworld.js";
import {clearGround} from "../portalgun/ground.js";
import {nearestSite, PEDESTAL_RISE} from "./pedestals.js";
import {arrivalGate} from "../gates/frame.js";
import {gateEdits} from "../gates/portal.js";
import {ageSeed, parseAgeSeed} from "../ages/catalog.js";
import {LOAD_RADIUS} from "../loadphases.js";
import {SPECTATOR, spectatorSpaceSpeed} from "../spectator.js";
import {buildGhost} from "./ghost.js";
import {nearestShip, cardOf as hailCard, tradeOffers, HAIL_RANGE} from "./hail.js";

/** A rider who strays this far (blocks) from the ship while it is in space is put back aboard (there is no ground under a ship in space). */
const STRAY_RANGE = 40;
/** Fade to black and back (seconds) at the moment a ship passes between air and space, which hides the swap of land for the drawn cube. */
const CROSS_FADE = 0.35;
/** Over a world's sea level a ship that comes down from space arrives this far below the entry height (blocks), so it does not go straight back up. */
const ENTRY_DROP = 40;
/** The far land and the loaded chunks of a climbing ship are switched off from this share of dithered-away far land (sky.js landVanish): what is left is a few dots. */
const LAND_OFF = 0.9;
/** A ship this high over the ground (blocks) is aloft: the land begins to give way to the cube of the world (isAloft). */
const ALOFT_MIN = 60;
/** A climbing ship over the home world has the home cube sampled round it from this height over the ground (blocks), so the cube under the land shows the land below, not the launch yard's. */
const HOME_SAMPLE_HEIGHT = 1500;
/**
 * Columns of land kept loaded round a ship in space (the world's view distance there). The land is hidden in space (hideChunks), so loading
 * more is memory, worker time and per-step scans for nothing: at the default view distance of 7 it was 323 columns and 566 MB of JS heap for a
 * demo that shows no land. The game counts a world as loaded from this radius (loadphases.js), so it cannot be smaller.
 */
const SPACE_LAND_VIEW = LOAD_RADIUS;
/** Fog reach grows by this factor at the top of the air (the air thins). */
const FOG_THIN = 4;
/** The highest the sky's sun goes (render.js: noon). A spinning world's true sun higher than this shows as noon. */
const SKY_TOP = skyState(0.25).sun.y;
/** Walk this close (blocks) to a ship you are not in, and the first time you are told how to get in. */
const BOARD_RANGE = 14;
/** Height over the ground (blocks) from which the steering, look-down and climbing hints come; seconds in space before the worlds hint. */
const HINT_AIR = {steer: 6, look: 30, climb: 1500}, WORLDS_AFTER = 12, GUNS_AFTER = 30;
/** A ship this near the ground (blocks) has touched down (the first landing on a world shows its title card). */
const TOUCHDOWN = 3;
/** View shake (game.js shakeView, 0..1) of a ship in thick air: at lift-off power, and in flight (the hull shudders in dense air and runs smooth as the air thins). */
const SHAKE_LIFTOFF = 0.3, SHAKE_FLIGHT = 0.05; // gentle: flight lasts minutes, so the shudder must not wear (the Screen shake setting turns it off)
/** Engine power (0..1) of a shuttle cruising overhead, for its sound. */
const OVERHEAD_THRUST = 0.6;
/** Seconds between redraws of the navigation card. */
const REFRESH_NAV = 0.2;
/** Seconds the engine sound takes to fade out after the pilot lets go, before the voice is taken down. */
const VOICE_TAIL = 1.5;
/** Seconds (time constant) the view takes to settle from where the pilot looked at the switch to space onto the nose. */
const NOSE_EASE = 1.2;
/** Seconds after a ship leaves the air that the other worlds take to grow from sky discs to what they are in space (view.js discScale). */
const GROW_SECONDS = 4;
/** Seconds ahead to tell a rising sun from a setting one (any short time works: the sun's height changes smoothly). */
const SUN_LOOKAHEAD = 1;
/** Seconds to measure a body's velocity over (orbits are smooth, so a short difference is its velocity). */
const VEL_STEP = 0.5;
/** A spectator's instrument panel comes up in the air from this share of the way to the entry height (the sky has gone thin: the altitude is worth showing). */
const GHOST_PANEL_FROM = 0.5;

/**
 * Pure function. The world place of a body's face point: on a cube world a chart centred on that face and the chart position; at home (endless,
 * drawn as a cube round the launch anchor) the position the home cube's face shows.
 *
 * @param {object} body - BODIES row
 * @param {number} face @param {number} u @param {number} v - face point (canonical, blocks)
 * @param {number[]} [anchor] - home only: the launch anchor [x, z]
 * @returns {{chart: object|null, x: number, z: number}}
 * @example surfacePlace(HOME_BODY, 2, HOME_BODY.N / 2 + 5, HOME_BODY.N / 2, [100, 0]) // {chart: null, x: 105, z: 0}
 */
export function surfacePlace(body, face, u, v, anchor = [0, 0]) {
  if (body !== HOME_BODY) return arrivalChart(body, face, u, v);
  const a = anchor ?? [0, 0], [ox, oz] = homeFaceOffset(face);
  return {chart: null, x: a[0] + ox + u - body.N / 2, z: a[1] + oz + v - body.N / 2};
}

export class Space {
  /** Belt helpers for tests and other systems that reach the runtime only (the page has no module imports): bodies by id, vector math, chart lookups. */
  static bodies = Object.fromEntries(BODIES.map(b => [b.id, b]));
  static sub = sub; static qrot = qrot; static locate = locate; static cornerDistance = cornerDistance;
  /**
   * Query. The belt position h blocks over a body's face point at a time (the ship start of tests, a marker for other systems).
   * @example // Space.overFace(Space.bodies.moon, 2, 1024, 1024, 100, t) is 1124 out from the Moon's centre along its turned +y
   */
  static overFace(body, face, u, v, h, t) {
    const {n, A, B} = canonFrame(face), c = body.N / 2, l = [0, 1, 2].map(i => n[i] * (c + h) + A[i] * (u - c) + B[i] * (v - c));
    return add(bodyCentre(body, t), qrot(bodyQuat(body, t), l));
  }

  /** @param {object} game */
  constructor(game) {
    this.g = game;
    this.view = new BeltView(game.renderer, game.farTerrain.palette);
    this.hud = new SpaceHud(game);
    this.hints = new Hints(game);
    /** The Moon's radiation: solar flares, the dose, the meter (radiation.js). */
    this.radiation = new Radiation(game);
    /** The Moon's dust: kick-ups, storms near dawn and dusk, the dirt on the visor (dust.js). */
    this.dust = new Dust(game);
    /** The Moon's static electricity: sparks on metal and the ship, a charged suit in storms (staticfx.js). */
    this.static = new StaticFx(game);
    /** The navigation computer (nav.js) and the order of its list while it is open (numbers keep their world while the ship moves). */
    this.nav = new NavPanel(game, close => escapeLayer(close, "navigation computer", CARD)); this.navOrder = []; this.navClock = 0;
    /** The engine's sound (engine.js), made once the audio is running; kept a moment after the pilot lets go so it fades out. */
    this.voice = null; this.voiceTail = 0;
    /** The sound of the nearest shuttle crossing the sky (traffic.js), made while one is in earshot. */
    this.passVoice = null;
    /** Mouse steering state: the smoothed turn rate of the belt (space), whether Alt look is on, and seconds spent in space. */
    this.turnRate = {yaw: 0, pitch: 0}; this.freeLook = false; this.nosePitch = 0; this.spaceTime = 0;
    /** 0 on the ground .. 1 some seconds into space: how far the other worlds have grown from sky discs (view.js discScale). */
    this.grow = 0;
    this.traffic = new Traffic(game.renderer);
    /** Fights in the belt: raiders, guns, shield and hull (combat.js) and how they look (combatview.js). */
    this.combat = new Combat(this); this.combatView = new CombatView(game.renderer);
    /** Belt time in seconds: orbits (the Moon, the station) follow the real clock, so they are where their orbit says whatever you did. */
    this.clockOffset = 0;
    /** Extra radar targets other systems push (traders, pirates later): {id, name, colour, pos}. */
    this.radarTargets = [];
    this.sampledSeed = null; this.homeSeed = null;
    this.change = null; this.chart = null; this.W = null; this.body = null; this.hidChunks = false;
    /** The spectator's ghost craft (ghost.js), or null while the player is not spectating (or this world has no place in the belt). */
    this.ghost = null;
  }

  /** Query. Belt time now (seconds). */
  get clock() { return Date.now() / 1000 + this.clockOffset; }

  /* ---------------- world lifecycle ---------------- */

  /** Command. A world has started: which body it is, its chart, a ship it brings (a demo, an arrival), the launch yard. */
  start(spec) {
    const g = this.g, w = g.world, t = w.terrain;
    this.ghost = null;
    this.W = t.cube ?? null;
    this.body = this.W ? bodyById(this.W.id) : t.age?.station ? STATION : g.ages.id ? null : HOME_BODY; // other Ages are pocket worlds with no place in the belt
    this.change = null;
    if (this.W) {
      this.chart = chartFromExtras(w.extras) ?? t.defaultChart;
      if (!chartFromExtras(w.extras)) this.setExtras([...(w.extras ?? []), chartToExtra(this.chart)]); // saved with the world from now on
      t.chart = this.chart;
    } else this.chart = null;
    if (spec.spaceship) this.addShip(spec.spaceship);
    if (spec.ghost && this.body) { const b = g.player.body; this.ghost = buildGhost({x: b.x, y: b.y, z: b.z, yaw: g.player.yaw, state: spec.ghost}); } // a spectator coming down from space
    /** A new world's player will look toward the yard (the first thing seen), so the world is not playable until the yard worker has found it (`yardPending`). */
    this.facesYard = !spec.player && !spec.spaceship;
    this.yard = this.body === HOME_BODY && !g.backdrop ? new LaunchYard(g, () => { if (this.facesYard) this.faceYard(); }) : null;
    this.hints.clear(); this.spaceTime = 0; this.freeLook = false;
    this.radiation.start(spec); this.dust.reset(); this.static.reset();
    this.ensureBodies();
    this.thinLand();
  }

  /** Query. Whether the world still waits for the yard to be found, because its player will face it (the loading bar and `Game.loadedEnough` wait for this). */
  get yardPending() { return this.facesYard && !!this.yard?.searching; }

  /** Command. A new world's player looks toward the launch yard (the first thing seen is the yard and its show ship). */
  faceYard() {
    const site = this.yard?.site, b = this.g.player.body;
    if (site) this.g.player.yaw = Math.atan2(-(site.x - b.x), -(site.z - b.z));
  }

  /** Command. The world goes away. */
  stop() {
    this.ghost = null; this.showChunks(); this.change = null; this.chart = null; this.W = null; this.body = null; this.view.hide(); this.hud.hide(); this.hints.clear(); this.nav.close();
    this.yard?.dispose(); this.yard = null;
    this.combat.reset(); this.combatView.hide();
    this.radiation.reset(); this.dust.reset(); this.static.reset();
    this.voice?.dispose(); this.voice = null; this.passVoice?.dispose(); this.passVoice = null;
  }

  /** Command. Sets the world's extras (the world's and the spec's, which the save reads). */
  setExtras(extras) { this.g.world.extras = extras; this.g.spec.extras = extras; }

  /**
   * Command. Builds a ship from a spec row {x, y, z, yaw, state, edits, pilot} and, with `pilot`, puts the player at its console holding the controls.
   * @returns {object} the assembly
   */
  addShip(s) {
    const g = this.g, asm = g.assemblies.add(buildShip({x: s.x, y: s.y, z: s.z, yaw: s.yaw ?? 0, state: s.state}));
    for (const [key, id] of s.edits ?? []) { const [lx, ly, lz] = key.split(",").map(Number); asm.setBlock(lx, ly, lz, id); }
    if (s.pilot) {
      const stand = asm.toWorld(shipType(asm.controller.type).stand);
      g.player.teleport(stand[0], stand[1] + 0.01, stand[2]); g.player.yaw = asm.yaw; g.needsGround = false;
      g.assemblies.takeHelm(asm);
    }
    return asm;
  }

  /** Query. The ship the player flies (holds the helm of), else the one the player stands on, else a spectator's ghost craft, else null. */
  get ship() {
    const g = this.g, h = g.assemblies?.helm;
    if (h?.kind === "spaceship") return h;
    const seated = g.player?.seat?.asm; // a passenger in the seat of a ship (furniture/sit.js sitInAssembly) is aboard it
    if (seated?.kind === "spaceship") return seated;
    const ride = g.player?.body.ride?.mover;
    return ride?.kind === "spaceship" ? ride : this.ghost;
  }

  /** Query. Where a save puts the player while a paid ride runs (the pad it left from: the visiting ship is not saved), else null. */
  saveBody() { return this.yard?.show?.ride?.groundPose() ?? null; }

  /** Query. Whether the player's ship (or a spectator's ghost craft) is out in space. */
  get inSpace() { return this.ship?.controller.mode === "space"; }

  /* ---------------- each step ---------------- */

  /** Command. One game step (after the player moved). */
  update(dt) {
    const g = this.g;
    if (!g.world || g.loading || g.backdrop) return;
    if (this.change?.settle()) this.change = null;
    this.syncGhost();
    if (this.W && !this.inSpace) { this.followPlayer(); this.trueDay(); }
    this.grow = this.inSpace ? Math.min(1, this.grow + dt / GROW_SECONDS) : 0;
    this.navStep(dt);
    this.steer(dt);
    for (const asm of g.assemblies.list) if (asm.kind === "spaceship") this.stepShip(asm, dt);
    if (this.ghost) this.stepShip(this.ghost, dt);
    this.combat.update(dt);
    this.yard?.update(dt);
    this.radiation.update(dt);
    this.dust.update(dt);
    this.static.update(dt);
    this.thinLand();
    this.cockpit(dt);
    this.passing(dt);
    this.hail();
    this.guide(dt);
    this.updateHud(dt);
  }

  /**
   * Command. The navigation computer: the nav key opens and closes the card out in space; a world's number sends the ship there by the cruise
   * drive (flight.js). The card closes by itself when the pilot lets go, the ship is not in space, or the pointer lock is lost (Escape).
   */
  navStep(dt) {
    const g = this.g, helm = this.piloted, nav = this.nav;
    if (!helm || helm.controller.mode !== "space" || (!g.input.locked && !g.input.scripted)) { nav.close(); this.hints.setHidden(false); return; }
    const c = helm.controller, t = this.clock;
    if (g.input.wasPressed("nav")) {
      if (nav.open) nav.close();
      else { nav.openCard(); this.navOrder = navEntries(BODIES.map(b => ({id: b.id, name: b.name, colour: b.colour, h: overBody(b, c.space.pos, t).h}))).map(e => e.id); this.navClock = REFRESH_NAV; }
    }
    this.hints.setHidden(nav.open);
    if (!nav.open) return;
    const worlds = this.navOrder.map((id, i) => { const b = bodyById(id); return {number: i + 1, id, name: b.name, colour: b.colour, h: overBody(b, c.space.pos, t).h}; });
    const picked = n => g.input.wasPressed(`slot${n}`) || (helm.ghost && g.input.pressed.has(g.input.bindings[`slot${n}`])); // a spectator's number keys are muted for the hotbar (spectator.js), not for this list
    for (const w of worlds) if (picked(w.number)) { this.cruiseTo(c, w.id); nav.close(); return; }
    this.navClock += dt;
    if (this.navClock < REFRESH_NAV) return;
    this.navClock = 0;
    const ids = new Set(this.navOrder);
    nav.show(worlds, radarBlips(this.targets(t).filter(tg => ids.has(tg.id)), c.space.pos, c.space.quat), c.cruise ? bodyById(c.cruise).name : "");
  }

  /** Command. Engages the cruise drive toward a world. */
  cruiseTo(c, id) { c.cruise = id; this.g.say(`Cruising to ${bodyById(id).name}. Move the mouse to stop`); }

  /** Query. The ship the player holds the helm of, or null. */
  get flown() { const h = this.g.assemblies?.helm; return h?.kind === "spaceship" ? h : null; }

  /** Query. The craft the player steers: the ship held at the helm, else a spectator's ghost craft (which has no helm to hold), else null. */
  get piloted() { return this.flown ?? this.ghost; }

  /**
   * Command. A spectator gets a ghost craft (ghost.js) and loses it when the mode ends. In the air the ghost follows the player's body (the spectator's
   * own free flight moves it, spectator.js); the player's height over the ground is given to the flight as the distance Sprint warps by (player.warpDistance).
   * A spectator who leaves the mode out in space is put down over the nearest world.
   */
  syncGhost() {
    const g = this.g, p = g.player, b = p.body, spectating = p.mode === SPECTATOR && !!this.body;
    if (spectating && !this.ghost) this.ghost = buildGhost({x: b.x, y: b.y, z: b.z, yaw: p.yaw});
    if (!spectating && this.ghost) {
      const asm = this.ghost, c = asm.controller;
      if (c.mode === "space" && !c.transit) { if (g.assemblies.helm === asm) g.assemblies.helm = null; this.land(asm, nearestBody(c.space.pos, this.clock)); }
      this.ghost = null; p.warpDistance = 0;
      return;
    }
    const asm = this.ghost;
    if (!asm || asm.controller.mode !== "air" || asm.controller.transit) return;
    asm.setPose([b.x, b.y, b.z], quatFromYaw(p.yaw));
    asm.controller.yaw = p.yaw; asm.vel = [b.vx, b.vy, b.vz]; asm.speed = [b.vx, b.vy, b.vz];
    p.warpDistance = asm.controller.groundY === null ? 0 : b.y - asm.controller.groundY;
  }

  /**
   * Command. The mouse steers the flown ship. The look is the player's yaw and pitch (game.js adds the mouse to them each step).
   * In the air the ship turns toward the look and thrust goes along it (`aim`, flight.js airStep), only while the ship is on the move: sitting on the
   * pad the player can look round the cabin. In space the mouse turns the belt about the still hull: this step's turn is taken from the look, smoothed
   * (STEER.smooth) and given to spaceStep (`look`), and the look goes back to the nose. Alt holds the ship where it is and lets the player look round.
   */
  steer(dt) {
    const g = this.g, p = g.player, helm = this.piloted;
    for (const asm of g.assemblies.list) if (asm.kind === "spaceship" && asm !== helm) { asm.controller.aim = null; asm.controller.look = null; }
    if (!helm) { this.freeLook = false; return; }
    const c = helm.controller, free = g.input.down.has("AltLeft") || g.input.down.has("AltRight");
    if (c.mode === "air" && helm.ghost) { c.aim = null; c.look = null; this.freeLook = false; return; } // a spectator looks where they like in the air
    if (c.mode === "air") {
      const k = c.keys, moving = !c.landed || k.fwd || k.turn || k.climb > 0;
      if (!free) c.aim = moving ? {yaw: p.yaw, pitch: p.pitch} : null; // Alt keeps the last aim: the ship holds its heading
      this.freeLook = free; c.look = null;
      return;
    }
    c.aim = null;
    if (free) { c.look = {yaw: 0, pitch: 0}; this.freeLook = true; return; }
    if (this.freeLook) { p.yaw = helm.yaw; p.pitch = 0; this.nosePitch = 0; this.freeLook = false; this.turnRate = {yaw: 0, pitch: 0}; } // Alt let go: the view comes back to the nose
    const raw = {yaw: angleDiff(p.yaw, helm.yaw), pitch: p.pitch - this.nosePitch}, ease = 1 - Math.exp(-dt / STEER.smooth);
    this.turnRate = {yaw: this.turnRate.yaw + (raw.yaw / dt - this.turnRate.yaw) * ease, pitch: this.turnRate.pitch + (raw.pitch / dt - this.turnRate.pitch) * ease};
    const before = this.nosePitch; this.nosePitch *= Math.exp(-dt / NOSE_EASE); // the view settles from where it looked at the switch to the nose
    c.look = {yaw: this.turnRate.yaw * dt, pitch: this.turnRate.pitch * dt + before - this.nosePitch}; c.rawLook = raw; // the belt turns with it: what is outside does not move
    p.yaw = helm.yaw; p.pitch = this.nosePitch;
  }

  /** Command. Keeps the world's view distance at SPACE_LAND_VIEW while the ship is in space and at the player's setting otherwise (no change when it already is). */
  thinLand() {
    const w = this.g.world, want = this.inSpace ? SPACE_LAND_VIEW : this.g.viewColumns();
    if (w.viewDistance !== want) w.viewDistance = want;
  }

  /** Command. Re-centres the chart when the player has walked onto another face (not inside a pillar's square: the corner itself has no one face). */
  followPlayer() {
    const b = this.g.player.body, s = develop(this.chart, b.x, b.z);
    if (s.ia === 0 && s.ib === 0) return;
    const c = locate(this.chart, b.x, b.z);
    if (cornerDistance(c.face, c.u, c.v, this.chart.N).r < this.W.pillar.half) return;
    this.applyChart(recentre(this.chart, b.x, b.z));
  }

  /**
   * Query. The frame of the ground at a chart place as the sky and the light see it: on a cube world the rounded cube's (rounded.js), which turns through a band at each
   * edge instead of by a quarter turn at the edge itself; elsewhere the plain frame.
   * @returns {{n: number[], A: number[], B: number[]}}
   */
  groundFrameAt(x, z, anchor = null) {
    const g = groundFrame(this.body, this.chart, x, z, anchor);
    return this.chart ? smoothFrame(g.frame, g.P, this.body.N) : g.frame;
  }

  /** Query. The up part of the true sun's direction at a place of a spinning world at a time (body frame: the sun turns, the ground stays). */
  sunHeight(n, t) { return vdot(qrot(qconj(bodyQuat(this.body, t)), SUN_DIR), n); }

  /** Command. Sets the game's time of day from where the sun really stands over the player (on a spinning cube world the day is its turn). */
  trueDay() {
    if (!this.body.spin) return;
    const b = this.g.player.body, n = this.groundFrameAt(b.x, b.z).n, t = this.clock;
    const e = this.sunHeight(n, t);
    this.g.timeOfDay = dayFromSun(poleSun(e, poleShare(this.W, this.chart, b.x, b.z), this.W.shackleton?.sun), this.sunHeight(n, t + SUN_LOOKAHEAD) > e, SKY_TOP); // at the Moon's south pole the sun hangs over the horizon (shackleton.js)
  }

  /** Command. Puts a new chart in force (see charts.js). */
  applyChart(next, opts) {
    this.change = new ChartChange(this.g, this.chart, next, opts);
    this.chart = next;
  }

  /** Query. Height of the ground under a world point (blocks), from the generator (the land, not trees or roofs). */
  groundAt(x, z) { return this.g.world.terrain.surfaceY(Math.floor(x), Math.floor(z)); }

  /** Command. One step of a ship: the ground under it, and the passage between air and space. */
  stepShip(asm, dt) {
    const c = asm.controller, g = this.g, flown = this.piloted === asm, ghost = !!asm.ghost;
    if (c.transit) return; // coming down into another world: it was told to land, the link is loading it (the old air must not send it back to space)
    if (c.mode === "air") {
      c.groundY = this.groundAt(asm.pos[0], asm.pos[2]);
      if (flown && this.body === HOME_BODY && asm.pos[1] - c.groundY > HOME_SAMPLE_HEIGHT) this.keepHomeSampled(asm.pos[0], asm.pos[2]);
      if (flown && this.body && asm.pos[1] - SEA > this.body.entry) this.toSpace(asm);
      return;
    }
    // in space: the belt moves round the ship
    const t = this.clock, near = nearestBody(c.space.pos, t);
    let keys = flown ? {...c.keys, look: c.look ?? undefined} : {fwd: 0, turn: 0, side: 0, climb: 0, boost: 0};
    if (flown && c.cruise) {
      if (pilotSteering(c.keys, c.rawLook)) { c.cruise = null; this.g.say("Cruise off"); }
      else { const dir = cruiseAim(c.space.pos, bodyCentre(bodyById(c.cruise), t), BODIES.filter(b => b.id !== c.cruise), t, qrot(c.space.quat, [1, 0, 0])); keys = {fwd: 1, turn: 0, climb: 0, boost: 0, cruise: {dir}}; }
    }
    if (flown && this.combat.disabled) keys = {...keys, fwd: keys.fwd * DEFENCE.limp.power, boost: 0, cruise: undefined}; // a disabled ship drifts on a trickle of power (combat.js)
    const free = ghost && !c.cruise; // a spectator flies with its own keys (freeStep); a cruise is the ship's cruise drive
    c.space = {...c.space, ...(free ? freeStep(c.space, keys, spectatorSpaceSpeed(g.player.spectatorSpeed, !!keys.boost, near.h), dt) : spaceStep(c.space, keys, Math.max(0, near.h), dt))};
    if (!ghost) this.keepAboard(asm);
    const enter = flown ? enteredWorld(c.cruise, c.space.pos, c.space.vel, t) : null; // a cruise enters its own target only; by hand, the course decides (flight.js)
    if (enter) this.land(asm, enter);
    else if (flown && !ghost && this.dockable(c)) this.dock(asm);
  }

  /**
   * Command. A Spaceship Keel was placed: a shuttle is built round it, facing the nearest quarter turn of the look, when its cells are clear.
   * @returns {boolean} whether the ship was built (else the keel stays and the player is told why)
   */
  placeKit(x, y, z, yaw) {
    const g = this.g, turn = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2), c = Math.round(Math.cos(turn)), s = Math.round(Math.sin(turn));
    const cells = shuttleBlocks().map(([lx, ly, lz]) => [x + Math.floor((lx + 0.5) * c + (lz + 0.5) * s), y + ly, z + Math.floor(-(lx + 0.5) * s + (lz + 0.5) * c)]);
    const blocked = cells.find(([wx, wy, wz]) => { const id = g.world.getBlock(wx, wy, wz); return !(wx === x && wy === y && wz === z) && id !== 0 && !blocks[id].replaceable; });
    if (blocked) { g.say(`No room for a spaceship here: something is in the way at ${blocked.join(" ")}`); return false; }
    g.sim.set(x, y, z, 0);
    for (const [wx, wy, wz] of cells) if (g.world.getBlock(wx, wy, wz) !== 0) g.sim.set(wx, wy, wz, 0); // grass and flowers under the hull
    g.assemblies.add(buildShip({x, y, z, yaw: turn}));
    g.say("A shuttle stands where the keel was. Right click its pilot console to fly");
    return true;
  }

  /** Command. A rider who left the ship in space is put back on its deck. */
  keepAboard(asm) {
    const g = this.g, b = g.player.body, l = asm.toLocal([b.x, b.y, b.z]);
    if (Math.hypot(l[0], l[1] - 2, l[2]) < STRAY_RANGE) return;
    const stand = asm.toWorld(shipType(asm.controller.type).stand);
    g.player.teleport(stand[0], stand[1] + 0.01, stand[2]);
    g.say("You drift back aboard");
  }

  /** Command. The ship passes the top of the air: it is out in the belt now. */
  toSpace(asm) {
    const c = asm.controller, p = asm.pos, home = this.body === HOME_BODY;
    if (home) { c.anchor = [Math.round(p[0]), Math.round(p[2])]; this.keepHomeSampled(...c.anchor); }
    c.undocked = this.body === STATION; // out of the bay beside the station: no docking again until the ship has been away
    const t = this.clock, frame = this.groundFrameAt(p[0], p[2], c.anchor), O = bodyQuat(this.body, t); // the frame the view had in the air: the switch to space turns nothing
    const carry = scale(sub(bodyCentre(this.body, t + VEL_STEP), bodyCentre(this.body, t)), 1 / VEL_STEP); // a ship leaving the Moon keeps the Moon's orbit speed
    this.nosePitch = asm.ghost ? this.g.player.pitch : c.aim?.pitch ?? 0; // the hull stays level: the player keeps looking where they looked, and the view settles to the nose over NOSE_EASE
    c.space = {pos: worldToBelt(this.body, this.chart, p[0], p[1], p[2], c.anchor, t), vel: add(carry, qrot(O, frameDir(frame, asm.vel))), quat: qmul(O, shipQuatAt(frame, c.yaw)), from: this.body.id};
    c.mode = "space"; c.aim = null; c.cruise = null; asm.vel = [0, 0, 0];
    this.turnRate = {yaw: 0, pitch: 0}; this.spaceTime = 0;
    if (asm.ghost) { const b = this.g.player.body; b.vx = b.vy = b.vz = 0; this.g.assemblies.helm = asm; this.g.player.warpDistance = 0; } // the spectator's body holds still; the belt moves (the helm gives it a neutral input)
    this.hints.once(asm.ghost ? "ghostspace" : "space");
  }

  /**
   * Command. The ship comes down over a world: into this world (a jump to another place of it) or into another (a link that carries the ship).
   * @param {object} asm
   * @param {{body: object, face: number, u: number, v: number, h: number}} near - from nearestBody
   */
  land(asm, near) {
    const body = near.body, c = asm.controller, y = SEA + body.entry - ENTRY_DROP;
    const frame = body === HOME_BODY ? HOME_FRAME : canonFrame(near.face), yaw = shipYawIn(frame, qmul(qconj(bodyQuat(body, this.clock)), c.space.quat));
    const {chart, x, z} = surfacePlace(body, near.face, near.u, near.v, c.anchor);
    this.combat.repair(); // a landing mends the ship
    c.mode = "air"; c.speed = 0; c.climb = 0; c.yaw = yaw; c.descending = !asm.ghost; c.landed = false; c.arrival = body.id; c.cruise = null; // the landing assist brings the ship down; a spectator flies on
    if (asm.ghost && this.g.assemblies.helm === asm) this.g.assemblies.helm = null; // the spectator's own flight moves the body again
    this.thinLand(); // the land round the new place loads at the player's view distance again
    if (this.piloted === asm) { this.g.player.yaw = yaw; this.g.player.pitch = 0; } this.nosePitch = 0;
    this.fade();
    if (body === this.body) { this.jumpHere(asm, chart, x, y, z, yaw); return; }
    this.travel(asm, body, chart, x, y, z, yaw, true);
  }

  /** Command. Moves the ship (and its riders) to another place of this world, with a new chart on a cube world. */
  jumpHere(asm, chart, x, y, z, yaw) {
    const g = this.g;
    if (chart) this.applyChart(chart, {all: true});
    asm.setPose([x, y, z], quatFromYaw(yaw));
    if (asm.ghost) g.player.teleport(x, y, z); // nothing carries a spectator with the craft
    g.needsGround = false; // the land under the new place streams in while the ship comes down (the landing assist waits for it, ship.js); no loading screen
    g.say(`Coming down over ${this.body.name}`);
  }

  /**
   * Command. Takes the ship and its riders to another world: Ages.link with an `arrive` that moves the ship out of the world left behind and into
   * the new one, at the arrival place, with a chart centred on the face below. `soft`: the ship comes down from far above (a landing from space), so the new world
   * is not waited for: its land streams in during the descent (spec.soft, game.js start).
   */
  travel(asm, body, chart, x, y, z, yaw, soft = false) {
    const g = this.g, b = g.player.body, local = asm.toLocal([b.x, b.y, b.z]), pilot = g.assemblies.helm === asm, lookYaw = g.player.yaw - asm.yaw, ghost = !!asm.ghost;
    asm.controller.transit = true;
    const ship = {x, y, z, yaw, state: asm.controller.toJSON(), edits: [...asm.edits], pilot};
    const arrive = (spec, raw) => {
      if (raw.assemblies) raw.assemblies = {...raw.assemblies, list: raw.assemblies.list.filter(a => a.id !== asm.id)}; // the ship leaves the world behind
      const out = {...spec, soft, ...(ghost ? (g.player.mode === SPECTATOR ? {ghost: ship.state} : {}) : {spaceship: ship})}; // a spectator who has left the mode on the way arrives without a craft
      if (chart) {
        const W = cubeWorld(body.id), old = chartFromExtras(spec.extras) ?? makeChart(W.N, W.arrival.face);
        out.extras = [...(spec.extras ?? []).filter(e => e.kind !== "cube_chart"), chartToExtra(chart)];
        out.edits = remapEdits(spec.edits ?? new Map(), old, chart); // a world visited before keeps its edits where they were on the cube
      }
      const s = Math.sin(yaw), co = Math.cos(yaw), wx = x + local[0] * co + local[2] * s, wz = z - local[0] * s + local[2] * co;
      out.player = {...spec.player, x: wx, y: y + local[1] + 0.01, z: wz, yaw: yaw + lookYaw, flying: ghost, ...(ghost ? {pitch: 0, spectatorSpeed: g.player.spectatorSpeed} : {})};
      return out;
    };
    g.ages.link(body === HOME_BODY ? "home" : body.id, {arrive});
  }

  /** Query. Whether a ship in space is close and slow enough to dock at the station (not straight after it left the bay). Clears `undocked` once away. */
  dockable(c) {
    const s = c.space, t = this.clock, at = bodyCentre(STATION, t), rel = sub(s.pos, at);
    if (len(rel) > STATION.dockRange) { c.undocked = false; return false; }
    if (c.undocked) return false;
    const dt = 0.5, ahead = bodyCentre(STATION, t + dt), stationVel = scale(sub(ahead, at), 1 / dt);
    return len(sub(s.vel, stationVel)) < STATION.dockSpeed;
  }

  /** Command. Docks at the station: the ship is taken into the docking bay of the station's own world (orbital.js), riders aboard. */
  dock(asm) {
    const c = asm.controller;
    this.combat.repair(); // the bay mends the ship
    c.mode = "air"; c.speed = 0; c.climb = 0; c.yaw = 0;
    this.fade();
    this.g.say(`Docked at the ${STATION.name}. Climb out of the bay to leave`);
    this.travel(asm, STATION, null, 0, restingY(DECK_Y), 0, 0);
  }


  /* ---------------- drawing ---------------- */

  /** Command. Makes the belt's cube meshes (once per home seed) and queues their textures. */
  ensureBodies() {
    const g = this.g, seed = g.ages.homeSeed ?? g.seed;
    if (this.sampledSeed === seed || typeof seed !== "string" && typeof seed !== "number") return;
    this.view.dispose(); this.view = new BeltView(g.renderer, g.farTerrain.palette);
    this.sampledSeed = seed;
    const order = [...CUBE_WORLDS].sort((a, b) => (a.id === this.W?.id ? -1 : 0) - (b.id === this.W?.id ? -1 : 0));
    for (const W of order) this.view.ensureBody(bodyById(W.id), W, {kind: "cube", seed: ageSeed(W.id, seed), world: W.id}); // sampled in a worker (sampler.worker.js)
    this.homeSeed = seed;
    this.view.ensureBody(HOME_BODY, null, null);
    this.resampleHome(this.ship?.controller.anchor ?? [0, 0]);
  }

  /** Command. The home cube's faces show the land round the launch anchor (re-sampled when the anchor moves). */
  resampleHome(anchor) {
    if (parseAgeSeed(this.homeSeed)) return; // an Age's generator has no far-land sample to colour the home cube from
    this.sampledAnchor = anchor;
    this.view.resample("home", {kind: "home", seed: this.homeSeed, anchor});
  }

  /**
   * Command. Samples the home cube round a place unless it already shows the land within one texel of it (the cube is drawn under the land of a climbing ship, and
   * its picture is the land round where the ship leaves from: taken early, it is done before it shows and nothing changes when the ship leaves the air).
   */
  keepHomeSampled(x, z) {
    const a = this.sampledAnchor;
    if (a && Math.hypot(a[0] - x, a[1] - z) < HOME_BODY.N / FACE_TEXELS) return;
    this.resampleHome([Math.round(x), Math.round(z)]);
  }

  /** Command. A short fade to black and back. */
  fade() { const g = this.g; g.emit("fade", {on: true, seconds: CROSS_FADE / 2}); setTimeout(() => g.emit("fade", {on: false, seconds: CROSS_FADE / 2}), CROSS_FADE * 500); }

  /** Query. Whether the eye rides a ship that is up in the air of a world with a cube (not standing on the ground, not in space, not in the station): the land gives way to the world's cube there. */
  isAloft(f) {
    const c = this.ship?.controller;
    return !f.space && !!this.body.N && c?.mode === "air" && c.groundY !== null && this.ship.pos[1] - c.groundY > ALOFT_MIN;
  }

  /** Command. Sets the share of the far land that is dithered away (lod/shader.js uVanish; the far land is the visible land from high up). */
  setVanish(v) { this.g.farTerrain.shared.uVanish.value = v; }

  /** Command. Hides the loaded land (in space the world under the ship is drawn as a cube). */
  hideChunks() { const r = this.g.renderer; r.chunkGroup.visible = false; if (this.g.farTerrain.group) this.g.farTerrain.group.visible = false; this.hidChunks = true; }

  /** Command. Shows the loaded land again. */
  showChunks() { if (!this.hidChunks) return; this.g.renderer.chunkGroup.visible = true; this.g.farTerrain.group.visible = this.g.farTerrain.shown; this.hidChunks = false; }

  /** Query. The camera's place in the belt and the turn from belt to view, or null when this world has no place in the belt. */
  frameOfView(eye) {
    const g = this.g, t = this.clock, ship = this.ship;
    if (ship?.controller.mode === "space") {
      const s = ship.controller.space, yawQ = quatFromYaw(ship.yaw), local = qrot(qconj(yawQ), sub(eye, ship.pos));
      return {eyeBelt: add(s.pos, qrot(s.quat, local)), toView: qmul(yawQ, qconj(s.quat)), space: true, sun: qrot(qmul(yawQ, qconj(s.quat)), SUN_DIR)};
    }
    if (!this.body) return null;
    if (this.body === STATION) { // the station world's axes are the belt's (the station does not turn); no air, the sun of space
      return {eyeBelt: add(bodyCentre(STATION, t), [eye[0], eye[1] - SEA, eye[2]]), toView: [0, 0, 0, 1], space: false, airless: true, sun: [...SUN_DIR]};
    }
    const anchor = [eye[0], eye[2]]; // at home the eye is always over the middle of the home cube's top face (a launch from here leaves from there)
    const frame = this.groundFrameAt(eye[0], eye[2], anchor), toWorld = qconj(qfromBasis(scale(frame.B, -1), frame.n));
    const eyeBelt = worldToBelt(this.body, this.chart, eye[0], eye[1], eye[2], anchor, t);
    if (this.body.spin) { // the world turns: belt to world is the world's turn undone, then the ground's own frame; the sun is the belt's sun
      const toView = qmul(toWorld, qconj(bodyQuat(this.body, t)));
      return {eyeBelt, toView, space: false, sun: qrot(toView, SUN_DIR)};
    }
    // the home world does not turn in the belt; its sky turns with its day instead. Climbing, the view settles into the belt's own frame and sun (sky.js settleShare), so the switch to space shows no jump
    const settle = settleShare(this.skyShare(eye[1], null)), day = qaxis([0, 0, 1], wrapAngle(g.timeOfDay * Math.PI * 2) * (1 - settle)), toView = qmul(day, toWorld);
    return {eyeBelt, toView, toGround: toWorld, space: false, sun: null, mixSun: settle > 0 ? {dir: qrot(toView, SUN_DIR), w: settle} : null};
  }

  /** Command. Places the belt for this frame (called just before the renderer draws). */
  draw(view) {
    const g = this.g;
    if (!g.world || g.backdrop) { this.view.hide(); this.traffic.hide(); this.showChunks(); this.setVanish(0); return; }
    const f = this.frameOfView(view.position);
    if (!f) { this.view.hide(); this.traffic.hide(); this.showChunks(); this.setVanish(0); return; }
    if (f.space || !this.body.atmosphere) this.traffic.hide(); else this.traffic.place(this.clock, view.position, g.renderer.camera.far, this.body.id, g.renderer.fogCut);
    const t = this.clock, height = view.position[1] - SEA, k = this.skyShare(view.position[1], f);
    const aloft = this.isAloft(f), vanish = landVanish(height, this.body.entry, aloft); // a ship climbing: the land gives way to the cube (sky.js)
    this.setVanish(vanish);
    if (f.space || vanish > LAND_OFF) this.hideChunks(); else this.showChunks();
    const skySun = skyState(g.timeOfDay).sun.toArray(), sun = f.sun ?? (f.mixSun ? norm(add(scale(skySun, 1 - f.mixSun.w), scale(f.mixSun.dir, f.mixSun.w))) : skySun);
    const from = f.space ? this.ship?.controller.space?.from : null;
    const bodies = BODIES.map(body => {
      const own = !f.space && body === this.body, opacity = own ? ownBodyShare(height, k, aloft, body === HOME_BODY) : 1;
      const grow = body.id === from || own ? 1 : smoothstep(0, 1, this.grow); // the world just left, and the one under a climbing ship, are at their true size; the others grow
      return {body, W: cubeWorld(body.id), centre: bodyCentre(body, t), quat: bodyQuat(body, t), grow, opacity, fold: own ? cubeFold(height, body.entry, aloft) : 1, top: own && this.chart ? centreFace(this.chart) : 2, toView: own ? f.toGround : undefined, hidden: own && opacity <= 0};
    });
    const vel = this.ship?.controller.space?.vel, speed = f.space && vel ? len(vel) : 0;
    if (f.space) this.combatView.place(this.combat, f, view.position, g.renderer.camera.far, t); else this.combatView.hide();
    this.view.place({streak: speed > 0 ? {forward: scale(vel, 1 / speed), share: streakShare(speed)} : null, eye: view.position, far: g.renderer.camera.far, eyeBelt: f.eyeBelt, toView: f.toView, bodies, station: this.body === STATION ? null : {centre: bodyCentre(STATION, t), size: STATION.size}, sun, starAlpha: k});
  }

  /**
   * Query. How far into space the sky is at an eye height (0 blue air, 1 black space): by the height over the sea, and for a ship in the air by the
   * height over the ground under it as well (sky.js groundShare), whichever is more.
   */
  skyShare(eyeY, f) {
    if (f?.space) return 1;
    const sea = spaceShare(this.body, eyeY - SEA), c = this.ship?.controller;
    return c?.mode === "air" && c.groundY !== null ? Math.max(sea, groundShare(this.body, eyeY - c.groundY)) : sea;
  }

  /** Query. Renderer arguments of the sky between air and space (merged last into the frame). */
  renderArgs(timeOfDay) {
    const g = this.g;
    if (!g.world || g.backdrop || !this.body) return {};
    const f = this.frameOfView(g.player.eye);
    const k = this.skyShare(g.player.eye[1], f), airless = !!f && !f.space && !!this.W && !this.body.atmosphere, black = f?.space || f?.airless, turned = !black && !airless && f?.sun;
    if (k <= 0 && !turned && !airless) return {};
    const age = g.ages.skyArgs(), base = age.sky ?? skyState(timeOfDay), pole = poleShare(this.W, this.chart, g.player.eye[0], g.player.eye[2]);
    const haze = airless ? this.dust.level : 0; // a dust storm lights the horizon and cuts the view (dust.js)
    const lit = airless ? dustSky(airlessSky(base, heldSun(f.sun, pole, this.W?.shackleton?.sun)), haze) : poleLight(spaceSky(base, k, black ? f.sun : null), pole); // no air: the sun's own white light and a black sky (the pole holds the sun at its grazing height)
    const sky = shadowSky(lit, g.world.terrain.shadowShare?.(g.player.eye[0], g.player.eye[2]) ?? 0); // in a crater the sun never reaches, the light is cut (shackleton.js)
    const clouds = {clouds: g.settings.clouds && age.clouds !== false ? cloudShare(k) : false}; // the cloud layer (clouds/layer.js) fades out over the climb
    return {sky: turned ? turnSkyToSun(sky, f.sun) : f?.mixSun ? blendSun(sky, f.mixSun.dir, f.mixSun.w) : sky, ...clouds, fogScale: (age.fogScale ?? 1) * (1 + (FOG_THIN - 1) * k) * fogLeft(haze), mist: (age.mist ?? 0) * (1 - k)};
  }

  /* ---------------- portal API (for a portal gun; see agents/reports/voxel24-space.md) ---------------- */

  /**
   * Query. The first belt body a ray from the camera meets: the Moon or any other cube in the sky (or under you in space). The bodies are drawn
   * shrunk toward the eye (view.js), which keeps every direction, so the ray meets the body exactly where it shows on screen.
   *
   * @param {number[]} origin - world position (the player's eye)
   * @param {number[]} dir - world direction (unit; the look direction)
   * @param {{bodies?: string[]}} [opts] - only these body ids (default all but the world you stand on; the orbital station is a body too, "station")
   * @returns {{body: string, name: string, face: number, u: number, v: number, distance: number}|null} - face and canonical face point (blocks)
   */
  raycastBodies(origin, dir, {bodies} = {}) {
    const f = this.frameOfView(origin);
    if (!f) return null;
    const d = qrot(qconj(f.toView), dir), t = this.clock;
    let best = null;
    for (const body of BODIES) {
      if (bodies ? !bodies.includes(body.id) : !f.space && body === this.body) continue;
      const hit = rayBody(body, f.eyeBelt, d, t);
      if (hit && (!best || hit.distance < best.distance)) best = {body: body.id, name: body.name, ...hit};
    }
    if (bodies ? bodies.includes(STATION.id) : this.body !== STATION) { // the station is a body of the belt too, a flat box, not a cube
      const hit = rayStation(f.eyeBelt, d, t);
      if (hit && (!best || hit.distance < best.distance)) best = {body: STATION.id, name: STATION.name, ...hit};
    }
    return best;
  }

  /** Query (cached per seed and era; creates a generator the first time). The terrain generator of a world seed in a world era (a saved home world's own era; age seeds ignore it), for far portals: shots look at the same few worlds again and again. */
  terrainOf(seed, era = ERA_OLD) {
    this.farTerrains ??= new Map();
    const key = seed + "@" + era;
    if (!this.farTerrains.has(key)) this.farTerrains.set(key, createTerrain(seed, era));
    return this.farTerrains.get(key);
  }

  /**
   * Query. Everything needed to stream the land round a body's face point before anyone goes there (a portal's far side): the world's seed, its
   * chart (centred on that face), its saved edits moved onto that chart, and the place (x, z) with the ground height there. Make a second world
   * with `new World({seed, extras, edits, workers: 1})` and `world.update(x, y, z)` it as ages/preview.js does.
   *
   * @param {{body: string, face: number, u: number, v: number}} hit - from raycastBodies (or any face point)
   * @returns {{id: string, seed: string, extras: object[], edits: Map, x: number, y: number, z: number}}
   */
  surfaceSpec(hit) {
    const g = this.g, body = bodyById(hit.body), home = body === HOME_BODY, id = home ? "home" : body.id;
    if (body === STATION) return {id, seed: ageSeed(id, g.ages.homeSeed ?? g.seed), extras: [], edits: g.ages.saved[id]?.edits ?? new Map(), x: 0, z: 0, y: DECK_Y + 1}; // the middle of the docking bay: its world is flat, with no cube
    const {chart, x, z} = surfacePlace(body, hit.face, hit.u, hit.v, this.ship?.controller.anchor);
    const saved = home ? g.ages.homeSpec ?? g.ages.freshHome() : g.ages.saved[id];
    const seed = home ? saved.seed : ageSeed(id, g.ages.homeSeed ?? g.seed);
    const era = home ? eraOf(saved) : ERA_OLD, terrain = this.W?.id === id ? g.world.terrain : this.terrainOf(seed, era);
    /** Query. Clear ground near the place (portalgun/ground.js); on open sea, with none within reach, the sea's surface: the portal stands in the water. */
    const spotIn = (extras, rawY) => clearGround(new GenWorld(terrain, extras), x, z) ?? {x: Math.floor(x), z: Math.floor(z), y: Math.max(SEA, rawY) + 1, afloat: true};
    if (home) { // what stands on the land (a farm's levelled field, a house) is read from the generated blocks, not the raw height
      const extras = saved.extras ?? [];
      return {id, seed, era, extras, edits: saved.edits ?? new Map(), ...spotIn(extras, terrain.surfaceY(Math.floor(x), Math.floor(z)))};
    }
    const old = chartFromExtras(saved?.extras ?? []) ?? terrain.defaultChart, edits = saved?.edits ? remapEdits(saved.edits, old, chart) : new Map();
    const extras = [...(saved?.extras ?? []).filter(e => e.kind !== "cube_chart"), chartToExtra(chart)];
    if (hit.site) { // a portal pedestal (pedestals.js): the portal stands on its dais
      const site = terrain.pedestalSites(hit.face).find(s => s.u === Math.floor(hit.u) && s.v === Math.floor(hit.v));
      if (!site) throw new Error(`space: no portal pedestal at ${id} face ${hit.face} (${hit.u}, ${hit.v})`);
      const cell = [Math.floor(x), Math.floor(z)], feetY = site.h + 1 + PEDESTAL_RISE;
      if (hit.gate) return {id, seed, extras, edits: gateEdits(edits, arrivalGate(...cell, feetY, hit.gate.yaw), {ring: ID.gate_ring, dialer: ID.gate_dialer}), x: cell[0], z: cell[1], y: feetY, site}; // a gate dialled to this pedestal (gates/runtime.js): its ring and dialer are stamped on the dais
      return {id, seed, extras, edits, x: cell[0], z: cell[1], y: feetY, site};
    }
    return {id, seed, extras, edits, ...spotIn(extras, terrain.heightAt(chart, x, z).h)}; // clear of trees too
  }

  /**
   * Query. A far shot's hit moved onto the portal pedestal nearest it on the face it hit (pedestals.js), when that body has one in reach; the hit itself when
   * it has none (the home world, the station, a face of open sea). A snapped hit says `site: true` and holds the pedestal's middle as (u, v).
   *
   * @param {{body: string, face: number, u: number, v: number}} hit - from raycastBodies
   * @returns {object}
   */
  snapToSite(hit) {
    const body = bodyById(hit.body);
    if (!body?.N || body === HOME_BODY) return hit;
    const g = this.g, sites = (this.W?.id === body.id ? g.world.terrain : this.terrainOf(ageSeed(body.id, g.ages.homeSeed ?? g.seed))).pedestalSites(hit.face);
    const site = nearestSite(sites, hit.u, hit.v, body.N);
    return site ? {...hit, u: site.u + 0.5, v: site.v + 0.5, site: true} : hit;
  }

  /**
   * Command. Takes the player to a body's face point: on this world a jump with a new chart, on another an Ages link. The land loads round the
   * place and the player is set on the ground (needsGround). On arrival that body's frame is the player's frame: its chart is the ground under
   * the feet and the body's turn shows only as its sky turning (see frameOfView and trueDay).
   *
   * @param {{body: string, face: number, u: number, v: number}} hit
   * @param {{yaw?: number}} [opts] - the look on arrival
   */
  async travelToSurface(hit, {yaw = this.g.player.yaw} = {}) {
    const g = this.g, body = bodyById(hit.body), s = this.surfaceSpec(hit);
    if (body === this.body) {
      if (body !== HOME_BODY) this.applyChart(chartFromExtras(s.extras), {all: true});
      g.player.teleport(s.x, s.y, s.z); g.player.yaw = yaw; g.needsGround = true; g.loading = true;
      return;
    }
    await g.ages.link(s.id, {arrive: spec => body === HOME_BODY
      ? {...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw}}
      : {...spec, extras: s.extras, edits: s.edits, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw, spawn: spec.player?.spawn ?? [s.x, s.y, s.z]}}});
  }

  /* ---------------- instruments ---------------- */

  /**
   * Command. The engine's sound, the view's shake and the end of the voice. The sound follows the flown ship's power, the thickness of the air
   * (engine.js engineMix); the shake is strongest at lift-off and eases off as the air thins, and there is none in space.
   */
  cockpit(dt) {
    const g = this.g, helm = this.flown, I = g.audio.internals;
    if (helm && I && g.audio.running) {
      if (!this.voice) this.voice = new EngineVoice(I, I.bus.sfx);
      const c = helm.controller, space = c.mode === "space", air = space ? 0 : 1 - this.skyShare(helm.pos[1], null);
      const speed = space ? len(c.space.vel) : Math.hypot(...helm.speed);
      this.voice.set(engineMix({thrust: c.thrust, air, speed, boost: !!c.keys.boost, cruise: space ? streakShare(speed) : 0}), 0, I.now());
      this.voiceTail = VOICE_TAIL;
    } else if (this.voice) {
      this.voiceTail -= dt;
      if (this.voiceTail <= 0) { this.voice.dispose(); this.voice = null; }
      else this.voice.set(engineMix({thrust: 0, air: 1, speed: 0, boost: false}), 0, I.now());
    }
    const c = helm?.controller;
    if (c?.mode === "air") {
      const air = 1 - this.skyShare(helm.pos[1], null);
      g.shakeView(c.thrust * air * (c.landed ? SHAKE_LIFTOFF : SHAKE_FLIGHT));
    }
  }

  /**
   * Command. The faint rumble of the nearest shuttle crossing the sky: heard when one is in earshot (OVERHEAD_REACH), from the side it flies on,
   * gone when none is (the voice is taken down then).
   */
  passing(dt) {
    const g = this.g, I = g.audio.internals, b = g.player.body, eye = g.player.eye;
    if (!I || !g.audio.running) return;
    let best = null, bestD = Infinity;
    for (const s of this.traffic.ships) { const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]); if (d < bestD) { best = s; bestD = d; } }
    const mix = best ? remoteMix(OVERHEAD_THRUST, bestD, OVERHEAD_REACH) : null;
    const heard = !!mix && mix.level > 0;
    if (!this.passVoice) { if (!heard) return; this.passVoice = new EngineVoice(I, I.bus.sfx); }
    this.passQuiet = heard ? 0 : (this.passQuiet ?? 0) + dt;
    if (this.passQuiet > VOICE_TAIL) { this.passVoice.dispose(); this.passVoice = null; return; } // nothing in earshot for a while: the voice is taken down
    this.passVoice.set(mix ?? remoteMix(0, Infinity, OVERHEAD_REACH), best ? panAt({x: b.x, z: b.z, yaw: g.player.yaw}, best.x, best.z) : 0, I.now());
  }

  /**
   * Command. The hail key at the helm of a ship in the air (hail.js): the nearest shuttle crossing the sky within HAIL_RANGE answers and opens its
   * trade window; with none in range the pilot is told so. The hint shows the first time one is in range.
   */
  hail() {
    const g = this.g, helm = this.flown, c = helm?.controller;
    if (!c || c.mode !== "air" || c.transit || this.ghost) return;
    const near = nearestShip(this.traffic.ships, helm.pos);
    if (near) this.hints.once("hail");
    if (!g.input.wasPressed("look")) return;
    if (!near) { g.say(`No shuttle within ${HAIL_RANGE} blocks to hail`); return; }
    const card = hailCard(near.ship);
    g.sound("coin_clink");
    g.say(card.lines.join(" ")); // the trade window shows a card's lines only when it has no offers, so the hauler says them over the radio
    g.emit("trade", {offers: tradeOffers(), shop: "Shuttle hauler", card, readables: []});
  }

  /** Query. Whether a ship the player is not in stands within BOARD_RANGE of the player. */
  nearShip() {
    const b = this.g.player.body;
    return this.g.assemblies.list.some(a => a.kind === "spaceship" && Math.hypot(a.pos[0] - b.x, a.pos[2] - b.z) < BOARD_RANGE && Math.abs(a.pos[1] - b.y) < BOARD_RANGE);
  }

  /**
   * Command. The hints of the flight, each shown the first time only (hints.js), one line at a time: how to get in, how to lift off, how to steer,
   * how to climb, what space is, how to land, how to get home; and the title card of the first landing on a world.
   */
  guide(dt) {
    const g = this.g, h = this.hints, helm = this.flown;
    h.update(dt);
    if (this.ghost) { this.guideGhost(dt); return; }
    if (!helm) { if (this.body === HOME_BODY && !this.ship && this.nearShip()) h.once("board"); return; }
    const c = helm.controller;
    if (c.mode === "space") {
      this.spaceTime += dt;
      if (this.spaceTime > WORLDS_AFTER) h.once("worlds");
      if (this.spaceTime > GUNS_AFTER) h.once("guns");
      if (this.combat.status().hunting > 0) h.once("raiders");
      return;
    }
    if (c.landed && !c.descending) h.once("lift");
    if (c.height > HINT_AIR.steer) h.once("steer");
    if (c.height > HINT_AIR.look) h.once("look");
    if (c.height > HINT_AIR.climb) h.once("climb");
    if (c.descending && !c.landed) h.once("landing");
    if (c.arrival && c.landed && c.height < TOUCHDOWN) {
      const body = bodyById(c.arrival) ?? this.body;
      if (h.card(c.arrival, landingCard(c.arrival, body.name))) g.sound("achievement", undefined, undefined, undefined, {volume: 0.8});
      if (c.arrival !== "home") h.once("home");
      c.arrival = null;
    }
  }

  /** Command. The hints of a spectator's flight: how to warp and pick a world once out of the air, and the title card of a world it comes down over. */
  guideGhost(dt) {
    const h = this.hints, c = this.ghost.controller;
    if (c.mode === "space") { this.spaceTime += dt; if (this.spaceTime > WORLDS_AFTER) h.once("worlds"); return; }
    if (!c.arrival) return;
    const body = bodyById(c.arrival) ?? this.body;
    if (h.card(c.arrival, landingCard(c.arrival, body.name))) this.g.sound("achievement", undefined, undefined, undefined, {volume: 0.8});
    c.arrival = null;
  }

  /** Command. The ship's panel and radar while the player flies or rides a ship. */
  updateHud(dt) {
    const ship = this.ship, ghost = !!ship?.ghost;
    if (!ship || this.nav.open || (ghost && ship.controller.mode === "air" && ship.pos[1] - SEA < GHOST_PANEL_FROM * this.body.entry)) { this.hud.hide(); this.hints.avoidColumn(false); return; } // the navigation card has its own map, and it would overlap the column
    const c = ship.controller, t = this.clock, f = this.frameOfView(this.g.player.eye), key = this.hints.key;
    let blips = [], info;
    if (c.mode === "space") {
      const near = nearestBody(c.space.pos, t), aim = c.cruise ? bodyById(c.cruise) : near.body, there = overBody(aim, c.space.pos, t).h;
      const closing = vdot(c.space.vel, norm(sub(bodyCentre(aim, t), c.space.pos))), seconds = etaSeconds(there, aim.entry, closing); // blocks per second toward the aimed or nearest world
      info = panelInfo({mode: "space", speed: len(c.space.vel), near: {name: near.body.name, h: near.h, entry: near.body.entry}, key, cruise: c.cruise ? bodyById(c.cruise).name : undefined, ghost, eta: ghost && seconds !== null ? {name: aim.name, seconds} : null, combat: ghost ? undefined : this.combat.status()});
      blips = radarBlips(this.targets(t), c.space.pos, c.space.quat);
    } else {
      info = panelInfo({mode: "air", landed: c.landed, descending: c.descending, sea: ship.pos[1] - SEA, entry: this.body?.entry ?? null, speed: Math.hypot(...ship.speed), near: null, key, ghost, passenger: ship === this.g.player.seat?.asm && !this.g.player.seat.helm});
      if (f) blips = radarBlips(this.targets(t), f.eyeBelt, shipQuatAt(this.groundFrameAt(ship.pos[0], ship.pos[2], c.anchor), ship.yaw));
    }
    this.hud.show(dt, info, blips); this.hints.avoidColumn(true);
  }

  /** Query. Everything on the radar: the worlds, the station and targets other systems added. */
  targets(t) {
    return [...BODIES.map(b => ({id: b.id, name: b.name, colour: b.colour, pos: bodyCentre(b, t)})), {id: STATION.id, name: STATION.name, colour: "#ffe08a", pos: bodyCentre(STATION, t)}, ...this.combat.radar(), ...this.radarTargets];
  }

  /** Command. Frees the drawing and the panel (the game is going away). */
  dispose() { this.view.dispose(); this.traffic.dispose(); this.combatView.dispose(); this.hud.dispose(); this.hints.dispose(); this.nav.dispose(); this.yard?.dispose(); this.voice?.dispose(); }
}

/** Pure function. A chart direction turned into belt space in a frame. @example frameDir({n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1]}, [1, 2, 3]) // [1, 2, 3] */
function frameDir(f, c) { return [0, 1, 2].map(i => f.A[i] * c[0] + f.n[i] * c[1] + f.B[i] * c[2]); }
