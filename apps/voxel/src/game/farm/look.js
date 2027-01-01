/**
 * What farm state looks like on a creature: a saddle on its back, a shorn sheep, a baby's size. These are meshes and scales added to a creature's
 * model at run time (mobs.js builds the model; nothing here changes a kind's own parts), so every kind gets them and the skins of skins/ leave them alone.
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";

/** Saddle colours: the seat leather, the blanket under it, and the girth strap. */
const SEAT = "#8a4a22", BLANKET = "#b8452f", STRAP = "#5a2f14";
/** Saddle thickness and blanket thickness (blocks); the blanket is this much wider and longer than the seat all round. */
const SEAT_THICK = 0.08, BLANKET_THICK = 0.05, BLANKET_MARGIN = 0.06;
/** Share of the saddle length the raised back and front of the seat take, and how tall they stand (blocks). */
const RISE_LENGTH = 0.22, RISE_HEIGHT = 0.1;
/** How a shorn sheep looks: its skin box (width, height, length as shares of the sheep's wool body [0.7, 0.55, 0.95]) and colour. */
const SHORN_SKIN = {size: [0.56, 0.44, 0.86], hex: "#d9a898"};
/** Sheep parts that go while it is shorn: the wool top, and the body box itself (the skin box shows instead). */
const SHORN_HIDES = ["fleece"];
/** A baby is this share of an adult's size. */
export const BABY_SCALE = 0.55;

/** @type {Map<string, THREE.BufferGeometry>} box geometries by size and colour, shared by every creature (marked shared: mobs.js does not dispose them) */
const boxes = new Map();
/** Query. A shared lit-material box geometry of a size and a colour. */
function box(size, hexColour) {
  const key = `${size.join(",")}|${hexColour}`;
  if (!boxes.has(key)) { const g = shadedBox(size, hexColour, false); g.userData.shared = true; boxes.set(key, g); }
  return boxes.get(key);
}

/**
 * Query. The size of the saddle's boxes for a mount.
 *
 * @param {{saddle: [number, number]}} ride - [width, length] of the saddle in blocks (uses.js)
 * @returns {{blanket: number[], seat: number[], rise: number[], strap: number[]}} [w, h, d] of each box
 *
 * @example saddleBoxes({saddle: [0.66, 0.5]}).seat // [0.66, 0.08, 0.5]
 */
export function saddleBoxes(ride) {
  const [w, l] = ride.saddle;
  return {
    blanket: [w + BLANKET_MARGIN * 2, BLANKET_THICK, l + BLANKET_MARGIN * 2], seat: [w, SEAT_THICK, l],
    rise: [w, RISE_HEIGHT, l * RISE_LENGTH], strap: [w + BLANKET_MARGIN * 2 + 0.02, 0.3, 0.06],
  };
}

/**
 * Command. Shows or hides the saddle on a creature (building it the first time). `ride` is the kind's ride entry (uses.js): `back` is the height of its back.
 *
 * @param {object} m - the creature (mobs.js Mob), whose `model.group` the saddle is added to
 * @param {boolean} on
 * @param {{back: number, saddle: [number, number]}} ride
 */
export function showSaddle(m, on, ride) {
  if (on && !m.saddleNode) {
    const b = saddleBoxes(ride), node = new THREE.Group(), lit = m.model.lit;
    const add = (size, hexColour, x, y, z) => { const mesh = new THREE.Mesh(box(size, hexColour), lit); mesh.position.set(x, y, z); node.add(mesh); };
    add(b.blanket, BLANKET, 0, BLANKET_THICK / 2, 0);
    add(b.seat, SEAT, 0, BLANKET_THICK + SEAT_THICK / 2, 0);
    const frontZ = -(ride.saddle[1] - b.rise[2]) / 2, backZ = -frontZ;
    add(b.rise, SEAT, 0, BLANKET_THICK + SEAT_THICK + RISE_HEIGHT / 2, frontZ);
    add(b.rise, SEAT, 0, BLANKET_THICK + SEAT_THICK + RISE_HEIGHT / 2, backZ);
    node.position.set(0, ride.back, 0);
    m.model.group.add(node);
    m.saddleNode = node;
  }
  if (m.saddleNode) m.saddleNode.visible = on;
}

/**
 * Command. Shows or hides a sheep's shorn look: the wool top goes and a pink skin box shows through (building it the first time).
 *
 * @param {object} m - a creature with the sheep's parts (`body`, `fleece`)
 * @param {boolean} on
 */
