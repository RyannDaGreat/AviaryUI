/**
 * Fireflies: loose swarms of tiny square lights that drift near the ground at dusk and at night, in meadows, forests, bogs and over
 * water, and blink with slow fades. Each is one square core pixel with a faint square glow (5 x 5 cells, no round shapes), drawn additively
 * in one draw call (each fly a quad swept from where it was in the last drawn frame: motion blur, effects/blur.js). How many swarms a place gets follows the biome table (`BIOMES[id].night`, the "firefly" weight: 0 in deserts and snow,
 * 5 in a bog), the hour (dusk and night), calm weather (none in rain or storm) and warmth. They replace the old firefly creatures of animals.js.
 */
import * as THREE from "three";
import {blocks} from "../blocks.js";
import {BIOMES} from "../biomes.js";
import {skyState} from "../render.js";
import {STREAK_VERT_GLSL, STREAK_FRAME_GLSL, STREAK_FRAG_GLSL, particleQuads, cornerAttributes, uploadCorners} from "./blur.js";
import {FRAME_GLSL} from "../shaders/frame.js"; // the buffers hold positions relative to the renderer's origin (origin.js)

/** Swarms alive at once, and flies a swarm holds at most (the GPU buffer holds `SWARMS * FLIES_MAX` quads, and the CPU steps every fly each frame). */
const SWARMS = 14, FLIES_MIN = 5, FLIES_MAX = 14;
/** Seconds between tries to start a swarm; the ring around the player (blocks) a new swarm starts in; the distance at which a swarm is dropped. */
const TRY_EVERY = 0.6, SPAWN_NEAR = 4, SPAWN_FAR = 28, DROP_DISTANCE = 44;
/** Highest weight in the biome tables (a bog): a biome with this weight gets a swarm on every try. */
const MAX_WEIGHT = 6;
/** A water edge makes a swarm this much more likely. */
const WATER_BOOST = 1.5;
/** Swarm radius range (blocks), and height of the swarm's middle above the ground. */
const RADIUS = [2.2, 4.5], HOVER = [1.0, 2.2];
/** Fly motion: top speed (blocks/s), pull toward its wander target (1/s), seconds between new targets, the jitter pushed in every second. */
const SPEED = 0.55, PULL = 0.7, RETARGET = [2, 5], JITTER = 0.9;
/** Blink: seconds between flashes, the share of that time the light is on, and how far a fly's rhythm may drift from its swarm's (0..1 of a period). */
const PERIOD = [1.6, 4], DUTY = [0.28, 0.42], PHASE_SPREAD = 0.25;
/** Seconds a swarm takes to fade in or out. */
const SWARM_FADE = 2;
/** Palettes (screen colours, 0..1): warm yellow-green by default, greener in bogs. */
const PALETTES = [[1, 0.95, 0.35], [0.85, 1, 0.4], [1, 0.85, 0.3]], BOG_PALETTE = [0.6, 1, 0.5];
/** Glow lights (see `lights`): how many flies light the ground, the radius of one at full blink, and the distance within which they do. */
const LIGHTS = 2, LIGHT_RADIUS = 1.3, LIGHT_RANGE = 12;
/** Opacity of the glow cells around a core: the ring next to it, and the outer ring (corners stay dark). */
const GLOW_INNER = 0.45, GLOW_OUTER = 0.15;
/** Core of one cell is this many screen pixels at 360 lines of height; it scales with the screen height so the look stays the same at any resolution. */
const CELL_REFERENCE_HEIGHT = 360;
/** Distance (blocks) at which a cell is `uCell` pixels: farther a fly is smaller, nearer bigger, like any object of fixed size. Not approved by owner (chosen so a fly looks as before at about swarm distance). */
const REFERENCE_DISTANCE = 10;
/** Cells per pixel at which a fly is fully bright, and at which it is gone (the fade between them is the fade with range). Not approved by owner. */
const FADE_IN_CELLS = 1, FADE_OUT_CELLS = 0.4;
/** Nearest depth (blocks) the size divides by: a fly in the lens would be infinitely large. */
const MIN_DEPTH = 0.05;

