/**
 * 3D voxel models of the front-line guns in the format of arsenal/gunsmith.js: boxes on a 16-unit grid (x from the back to the muzzle, y from
 * the top down, z across), the muzzle and case port, the sight line, moving parts and a reload rig. Four builders (rifle, pistol, pump gun,
 * tube) make the families from a few options, so the guns of one family share their silhouette and their reload motion and differ in
 * length, colour, magazine and fittings. Merged into gunsmith.js ARMORY.
 *
 * Boxes: `B(x0, y0, x1, y1, width, colour, zCentre)`.
 */

/** Pure function. One box: x and y extents on the grid, `w` units across the gun centred on `z`. @example B(0, 1, 2, 3, 2, "#000") // [0, 1, -1, 2, 3, 1, "#000"] */
const B = (x0, y0, x1, y1, w, color, z = 0) => [x0, y0, z - w / 2, x1, y1, z + w / 2, color];

const INK = "#2a2e36", STEEL = "#8a8e98", SPARK_TIP = "#ffb14a";
/** Rear sight: two posts with a notch between. */
const rearSight = (x, top, color, gap = 0.5) => [B(x, top, x + 0.7, top + 0.7, 0.45, color, -gap), B(x, top, x + 0.7, top + 0.7, 0.45, color, gap)];

/** Rifle hold during a reload (the camera-space turn that shows the hand's work), as the buzz gun's. */
const RIFLE_HOLD = {pos: [0.06, 0.2, -0.08], rot: [50, -50, -50]};
const PISTOL_HOLD = {pos: [0.06, 0.2, -0.08], rot: [50, -30, -50]};

/**
 * Pure function. Boxes of a model from named boxes: returns the box list and the index of each name, so parts can be listed by name.
 * @example named({a: B(0, 0, 1, 1, 1, "#000"), b: B(1, 0, 2, 1, 1, "#000")}).index.b // 1
 */
function named(spec) {
  const names = Object.keys(spec);
  return {boxes: names.map(n => spec[n]), index: Object.fromEntries(names.map((n, i) => [n, i]))};
}

/**
 * Pure function. A rifle family model. Options: body and metal colours, `length` (muzzle x), `stock` (x of the stock's back end), `guard` ([x0, x1]
 * of the handguard), `mag` ({x, drop, w, kind: "box"|"drum"}), `optic` ("none" | "scope" | "dot"), `suppressor`, `bipod`.
 */
function rifle(o) {
  const b = o.body, m = o.metal, top = 4.8, spec = {
    barrel: B(o.guard[1] - 1, 5.3, o.length - (o.suppressor ? 3.4 : 0), 6.1, 0.9, m),
    guard: B(o.guard[0], 5, o.guard[1], 7.2, 1.7, b),
    receiver: B(3, top, o.guard[0] + 2, 7.4, 1.9, "#3a3e46"),
    stock: B(o.stock, 5.5, 3.5, 9, 1.6, b),
    cheek: B(o.stock, 5, 3.5, 5.6, 1.2, b),
    grip: B(4.2, 7.4, 5.8, 10.6, 1.4, "#2e3238"),
    front: B(o.length - (o.suppressor ? 3.8 : 1.5), 4.3, o.length - (o.suppressor ? 3.2 : 0.9), 5.3, 0.4, INK),
    bolt: B(7.5, 4.2, 8.4, 4.8, 0.6, STEEL, 1.0),
    mag: o.mag.kind === "drum" ? B(o.mag.x, 7.2, o.mag.x + 3, 7.2 + o.mag.drop, 2.8, "#c88a3a") : B(o.mag.x, 7.2, o.mag.x + 1.6, 7.2 + o.mag.drop, o.mag.w ?? 1.4, INK),
  };
  if (o.suppressor) spec.can = B(o.length - 3.6, 4.9, o.length, 6.5, 1.5, "#2a2e36");
  if (o.optic === "scope") { spec.scopeTube = B(4, 3.0, 10.5, 4.3, 1.3, INK); spec.scopeBell = B(9.8, 2.7, 11.2, 4.6, 1.8, INK); spec.scopeEye = B(3.5, 2.9, 4.4, 4.5, 1.5, INK); spec.lens = B(11.15, 3, 11.3, 4.3, 1.1, "#7fb0d0"); }
  if (o.optic === "dot") { spec.dotBase = B(5, 4.1, 8, 4.8, 1.2, INK); spec.dot = B(5.2, 3.2, 7.8, 4.1, 1.3, "#2a3a46"); spec.dotGlass = B(7.7, 3.3, 7.9, 4.1, 1.1, "#ff6a5a"); }
  if (o.bipod) { spec.legL = B(o.length - 4, 7.2, o.length - 3.4, 10.5, 0.4, STEEL, -1.4); spec.legR = B(o.length - 4, 7.2, o.length - 3.4, 10.5, 0.4, STEEL, 1.4); }
  const {boxes, index} = named(spec);
  const sight = o.optic === "scope" ? 3.6 : o.optic === "dot" ? 3.6 : 4.3;
  return {rear: o.optic === "none" || !o.optic ? 4.5 : 4, muzzle: [o.length, 5.7], port: [7, 5.2], sight, boxes: [...boxes, ...(o.optic ? [] : rearSight(4.5, 4.1, INK))],
    parts: {mag: [index.mag], bolt: [index.bolt]}, pivots: {},
    rig: {hold: RIFLE_HOLD, kind: "mag", out: 0.15, in: 0.62, rack: {part: "bolt", at: 0.84, d: [-2, 0, 0], empty: true}}, after: o.auto ? null : {part: "bolt", from: 0.1, to: 0.4, d: [-2, 0, 0]}, carry: null};
}