export function showShorn(m, on) {
  const P = m.model.parts;
  if (!P.body || !P.fleece) return;
  if (on && !m.shornNode) {
    const mesh = new THREE.Mesh(box(SHORN_SKIN.size, SHORN_SKIN.hex), m.model.lit);
    P.body.add(mesh);
    m.shornNode = mesh;
  }
  if (m.shornNode) m.shornNode.visible = on;
  P.body.children[0].visible = !on; // the body's own mesh is the first child of its node (mobs.js buildModel)
  for (const name of SHORN_HIDES) if (P[name]) P[name].visible = !on;
}

/** Command. Scales a creature's model and body to a share of its kind's size (a baby, or 1 for an adult). A kind whose look has a `young` flag (the bestiary's farm animals) scales its own model from that flag, so only the flag and the body change. */
export function setSize(m, share) {
  if (m.variant.young !== undefined) { m.variant.young = share < 1; share = share < 1 ? BABY_SCALE : 1; } else m.model.group.scale.setScalar(share);
  const size = share < 1 ? m.def.kindSize ?? m.def.size : m.def.size; // a young bird is the kind's size, whatever its sex
  m.body.w = size[0] * share; m.body.h = size[1] * share;
}

/** Hearts above a creature: red specks, the sign of feeding and breeding (the same burst a befriended dog gets, animals.js). */
const HEART_COLOUR = [1, 0.35, 0.5], HEART_SPECKS = 12, HEART_SPEED = 1.4, HEART_SIZE = 0.1, HEART_LIFE = 1, HEART_RISE = -1.5, HEART_LIFT = 0.2;

/** Command. Shows hearts above a creature. @param {object} g - the game */
export function hearts(g, m) {
  const b = m.body;
  g.particles.burst([b.x, b.y + b.h + HEART_LIFT, b.z], HEART_COLOUR, HEART_SPECKS, HEART_SPEED, HEART_SIZE, HEART_LIFE, HEART_RISE);
}

/** Name plate: canvas size in pixels, font size, size in blocks, height above the creature's top (blocks), colours. */
const PLATE_CANVAS = [256, 48], PLATE_FONT_PX = 30, PLATE_SIZE = [1.28, 0.24], PLATE_LIFT = 0.45, PLATE_BACK = "rgba(10, 12, 18, 0.62)", PLATE_TEXT = "#ffffff";
/** Blocks from the player within which a name plate shows. */
export const PLATE_RANGE = 16;

/**
 * Command. Shows a name plate above a creature (replacing its old one), or removes it when the name is empty. The plate is a sprite child of the model.
 *
 * @param {object} m - the creature
 * @param {string|null|undefined} name
 */
export function showName(m, name) {
  if (m.plate) { m.model.group.remove(m.plate); m.plate.material.map.dispose(); m.plate.material.dispose(); m.plate = null; }
  if (!name) return;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = PLATE_CANVAS;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = PLATE_BACK; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `bold ${PLATE_FONT_PX}px monospace`; ctx.fillStyle = PLATE_TEXT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(name, canvas.width / 2, canvas.height / 2, canvas.width);
  const map = new THREE.CanvasTexture(canvas);
  const plate = new THREE.Sprite(new THREE.SpriteMaterial({map, transparent: true, depthWrite: false}));
  plate.scale.set(PLATE_SIZE[0], PLATE_SIZE[1], 1);
  plate.position.set(0, m.def.size[1] + PLATE_LIFT, 0);
  m.model.group.add(plate);
  m.plate = plate;
}

/** The lead rope: thickness in blocks and colour. */
const ROPE_THICK = 0.05, ROPE_COLOUR = "#b8975a";
const ropeGeometry = new THREE.BoxGeometry(ROPE_THICK, ROPE_THICK, 1);
const ropeMaterial = new THREE.MeshBasicMaterial({color: ROPE_COLOUR});

/** Command. A new rope mesh (a unit box along z; `stretchRope` sizes and turns it), added to a scene. */
export function makeRope(scene) {
  const rope = new THREE.Mesh(ropeGeometry, ropeMaterial);
  rope.frustumCulled = false;
  scene.add(rope);
  return rope;
}

/**
 * Command. Stretches a rope between two points.
 *
 * @param {THREE.Mesh} rope
 * @param {[number, number, number]} from @param {[number, number, number]} to
 */
export function stretchRope(rope, from, to) {
  rope.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  rope.lookAt(to[0], to[1], to[2]);
  rope.scale.z = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
}

/** Command. Removes a rope from its scene. */
export function dropRope(rope) { rope.removeFromParent(); }
