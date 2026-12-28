/**
 * The mesh of a mine cart: a coach-painted steel tub (cream stripe, rivets) with a brass rim, a quilted seat, flanged steel wheels on a frame and a lamp at the front, shaded by the light where
 * it stands (like the rail cars of the Ages, whose skins and metal shading it uses: ages/cartextures.js, shaders/metalbasic.js). Sizes are in seat.js, which the rider's camera shares.
 * Palette: red paint with a cream stripe, brass, dark steel, wine-red leather, a warm lamp.
 */
import * as THREE from "three";
import {vec} from "./track.js";
import {skin, repeatPerMetre} from "../ages/cartextures.js";
import {metalizeBasic, setBasicMetal} from "../shaders/metalbasic.js";
import {SIZE, FLOOR, FLOOR_THICK, FLOOR_LIFT, FLOOR_TOP, CUSHION, SEAT_DEPTH} from "./seat.js";

/** The paints (base colours of the skins) and the kind of metal each shows (shaders/metalbasic.js; null is matt). */
const SKINS = {
  body: {skin: "striped", hex: "#b8362c", metal: "painted"},
  trim: {skin: "brass", hex: "#c9a24a", metal: "brass"},
  steel: {skin: "metal", hex: "#4a4f58", metal: "steel"},
  seat: {skin: "cushion", hex: "#7b2d2a", metal: null},
};
/** The colour of the lamp on the front, which is never shaded. */
const LAMP_COLOUR = 0xffd98a;
/** A cart is never drawn darker than this share of full colour. */
const MIN_BRIGHTNESS = 0.3;
/** Wall thickness, the rim along the top (extra width, height), the lamp (size, height over the floor's top). */
const WALL = FLOOR_THICK, RIM = {extra: 0.05, high: 0.06}, LAMP = {size: 0.14, high: 0.16};
/** Wheels: radius (they stand on the rail, so this is also the height of their centre), tread width, flange (radius over the tread, thickness), sides of the cylinder, and the rails' half gauge (themepark/trackmesh.js RAIL.half). */
const WHEEL = {radius: 0.12, width: 0.06, flange: 0.03, flangeThick: 0.02, sides: 12, half: 0.42};
/** The axle's thickness, the chassis frame under the floor (thickness), and the wheel pairs' distance from the middle as a share of the length. */
const AXLE = 0.05, FRAME = 0.05, PAIR_AT = 0.32;
/** Rows of a skin's pixels the side faces are shifted up by (so the stripe sits mid wall; 16 pixels per block like the block tiles), out of the skin's height. */
const STRIPE_SHIFT_ROWS = 3, SKIN_ROWS = 16;

/**
 * Command. Shifts the texture rows of the four side faces of a box geometry by a whole number of pixels, so the pattern stays on the pixel grid. BoxGeometry order is +x -x +y -y +z -z.
 *
 * @param {THREE.BoxGeometry} geometry @param {number} rows - pixels up
 * @returns {THREE.BoxGeometry} the same geometry
 */
function shiftSides(geometry, rows) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) if (![2, 3].includes(Math.floor(i / 4))) uv.setY(i, uv.getY(i) + rows / SKIN_ROWS);
  return geometry;
}