const VERT = `
attribute vec3 ipos, iprev; attribute float glow; attribute vec3 tint;
varying vec3 vTint; varying float vGlow;
uniform float uCell, uUnder, uFogNear, uFogFar;
${FRAME_GLSL}
${STREAK_VERT_GLSL}
${STREAK_FRAME_GLSL}
void main() {
  vTint = tint;
  float d = max(-viewFromFrame(ipos).z, ${MIN_DEPTH.toFixed(2)});
  float cells = uCell * ${REFERENCE_DISTANCE.toFixed(1)} / d; // pixels one cell would be at this distance (a fly is a fixed size in the world)
  float fade = smoothstep(${FADE_OUT_CELLS.toFixed(2)}, ${FADE_IN_CELLS.toFixed(2)}, cells); // under a pixel per cell the fly fades out instead of popping
  vGlow = glow * fade * (uUnder > 0.5 ? 0.0 : 1.0 - smoothstep(uFogNear, uFogFar, d));
  gl_Position = streakCornerFrame(ipos, iprev, 5.0 * max(1.0, floor(cells + 0.5)), position.xy, 1.0); // whole pixels per cell: the 5 x 5 grid stays sharp
}`;

/** A 5 x 5 grid of cells: the middle cell is the core, the ring around it a faint glow, the outer ring fainter, corners dark. */
const FRAG = `
varying vec3 vTint; varying float vGlow;
${STREAK_FRAG_GLSL}
void main() {
  vec2 pc = streakCoord(); // the spot on the fly's 5 x 5 square, along its sweep
  if (pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  vec2 d = abs(min(floor(pc * 5.0), 4.0) - 2.0);
  float ring = max(d.x, d.y);
  float a = ring < 0.5 ? 1.0 : (ring < 1.5 ? ${GLOW_INNER.toFixed(2)} : (d.x + d.y < 3.5 ? ${GLOW_OUTER.toFixed(2)} : 0.0));
  a *= vGlow * vStreakShare;
  if (a <= 0.004) discard;
  gl_FragColor = vec4(pow(vTint, vec3(2.2)), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const rand = (a, b) => a + Math.random() * (b - a);
/** Pure function. Smooth 0..1..0 blink at a point of the cycle: on for `duty` of it, with a sine rise and fall. @example blink(0.2, 0.4) // 1 (the middle of the flash)
 * @example blink(0.6, 0.4) // 0 (dark between flashes) */
export const blink = (cycle, duty) => cycle < duty ? Math.pow(Math.sin(Math.PI * cycle / duty), 1.5) : 0;

export class Fireflies {
  /**
   * @param {import("../game.js").Game} game
   * @param {object} renderer - the Renderer
   */
  constructor(game, renderer) {
    this.g = game; this.renderer = renderer;
    this.swarms = []; this.tryTimer = 0; this.clock = 0; this.level = 0;
    const N = SWARMS * FLIES_MAX;
    this.pos = new Float32Array(N * 3); this.prev = new Float32Array(N * 3); this.glow = new Float32Array(N); this.tint = new Float32Array(N * 3);
    this.geo = particleQuads(N);
    this.attrs = cornerAttributes(this.geo, {ipos: [this.pos, 3], iprev: [this.prev, 3], glow: [this.glow, 1], tint: [this.tint, 3]});
    const u = renderer.uniforms;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {uCell: {value: 2}, uUnder: u.uUnder, uFogNear: u.uFogNear, uFogFar: u.uFogFar, uCamLocal: u.uCamLocal, uOrigin: u.uOrigin, ...renderer.motion.uniforms},
    });
    // each fly keeps where it was drawn last (`f.drawn`): the buffer order changes as swarms come and go, so the start of a streak lives on the fly
    renderer.motion.onEnd(() => { for (const s of this.swarms) for (const f of s.flies) { const d = f.drawn ??= [0, 0, 0]; d[0] = f.p[0]; d[1] = f.p[1]; d[2] = f.p[2]; } });
    this.points = new THREE.Mesh(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    renderer.scene.add(this.points);
    this.lit = [];
  }

  /** Command. The screen height in pixels changed: the pixel cell of a firefly scales with it. */
  setScale(pixelHeight) { this.material.uniforms.uCell.value = Math.max(1, Math.round(pixelHeight / CELL_REFERENCE_HEIGHT)); }

  /** Command. Forgets every swarm. */
  clear() { this.swarms.length = 0; this.geo.setDrawRange(0, 0); this.lit = []; }

  /** Query. The firefly weight of the biome at a world column (0 where there are none). */
  weightAt(x, z) {
    const biome = BIOMES[this.g.world.terrain.biomeAt(x, z)];
    return biome?.night.find(([kind]) => kind === "firefly")?.[1] ?? 0;
  }

  /**
   * Query. Where a swarm can hover over a column: the height of the ground (or the water surface) under a start height, and whether it is water. Plants
   * are passed through; leaves and unloaded columns refuse (null).
   */
  groundAt(x, z, top) {
    const w = this.g.world;
    for (let y = top; y > top - 30 && y > 0; y--) {
      const id = w.getBlock(x, y, z);
      if (id < 0) return null;
      if (id === 0) continue;
      const d = blocks[id];
      if (d.leaf) return null;
      if (d.liquid) return d.liquid === "water" ? {y: y + 0.9, water: true} : null;
      if (d.solid) return {y: y + 1, water: false};
    }
    return null;
  }

  /** Command. Tries to start one swarm at a random place around the player. */
  trySwarm(eye, level) {
    const a = Math.random() * Math.PI * 2, r = rand(SPAWN_NEAR, SPAWN_FAR);
    const x = Math.floor(eye[0] + Math.cos(a) * r), z = Math.floor(eye[2] + Math.sin(a) * r);
    const weight = this.weightAt(x, z);
    if (weight <= 0) return;
    const ground = this.groundAt(x, z, Math.floor(eye[1]) + 8);
    if (!ground) return;
    const near = [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dz]) => this.g.world.getBlock(x + dx, Math.floor(ground.y) - 1, z + dz) > 0 && blocks[this.g.world.getBlock(x + dx, Math.floor(ground.y) - 1, z + dz)].liquid === "water");
    if (Math.random() > weight / MAX_WEIGHT * (ground.water || near ? WATER_BOOST : 1) * level) return;
    const bog = weight >= MAX_WEIGHT - 1;
    const count = Math.round(FLIES_MIN + (FLIES_MAX - FLIES_MIN) * Math.min(1, weight / MAX_WEIGHT) * rand(0.6, 1));
    const swarm = {x: x + 0.5, y: ground.y + rand(...HOVER), z: z + 0.5, radius: rand(...RADIUS), fade: 0, leaving: false, phase: Math.random(), flies: [], tint: bog ? BOG_PALETTE : PALETTES[Math.floor(Math.random() * PALETTES.length)]};
    for (let k = 0; k < count; k++) {
      const p = [swarm.x + rand(-1, 1) * swarm.radius, swarm.y + rand(-0.5, 0.5), swarm.z + rand(-1, 1) * swarm.radius];
      swarm.flies.push({p, v: [0, 0, 0], t: p.slice(), retarget: rand(0, RETARGET[1]), phase: swarm.phase + rand(-PHASE_SPREAD, PHASE_SPREAD), period: rand(...PERIOD), duty: rand(...DUTY)});
    }
    this.swarms.push(swarm);
  }

  /**
   * Command. Advances the swarms and fills the draw buffers.
   * @param {number} dt - seconds
   * @param {number} level - 0..1: how many fireflies the hour, the weather and the warmth allow (0 hides them all)
   */
  update(dt, level) {
    const g = this.g, eye = g.player.eye;
    this.clock += dt;
    this.tryTimer -= dt;
    if (this.tryTimer <= 0) {
      this.tryTimer = TRY_EVERY;
      if (level > 0 && this.swarms.filter(s => !s.leaving).length < Math.ceil(SWARMS * level)) this.trySwarm(eye, level);
    }
    const w = g.world;
    let n = 0;
    const [ox, , oz] = this.renderer.origin; // the buffers hold frame positions: the world position minus the render origin
    this.points.position.set(...this.renderer.origin);
    this.lit = [];
    for (let i = this.swarms.length - 1; i >= 0; i--) {
      const s = this.swarms[i];
      if (level <= 0 || Math.hypot(s.x - eye[0], s.z - eye[2]) > DROP_DISTANCE || this.swarms.filter(o => !o.leaving).length > Math.ceil(SWARMS * level)) s.leaving = true;
      s.fade = Math.max(0, Math.min(1, s.fade + (s.leaving ? -dt : dt) / SWARM_FADE));
      if (s.leaving && s.fade <= 0) { this.swarms.splice(i, 1); continue; }
      for (const f of s.flies) {
        f.retarget -= dt;
        if (f.retarget <= 0) { f.retarget = rand(...RETARGET); f.t = [s.x + rand(-1, 1) * s.radius, s.y + rand(-0.8, 0.8), s.z + rand(-1, 1) * s.radius]; }
        for (let k = 0; k < 3; k++) f.v[k] = Math.max(-SPEED, Math.min(SPEED, f.v[k] + ((f.t[k] - f.p[k]) * PULL + rand(-JITTER, JITTER)) * dt));
        for (let k = 0; k < 3; k++) f.p[k] += f.v[k] * dt;
        if (w.getBlock(Math.floor(f.p[0]), Math.floor(f.p[1]), Math.floor(f.p[2])) > 0) { f.p[1] += 1; f.v[1] = Math.abs(f.v[1]); }
        const b = blink((this.clock / f.period + f.phase) % 1, f.duty) * s.fade;
        if (n >= SWARMS * FLIES_MAX) continue;
        this.pos[n * 3] = f.p[0] - ox; this.pos[n * 3 + 1] = f.p[1]; this.pos[n * 3 + 2] = f.p[2] - oz;
        const from = f.drawn ?? f.p;
        this.prev[n * 3] = from[0] - ox; this.prev[n * 3 + 1] = from[1]; this.prev[n * 3 + 2] = from[2] - oz;
        this.glow[n] = b;
        this.tint[n * 3] = s.tint[0]; this.tint[n * 3 + 1] = s.tint[1]; this.tint[n * 3 + 2] = s.tint[2];
        n++;
        if (b > 0.5 && Math.hypot(f.p[0] - eye[0], f.p[1] - eye[1], f.p[2] - eye[2]) < LIGHT_RANGE) this.lit.push([f.p[0], f.p[1], f.p[2], LIGHT_RADIUS * b]);
      }
    }
    uploadCorners(this.geo, this.attrs, n);
  }

  /** Query. Glow lights of the brightest nearby flies, for the chunk shader's dynamic lights ([x, y, z, radius]); at most LIGHTS. */
  lights() { return this.lit.slice(0, LIGHTS); }

  /** Command. Removes the points and frees the GPU buffers. */
  dispose() { this.points.removeFromParent(); this.geo.dispose(); this.material.dispose(); }
}

/**
 * Pure function. How many fireflies the moment allows, 0..1: the hour (dusk and night, a little at dawn), times calm weather, times warmth.
 *
 * @param {number} timeOfDay - 0..1
 * @param {number} storm - 0 calm .. 1 storm or rain
 * @param {number} cold - 0 warm .. 1 cold place
 * @example fireflyLevel(0.75, 0, 0) // 1 (a warm still midnight)
 * @example fireflyLevel(0.3, 0, 0) // 0 (morning)
 * @example fireflyLevel(0.75, 1, 0) // 0 (storm)
 */
export function fireflyLevel(timeOfDay, storm, cold) {
  const s = skyState(timeOfDay);
  const hour = Math.min(1, s.night + s.dusk * (s.dawn ? 0.3 : 1));
  return hour * (1 - storm) * (1 - 0.6 * cold);
}
