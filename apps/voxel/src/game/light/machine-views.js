/**
 * Models of the steampunk parts (see machines.js): brass shafts and cogs that turn with their network, a gearbox, a clutch that
 * opens and closes, a belt with scrolling slats and the items it carries, a chute, a saw with a spinning blade, a millstone, a mixing
 * basin with a whisk and a steam oven that puffs. Pure functions of the part and a context; views.js draws the boxes.
 *
 * A piece is {c: [x, y, z], s: [sx, sy, sz], color, skin?, glow?, turn?, axisAligned?}: centre offset from the block centre, size, colour (or
 * `skin`: block tiles, see views.js skinLayers; the bodies wear their own part tiles so they match the icons), an
 * orientation quaternion [x, y, z, w] applied to both (unless `axisAligned`), `pivot` a point the centre turns about instead of the block
 * centre, `glow` for the unlit layer.
 * Models are made along the local z axis (a shaft's length, a belt's travel) and turned by the part's facing.
 */
import * as THREE from "three";
import {DIR_DX, DIR_DY, DIR_DZ, DOWN, POWER_MIN, UP} from "./constants.js";
import {SOURCE_SPEED, axisOf} from "./kinetics.js";
import {BELT_UNIT, recipeOf} from "./machines.js";

const BRASS = "#c9a24a", BRASS_DARK = "#8a6a2c", IRON = "#5c616e", IRON_LIGHT = "#8d93a2";
/** Tile of the saw table. */
const PLANKS = "oak_planks";
/** Largest items drawn on a belt or in a machine, in blocks. */
const ITEM_SIZE = 0.2;
/** Teeth on a small and on a great cog, and the tooth circle radius (blocks): a great cog has twice the teeth and the radii add up to one block, so they mesh. */
const TEETH_SMALL = 8, TEETH_GREAT = 16, RADIUS_SMALL = 0.34, RADIUS_GREAT = 0.62;
const SAW_TEETH = 12, SAW_RADIUS = 0.36;
/** Height of the saw blade's axle above the block centre. */
const SAW_HEIGHT = 0.2;
/** Press: height of the ram's head at the top of its stroke, how far it comes down (one stroke per turn), and the flywheel's size. */
const RAM_TOP = 0.36, RAM_STROKE = 0.2, FLYWHEEL_RADIUS = 0.3;
/** Steam puffs of an oven: how many, seconds one rises, and its height (blocks). */
const PUFFS = 3, PUFF_SECONDS = 1.6, PUFF_RISE = 1.1;

/**
 * Pure function. Quaternion [x, y, z, w] for a turn of `angle` radians about the local axis 0 x, 1 y or 2 z.
 *
 * @example axisQuat(2, 0) // [0, 0, 0, 1]
 * @example axisQuat(1, Math.PI).map(v => +v.toFixed(3)) // [0, 1, 0, 0]
 */
export function axisQuat(axis, angle) {
  const v = [0, 0, 0]; v[axis] = 1;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...v), angle);
  return [q.x, q.y, q.z, q.w].map(n => (Object.is(n, -0) ? 0 : n));
}

/** Pure function. Product of two quaternions: `b` applied first, then `a`. @example qmul([0, 0, 0, 1], axisQuat(2, 1)) // axisQuat(2, 1) */
export function qmul(a, b) {
  const q = new THREE.Quaternion(...a).multiply(new THREE.Quaternion(...b));
  return [q.x, q.y, q.z, q.w];
}

/**
 * Pure function. Quaternion that turns a model made along -z toward a direction index (0..7 compass, 8 up, 9 down). Same as views.js facingQuat.
 * @example faceQuat(0) // [0, 0, 0, 1]
 */
export function faceQuat(facing) {
  if (facing === UP) return axisQuat(0, Math.PI / 2);
  if (facing === DOWN) return axisQuat(0, -Math.PI / 2);
  return axisQuat(1, -facing * Math.PI / 4);
}

