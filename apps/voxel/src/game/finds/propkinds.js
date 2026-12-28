/**
 * Prop kinds: the moving parts of the world that are not blocks (windmill sails, water wheels, gears, pistons, conveyor belts,
 * mine carts, boats, banners, drifting oddities). The generator drops a prop record {prop, x, y, z, ...} at a place; the prop manager
 * (props.js) builds the object when the player is near and calls `update(clock, dt, env)` every frame.
 *
 * Every motion is a pure function of the world clock (seconds), never of per-object state, so a prop shows the same pose after a reload
 * and on every client. A kind is {radius, make(spec, env) -> {group, lit?, bright?, update?}}:
 *   radius  distance from the player (blocks) within which the object exists;
 *   group   the three.js object, already placed in the world;
 *   lit     material the manager tints by the world light; bright: material that always glows.
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {skinnedBox} from "../skins/index.js";
import {figureMaterial, copyCellLight} from "../shaders/mob.js";
import "../skins/specs.js"; // registers the skins of the prop kinds
import {roundTrip, cumulative, alongPolyline, alongPath3, haulAt, triangle, hash01} from "./motion.js";
import {personFigure, pickParts, poseMiner} from "./figures.js";
import {figureAppearance} from "../people/index.js";
import {townHue} from "./hue.js";
import {makeGarland} from "./garland.js";
import {LANDMARK_PROP_KINDS} from "../landmarks/props.js";
import {SHOP_PROP_KINDS} from "../shops/ledgerboard.js"; // the Town ledger board of the town hall (shops/)
import {TARDIS_PROP_KINDS} from "../tardis/props.js"; // the lettering and lamp of a Tardis box, the light in its time rotor (tardis/)
import {WORK_PROP_KINDS} from "../work/scenes.js"; // the plowland and apiary of village work (work/)

/** How far from the player each kind of prop exists, in blocks. Big machines are seen from further away. */
const RADIUS = {sails: 150, wheel: 110, gear: 80, piston: 80, belt: 80, cart: 110, boat: 130, banner: 110, kinetic: 150, garland: 110};
/** Windmill sail length in blocks, turn rate range (radians per second), and the size of the gust wobble. */
const DEFAULT_SAIL_LENGTH = 6.5, SAIL_RATE = [0.45, 0.8], GUST = 0.35;
/** Tint of wood, iron, cloth, stone used by the machine props. */
const WOOD = "#8a6038", DARK_WOOD = "#5a3a22", IRON = "#6a7078", BRASS = "#c8a050", CLOTH = "#efe6d0", COAL = "#2a2a30", ROCK = "#7a7266";

/** The skin kind (skins/specs.js) of each machine tint; any other colour (the drifting oddities) is "prop_oddity". */
const PROP_SKIN = {[WOOD]: "prop_wood", [DARK_WOOD]: "prop_wood", "#b08850": "prop_wood", [IRON]: "prop_metal", [BRASS]: "prop_metal", [CLOTH]: "prop_cloth", [COAL]: "prop_stone", [ROCK]: "prop_stone", "#b8814a": "prop_stone"};

/** Command. A box mesh at an offset: painted from its material's skin when it is lit, a plain shaded box when it glows (`bright`). */
function box(parent, size, hex, offset = [0, 0, 0], material) {
  const m = new THREE.Mesh(material.userData.bright ? shadedBox(size, hex) : skinnedBox(PROP_SKIN[hex] ?? "prop_oddity", size, hex, false), material);
  m.position.set(...offset);
  parent.add(m);
  return m;
}

/** Command. A pair of materials (lit, bright) shared by the parts of one prop. */
const materials = () => ({lit: figureMaterial(), bright: Object.assign(new THREE.MeshBasicMaterial({vertexColors: true}), {userData: {bright: true}})});

/** Pure function. The yaw (radians) that turns a model facing -z to face world facing 0 n, 1 e, 2 s, 3 w. @example yawOfFacing(1) // -1.5707963267948966 */
export const yawOfFacing = f => -f * Math.PI / 2;

