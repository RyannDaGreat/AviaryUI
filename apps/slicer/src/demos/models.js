/**
 * Demo models, all original, all closed manifold solids with outward counter-clockwise faces. Local coordinates: lowest point at z = 0,
 * XY bounding box centred on (0, 0), millimetres. Each generator returns a Float32Array triangle soup (9 floats per triangle).
 */
import {centerXY, dropToBed} from "../formats/mesh.js";
import {
  extrudePolygonWithHoles, loftSolid, revolveProfile, stackTree, circlePolygon, rectPolygon, roundedRectPolygon, scalePolygon, rotatePolygon,
} from "./solids.js";

export {extrudePolygonWithHoles, loftSolid, revolveProfile, stackTree};

/** Pure function. Places a soup on the bed: XY centred, lowest point at z = 0. */
const onBed = soup => dropToBed(centerXY(soup));

// ---- calibration cube ----
const CUBE_SIZE_MM = 20;
/** Chamfer of the vertical edges, as a fraction of the cube size. */
const CUBE_CORNER_CUT = 0.075;
/** Bottom chamfer (reduces elephant foot visually) and top chamfer, as fractions of the cube size. */
const CUBE_BOTTOM_CHAMFER = 0.04;
const CUBE_TOP_CHAMFER = 0.12;
/** Through-hole diameter as a fraction of the cube size, and its polygon resolution. */
const CUBE_HOLE_FRACTION = 0.3;
const CUBE_HOLE_SEGMENTS = 48;

/**
 * Pure function. Octagon: a square of side `size` centred on the origin with its four corners cut by `cut`.
 * @example squareWithCutCorners(10, 1).length // 8
 */
function squareWithCutCorners(size, cut) {
  const h = size / 2;
  return [[-h + cut, -h], [h - cut, -h], [h, -h + cut], [h, h - cut], [h - cut, h], [-h + cut, h], [-h, h - cut], [-h, -h + cut]];
}

/**
 * Pure function. Calibration cube: chamfered vertical edges, small chamfer at the bottom, large chamfer at the top, and a round hole straight
 * through it along Z.
 * @param {number} [size] edge length in mm
 * @returns {Float32Array} (9n)
 * @example calibrationCube(20) // 20 x 20 x 20 mm, volume a little under 8000 mm3
 */
export function calibrationCube(size = CUBE_SIZE_MM) {
  const base = squareWithCutCorners(size, size * CUBE_CORNER_CUT);
  const bottom = size * CUBE_BOTTOM_CHAMFER, top = size * CUBE_TOP_CHAMFER;
  const shrink = inset => scalePolygon(base, 1 - 2 * inset / size, 1 - 2 * inset / size);
  const sections = [
    {z: 0, polygon: shrink(bottom)},
    {z: bottom, polygon: base},
    {z: size - top, polygon: base},
    {z: size, polygon: shrink(top)},
  ];
  return onBed(loftSolid(sections, [circlePolygon(0, 0, size * CUBE_HOLE_FRACTION / 2, CUBE_HOLE_SEGMENTS)]));
}

// ---- vase ----
const VASE_SEGMENTS = 72;
const VASE_SAMPLES_PER_SPAN = 6;
/** Control points of the vase profile as [radius, height] in mm: foot, belly, waist, flared lip. */
const VASE_CONTROLS = [[15, 0], [17, 4], [26, 14], [30.5, 26], [27, 38], [17, 50], [12.5, 58], [15.5, 64], [21, 70]];

/**
 * Pure function. Uniform Catmull-Rom spline through points (end points are duplicated as phantom neighbours).
 * @param {number[][]} points control points
 * @param {number} samplesPerSpan samples per span (>= 1)
 * @returns {number[][]} sampled points, including the last control point
 * @example catmullRom([[0, 0], [1, 1], [2, 0]], 4).length // 9
 */
