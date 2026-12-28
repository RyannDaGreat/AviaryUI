/**
 * The sky between air and space: a sky state of render.js (or an Age's, ages/sky.js) pulled toward black space by a share k (0 air, 1 space).
 * In space the sun comes from the belt and its light is white (no air to warm it); the shader's own stars and moon fade out (space/view.js
 * draws stars that turn with the ship). Main thread only (three.js vectors).
 */
import * as THREE from "three";
import {smoothstep} from "../noise.js";

/** Colours of space (linear light): the sky, the ambient light from it and from below. Not quite black, so unlit hull faces still read. */
const SPACE_SKY = new THREE.Vector3(0.0, 0.0, 0.004), SPACE_SKY_AMB = new THREE.Vector3(0.1, 0.1, 0.13), SPACE_GROUND_AMB = new THREE.Vector3(0.05, 0.05, 0.06);
/** Sunlight in space: white and a little stronger than at the ground. */
const SPACE_LIGHT = new THREE.Vector3(1.25, 1.22, 1.18), SPACE_SUN = new THREE.Vector3(1, 0.97, 0.9);

/**
 * Pure function (allocates vectors). A sky state blended toward space.
 *
 * @param {object} base - a sky state (render.js skyState or ages/sky.js ageSky)
 * @param {number} k - 0 air .. 1 space
 * @param {number[]|null} sun - world direction of the sun in space, or null to keep the base sun (on an airless world the day still turns)
 * @returns {object} a sky state
 * @example // spaceSky(skyState(0.25), 0, null).zenith equals skyState(0.25).zenith
 */
export function spaceSky(base, k, sun) {
  if (k <= 0 && !sun) return base;
  const s = {...base};
  s.zenith = base.zenith.clone().lerp(SPACE_SKY, k);
  s.horizon = base.horizon.clone().lerp(SPACE_SKY, k);
  s.skyAmb = base.skyAmb.clone().lerp(SPACE_SKY_AMB, k);
  s.groundAmb = base.groundAmb.clone().lerp(SPACE_GROUND_AMB, k);
  s.night = base.night * (1 - k); // the dome's stars and moon give way to the belt's stars
  s.dusk = base.dusk * (1 - k);
  if (sun) {
    const d = new THREE.Vector3(...sun).normalize();
    s.sun = d; s.lightDir = d.clone(); s.day = 1; s.dusk = 0; s.night = 0;
    s.lightColor = base.lightColor.clone().lerp(SPACE_LIGHT, k); s.sunColor = base.sunColor.clone().lerp(SPACE_SUN, k); s.lightStrength = 1;
  }
  s.grade = base.grade.clone().lerp(new THREE.Vector3(1, 1, 1), k);
  s.glow = 1 - k; // the sun's halo is air scattering: it fades with the air
  return s;
}

/** (airlessSky's `sunColor` is black: it is only the air's scattering, the lobe of the sky gradient, the halo and the rays; the disc itself is drawn white by the sky shader.) */
/** The sun's height (its sine) over which the light is full and under which it is gone: a few degrees, because with no air the sun is cut off by the horizon (a sharp terminator). */
const TERMINATOR = [-0.01, 0.04];
/** Ambient light of an airless world (linear): by day only what the ground bounces (shadows are almost black), by night earthshine (the home world's light, a little blue). */
const BOUNCE_SKY = new THREE.Vector3(0.05, 0.05, 0.055), BOUNCE_GROUND = new THREE.Vector3(0.04, 0.04, 0.04), EARTHSHINE_SKY = new THREE.Vector3(0.025, 0.032, 0.055), EARTHSHINE_GROUND = new THREE.Vector3(0.012, 0.015, 0.024);
/** The light never leans lower than this (sine, about 9 degrees: render.js MIN_LIGHT_ELEVATION): the shadow maps need a light above the ground. */
const MIN_LIGHT_SINE = 0.15;

/**
 * Pure function (allocates vectors). The sky state of a world with no air (the Moon, the station): a black sky, no halo round the sun, the sun's white light cut off sharply at the horizon,
 * almost black shadows by day and a faint blue earthshine by night. Nothing of the sky state's own hour is kept: the sun is where the belt's sun is.
 *
 * @param {object} base - a sky state (render.js skyState), only its fields that stay (day, night, dusk are overwritten)
 * @param {number[]} sun - world direction of the sun (unit; its height may be below the horizon)
 * @returns {object} a sky state
 * @example // airlessSky(skyState(0.25), [0, 0.5, 0.87]).lightStrength is 1 (the sun is up)
 * @example // airlessSky(skyState(0.25), [0, -0.5, 0.87]).lightStrength is 0 (the sun is down: only earthshine)
 */