/** Command. Windmill sails: a hub and four lattice arms with cloth that turn about the hub. spec: {x, y, z, rot, length?} (position of the hub centre, facing, arm length in blocks). */
function makeSails(spec) {
  const {lit, bright} = materials(), group = new THREE.Group(), rotor = new THREE.Group(), SAIL_LENGTH = spec.length ?? DEFAULT_SAIL_LENGTH;
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = yawOfFacing(spec.rot ?? 0);
  group.add(rotor);
  box(rotor, [0.9, 0.9, 0.9], DARK_WOOD, [0, 0, 0], lit);
  box(rotor, [0.35, 0.35, 0.8], BRASS, [0, 0, -0.7], lit);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.z = k * Math.PI / 2;
    box(arm, [0.16, SAIL_LENGTH, 0.14], WOOD, [0, SAIL_LENGTH / 2 + 0.3, -0.2], lit);
    for (let i = 1; i <= 5; i++) box(arm, [1.5, 0.1, 0.1], DARK_WOOD, [0.65, 0.3 + i * (SAIL_LENGTH / 5.4), -0.2], lit);
    box(arm, [1.3, SAIL_LENGTH * 0.72, 0.05], spec.cloth ?? CLOTH, [0.78, SAIL_LENGTH * 0.52 + 0.3, -0.22], lit);
    rotor.add(arm);
  }
  const rate = SAIL_RATE[0] + hash01(spec.x * 31 + spec.z) * (SAIL_RATE[1] - SAIL_RATE[0]), phase = hash01(spec.z * 17 + spec.x) * 6.28;
  return {group, lit, bright, update: clock => { rotor.rotation.z = clock * rate + phase + GUST * Math.sin(clock * 0.21 + phase); }};
}

/** Command. A water wheel: a rim of paddles that turns about a horizontal axis. spec: {x, y, z, axis: "x"|"z", r, width, rate}. */
function makeWheel(spec) {
  const {lit} = materials(), group = new THREE.Group(), rotor = new THREE.Group(), r = spec.r ?? 2.6, width = spec.width ?? 1.6;
  group.position.set(spec.x, spec.y, spec.z);
  if (spec.axis !== "x") group.rotation.y = Math.PI / 2; // the rotor axis is local x; turn it to world z
  group.add(rotor);
  const spokes = 8;
  for (let k = 0; k < spokes; k++) {
    const arm = new THREE.Group();
    arm.rotation.x = k * Math.PI / spokes * 2;
    box(arm, [width, 0.18, 0.18], WOOD, [0, r / 2, 0], lit);
    box(arm, [width, 0.12, 0.9], DARK_WOOD, [0, r, 0], lit);
    rotor.add(arm);
  }
  for (const side of [-1, 1]) box(rotor, [0.14, 0.9, 0.9], DARK_WOOD, [side * (width / 2 + 0.05), 0, 0], lit);
  box(rotor, [width + 0.5, 0.5, 0.5], DARK_WOOD, [0, 0, 0], lit);
  const rate = spec.rate ?? 0.55;
  return {group, lit, update: clock => { rotor.rotation.x = -clock * rate; }};
}

/** Command. A cog: a disc with teeth that turns about an axis. spec: {x, y, z, axis: "x"|"y"|"z", r, teeth, rate, phase}. Neighbouring cogs use opposite signs and a half-tooth phase. */
function makeGear(spec) {
  const {lit} = materials(), group = new THREE.Group(), rotor = new THREE.Group(), r = spec.r ?? 1.2, teeth = spec.teeth ?? 8;
  group.position.set(spec.x, spec.y, spec.z);
  if (spec.axis === "x") group.rotation.y = Math.PI / 2; else if (spec.axis === "y") group.rotation.x = Math.PI / 2;
  group.add(rotor); // rotor axis is local z
  box(rotor, [r * 1.5, r * 1.5, 0.28], IRON, [0, 0, 0], lit);
  box(rotor, [r * 1.1, r * 1.1, 0.34], BRASS, [0, 0, 0], lit);
  for (let k = 0; k < teeth; k++) {
    const a = k / teeth * Math.PI * 2, tooth = new THREE.Group();
    tooth.rotation.z = a;
    box(tooth, [0.34, 0.45, 0.3], spec.metal ?? IRON, [0, r * 0.85, 0], lit);
    rotor.add(tooth);
  }
  box(rotor, [0.3, 0.3, 0.7], DARK_WOOD, [0, 0, 0], lit);
  const rate = spec.rate ?? 0.9, phase = spec.phase ?? 0;
  return {group, lit, update: clock => { rotor.rotation.z = clock * rate + phase; }};
}

