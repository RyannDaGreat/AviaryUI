/**
 * Things gnomes hold and show: tools in the hand (pen, can, peel, hammer, rod), a good carried in the arm, and goods lying on a workplace or a stall.
 * Everything is a handful of coloured boxes, drawn unlit with the colour set from the world light (like finds/figures.js).
 *
 * Box lists are plain data: {size: [w, h, d], at: [x, y, z], hex} in blocks, in the frame of the node they hang on. A tool hangs on the right
 * hand (the end of `armR`, pointing along the arm), a carried good on the left hand (`armL`).
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {GOODS} from "./table.js";

/** Where the hand is on a gnome's arm (mobs.js gnome model: arm pivot at the shoulder, 0.4 long): the tool node sits at the end of the arm. */
const HAND = [0, -0.34, -0.02];

/** Where a carried good sits on the left hand, and the fishing line's spot in front of the angler (its bobber lands on the water there). */
const CARRY_AT = [0, -0.3, -0.12], LINE_AT = [0, 0, -2.2];
const BOBBER = [{size: [0.09, 0.09, 0.09], at: [0, 0.03, 0], hex: "#d84a3a"}];
/** The line is one thin box a block long that `aimLine` stretches from the rod tip to the bobber each frame; the tip is this far down the rod's own -y axis (rod length 0.95 from the hand). */
const STRING_BOXES = [{size: [0.012, 0.012, 1], at: [0, 0, -0.5], hex: "#e8e8e0"}], ROD_TIP_Y = -0.92, BOBBER_TOP = 0.03;

/** Tools in the right hand, as boxes along the arm. */
export const TOOLS = {
  pen: [{size: [0.035, 0.2, 0.035], at: [0, -0.1, 0], hex: "#2a2a30"}, {size: [0.04, 0.05, 0.04], at: [0, -0.22, 0], hex: "#e8e0c0"}],
  can: [{size: [0.22, 0.16, 0.26], at: [0, -0.1, 0], hex: "#5a8aa8"}, {size: [0.05, 0.05, 0.24], at: [0, -0.06, -0.24], hex: "#4a7a98"}, {size: [0.04, 0.2, 0.04], at: [0, -0.02, 0.12], hex: "#3a6a88"}],
  peel: [{size: [0.04, 0.46, 0.04], at: [0, -0.23, 0], hex: "#8a6a3a"}, {size: [0.22, 0.1, 0.035], at: [0, -0.5, 0], hex: "#a8844a"}],
  hammer: [{size: [0.05, 0.34, 0.05], at: [0, -0.15, 0], hex: "#7a5a34"}, {size: [0.2, 0.11, 0.11], at: [0, -0.34, 0], hex: "#6a6e78"}],
  rod: [{size: [0.03, 0.95, 0.03], at: [0, -0.45, 0], hex: "#8a6a3a"}],
  pick: [{size: [0.05, 0.46, 0.05], at: [0, -0.2, 0], hex: "#7a5a34"}, {size: [0.4, 0.07, 0.07], at: [0, -0.43, 0], hex: "#6a6e78"}],
  // the tools of the Rec Hall's staff (leisure/staff.js): a long wrench, a mop with a grey head, a bar cloth
  wrench: [{size: [0.045, 0.42, 0.03], at: [0, -0.2, 0], hex: "#b8bcc4"}, {size: [0.13, 0.07, 0.03], at: [0, -0.42, 0], hex: "#b8bcc4"}, {size: [0.05, 0.04, 0.035], at: [0, -0.44, 0], hex: "#3a3a42"}],
  mop: [{size: [0.035, 0.9, 0.035], at: [0, -0.4, 0], hex: "#8a6a3a"}, {size: [0.26, 0.1, 0.12], at: [0, -0.88, 0], hex: "#d8d4c8"}, {size: [0.28, 0.03, 0.14], at: [0, -0.94, 0], hex: "#8a8f98"}],
  rag: [{size: [0.12, 0.03, 0.1], at: [0, -0.32, -0.02], hex: "#e8e4d8"}],
  // the instruments of the performers (performers/runtime.js): a lute (soundbox, dark sound hole, neck, head) and an accordion (two end plates round a pale bellows)
  lute: [{size: [0.2, 0.24, 0.08], at: [0, -0.14, 0], hex: "#a8683a"}, {size: [0.07, 0.07, 0.09], at: [0, -0.14, 0], hex: "#2a1a10"}, {size: [0.04, 0.34, 0.04], at: [0, -0.43, 0], hex: "#6a4a2a"}, {size: [0.08, 0.1, 0.045], at: [0, -0.64, 0], hex: "#4a3220"}],
  accordion: [{size: [0.04, 0.2, 0.16], at: [-0.17, -0.12, 0], hex: "#7a2a2a"}, {size: [0.04, 0.2, 0.16], at: [0.17, -0.12, 0], hex: "#7a2a2a"}, {size: [0.3, 0.16, 0.14], at: [0, -0.12, 0], hex: "#e8dcc0"}, {size: [0.3, 0.02, 0.145], at: [0, -0.12, 0], hex: "#8a7a5a"}],
};