export function airlessSky(base, sun) {
  const d = new THREE.Vector3(...sun).normalize(), lit = smoothstep(TERMINATOR[0], TERMINATOR[1], d.y);
  const lift = d.clone();
  if (lift.y < MIN_LIGHT_SINE) { const flat = Math.hypot(lift.x, lift.z) || 1, k = Math.sqrt(1 - MIN_LIGHT_SINE ** 2) / flat; lift.set(lift.x * k, MIN_LIGHT_SINE, lift.z * k); }
  return {...base, sun: d, lightDir: lift, day: 1, dusk: 0, night: 0, dawn: false, glow: 0, sat: 1,
    zenith: SPACE_SKY.clone(), horizon: SPACE_SKY.clone(),
    skyAmb: EARTHSHINE_SKY.clone().lerp(BOUNCE_SKY, lit), groundAmb: EARTHSHINE_GROUND.clone().lerp(BOUNCE_GROUND, lit),
    lightColor: SPACE_LIGHT.clone().multiplyScalar(lit), sunColor: new THREE.Vector3(), lightStrength: lit, grade: new THREE.Vector3(1, 1, 1)};
}

/**
 * Pure function. How far a place is into space: 0 in the air, 1 above the top of the air, 1 everywhere on an airless world.
 *
 * @param {{atmosphere: {fade0: number, fade1: number}|null}} body
 * @param {number} height - blocks above the world's sea level
 * @example spaceShare({atmosphere: null}, 0) // 1
 * @example spaceShare({atmosphere: {fade0: 100, fade1: 200}}, 50) // 0
 */
export const spaceShare = (body, height) => body.atmosphere ? smoothstep(body.atmosphere.fade0, body.atmosphere.fade1, height) : 1;

/**
 * The world under a climbing ship, as one picture handed from the loaded land to the drawn cube (owner msg 245: the switch to space popped). From the ground a world's own
 * cube is not drawn (the land is the world; the home world is endless and has no cube to see). Aloft, in a ship, the cube comes in under the land as the sky goes dark
 * (CUBE_FADE.k, the share of space; a world with no air has a black sky from the ground, so its cube comes in by height instead, CUBE_FADE.height over the sea), and when it
 * stands whole the far land is dithered away (LAND_FADE, a share of the entry height), so that by the entry height the land is gone and the switch to space changes nothing you see.
 */
const CUBE_FADE = {k: [0.7, 0.98], height: [300, 540]}, LAND_FADE = [0.6, 0.97];

/**
 * Pure function. How much of a world's own cube is drawn (its opacity), at an eye height.
 *
 * @param {number} height - blocks over the sea
 * @param {number} k - share of space in the sky (spaceShare / groundShare)
 * @param {boolean} aloft - the eye rides a ship that is in the air (a climb or a descent), not a walker
 * @param {boolean} endless - the home world: a walker never sees its cube
 * @returns {number} 0 not drawn .. 1 whole
 * @example ownBodyShare(5000, 0, false, true) // 0 (home, on foot, even on a high mountain)
 * @example ownBodyShare(400, 0, false, false) // 0.07 (a cube world: the cube comes in over 300 to 540 blocks, as it always did)
 * @example ownBodyShare(3000, 0.3, true, true) // 0 (a climbing ship, the sky still blue)
 * @example ownBodyShare(9000, 0.84, true, true).toFixed(2) // "0.50" (half way into space: half a cube)
 * @example ownBodyShare(11000, 1, true, true) // 1
 */
export function ownBodyShare(height, k, aloft, endless) {
  const byHeight = smoothstep(CUBE_FADE.height[0], CUBE_FADE.height[1], height);
  if (!aloft) return endless ? 0 : byHeight;
  return Math.min(byHeight, smoothstep(CUBE_FADE.k[0], CUBE_FADE.k[1], k));
}

/**
 * Pure function. How much of the far land is dithered away (0 all there .. 1 gone) for a ship aloft.
 *
 * @param {number} height - blocks over the sea
 * @param {number} entry - the world's entry height (blocks over its sea)
 * @param {boolean} aloft - see ownBodyShare
 * @returns {number}
 * @example landVanish(5000, 13000, true) // 0
 * @example landVanish(10000, 13000, true).toFixed(2) // "0.38"
 * @example landVanish(12700, 13000, true) // 1
 * @example landVanish(12700, 13000, false) // 0 (a walker on a high pillar keeps the land)
 */