/** Command. A piston rod that slides up and down. spec: {x, y, z, h (stroke), period}. The frame around it is blocks. */
function makePiston(spec) {
  const {lit} = materials(), group = new THREE.Group(), h = spec.h ?? 1.6, period = spec.period ?? 3;
  group.position.set(spec.x, spec.y, spec.z);
  const rod = new THREE.Group();
  group.add(rod);
  box(rod, [0.22, 1.6, 0.22], IRON, [0, 0.8, 0], lit);
  box(rod, [0.7, 0.28, 0.7], BRASS, [0, 1.6, 0], lit);
  return {group, lit, update: clock => { const u = triangle(clock + hash01(spec.x + spec.z * 7) * period, period); rod.position.y = (u * u * (3 - 2 * u)) * h - h; }};
}

/** Command. A conveyor belt with crates riding along it. spec: {x, y, z, rot, len, crates, rate (blocks per second)}; the belt runs from local -z to +z. */
function makeBelt(spec) {
  const {lit} = materials(), group = new THREE.Group(), len = spec.len ?? 8, crates = spec.crates ?? 4, rate = spec.rate ?? 1.2;
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = yawOfFacing(spec.rot ?? 0);
  box(group, [0.9, 0.12, len], COAL, [0, 0, 0], lit);
  for (const side of [-1, 1]) box(group, [0.1, 0.22, len], IRON, [side * 0.5, 0.05, 0], lit);
  const rollers = [-1, 1].map(end => { const r = box(group, [1.0, 0.3, 0.3], BRASS, [0, 0, end * len / 2], lit); return r; });
  const items = Array.from({length: crates}, (_, i) => box(group, [0.55, 0.5, 0.55], i % 2 ? WOOD : "#b08850", [0, 0.3, 0], lit));
  return {group, lit, update: clock => {
    items.forEach((m, i) => { m.position.z = ((((clock * rate / len + i / crates) % 1) + 1) % 1 - 0.5) * (len - 0.6); });
    rollers.forEach(r => { r.rotation.x = clock * rate * 3; });
  }};
}

/** The miner's swings per second, and the boxes of ore in a cart load and in the heap at the face. */
const SWING_RATE = 0.7, LOAD_BOXES = 4;
/** Height (blocks) of the cart above the rail block it rides on. */
const CART_LIFT = 0.1;
/** The miner's clothes: a yellow cap and a brown tunic. */

/**
 * Command. A haul: a mine cart that rides a REAL rail (the blocks under `path`) between a working face and a bin, loaded by a gnome miner who swings a pickaxe at the face.
 * It runs: load at the face (the heap of ore moves into the cart), ride to the bin, tip, ride back. The rails are blocks the generator laid; the prop draws no track.
 * spec: {x, y, z (the face), path: [[x, y, z], ...] cell centres from the face to the bin (y is the rail block's y), rate, load, tip, miner: {x, z, yaw}}.
 */