/** Goods as boxes, lying on a flat surface (y up from 0): used for hand-carried goods, displays on workplaces and stalls, and the good of a stall. */
export const GOOD_BOXES = {
  book: g => [{size: [0.22, 0.05, 0.16], at: [0, 0.025, 0], hex: g.color}, {size: [0.19, 0.035, 0.14], at: [0.01, 0.03, 0], hex: g.trim}],
  bread: g => [{size: [0.24, 0.09, 0.13], at: [0, 0.045, 0], hex: g.color}, {size: [0.2, 0.05, 0.1], at: [0, 0.1, 0], hex: g.trim}],
  flower: g => [{size: [0.03, 0.2, 0.03], at: [0, 0.1, 0], hex: g.trim}, {size: [0.1, 0.07, 0.1], at: [0, 0.22, 0], hex: g.color}],
  fish: g => [{size: [0.26, 0.07, 0.1], at: [0, 0.035, 0], hex: g.color}, {size: [0.06, 0.09, 0.02], at: [0.15, 0.04, 0], hex: g.trim}],
  tool: g => [{size: [0.04, 0.03, 0.28], at: [0, 0.02, 0], hex: g.trim}, {size: [0.16, 0.05, 0.06], at: [0, 0.03, -0.14], hex: g.color}],
  ore: g => [{size: [0.16, 0.11, 0.14], at: [0, 0.055, 0], hex: g.color}, {size: [0.08, 0.06, 0.07], at: [0.04, 0.13, 0.01], hex: g.trim}],
  ingot: g => [{size: [0.2, 0.06, 0.1], at: [0, 0.03, 0], hex: g.color}, {size: [0.16, 0.03, 0.07], at: [0, 0.075, 0], hex: g.trim}],
  // a bowl of stew: a brown bowl with a rim and a lighter top
  stew: g => [{size: [0.14, 0.06, 0.14], at: [0, 0.03, 0], hex: g.color}, {size: [0.2, 0.04, 0.2], at: [0, 0.08, 0], hex: g.color}, {size: [0.16, 0.02, 0.16], at: [0, 0.105, 0], hex: g.trim}],
  // the goods of the Rec Hall's staff: a pair of bowling shoes, a drink, a paper tray with a burger and fries
  shoes: g => [{size: [0.12, 0.08, 0.26], at: [-0.07, 0.04, 0], hex: g.color}, {size: [0.12, 0.08, 0.26], at: [0.07, 0.04, 0], hex: g.color}, {size: [0.12, 0.03, 0.1], at: [-0.07, 0.095, 0.07], hex: g.trim}, {size: [0.12, 0.03, 0.1], at: [0.07, 0.095, 0.07], hex: g.trim}],
  drink: g => [{size: [0.09, 0.15, 0.09], at: [0, 0.075, 0], hex: g.color}, {size: [0.1, 0.03, 0.1], at: [0, 0.165, 0], hex: g.trim}, {size: [0.015, 0.1, 0.015], at: [0.02, 0.2, 0], hex: "#e84a4a"}],
  snack: g => [{size: [0.26, 0.03, 0.2], at: [0, 0.015, 0], hex: g.trim}, {size: [0.15, 0.08, 0.15], at: [-0.04, 0.07, 0], hex: g.color}, {size: [0.07, 0.1, 0.1], at: [0.08, 0.08, 0], hex: "#f2c230"}],
};

/** Gear materials and geometries are shared: one geometry per box (never disposed), one material per figure. */
const GEOMETRY = new Map();

/**
 * Query. The box geometry of a box (cached by size and colour).
 * @param {{size: number[], hex: string}} b
 * @returns {THREE.BufferGeometry}
 */
function boxGeometry(b) {
  const key = `${b.size.join(",")}|${b.hex}`;
  let g = GEOMETRY.get(key);
  if (!g) { g = shadedBox(b.size, b.hex, true); g.userData.shared = true; GEOMETRY.set(key, g); }
  return g;
}

/**
 * Command (allocates meshes). A group of the meshes of a box list.
 *
 * @param {Array<{size: number[], at: number[], hex: string}>} boxes
 * @param {THREE.Material} material
 * @returns {THREE.Group}
 */
export function boxGroup(boxes, material) {
  const group = new THREE.Group();
  for (const b of boxes) {
    const mesh = new THREE.Mesh(boxGeometry(b), material);
    mesh.position.set(...b.at);
    if (b.rot) mesh.rotation.set(...b.rot); // a box turned in the prop's frame (a scythe blade that lies flat while the snath leans)
    group.add(mesh);
  }
  return group;
}

/** The forearm part that goes with each arm part: a thing held in the hand hangs from the forearm, so it follows the elbow. */
const FOREARM = {armL: "foreL", armR: "foreR"};