export const landVanish = (height, entry, aloft) => aloft ? smoothstep(LAND_FADE[0] * entry, LAND_FADE[1] * entry, height) : 0;

/**
 * A climbing ship sees the world under it as a net that folds up into its cube (space/unfold.js): from this share of the entry height, while the cube comes in under the land, it is a
 * flat net that goes on from the top face as the plane did, and it is a whole cube by the top of the air.
 */
const CUBE_FOLD = [0.6, 0.98];

/**
 * Pure function. How far the world under a ship is folded up into its cube (0 a flat net .. 1 the cube).
 *
 * @param {number} height - blocks over the sea
 * @param {number} entry - the world's entry height (blocks over its sea)
 * @param {boolean} aloft - see ownBodyShare
 * @returns {number}
 * @example cubeFold(4000, 13000, true) // 0 (a plane)
 * @example cubeFold(9800, 13000, true).toFixed(2) // "0.36"
 * @example cubeFold(12900, 13000, true) // 1
 * @example cubeFold(4000, 13000, false) // 1 (a walker, a pillar: the cube is a cube)
 */
export const cubeFold = (height, entry, aloft) => aloft ? smoothstep(CUBE_FOLD[0] * entry, CUBE_FOLD[1] * entry, height) : 1;

/**
 * Over the home world the belt (stars, the Moon, the sun's light on the cubes) turns with the day, so the sky's sun and the belt agree. In space it stands in its own frame with
 * the belt's sun (SUN_DIR). To make the switch change nothing, a climbing ship's view settles from the one to the other as the sky goes into space (between these shares of space).
 */
const BELT_SETTLE = [0.3, 0.95];

/**
 * Pure function. How far the view of the belt has settled from the day's turn into the belt's own frame, 0 (the day's) to 1 (the belt's).
 * @param {number} k - share of space in the sky
 * @example settleShare(0) // 0
 * @example settleShare(1) // 1
 */
export const settleShare = k => smoothstep(BELT_SETTLE[0], BELT_SETTLE[1], k);

/**
 * Pure function. An angle in radians brought into (-pi, pi]: the same turn, the short way round (a turn scaled toward nothing must not sweep a whole circle).
 * @example wrapAngle(5.65).toFixed(2) // "-0.63"
 * @example wrapAngle(1) // 1
 */
export const wrapAngle = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/**
 * Pure function (allocates vectors). A sky state moved toward the belt's sun by a share: the sun and the light turn toward `sun`, the light takes the white of space, the
 * hour's dusk and night give way to full day. At share 1 it is what spaceSky gives for that sun.
 *
 * @param {object} sky - a sky state
 * @param {number[]} sun - world direction of the belt's sun (unit)
 * @param {number} w - 0 the sky's own .. 1 the belt's
 * @returns {object}
 * @example // blendSun(sky, [0, 1, 0], 0).sun equals sky.sun; blendSun(sky, [0, 1, 0], 1).sun is (0, 1, 0)
 */
export function blendSun(sky, sun, w) {
  if (w <= 0) return sky;
  const d = new THREE.Vector3(...sun).normalize(), turn = v => v.clone().lerp(d, w).normalize();
  return {...sky, sun: turn(sky.sun), lightDir: turn(sky.lightDir), day: sky.day + (1 - sky.day) * w, dusk: sky.dusk * (1 - w), night: sky.night * (1 - w),
    lightColor: sky.lightColor.clone().lerp(SPACE_LIGHT, w), sunColor: sky.sunColor.clone().lerp(SPACE_SUN, w), lightStrength: sky.lightStrength + (1 - sky.lightStrength) * w};
}

/** The clouds are seen in full until the sky is this far into space, and are gone from the second share: they fade out over the climb, no cut. */
const CLOUD_FADE = [0.1, 0.6];

/**
 * Pure function. How much of the clouds is seen at a share of space (see CLOUD_FADE).
 *
 * @param {number} k - 0 blue air .. 1 space
 * @returns {number} 1 in full, 0 gone
 * @example cloudShare(0) // 1
 * @example cloudShare(0.35) // 0.5
 * @example cloudShare(1) // 0
 */
export const cloudShare = k => 1 - smoothstep(CLOUD_FADE[0], CLOUD_FADE[1], k);

/**
 * Pure function. The time of day (0..1, as game.js: 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight) whose sky sun stands at a given height. On a
 * spinning cube world the day is the world's turn: this gives the sky, the light and the mobs the hour that matches where the sun really is.
 *
 * @param {number} e - the sun's height (the up part of its unit direction)
 * @param {boolean} rising - true before noon (the sun climbs)
 * @param {number} top - the highest the sky's sun goes (render.js skyState(0.25).sun.y); a higher sun counts as noon
 * @returns {number}
 * @example dayFromSun(0, true, 0.9) // 0 (sunrise)
 * @example dayFromSun(0.9, false, 0.9) // 0.25 (noon)
 * @example dayFromSun(-0.45, false, 0.9) // 0.5833 (after sunset: 0.5 + 30 degrees)
 */