export function catmullRom(points, samplesPerSpan) {
  const out = [];
  const at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i + 1 < points.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < samplesPerSpan; s++) {
      const t = s / samplesPerSpan, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Pure function. Vase as a SOLID of revolution (about 61 mm wide, 70 mm tall): flat bottom, round belly, narrow waist, flared lip, flat top.
 * Meant for vase mode, which prints only the outer wall as a spiral.
 * @returns {Float32Array} (9n)
 * @example vase() // closed solid, 70 mm tall
 */
export function vase() {
  const wall = catmullRom(VASE_CONTROLS, VASE_SAMPLES_PER_SPAN);
  const top = VASE_CONTROLS[VASE_CONTROLS.length - 1][1];
  return onBed(revolveProfile([[0, 0], ...wall, [0, top]], VASE_SEGMENTS));
}

// ---- bracket ----
const BRACKET_BASE = {x0: -36, y0: -24, x1: 10, y1: 24, corner: 4, height: 6};
const BRACKET_COLUMN = {x0: -14, y0: -13, x1: -4, y1: 13, height: 34};
const BRACKET_ARM = {x0: -20, y0: -20, x1: 50, y1: 20, corner: 6, height: 6};
const BRACKET_ARC_POINTS = 6;
const BRACKET_BOLT_DIAMETER = 6.5;
const BRACKET_BOLT_SEGMENTS = 28;
/** Start angle of the bolt hole circles: keeps their points off the horizontal lines of neighbouring outlines (ear clipping needs that). */
const BRACKET_BOLT_PHASE = 0.2;
/** Bolt hole centres: two in the foot, left of the column; two in the arm, out over the air. */
const BRACKET_FOOT_BOLTS = [[-26, -15], [-26, 15]];
const BRACKET_ARM_BOLTS = [[24, 0], [42, 0]];

/**
 * Pure function. Shelf bracket: a foot plate on the bed, a column, and a long arm that overhangs about 54 mm to the +X side (needs support),
 * four bolt holes (two in the foot, two in the arm).
 * @returns {Float32Array} (9n)
 * @example bracket() // about 86 x 48 x 46 mm
 */
export function bracket() {
  const bolt = ([x, y]) => circlePolygon(x, y, BRACKET_BOLT_DIAMETER / 2, BRACKET_BOLT_SEGMENTS, BRACKET_BOLT_PHASE);
  const arm = {
    polygon: roundedRectPolygon(BRACKET_ARM.x0, BRACKET_ARM.y0, BRACKET_ARM.x1, BRACKET_ARM.y1, BRACKET_ARM.corner, BRACKET_ARC_POINTS),
    holes: BRACKET_ARM_BOLTS.map(bolt),
    height: BRACKET_ARM.height,
  };
  const column = {polygon: rectPolygon(BRACKET_COLUMN.x0, BRACKET_COLUMN.y0, BRACKET_COLUMN.x1, BRACKET_COLUMN.y1), height: BRACKET_COLUMN.height, children: [arm]};
  const base = {
    polygon: roundedRectPolygon(BRACKET_BASE.x0, BRACKET_BASE.y0, BRACKET_BASE.x1, BRACKET_BASE.y1, BRACKET_BASE.corner, BRACKET_ARC_POINTS),
    holes: BRACKET_FOOT_BOLTS.map(bolt),
    height: BRACKET_BASE.height,
    children: [column],
  };
  return onBed(stackTree(base));
}

// ---- gear ----
const GEAR_MODULE_MM = 2.5;
const GEAR_THICKNESS_MM = 8;
const GEAR_BORE_RADIUS = 4.5;
const GEAR_BORE_SEGMENTS = 28;
/** Tooth shape as fractions of the angular pitch (2 pi / teeth): half width at the root and at the tip. */
const GEAR_ROOT_HALF = 0.28;
const GEAR_TIP_HALF = 0.11;
/** Points along each tooth flank (root to tip) and the exponent that bends the flank like an involute. */
const GEAR_FLANK_POINTS = 5;
const GEAR_FLANK_BEND = 1.4;
const GEAR_ADDENDUM = 1;
const GEAR_DEDENDUM = 1.25;
/** Lightening holes: how many, the largest radius, and the smallest root radius of a gear that still gets them. */
const GEAR_LIGHT_HOLES = 5;
const GEAR_LIGHT_HOLE_MAX_RADIUS = 3.4;
const GEAR_LIGHT_HOLE_SEGMENTS = 22;
const GEAR_MIN_TEETH_FOR_HOLES = 12;
/** Below this the root circle (module 2.5) is not much bigger than the 4.5 mm bore and the wall would vanish. */
const GEAR_MIN_TEETH = 8;
/** Start angle (radians) of the hole circles: breaks the mirror symmetry with the tooth outline, which ear clipping cannot triangulate cleanly. */
const GEAR_HOLE_PHASE = 0.137;

/**
 * Pure function. Outline of a spur gear, counter-clockwise: for each tooth a root point, a bent flank up to the tip, the tip, the flank down,
 * and one point on the root circle between teeth.
 * @param {number} teeth tooth count (>= 8)
 * @returns {number[][]} [[x, y], ...]
 * @example gearOutline(16).length // 16 * (2 * 5 + 1)
 */
export function gearOutline(teeth) {
  if (teeth < GEAR_MIN_TEETH) throw new Error(`gear needs at least ${GEAR_MIN_TEETH} teeth`);
  const pitchRadius = GEAR_MODULE_MM * teeth / 2;
  const rootR = pitchRadius - GEAR_DEDENDUM * GEAR_MODULE_MM, tipR = pitchRadius + GEAR_ADDENDUM * GEAR_MODULE_MM;
  const pitch = 2 * Math.PI / teeth;
  const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const flank = s => [rootR + (tipR - rootR) * s, GEAR_ROOT_HALF * pitch + (GEAR_TIP_HALF - GEAR_ROOT_HALF) * pitch * s ** GEAR_FLANK_BEND];
  const sValues = Array.from({length: GEAR_FLANK_POINTS}, (_, i) => i / (GEAR_FLANK_POINTS - 1));
  const out = [];
  for (let k = 0; k < teeth; k++) {
    const centre = k * pitch;
    for (const s of sValues) { const [r, half] = flank(s); out.push(polar(r, centre - half)); }
    for (const s of [...sValues].reverse()) { const [r, half] = flank(s); out.push(polar(r, centre + half)); }
    out.push(polar(rootR, centre + pitch / 2));
  }
  return out;
}

/**
 * Pure function. Spur gear (module 2.5 mm, 8 mm thick) with a centre bore and, from 12 teeth up, five lightening holes.
 * @param {number} [teeth] tooth count
 * @returns {Float32Array} (9n)
 * @example gear(16) // about 45 mm across
 */
export function gear(teeth = 16) {
  const rootR = GEAR_MODULE_MM * teeth / 2 - GEAR_DEDENDUM * GEAR_MODULE_MM;
  const holes = [circlePolygon(0, 0, GEAR_BORE_RADIUS, GEAR_BORE_SEGMENTS, GEAR_HOLE_PHASE)];
  if (teeth >= GEAR_MIN_TEETH_FOR_HOLES) {
    const ringR = (rootR + GEAR_BORE_RADIUS) / 2;
    const holeR = Math.min(GEAR_LIGHT_HOLE_MAX_RADIUS, (rootR - GEAR_BORE_RADIUS) / 4);
    for (let i = 0; i < GEAR_LIGHT_HOLES; i++) {
      const a = 2 * Math.PI * (i + 0.5) / GEAR_LIGHT_HOLES;
      holes.push(circlePolygon(ringR * Math.cos(a), ringR * Math.sin(a), holeR, GEAR_LIGHT_HOLE_SEGMENTS, GEAR_HOLE_PHASE + a));
    }
  }
  return onBed(extrudePolygonWithHoles(gearOutline(teeth), holes, 0, GEAR_THICKNESS_MM));
}

// ---- torus ----
const TORUS_MAJOR_RADIUS = 18;
const TORUS_MINOR_RADIUS = 7;
/** Half width of the flat ring cut at the bottom so the torus has a real contact area with the bed. */
const TORUS_FLAT_HALF_WIDTH = 4;
const TORUS_RING_SEGMENTS = 72;
const TORUS_TUBE_SEGMENTS = 36;

/**
 * Pure function. Torus (outer diameter 50 mm) with its bottom cut flat so it sits on the bed with a 8 mm wide ring.
 * @returns {Float32Array} (9n)
 * @example torus() // about 50 x 50 x 12.7 mm
 */
export function torus() {
  const R = TORUS_MAJOR_RADIUS, r = TORUS_MINOR_RADIUS, w = TORUS_FLAT_HALF_WIDTH;
  const centreZ = Math.sqrt(r * r - w * w);
  const gamma = Math.atan2(centreZ, w);
  const profile = Array.from({length: TORUS_TUBE_SEGMENTS + 1}, (_, i) => {
    const phi = -gamma + (Math.PI + 2 * gamma) * i / TORUS_TUBE_SEGMENTS;
    return [R + r * Math.cos(phi), centreZ + r * Math.sin(phi)];
  });
  profile[0] = [R + w, 0];
  profile[TORUS_TUBE_SEGMENTS] = [R - w, 0];
  return onBed(revolveProfile(profile, TORUS_RING_SEGMENTS, true));
}

// ---- tugboat ----
const TUG_LENGTH = 84;
const TUG_BEAM = 30;
const TUG_HULL_HEIGHT = 9;
const TUG_HULL_SAMPLES = 22;
/** Keel narrowing: the hull bottom is this fraction of the deck outline in x and y. */
const TUG_KEEL_SCALE = [0.8, 0.62];
const TUG_DECK_SCALE = [0.93, 0.88];
const TUG_DECK_HEIGHT = 2;
const TUG_STERN_BEAM_FRACTION = 0.84;
const TUG_BEAM_PEAK_U = 0.5;
const TUG_BOW_SHARPNESS = 0.7;
const TUG_CABIN = {x0: -30, y0: -9, x1: 8, y1: 9, corner: 3, height: 12};
const TUG_WHEELHOUSE = {x0: -19, y0: -7, x1: 3, y1: 7, corner: 2.5, height: 9};
const TUG_ROOF = {x0: -22, y0: -9.5, x1: 6, y1: 9.5, corner: 3, height: 1.5};
const TUG_CHIMNEY = {x: -25, radius: 3, capRadius: 3.8, height: 16, capHeight: 1.5};
const TUG_MAST = {x: 30, radius: 1.2, height: 14};
const TUG_ARC_POINTS = 4;
const TUG_ROUND_SEGMENTS = 20;

/**
 * Pure function. Half beam of the hull at fraction u (0 = stern, 1 = bow tip), as a fraction of the full beam / 2: blunt stern, full beam at
 * TUG_BEAM_PEAK_U, curved to a point at the bow.
 * @param {number} u 0..1
 * @returns {number} 0..1
 * @example hullHalfBeam(0.5) // 1
 * @example hullHalfBeam(1) // 0
 */
export function hullHalfBeam(u) {
  if (u <= TUG_BEAM_PEAK_U) return TUG_STERN_BEAM_FRACTION + (1 - TUG_STERN_BEAM_FRACTION) * Math.sin(Math.PI / 2 * u / TUG_BEAM_PEAK_U);
  return Math.cos(Math.PI / 2 * (u - TUG_BEAM_PEAK_U) / (1 - TUG_BEAM_PEAK_U)) ** TUG_BOW_SHARPNESS;
}

/**
 * Pure function. Counter-clockwise plan outline of a tugboat hull, bow towards +X: along the -Y side from stern to bow, the bow point, back
 * along the +Y side (the flat stern is the closing edge).
 * @returns {number[][]}
 * @example tugHullOutline().length // 2 * 22 - 1 + 1
 */
export function tugHullOutline() {
  const at = (u, side) => [-TUG_LENGTH / 2 + TUG_LENGTH * u, side * TUG_BEAM / 2 * hullHalfBeam(u)];
  const us = Array.from({length: TUG_HULL_SAMPLES + 1}, (_, i) => i / TUG_HULL_SAMPLES);
  return [...us.map(u => at(u, -1)), ...us.slice(1, -1).reverse().map(u => at(u, 1))];
}

/**
 * Pure function. Small tug-boat: tapered hull with a pointed bow, deck, cabin, wheelhouse with a wide roof, red-band chimney and a mast.
 * @returns {Float32Array} (9n)
 * @example tugboat() // about 84 x 30 x 40 mm
 */
export function tugboat() {
  const hull = tugHullOutline();
  const rect = r => roundedRectPolygon(r.x0, r.y0, r.x1, r.y1, r.corner, TUG_ARC_POINTS);
  const chimney = {
    polygon: circlePolygon(TUG_CHIMNEY.x, 0, TUG_CHIMNEY.radius, TUG_ROUND_SEGMENTS),
    height: TUG_CHIMNEY.height,
    children: [{polygon: circlePolygon(TUG_CHIMNEY.x, 0, TUG_CHIMNEY.capRadius, TUG_ROUND_SEGMENTS), height: TUG_CHIMNEY.capHeight}],
  };
  const roof = {polygon: rect(TUG_ROOF), height: TUG_ROOF.height};
  const wheelhouse = {polygon: rect(TUG_WHEELHOUSE), height: TUG_WHEELHOUSE.height, children: [roof]};
  const cabin = {polygon: rect(TUG_CABIN), height: TUG_CABIN.height, children: [wheelhouse, chimney]};
  const mast = {polygon: circlePolygon(TUG_MAST.x, 0, TUG_MAST.radius, TUG_ROUND_SEGMENTS), height: TUG_MAST.height};
  const deck = {polygon: scalePolygon(hull, ...TUG_DECK_SCALE), height: TUG_DECK_HEIGHT, children: [cabin, mast]};
  const body = {polygon: scalePolygon(hull, ...TUG_KEEL_SCALE), top: hull, height: TUG_HULL_HEIGHT, children: [deck]};
  return onBed(stackTree(body));
}

// ---- plaque with pillars ----
const PLAQUE_HALF = [36, 24];
const PLAQUE_CORNER = 5;
const PLAQUE_THICKNESS = 3;
const PLAQUE_COLUMNS = 7;
const PLAQUE_ROWS = 4;
const PLAQUE_PITCH = 9;
const PLAQUE_PILLAR_RADIUS = 3.2;
const PLAQUE_PILLAR_SEGMENTS = 20;
const PLAQUE_BASE_PILLAR_HEIGHT = 2;
const PLAQUE_HEIGHT_STEP = 1.5;
const PLAQUE_HEIGHT_LEVELS = 7;
/** Pillars taller than this get a smaller second step on top. */
const PLAQUE_STEPPED_ABOVE = 8;
const PLAQUE_STEP_RADIUS = 1.5;
const PLAQUE_STEP_HEIGHT = 2;
const PLAQUE_ARC_POINTS = 6;
/** Every pillar is turned by a different angle (radians) so no two outlines share a horizontal or vertical line: ear clipping needs that. */
const PLAQUE_PHASE_STEP = 0.137;

/**
 * Pure function. Plaque: a rounded plate carrying a 7 x 4 grid of pillars whose heights vary (round and square pillars alternate; the tall
 * ones have a stepped top). Good for testing layer-by-layer island changes, top layers and travel.
 * @returns {Float32Array} (9n)
 * @example plaque() // 72 x 48 mm, up to about 17 mm tall
 */
export function plaque() {
  const pillars = [];
  for (let i = 0; i < PLAQUE_COLUMNS; i++) {
    for (let j = 0; j < PLAQUE_ROWS; j++) {
      const x = (i - (PLAQUE_COLUMNS - 1) / 2) * PLAQUE_PITCH, y = (j - (PLAQUE_ROWS - 1) / 2) * PLAQUE_PITCH;
      const r = PLAQUE_PILLAR_RADIUS;
      const height = PLAQUE_BASE_PILLAR_HEIGHT + PLAQUE_HEIGHT_STEP * ((i * 3 + j * 5 + i * j) % PLAQUE_HEIGHT_LEVELS);
      const phase = PLAQUE_PHASE_STEP * (i * PLAQUE_ROWS + j + 1);
      const polygon = (i + j) % 2 === 0 ? circlePolygon(x, y, r, PLAQUE_PILLAR_SEGMENTS, phase) : rotatePolygon(rectPolygon(x - r, y - r, x + r, y + r), phase, x, y);
      const children = height > PLAQUE_STEPPED_ABOVE ? [{polygon: circlePolygon(x, y, PLAQUE_STEP_RADIUS, PLAQUE_PILLAR_SEGMENTS, phase), height: PLAQUE_STEP_HEIGHT}] : [];
      pillars.push({polygon, height, children});
    }
  }
  const [hx, hy] = PLAQUE_HALF;
  return onBed(stackTree({polygon: roundedRectPolygon(-hx, -hy, hx, hy, PLAQUE_CORNER, PLAQUE_ARC_POINTS), height: PLAQUE_THICKNESS, children: pillars}));
}

// ---- registry ----

/**
 * Registry of the demo models: id -> {title, make}. `make(...args)` returns the soup.
 * @type {Record<string, {title: string, make: (...args: any[]) => Float32Array}>}
 */
export const DEMO_MODELS = {
  cube: {title: "Calibration cube", make: calibrationCube},
  vase: {title: "Vase", make: vase},
  bracket: {title: "Shelf bracket", make: bracket},
  gear: {title: "Spur gear", make: gear},
  tugboat: {title: "Tugboat", make: tugboat},
  torus: {title: "Torus", make: torus},
  plaque: {title: "Pillar plaque", make: plaque},
};

/**
 * Pure function. Builds a demo model by id. Throws for an unknown id.
 * @param {string} id key of DEMO_MODELS
 * @param {...any} args passed to the generator (e.g. size or tooth count)
 * @returns {Float32Array} (9n)
 * @example generateModel("cube", 30) // a 30 mm cube
 */
export function generateModel(id, ...args) {
  const model = DEMO_MODELS[id];
  if (!model) throw new Error(`unknown demo model "${id}" (known: ${Object.keys(DEMO_MODELS).join(", ")})`);
  return model.make(...args);
}