export class CartMesh {
  /** @param {THREE.Scene|THREE.Group} scene */
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group();
    const make = ({skin: kind, hex, metal}) => ({m: metalizeBasic(new THREE.MeshBasicMaterial({map: skin(kind, hex)})), metal, base: new THREE.Color(1, 1, 1)}); // a white colour scaled by the light: the skin carries the hue
    this.materials = Object.fromEntries(Object.entries(SKINS).map(([name, s]) => [name, make(s)]));
    const {body, trim, steel, seat} = Object.fromEntries(Object.entries(this.materials).map(([k, v]) => [k, v.m])), [w, h, l] = SIZE;
    const box = (mat, sx, sy, sz, px, py, pz, shift = 0) => {
      const g = repeatPerMetre(new THREE.BoxGeometry(sx, sy, sz), sx, sy, sz), m = new THREE.Mesh(shift ? shiftSides(g, shift) : g, mat);
      m.position.set(px, py, pz); this.group.add(m);
    };
    const floorY = FLOOR + FLOOR_LIFT, wallY = FLOOR_TOP + h / 2 - FLOOR_THICK / 2, top = wallY + h / 2; // the walls stand on the floor board's middle
    box(body, w, FLOOR_THICK, l, 0, floorY, 0);                                                                   // the floor
    for (const s of [-1, 1]) box(body, WALL, h, l, s * (w - WALL) / 2, wallY, 0, STRIPE_SHIFT_ROWS);             // the two long walls
    for (const s of [-1, 1]) box(body, w - 2 * WALL, h, WALL, 0, wallY, s * (l - WALL) / 2, STRIPE_SHIFT_ROWS);  // the two ends
    for (const s of [-1, 1]) box(trim, WALL + RIM.extra, RIM.high, l + RIM.extra, s * (w - WALL) / 2, top, 0);   // the brass rim along the walls
    for (const s of [-1, 1]) box(trim, w + RIM.extra, RIM.high, WALL + RIM.extra, 0, top, s * (l - WALL) / 2);   // and across the ends
    box(seat, w - 2 * WALL - 0.04, CUSHION, SEAT_DEPTH, 0, FLOOR_TOP + CUSHION / 2, l / 2 - WALL - SEAT_DEPTH / 2); // the seat: a cushion on the floor at the back
    box(seat, w - 2 * WALL - 0.04, h * 0.45, CUSHION, 0, FLOOR_TOP + CUSHION + h * 0.45 / 2, l / 2 - WALL - CUSHION / 2); // and its back against the end wall
    box(steel, w * 0.8, FRAME, l * 0.9, 0, floorY - FLOOR_THICK / 2 - FRAME / 2, 0);                              // the chassis frame under the floor
    for (const s of [-1, 1]) {
      box(steel, WHEEL.half * 2, AXLE, AXLE, 0, WHEEL.radius, s * l * PAIR_AT);                                    // an axle
      for (const x of [-1, 1]) {
        const cylinder = (radius, thick) => new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thick, WHEEL.sides).rotateZ(Math.PI / 2), steel);
        const wheel = cylinder(WHEEL.radius, WHEEL.width), flange = cylinder(WHEEL.radius + WHEEL.flange, WHEEL.flangeThick);
        wheel.position.set(x * WHEEL.half, WHEEL.radius, s * l * PAIR_AT);
        flange.position.set(x * (WHEEL.half - (WHEEL.width + WHEEL.flangeThick) / 2), WHEEL.radius, s * l * PAIR_AT); // on the inside of the wheel, against the rail
        this.group.add(wheel, flange);
      }
    }
    this.lamp = new THREE.Mesh(new THREE.BoxGeometry(LAMP.size, LAMP.size, LAMP.size), new THREE.MeshBasicMaterial({color: LAMP_COLOUR}));
    this.lamp.position.set(0, FLOOR_TOP + LAMP.high, -l / 2 - LAMP.size / 2 + WALL); this.group.add(this.lamp); // a lamp on the front end (the front is local -z)
    scene.add(this.group);
    this.basis = new THREE.Matrix4(); this.v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  }

  /**
   * Command. Puts the cart on a frame of its track.
   *
   * @param {{p: number[], t: number[], u: number[]}} frame - position, tangent, up
   * @param {number} facing - +1 or -1: which way along the tangent the front points
   * @param {number} bright - 0..1 light on the cart
   */
  place(frame, facing, bright) {
    const f = frame.t.map(c => c * facing), r = vec.cross(f, frame.u), [x, y, z] = this.v;
    this.basis.makeBasis(x.set(...r), y.set(...frame.u), z.set(-f[0], -f[1], -f[2]));
    this.group.quaternion.setFromRotationMatrix(this.basis);
    this.group.position.set(frame.p[0], frame.p[1], frame.p[2]);
    const k = Math.max(MIN_BRIGHTNESS, Math.min(1, bright));
    for (const {m, metal, base} of Object.values(this.materials)) { m.color.copy(base).multiplyScalar(k); setBasicMetal(m, metal, k); }
  }

  /** Command. Removes the mesh (the skins are shared and cached, so only the geometry and the materials go). */
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse(o => o.geometry?.dispose());
    this.lamp.material.dispose();
    for (const {m} of Object.values(this.materials)) m.dispose();
  }
}