/**
 * Query. Where a thing held in a hand hangs: on the forearm of a model with elbows (people/designer.js), else on the arm itself. The forearm node is hung from the arm node at its elbow, so
 * a point given from the arm's pivot is given from the elbow here: the thing stays where it was with the elbow straight. Parts other than the arms are returned unchanged.
 *
 * @param {Record<string, THREE.Object3D>} parts - the model's parts @param {string} part - "armL", "armR" or any other part @param {number[]} at - offset from that part's pivot
 * @returns {{parent: THREE.Object3D, at: number[]}}
 * @example mountOn({armR: {}, foreR: {position: {x: 0, y: -0.17, z: 0}}}, "armR", [0, -0.34, -0.02]).at // [0, -0.17, -0.02]
 * @example mountOn({armR: {}}, "armR", [0, -0.34, -0.02]).at // [0, -0.34, -0.02] (no elbows: on the arm)
 */
export function mountOn(parts, part, at) {
  const fore = parts[FOREARM[part]];
  return fore ? {parent: fore, at: [at[0] - fore.position.x, at[1] - fore.position.y, at[2] - fore.position.z]} : {parent: parts[part], at};
}

/**
 * Query. The boxes of a good, lying on a surface.
 * @param {string} good - GOODS key
 * @returns {Array<object>}
 * @example goodBoxes("book").length // 2
 */
export function goodBoxes(good) {
  const g = GOODS[good];
  if (!g) throw new Error(`gear: no good "${good}"`);
  return GOOD_BOXES[good](g);
}

/**
 * Command (allocates meshes for parts it lacks). Hangs a gnome's gear on its model: the tools on the right hand, the goods it may carry on the
 * left, the fishing line at the root. Safe to call again: parts that exist are kept. Parts start hidden; poses switch them (occupations/poses.js).
 * The material is the model's own `gear` (set to the cell light each frame by the animation, and freed with the model by mobs.js `remove`).
 *
 * @param {{group: THREE.Group, parts: Record<string, THREE.Object3D>, gear?: THREE.MeshBasicMaterial}} model - mobs.js gnome model
 * @param {string[]} tools - TOOLS keys
 * @param {string[]} carries - GOODS keys the gnome may carry
 * @returns {string[]} the names of every gear part the model has now (without the `g_` prefix)
 */
export function ensureGear(model, tools, carries) {
  const material = model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true});
  const hang = (name, arm, at, boxes) => {
    if (model.parts[`g_${name}`]) return;
    const node = boxGroup(boxes, material), mount = mountOn(model.parts, arm, at);
    node.position.set(...mount.at);
    node.visible = false;
    mount.parent.add(node);
    model.parts[`g_${name}`] = node;
  };
  for (const t of tools) hang(t, "armR", HAND, TOOLS[t]);
  for (const good of carries) hang(good, "armL", CARRY_AT, goodBoxes(good));
  if (tools.includes("rod")) { hang("line", "root", LINE_AT, BOBBER); hang("string", "root", [0, 0, 0], STRING_BOXES); }
  return Object.keys(model.parts).filter(k => k.startsWith("g_")).map(k => k.slice(2));
}

/**
 * Command. Sets the brightness of a gnome's gear from the world light (0..1).
 * @param {{gear?: THREE.MeshBasicMaterial}} model @param {number} light
 */
export function lightGear(model, light) { model.gear?.color.setScalar(light); }

const TIP = new THREE.Vector3(), END = new THREE.Vector3(), DIRECTION = new THREE.Vector3(), FORWARD = new THREE.Vector3(0, 0, -1);

/**
 * Command. Stretches the fishing line from the rod tip to the bobber (the string part: moved, turned and scaled in the gnome's own frame).
 * Call after the arm and rod are posed. Untested away from the browser (needs a model with world matrices).
 *
 * @param {Record<string, THREE.Object3D>} P - parts of a gnome model that has the rod gear (ensureGear)
 * @param {number} [drop] - blocks the water is below the angler's feet (0: level, as a gnome on a bank at the water's height); the bobber sits that far lower (the Frontier's anglers stand a block above the lake)
 */
export function aimLine(P, drop = 0) {
  P.g_line.position.y = LINE_AT[1] - drop;
  P.root.updateMatrixWorld(true);
  TIP.set(0, ROD_TIP_Y, 0); P.g_rod.localToWorld(TIP); P.root.worldToLocal(TIP);
  END.set(LINE_AT[0], LINE_AT[1] - drop, LINE_AT[2]); END.y += BOBBER_TOP;
  DIRECTION.subVectors(END, TIP);
  const length = DIRECTION.length();
  P.g_string.position.copy(TIP);
  P.g_string.quaternion.setFromUnitVectors(FORWARD, DIRECTION.divideScalar(length || 1));
  P.g_string.scale.z = length;
}