/** Pure function. Teeth of a cog as pieces on a circle (centres rotate with `turn`). @example cogTeeth(4, 0.3, "#fff", [0, 0, 0, 1]).length // 4 */
export function cogTeeth(count, radius, color, turn) {
  return Array.from({length: count}, (_, i) => {
    const a = i * Math.PI * 2 / count;
    return {c: [Math.cos(a) * radius, Math.sin(a) * radius, 0], s: [0.13, 0.13, 0.16], color, turn};
  });
}

/** Query. World direction a belt carries items (a unit vector) from its facing and the sign of its speed. */
function beltDir(part, speed) {
  const d = speed < 0 ? (part.facing + 4) & 7 : part.facing;
  return [DIR_DX[d], 0, DIR_DZ[d]];
}

/** Pure function. A small item box at an offset from the block centre. @example itemBox([0, 0.2, 0], "#fff").s[0] // 0.2 */
export const itemBox = (c, color, size = ITEM_SIZE) => ({c, s: [size, size, size], color, axisAligned: true});

/**
 * Pure function. Fraction (0..1) of the current item's work a station has done.
 *
 * @example workFraction({kind: "saw", work: 1280, inv: {in: [{key: "oak_log", n: 1}], out: []}}) // 0.5
 */
export function workFraction(part) {
  const first = part.inv?.in?.[0];
  if (!first) return 0;
  const r = recipeOf(part.kind, first.key);
  return r ? Math.min(1, (part.work ?? 0) / (r.work * SOURCE_SPEED)) : 0;
}

/** Pure function. The items a machine shows: its first input on the work surface (smaller as it is worked) and up to three outputs at the front. */
function machineItems(part, ctx, top, frontZ) {
  const out = [], inv = part.inv, frac = workFraction(part);
  if (inv?.in?.length) out.push(itemBox([0, top + 0.1, 0.28 - 0.56 * (part.kind === "saw" ? frac : 0)], ctx.colorOf(inv.in[0].key), ITEM_SIZE * (part.kind === "saw" ? 1.4 : 1 - 0.6 * frac)));
  (inv?.out ?? []).slice(0, 3).forEach((e, i) => out.push(itemBox([0, top + 0.1 + i * 0.12, frontZ], ctx.colorOf(e.key))));
  return out;
}

/**
 * Query. The pieces of a machine part, or null when `part.kind` is not one of them.
 *
 * @param {object} part
 * @param {{angle: number, belt: number, time: number, power: number, speed: number, colorOf: (key: string) => string}} ctx - angle: radians the part has turned; belt: blocks the belt surface has run
 * @returns {object[]|null}
 *
 * @example machinePieces({kind: "shaft", facing: 2}, {angle: 0, speed: 0, colorOf: () => "#fff"}).length > 1 // true
 * @example machinePieces({kind: "lantern", facing: 2}, {}) // null
 */