/** Pure function. A pistol family model: slide over a frame, a grip, a magazine; options: colours, `length` (muzzle x), `suppressor`, `big`. */
function pistol(o) {
  const t = o.big ? 1.2 : 1, spec = {
    slide: B(4, 4, o.length - (o.suppressor ? 3.6 : 1), 6.5, 2.2 * t, o.body),
    frame: B(5, 6.5, 13, 7.5, 2 * t, o.grip),
    grip: B(4.5, 7.5, 7.5, 12.5, 2 * t, o.grip),
    panel: B(4.8, 8, 7.2, 12, 2.3 * t, "#3a3026"),
    mag: B(5, 11.8, 7, 13.4, 1.6, INK),
    guard: B(7.5, 7.5, 10, 8, 0.8, o.grip),
    sightF: B(o.length - (o.suppressor ? 4.2 : 1.6), 3.3, o.length - (o.suppressor ? 3.6 : 1), 4, 0.5, INK),
  };
  if (o.suppressor) spec.can = B(o.length - 3.8, 4.1, o.length, 6.1, 1.6, "#2a2e36");
  const {boxes, index} = named(spec);
  return {rear: 4.3, muzzle: [o.length, 5.2], port: [10, 4.4], sight: 3.3, boxes: [...boxes, ...rearSight(4.3, 3.3, INK)], parts: {slide: [index.slide], mag: [index.mag]}, pivots: {},
    rig: {hold: PISTOL_HOLD, kind: "mag", out: 0.13, in: 0.64, rack: {part: "slide", at: 0.84, d: [-2.5, 0, 0], empty: true}}, after: {part: "slide", from: 0, to: 0.08, d: [-2, 0, 0]}, carry: null};
}

/** Shells the off hand carries. */
const SHELL = [B(-1.2, -0.5, 1.2, 0.5, 1, "#c8463a"), B(-1.6, -0.55, -1.2, 0.55, 1.1, "#c8a040")];

/** Pure function. A shotgun family model: pump (`pump: true`) or two barrels over each other; options: colours, `length`, `stock` (x of the back end), `short`. */
function shotgun(o) {
  const spec = {
    barrel: B(o.short ? 6 : 5, 5, o.length, 6.4, 1.4, o.metal),
    barrel2: B(o.short ? 6 : 5, 6.4, o.length, 7.6, 1.4, o.metal),
    action: B(3, 5, 7, 8, 2, o.metal),
    stock: B(o.stock, 6, 3, 9.5, 1.8, o.body),
    heel: B(o.stock, 9.5, o.stock + 2, 11, 1.8, o.body),
    grip: B(2.5, 7.5, 4, 10, 1.6, o.body),
    bead: B(o.length - 0.8, 4.4, o.length - 0.2, 5, 0.6, "#e8e0c8"),
    pump: B(o.short ? 9 : 8.5, 7.4, 13, 8.6, 2, o.body),
  };
  const {boxes, index} = named(spec);
  return {rear: 3.2, muzzle: [o.length, 5.7], port: [5.5, 5.6], sight: 4.4, boxes: [...boxes, ...rearSight(3.2, 4.4, o.metal, 0.4)], parts: {pump: [index.pump]}, pivots: {},
    rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, 0, -50]}, kind: "shells", load: [5.5, 8]}, after: {part: "pump", from: 0.36, to: 0.62, d: [-2.5, 0, 0]}, carry: SHELL};
}