function makeHaul(spec) {
  const mats = materials(), {lit} = mats, group = new THREE.Group(), cart = new THREE.Group(), path = spec.path;
  const cum = cumulative(path.map(([x, , z]) => [x, z])), len = cum[cum.length - 1], rate = spec.rate ?? 2.4, load = spec.load ?? 6, tip = spec.tip ?? 3, phase = hash01(spec.x * 7 + spec.z * 3) * 40;
  box(cart, [0.95, 0.12, 1.2], IRON, [0, 0.38, 0], lit);
  for (const side of [-1, 1]) box(cart, [0.1, 0.5, 1.2], WOOD, [side * 0.47, 0.6, 0], lit);
  for (const end of [-1, 1]) box(cart, [0.95, 0.5, 0.1], WOOD, [0, 0.6, end * 0.55], lit);
  const spots = [[-0.2, 0.0, -0.2, 0.42], [0.2, 0.05, 0.15, 0.38], [0, 0.22, 0, 0.36], [-0.15, 0.1, 0.3, 0.3]];
  const loadBoxes = spots.map(([ox, oy, oz, s]) => box(cart, [s, s, s], ox > 0 ? ROCK : "#b8814a", [ox, 0.92 + oy, oz], lit));
  const wheels = [[-0.45, -0.4], [0.45, -0.4], [-0.45, 0.4], [0.45, 0.4]].map(([ox, oz]) => box(cart, [0.1, 0.3, 0.3], DARK_WOOD, [ox, 0.2, oz], lit));
  group.add(cart);
  const [fx, fy, fz] = path[0], aside = [spec.miner.x - fx, spec.miner.z - fz]; // the miner stands to one side of the face cell, the heap lies on the other
  const heap = spots.map(([ox, oy, oz, s]) => box(group, [s, s, s], ox > 0 ? ROCK : "#b8814a", [fx - aside[0] + ox * 0.5, fy + 0.1 + oy * 0.5, fz - aside[1] + oz * 0.5], lit)); // the ore the miner has knocked down, beside the rail
  const man = personFigure(figureAppearance("miner", `${spec.miner.x},${spec.miner.z}`), {tool: false, extra: pickParts()});
  man.group.position.set(spec.miner.x, fy, spec.miner.z); man.group.rotation.y = spec.miner.yaw;
  group.add(man.group);
  const shown = (boxes, n) => boxes.forEach((m, i) => { m.visible = i < n; });
  return {group, lit: mats.lit, bright: man.bright, update: (clock, dt, env) => {
    const h = haulAt(len, clock + phase, rate, load, tip), p = alongPath3(path, cum, h.s);
    cart.position.set(p.x, p.y + CART_LIFT, p.z);
    cart.rotation.set(-Math.atan(p.dy * h.dir), Math.atan2(-p.dx, -p.dz), 0, "YXZ");
    wheels.forEach(w => { w.rotation.x = h.stage === "load" || h.stage === "tip" ? w.rotation.x : h.s * 2.2 * h.dir; });
    const loaded = h.stage === "load" ? Math.ceil(h.p * LOAD_BOXES) : h.stage === "carry" ? LOAD_BOXES : h.stage === "tip" ? Math.ceil((1 - h.p) * LOAD_BOXES) : 0;
    shown(loadBoxes, loaded);
    shown(heap, h.stage === "load" ? Math.ceil((1 - h.p) * LOAD_BOXES) : h.stage === "carry" ? Math.ceil(h.p * LOAD_BOXES) : LOAD_BOXES);
    poseMiner(man.parts, (((clock + phase) * SWING_RATE) % 1 + 1) % 1);
    copyCellLight(man.lit, lit);
  }, dispose: () => { man.lit.dispose(); man.bright.dispose(); man.release(); }};
}

/**
 * Command. A small boat. spec: {x, y, z, route?: [[x, z], ...], cloth, moored}. With a route it sails there and back (positions from the clock);
 * y is the water surface. It bobs and rolls a little.
 */
function makeBoat(spec) {
  const {lit, bright} = materials(), group = new THREE.Group(), boat = new THREE.Group();
  group.add(boat);
  box(boat, [1.3, 0.3, 3.2], WOOD, [0, 0.15, 0], lit);
  for (const side of [-1, 1]) { box(boat, [0.12, 0.45, 3.0], DARK_WOOD, [side * 0.6, 0.45, 0], lit); box(boat, [0.5, 0.45, 0.2], WOOD, [side * 0.28, 0.4, -1.75], lit); }
  box(boat, [0.5, 0.35, 0.4], WOOD, [0, 0.5, -1.85], lit);
  box(boat, [1.2, 0.12, 0.7], DARK_WOOD, [0, 0.5, 1.2], lit);
  box(boat, [0.14, 4.2, 0.14], DARK_WOOD, [0, 2.3, -0.4], lit);
  box(boat, [0.08, 0.1, 1.9], DARK_WOOD, [0, 3.9, -0.4], lit);
  const sail = box(boat, [0.06, 2.7, 1.9], spec.cloth ?? CLOTH, [0.05, 2.5, -0.4], lit);
  box(boat, [0.2, 0.22, 0.2], "#ffd070", [0, 0.7, 1.3], bright);
  const route = spec.route ?? [[spec.x, spec.z]], cum = cumulative(route), len = cum[cum.length - 1];
  const phase = hash01(spec.x * 5 + spec.z * 11) * 60, rate = spec.rate ?? 1.3, bob = hash01(spec.x + spec.z) * 6;
  return {group, lit, bright, update: clock => {
    let x = route[0][0], z = route[0][1], yaw = hash01(spec.x * 3 + spec.z) * 6.28;
    if (len > 0 && !spec.moored) {
      const t = roundTrip(len, clock + phase, rate, 8), p = alongPolyline(route, cum, t.s);
      x = p.x; z = p.z; yaw = Math.atan2(-p.dx * t.dir, -p.dz * t.dir);
    }
    group.position.set(x + 0.5, spec.y + Math.sin(clock * 1.3 + bob) * 0.07, z + 0.5);
    boat.rotation.y = yaw; boat.rotation.z = Math.sin(clock * 1.1 + bob) * 0.05; boat.rotation.x = Math.sin(clock * 0.9 + bob) * 0.03;
    sail.rotation.y = Math.sin(clock * 0.5 + bob) * 0.08;
  }};
}