export function dayFromSun(e, rising, top) {
  const a = Math.asin(Math.max(-1, Math.min(1, e / top)));
  return ((rising ? a : Math.PI - a) / (2 * Math.PI) + 1) % 1;
}

/**
 * Pure function (allocates vectors). A sky state turned about the up axis so its sun stands where the belt's sun is. The sky's own sun path is fixed
 * (render.js); a cube world's sun crosses each face on a path of its own, so the sky keeps its colours for the hour and only turns.
 *
 * @param {object} base - a sky state whose sun is at the true sun's height (see dayFromSun)
 * @param {number[]} sun - world direction of the true sun (unit)
 * @returns {object} a sky state
 * @example // turnSkyToSun(skyState(0.1), [0, s.y, 1]).sun points at +z with the same height
 */
export function turnSkyToSun(base, sun) {
  const turn = Math.atan2(base.sun.z, base.sun.x) - Math.atan2(sun[2], sun[0]), up = new THREE.Vector3(0, 1, 0);
  return {...base, sun: base.sun.clone().applyAxisAngle(up, turn), lightDir: base.lightDir.clone().applyAxisAngle(up, turn)};
}

/**
 * The sky darkens with height over the ground under a flown ship too, not only over the sea: from GROUND_FADE.start (at least `floor` blocks,
 * a share of the air's own fade start) to GROUND_FADE.end (a share of the air's fade end). A climb from the yard then shows the sky going dark
 * and the stars coming out over the first minute, well before the top of the air (the sea-based fade stays, so a mountain's own height still counts).
 */
const GROUND_FADE = {floor: 800, start: 0.13, end: 0.72};

/**
 * Pure function. How far into space a ship is by its height over the ground below it.
 *
 * @param {{atmosphere: {fade0: number, fade1: number}|null}} body
 * @param {number} ground - blocks above the ground under the ship
 * @returns {number} 0..1
 * @example groundShare({atmosphere: {fade0: 9500, fade1: 12500}}, 500) // 0
 * @example groundShare({atmosphere: {fade0: 9500, fade1: 12500}}, 5000).toFixed(2) // "0.48" (about half way: the sky is half dark)
 * @example groundShare({atmosphere: {fade0: 9500, fade1: 12500}}, 9000) // 1
 * @example groundShare({atmosphere: null}, 0) // 1
 */
export function groundShare(body, ground) {
  if (!body.atmosphere) return 1;
  const {fade0, fade1} = body.atmosphere;
  return smoothstep(Math.max(GROUND_FADE.floor, GROUND_FADE.start * fade0), GROUND_FADE.end * fade1, ground);
}

/** The glow of a dust storm (linear light): dust lifted off the ground catches the low sun and lights the horizon warm. Its share at the zenith, and how much of the sun's light a full storm takes. */
const HAZE_GLOW = new THREE.Vector3(0.3, 0.23, 0.15), HAZE_ZENITH = 0.25, HAZE_DIM = 0.35;

/**
 * Pure function (allocates vectors). A sky state with the glow of a dust storm: the horizon (which is also the colour the fog fades to) and a little of the zenith
 * glow warm in proportion to how much sun there is to light the dust, and the sun's light is dimmed a little.
 *
 * @param {object} sky - a sky state (airlessSky)
 * @param {number} level - storm level 0..1 (dustrules.js)
 * @returns {object} a sky state (the same object when there is no storm)
 * @example // dustSky(sky, 0) === sky
 * @example // dustSky(airlessSky(skyState(0), [0, 0.03, 1]), 1).horizon.x > 0.2 (a low sun lights the haze)
 * @example // dustSky(airlessSky(skyState(0), [0, -0.5, 1]), 1).horizon.x === 0 (a sun below the horizon lights nothing)
 */
export function dustSky(sky, level) {
  if (level <= 0) return sky;
  const glow = HAZE_GLOW.clone().multiplyScalar(sky.lightStrength);
  return {...sky, horizon: sky.horizon.clone().lerp(glow, level), zenith: sky.zenith.clone().lerp(glow.clone().multiplyScalar(HAZE_ZENITH), level), lightColor: sky.lightColor.clone().multiplyScalar(1 - HAZE_DIM * level)};
}