/** Pure function. A tube launcher model: a fat tube, a rear flare, two grips, a sight box, the round's nose; options: colours, `girth` (width), `nose` colour. */
function tube(o) {
  const w = o.girth, spec = {
    tube: B(1, 4.5, 16, 8.5, w, o.body),
    ring: B(15, 4.2, 16, 8.8, w + 0.3, o.metal),
    flare: B(0, 4.2, 1.5, 8.8, w + 0.3, "#3a4030"),
    grip: B(6, 8.5, 7.8, 12, 1.6, INK),
    grip2: B(10, 8.5, 11.5, 11, 1.6, INK),
    sightBox: B(5, 3, 7.5, 4.5, 1, INK),
    sightPost: B(12, 3, 12.6, 4.5, 0.5, INK),
    nose: B(15.5, 5.3, 16.4, 7.7, w - 1.4, o.nose),
  };
  const {boxes, index} = named(spec);
  return {rear: 5, muzzle: [16.4, 6.5], port: null, sight: 3, boxes, parts: {nose: [index.nose]}, pivots: {},
    rig: {hold: {pos: [0.06, 0.2, 0.02], rot: [50, -50, 0]}, kind: "tube", in: 0.5, axis: 6.5, length: 8}, after: null,
    carry: [B(0, -1, 7, 1, 2, o.body), B(7, -1, 8.4, 1, 1.6, o.nose)]};
}

/** Pure function. A flamethrower model: a fuel tank, a hose and a nozzle with a pilot flame. */
function flamethrower() {
  const spec = {
    tank: B(1, 4, 6, 9, 3, "#b8463a"), tankBand: B(1, 6, 6, 7, 3.2, "#3a3e48"), valve: B(2.5, 3.2, 4.5, 4, 1.4, "#c4c8cc"),
    body: B(6, 5.5, 11, 7.5, 1.8, "#4a4e58"), nozzle: B(11, 5.8, 16, 7.2, 1.2, "#c4c8cc"), tip: B(15, 5.5, 16, 7.5, 1.6, INK), pilot: B(15.4, 4.5, 16, 5.5, 0.6, SPARK_TIP),
    grip: B(7, 7.5, 8.8, 11, 1.5, INK), hose: B(4, 7, 7, 7.6, 0.6, "#2a2e36"), mag: B(8.5, 7.5, 10.5, 10, 1.4, "#c88a3a"),
  };
  const {boxes, index} = named(spec);
  return {rear: 5, muzzle: [16, 6.5], port: null, sight: 4.4, boxes: [...boxes, ...rearSight(6, 4.6, INK)], parts: {mag: [index.mag]}, pivots: {},
    rig: {hold: RIFLE_HOLD, kind: "mag", out: 0.2, in: 0.62}, after: null, carry: null};
}

/** Pure function. A bow model: a grip, two limbs swept forward in steps, a string between the tips and a nocked arrow; options: colours, `reach` (how far the tips sweep forward). */
function bow(o) {
  const r = o.reach, spec = {
    grip: B(5.4, 5, 7, 8, 1.4, o.grip),
    // limbs, string and arrow were thin enough to vanish at a distance (a hunter seen from the follow camera read as holding a stick): the same centres, 1.9 units wide, a 0.6 string, a 0.7 shaft; not approved by owner
    limbUp1: B(5.55, 3.4, 7.45, 5, 1.2, o.wood), limbUp2: B(6.25, 1.8, 8.15, 3.4, 1.1, o.wood), limbUp3: B(6.95 + r / 3, 0.2, 8.85 + r / 3, 1.8, 1, o.wood),
    limbDown1: B(5.55, 8, 7.45, 9.6, 1.2, o.wood), limbDown2: B(6.25, 9.6, 8.15, 11.2, 1.1, o.wood), limbDown3: B(6.95 + r / 3, 11.2, 8.85 + r / 3, 12.8, 1, o.wood),
    string: B(7.85 + r / 3, 0.4, 8.45 + r / 3, 12.6, 0.4, "#e8e0c8"),
    shaft: B(1.5, 6.2, 12, 6.9, 0.7, "#c8b080"), head: B(12, 6, 13.4, 7.1, 1.1, "#c4c8cc"), fletch: B(1.5, 5.9, 3, 7.3, 1.1, "#d8d0b0"),
  };
  const {boxes, index} = named(spec);
  return {rear: 2, muzzle: [13.4, 6.6], port: null, sight: 5.6, boxes, parts: {mag: [index.shaft, index.head, index.fletch]}, pivots: {},
    rig: {hold: PISTOL_HOLD, kind: "mag", out: 0.2, in: 0.6}, after: null, carry: null};
}