export function machinePieces(part, ctx) {
  const face = faceQuat(part.facing), spin = qmul(face, axisQuat(2, ctx.angle));
  switch (part.kind) {
    case "shaft":
      return [
        {c: [0, 0, 0], s: [0.16, 0.16, 1], color: IRON_LIGHT, turn: spin},
        {c: [0, 0, 0], s: [0.34, 0.06, 0.8], color: BRASS, turn: spin},
        {c: [0, 0, 0.44], s: [0.26, 0.26, 0.12], color: BRASS_DARK, turn: face},
        {c: [0, 0, -0.44], s: [0.26, 0.26, 0.12], color: BRASS_DARK, turn: face},
      ];
    case "cog": {
      const phase = ((part.x + part.y + part.z) & 1) * Math.PI / TEETH_SMALL, t = qmul(face, axisQuat(2, ctx.angle + phase));
      return [
        {c: [0, 0, 0], s: [0.6, 0.6, 0.12], skin: {side: "beam_cog_side"}, turn: t}, {c: [0, 0, 0], s: [0.2, 0.2, 0.32], color: IRON, turn: t},
        {c: [0, 0, 0], s: [0.1, 0.1, 1], color: IRON_LIGHT, turn: face},
        ...cogTeeth(TEETH_SMALL, RADIUS_SMALL, BRASS_DARK, t),
      ];
    }
    case "big_cog": {
      const phase = ((part.x + part.y + part.z) & 1) * Math.PI / TEETH_GREAT, t = qmul(face, axisQuat(2, ctx.angle + phase));
      return [
        {c: [0, 0, 0], s: [1.2, 1.2, 0.12], color: BRASS, turn: t}, {c: [0, 0, 0], s: [0.3, 0.3, 0.36], color: IRON, turn: t},
        {c: [0, 0, 0], s: [0.1, 0.1, 1], color: IRON_LIGHT, turn: face},
        ...cogTeeth(TEETH_GREAT, RADIUS_GREAT, BRASS_DARK, t),
      ];
    }
    case "gearbox": {
      const t = axisQuat(1, ctx.angle);
      return [
        {c: [0, 0, 0], s: [0.78, 0.78, 0.78], skin: true, axisAligned: true},
        ...[[0.45, 0, 0], [-0.45, 0, 0], [0, 0, 0.45], [0, 0, -0.45], [0, -0.45, 0]].map(c => ({c, s: [0.2, 0.2, 0.2], color: IRON, axisAligned: true})),
        {c: [0, 0.42, 0], s: [0.5, 0.06, 0.1], color: BRASS, turn: t}, {c: [0, 0.42, 0], s: [0.1, 0.06, 0.5], color: BRASS, turn: t},
      ];
    }
    case "drive": {
      const turning = axisQuat(2, ctx.angle);
      return [
        {c: [0, 0, 0], s: [0.9, 0.9, 0.9], skin: true, axisAligned: true},
        {c: [0, 0, 0], s: [0.3, 0.3, 1.0], color: BRASS, turn: turning},
        {c: [0, 0, 0.5], s: [0.6, 0.12, 0.12], color: IRON_LIGHT, turn: turning}, {c: [0, 0, 0.5], s: [0.12, 0.6, 0.12], color: IRON_LIGHT, turn: turning},
        {c: [0, -0.35, 0.46], s: [0.5, 0.1, 0.1], color: IRON, axisAligned: true},
      ];
    }
    case "clutch": {
      const gap = part.engaged ? 0 : 0.1, spinning = part.engaged ? spin : face;
      return [
        {c: [0, 0, 0], s: [0.12, 0.12, 1], color: IRON_LIGHT, turn: spinning},
        {c: [0, 0, 0.16 + gap], s: [0.34, 0.34, 0.26], skin: {side: "beam_clutch_side"}, turn: spinning}, {c: [0, 0, -0.16 - gap], s: [0.34, 0.34, 0.26], skin: {side: "beam_clutch_side"}, turn: spinning},
        {c: [0, 0.2, 0], s: [0.1, 0.1, 0.1], color: part.engaged ? "#ffd070" : "#5a3a20", glow: !!part.engaged, turn: face},
      ];
    }
    case "conveyor": {
      const dir = beltDir(part, ctx.speed), yaw = faceQuat(part.facing);
      const slats = Array.from({length: 6}, (_, i) => {
        const z = ((((i / 6 + ctx.belt * (ctx.speed < 0 ? -1 : 1)) % 1) + 1) % 1) - 0.5;
        return {c: [0, 0.145, z], s: [0.82, 0.03, 0.1], color: "#443928", turn: yaw};
      });
      const items = (part.belt ?? []).map(it => {
        const t = Math.min(BELT_UNIT, it.t + Math.abs(ctx.speed) * 50 / SOURCE_SPEED * ctx.alpha) / BELT_UNIT - 0.5;
        return itemBox([dir[0] * t, 0.27, dir[2] * t], ctx.colorOf(it.key));
      });
      return [
        {c: [0, 0.07, 0], s: [0.84, 0.14, 1], skin: {side: "beam_conveyor_side"}, turn: yaw},
        {c: [0.44, 0.15, 0], s: [0.08, 0.2, 1], color: BRASS_DARK, turn: yaw}, {c: [-0.44, 0.15, 0], s: [0.08, 0.2, 1], color: BRASS_DARK, turn: yaw},
        ...slats, ...items,
      ];
    }
    case "hopper": {
      const stacks = [];
      let i = 0;
      for (const e of part.inv?.in ?? []) for (let k = 0; k < Math.min(e.n, 4) && i < 6; k++, i++) stacks.push(itemBox([((i % 3) - 1) * 0.22, 0.15 + Math.floor(i / 3) * 0.2, 0], ctx.colorOf(e.key)));
      return [
        {c: [0, 0.38, 0.42], s: [0.9, 0.2, 0.08], skin: true, axisAligned: true}, {c: [0, 0.38, -0.42], s: [0.9, 0.2, 0.08], skin: true, axisAligned: true},
        {c: [0.42, 0.38, 0], s: [0.08, 0.2, 0.9], skin: true, axisAligned: true}, {c: [-0.42, 0.38, 0], s: [0.08, 0.2, 0.9], skin: true, axisAligned: true},
        {c: [0, 0.1, 0], s: [0.7, 0.3, 0.7], color: IRON, axisAligned: true}, {c: [0, -0.22, 0], s: [0.4, 0.3, 0.4], color: IRON, axisAligned: true},
        {c: [0, -0.43, 0], s: [0.18, 0.14, 0.18], color: IRON_LIGHT, axisAligned: true}, ...stacks,
      ];
    }
    case "saw": {
      const yaw = face, blade = qmul(face, axisQuat(0, ctx.angle));
      return [
        {c: [0, -0.22, 0], s: [0.9, 0.5, 0.9], skin: true, turn: yaw}, {c: [0, 0.07, 0], s: [0.9, 0.08, 0.9], skin: PLANKS, turn: yaw},
        {c: [0.35, 0.28, 0], s: [0.08, 0.5, 0.1], color: BRASS_DARK, turn: yaw}, {c: [-0.35, 0.28, 0], s: [0.08, 0.5, 0.1], color: BRASS_DARK, turn: yaw},
        {c: [0, SAW_HEIGHT, 0], s: [0.06, 0.62, 0.62], color: IRON_LIGHT, turn: blade, pivot: [0, SAW_HEIGHT, 0]}, {c: [0, SAW_HEIGHT, 0], s: [0.8, 0.1, 0.1], color: IRON, turn: yaw},
        ...Array.from({length: SAW_TEETH}, (_, i) => {
          const a = i * Math.PI * 2 / SAW_TEETH;
          return {c: [0, SAW_HEIGHT + Math.cos(a) * SAW_RADIUS, Math.sin(a) * SAW_RADIUS], s: [0.07, 0.1, 0.1], color: "#d8dce6", turn: blade, pivot: [0, SAW_HEIGHT, 0]};
        }),
        ...machineItems(part, ctx, 0.11, -0.3),
      ];
    }
    case "millstone": {
      const top = axisQuat(1, ctx.angle);
      return [
        {c: [0, -0.2, 0], s: [0.9, 0.5, 0.9], skin: true, axisAligned: true}, {c: [0, 0.07, 0], s: [0.86, 0.12, 0.86], skin: {side: "polished", top: "beam_millstone_side"}, turn: top},
        {c: [0, 0.16, 0], s: [0.12, 0.1, 0.8], color: "#8a857a", turn: top}, {c: [0, 0.16, 0], s: [0.8, 0.1, 0.12], color: "#8a857a", turn: top},
        {c: [0, 0.22, 0], s: [0.16, 0.2, 0.16], color: BRASS, turn: top},
        ...machineItems(part, ctx, 0.2, 0.36),
      ];
    }
    case "press": {
      const yaw = face, wheel = qmul(face, axisQuat(0, ctx.angle)), ram = RAM_TOP - RAM_STROKE * (1 - Math.cos(ctx.angle)) / 2;
      return [
        {c: [0, -0.22, 0], s: [0.9, 0.5, 0.9], skin: true, turn: yaw}, {c: [0, 0.07, 0], s: [0.6, 0.08, 0.6], color: IRON, turn: yaw},
        {c: [0.36, 0.28, 0], s: [0.1, 0.5, 0.16], color: IRON_LIGHT, turn: yaw}, {c: [-0.36, 0.28, 0], s: [0.1, 0.5, 0.16], color: IRON_LIGHT, turn: yaw},
        {c: [0, 0.5, 0], s: [0.86, 0.1, 0.2], color: BRASS_DARK, turn: yaw},
        {c: [0, ram + 0.08, 0], s: [0.08, 0.2, 0.08], color: IRON_LIGHT, turn: yaw}, {c: [0, ram, 0], s: [0.42, 0.08, 0.42], color: BRASS, turn: yaw},
        {c: [0.45, 0.28, 0], s: [0.04, FLYWHEEL_RADIUS * 2, FLYWHEEL_RADIUS * 2], color: IRON, turn: wheel, pivot: [0.45, 0.28, 0]},
        {c: [0.47, 0.28, 0], s: [0.04, FLYWHEEL_RADIUS * 1.8, 0.08], color: BRASS, turn: wheel, pivot: [0.47, 0.28, 0]},
        ...machineItems(part, ctx, 0.11, -0.3),
      ];
    }
    case "mixer": {
      const whisk = axisQuat(1, ctx.angle), filled = !!(part.inv && (part.inv.in.length || part.inv.out.length));
      return [
        {c: [0, -0.3, 0], s: [0.86, 0.3, 0.86], skin: true, axisAligned: true},
        {c: [0, 0.0, 0.4], s: [0.9, 0.5, 0.08], skin: true, axisAligned: true}, {c: [0, 0.0, -0.4], s: [0.9, 0.5, 0.08], skin: true, axisAligned: true},
        {c: [0.4, 0.0, 0], s: [0.08, 0.5, 0.9], skin: true, axisAligned: true}, {c: [-0.4, 0.0, 0], s: [0.08, 0.5, 0.9], skin: true, axisAligned: true},
        ...(filled ? [{c: [0, -0.1, 0], s: [0.7, 0.2, 0.7], color: "#e8d4a0", axisAligned: true}] : []),
        {c: [0, 0.1, 0], s: [0.06, 0.7, 0.06], color: IRON_LIGHT, turn: whisk}, {c: [0, -0.05, 0], s: [0.56, 0.05, 0.05], color: IRON_LIGHT, turn: whisk}, {c: [0, -0.05, 0], s: [0.05, 0.05, 0.56], color: IRON_LIGHT, turn: whisk},
        {c: [0, 0.42, 0], s: [0.2, 0.2, 0.2], color: BRASS, turn: whisk},
      ];
    }
    case "oven": {
      const lit = ctx.power >= POWER_MIN, working = !!part.working;
      const puffs = working ? Array.from({length: PUFFS}, (_, k) => {
        const u = (ctx.time / PUFF_SECONDS + k / PUFFS) % 1;
        return {c: [0.18, 0.62 + u * PUFF_RISE, 0], s: [0.26 - u * 0.2, 0.26 - u * 0.2, 0.26 - u * 0.2], color: "#f4f6fa", glow: true, axisAligned: true};
      }) : [];
      const front = faceQuat(part.facing);
      return [
        {c: [0, 0, 0], s: [0.92, 0.9, 0.92], skin: true, axisAligned: true}, {c: [0, 0.5, 0], s: [1, 0.1, 1], skin: true, axisAligned: true},
        {c: [0.18, 0.62, 0], s: [0.24, 0.3, 0.24], color: IRON, axisAligned: true},
        {c: [0, -0.05, -0.46], s: [0.56, 0.42, 0.04], color: lit ? "#ff9a3c" : "#3a2a24", glow: lit, turn: front},
        {c: [0, -0.05, -0.47], s: [0.3, 0.22, 0.04], color: lit ? "#ffe08a" : "#2a1c18", glow: lit, turn: front},
        ...puffs,
      ];
    }
    default:
      return null;
  }
}