/**
 * Command. A banner on a pole whose cloth ripples and takes the colour of its town's light (hue.js). spec: {x, y, z, rot, town, height, width}.
 * The colour is read every frame, so the light system can change it later.
 */
function makeBanner(spec) {
  const {lit} = materials(), group = new THREE.Group(), height = spec.height ?? 3, width = spec.width ?? 1.1;
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = yawOfFacing(spec.rot ?? 0);
  box(group, [0.14, height + 1, 0.14], DARK_WOOD, [0, (height + 1) / 2, 0], lit);
  box(group, [width + 0.1, 0.1, 0.1], BRASS, [0, height + 0.9, 0], lit);
  const mat = new THREE.MeshBasicMaterial({color: "#ffb85c"}), segs = 4, cloth = [];
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Group(); seg.position.set(0, height + 0.85 - i * (height / segs) * 0.85, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, height / segs * 0.85, 0.05), mat); m.position.set(0, -height / segs * 0.4, 0);
    seg.add(m); group.add(seg); cloth.push(seg);
  }
  const color = new THREE.Color();
  return {group, lit, update: (clock, dt, env) => {
    color.set(townHue(spec.town)).multiplyScalar(0.35 + 0.65 * env.light);
    mat.color.copy(color);
    cloth.forEach((s, i) => { s.rotation.y = Math.sin(clock * 2.2 + i * 0.9 + spec.x) * 0.18 * (i + 1) / segs; });
  }, dispose: () => mat.dispose()};
}

/**
 * Command. Drifting oddities made of a few coloured boxes: bobbing, spinning or orbiting. spec: {x, y, z, boxes: [[ox, oy, oz, w, h, d, hex, glow?], ...],
 * bob?: [amplitude, period], spin?: radians per second about y, orbit?: {r, period}}.
 */
function makeKinetic(spec) {
  const {lit, bright} = materials(), group = new THREE.Group(), body = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  group.add(body);
  for (const [ox, oy, oz, w, h, d, hex, glow] of spec.boxes) box(body, [w, h, d], hex, [ox, oy, oz], glow ? bright : lit);
  const phase = hash01(spec.x * 3 + spec.z * 5) * 6.28;
  return {group, lit, bright, update: clock => {
    if (spec.bob) body.position.y = Math.sin(clock * 6.283 / spec.bob[1] + phase) * spec.bob[0];
    if (spec.spin) body.rotation.y = clock * spec.spin + phase;
    if (spec.orbit) { const a = clock * 6.283 / spec.orbit.period + phase; body.position.x = Math.cos(a) * spec.orbit.r; body.position.z = Math.sin(a) * spec.orbit.r; }
  }};
}

/** Table of kinds by prop name. */
export const PROP_KINDS = {
  sails: {radius: RADIUS.sails, make: makeSails}, wheel: {radius: RADIUS.wheel, make: makeWheel}, gear: {radius: RADIUS.gear, make: makeGear},
  piston: {radius: RADIUS.piston, make: makePiston}, belt: {radius: RADIUS.belt, make: makeBelt},
  cart: {radius: RADIUS.cart, make: makeHaul}, boat: {radius: RADIUS.boat, make: makeBoat}, banner: {radius: RADIUS.banner, make: makeBanner},
  kinetic: {radius: RADIUS.kinetic, make: makeKinetic}, garland: {radius: RADIUS.garland, make: makeGarland},
  ...LANDMARK_PROP_KINDS,
  ...WORK_PROP_KINDS,
  ...TARDIS_PROP_KINDS,
  ...SHOP_PROP_KINDS,
};