/** Pure function. A crossbow model: a stock, a wide prod across the front with a string, a bolt in the groove, a trigger; options: colours, `repeater` (a box of bolts on top). */
function crossbow(o) {
  const spec = {
    stock: B(0, 6, 11, 7.6, 1.6, o.wood), butt: B(0, 6, 3, 9.5, 1.8, o.wood), grip: B(3.5, 7.6, 5, 10.5, 1.4, o.grip), trigger: B(5.2, 7.6, 5.8, 9, 0.5, INK),
    prod: B(9, 5.4, 10.4, 6.4, 11, o.metal), tipL: B(8.2, 5.4, 9, 6.4, 1, o.metal, -5.6), tipR: B(8.2, 5.4, 9, 6.4, 1, o.metal, 5.6),
    string: B(7.4, 5.8, 7.7, 6.1, 11, "#e8e0c8"), rail: B(7, 5.6, 14.5, 6, 0.8, INK), bolt: B(4, 5.3, 14.5, 5.7, 0.5, "#c8b080"), tip: B(14.5, 5.1, 15.8, 5.9, 0.9, "#c4c8cc"),
    foot: B(12, 7.6, 14, 8.4, 1.2, o.metal),
  };
  if (o.repeater) spec.box = B(4.5, 3.6, 11, 5.4, 2, "#3a3e46");
  const {boxes, index} = named(spec);
  return {rear: 3, muzzle: [15.8, 5.5], port: null, sight: 4.6, boxes, parts: {mag: [index.bolt, index.tip]}, pivots: {},
    rig: {hold: RIFLE_HOLD, kind: "mag", out: 0.15, in: 0.6}, after: null, carry: null};
}

/** Pure function. A minigun model: a ring of six barrels (drawn as a block of four with a clamp), a motor housing, an ammo box with a belt, a spade grip; `body` colour. */
function minigun(o) {
  const spec = {
    barrelA: B(7, 4.4, 16, 5.6, 1, o.metal, -0.9), barrelB: B(7, 4.4, 16, 5.6, 1, o.metal, 0.9), barrelC: B(7, 6, 16, 7.2, 1, o.metal, -0.9), barrelD: B(7, 6, 16, 7.2, 1, o.metal, 0.9),
    clamp: B(12.5, 4.2, 13.5, 7.4, 3.2, INK), muzzleRing: B(15.4, 4.3, 16.4, 7.3, 3, INK),
    housing: B(2.5, 4, 8, 7.8, 3.2, o.body), motor: B(0, 4.6, 2.5, 7.2, 2.4, INK),
    box: B(4, 7.8, 9, 12.2, 3, "#c88a3a"), belt: B(3, 5, 4, 8, 0.8, "#c8a040"),
    gripFront: B(9, 7.8, 10.2, 10.8, 1.2, INK), gripRear: B(3, 3.2, 4.2, 4, 3.6, INK),
  };
  const {boxes, index} = named(spec);
  return {rear: 4, muzzle: [16.4, 5.8], port: null, sight: 3.4, boxes, parts: {mag: [index.box]}, pivots: {},
    rig: {hold: RIFLE_HOLD, kind: "mag", out: 0.2, in: 0.62}, after: null, carry: null};
}

/** Models by item key. */
export const WEAPON_MODELS = {
  assault_rifle: rifle({body: "#4a5240", metal: "#7a7e88", length: 16, stock: 0, guard: [7, 12], mag: {x: 6.5, drop: 4.4}, optic: "dot", auto: true}),
  carbine: rifle({body: "#6a5a3a", metal: "#8a8e98", length: 15, stock: 1, guard: [7, 11.5], mag: {x: 6.5, drop: 4}, optic: "none", auto: true}),
  battle_rifle: rifle({body: "#5a4a30", metal: "#6a6e78", length: 16, stock: 0, guard: [7, 12], mag: {x: 6.5, drop: 3.6, w: 1.6}, optic: "none"}),
  marksman_rifle: rifle({body: "#4a4a42", metal: "#9aa4b4", length: 16, stock: 0, guard: [7, 12], mag: {x: 6.5, drop: 3}, optic: "scope"}),
  squad_automatic: rifle({body: "#4a4a3a", metal: "#8a8e98", length: 16, stock: 0, guard: [6.5, 12], mag: {x: 6.2, drop: 4, kind: "drum"}, optic: "dot", bipod: true, auto: true}),
  light_machine_gun: rifle({body: "#3a4238", metal: "#8a8e98", length: 16, stock: 0, guard: [6.5, 12.5], mag: {x: 6, drop: 5, kind: "drum"}, optic: "none", bipod: true, auto: true}),
  suppressed_smg: rifle({body: "#32363e", metal: "#5a5e68", length: 16, stock: 2, guard: [7, 11], mag: {x: 7, drop: 5}, optic: "none", suppressor: true, auto: true}),
  suppressed_sniper: rifle({body: "#2e3a32", metal: "#6a6e78", length: 16, stock: 0, guard: [7, 11.5], mag: {x: 6.5, drop: 3}, optic: "scope", suppressor: true}),
  anti_materiel_rifle: rifle({body: "#4a5a4a", metal: "#8a94a4", length: 16, stock: 0, guard: [6, 12], mag: {x: 7, drop: 3.4, w: 1.8}, optic: "scope", bipod: true}),
  railgun: rifle({body: "#3a8aa8", metal: "#d4eaf4", length: 16, stock: 0, guard: [6, 13], mag: {x: 6.5, drop: 3.4}, optic: "dot"}),
  suppressed_pistol: pistol({body: "#3a3d46", grip: "#2a2e36", length: 14.5, suppressor: true}),
  machine_pistol: pistol({body: "#4a4e58", grip: "#3a3d46", length: 13}),
  magnum_pistol: pistol({body: "#6a6e78", grip: "#8a6a3e", length: 15, big: true}),
  combat_shotgun: shotgun({body: "#3a3e46", metal: "#7a7e88", length: 16, stock: 0}),
  trench_gun: shotgun({body: "#5a4630", metal: "#6a6e78", length: 16, stock: 0}),
  double_barrel: {...shotgun({body: "#7a5a3a", metal: "#9aa0a8", length: 15.5, stock: 0}), parts: {}, rig: {hold: {pos: [0, 0.2, -0.08], rot: [50, 0, -50]}, kind: "shells", load: [5.5, 8]}, after: null},
  sawed_off: {...shotgun({body: "#7a5a3a", metal: "#8a8e98", length: 12, stock: 1, short: true}), parts: {}, after: null},
  flamethrower: flamethrower(),
  grenade_machine_gun: tube({body: "#3a4a38", metal: "#8a8e98", girth: 3.2, nose: "#6a8a4a"}),
  repeater_rockets: tube({body: "#4a5a3a", metal: "#d4d8dc", girth: 3.8, nose: "#d4d8dc"}),
  bunker_buster: tube({body: "#6a6a3a", metal: "#c8ccd4", girth: 4.4, nose: "#b8a24a"}),
  field_mortar: tube({body: "#5a6240", metal: "#8a8e98", girth: 3.4, nose: "#8a8a4a"}),
  // the energy guns reuse the families in glowing colours
  pulse_pistol: pistol({body: "#3a8aa0", grip: "#2a3a44", length: 13}),
  arc_rifle: rifle({body: "#2a5a78", metal: "#9ad8f0", length: 16, stock: 0, guard: [7, 12], mag: {x: 6.5, drop: 3.4, w: 1.6}, optic: "dot", auto: true}),
  storm_caster: shotgun({body: "#4a3a78", metal: "#b8a0f0", length: 15, stock: 0}),
  plasma_rifle: rifle({body: "#2a6a60", metal: "#a8f0d8", length: 16, stock: 0, guard: [6, 12.5], mag: {x: 6, drop: 4.4, kind: "drum"}, optic: "none"}),
  ion_cannon: tube({body: "#3a3a78", metal: "#8ad8f0", girth: 4, nose: "#8ad8f0"}),
  minigun: minigun({body: "#4a4e58", metal: "#8a8e98"}),
  hunting_bow: bow({wood: "#7a5a32", grip: "#3a2a1a", reach: 0}),
  longbow: bow({wood: "#5a3a1a", grip: "#2a1a0a", reach: 1.5}),
  repeater_crossbow: crossbow({wood: "#4a4e48", grip: "#2a2e36", metal: "#9a9ea8", repeater: true}),
  heavy_crossbow: crossbow({wood: "#3a3a40", grip: "#2a2e36", metal: "#b8bcc4"}),
};
