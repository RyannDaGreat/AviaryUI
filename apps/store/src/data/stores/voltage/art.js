/**
 * Voltage Garden Instruments: procedural 2D art (SVG) for synthesizers, modules, cables, headphones and cases.
 *
 * Box-like instruments are built from small convex prisms (millimetre units, x right, y away from the viewer, z up)
 * and drawn with an orthographic camera, so the Front, Angle, Detail and In-use views are the same object seen from
 * different cameras. Panel parts (knobs, keys, pads, jacks, legends) are drawn in the flat 2D coordinates of the face
 * they sit on, inside an SVG matrix transform that maps that face onto the screen ("planes" below). Raised parts use
 * the plane's "lift": the panel-space offset that one millimetre of height makes on screen.
 * Headphones and patch cables are drawn directly in 2D.
 */
import {hashString, seeded, mix, shade, inkOn, linear, radial, esc, n, polygon} from "../../../art/kit.js";

// ---------------------------------------------------------------- constants

/** Night-studio palette: deep indigo, warm amber LEDs, mint and coral accents. */
const PAL = {
  night: "#1e2147", indigo: "#2c3166", dusk: "#3a3f7a", amber: "#ffb347", mint: "#8fd3b6", coral: "#ef7f6c",
  sky: "#7aa7ff", moon: "#cfd6e4", cream: "#f3efe6", graphite: "#3b4049", wood: "#a06a3c", metal: "#c3c7cf",
  black: "#15161b", skirt: "#24262d", hole: "#07080b", pcb: "#1f4a3c",
};
/** Degrees to radians. */
const DEG = Math.PI / 180;
/** Product shots are square, 800 x 800. */
const SHOT = 800;
/** Screen y of the backdrop horizon (wall meets floor); the same for every product. */
const HORIZON_Y = 455;
/** Screen y where products touch the floor in the Front and Angle views. */
const REST_Y = 640;
/** Largest projected product size in the Front and Angle views (about 70% of the frame). */
const FIT = {w: 590, h: 430};
/** Key light direction (pointing towards the light): from the top left, a little in front. */
const LIGHT = unit([-0.55, -0.45, 0.7]);
/** Camera [yaw, pitch] in degrees per view for instruments lying on a surface. Negative yaw shows the left side. */
const DESK_VIEWS = {front: [0, 50], angle: [-34, 28], detail: [-14, 38], scene: [-18, 30]};
/** Camera angles for an object standing upright (a Eurorack module on its edge). */
const UPRIGHT_VIEWS = {front: [0, 8], angle: [-40, 14], detail: [-16, 10], scene: [0, 10]};
/** Camera angles for a Eurorack case (its module face is tilted towards the viewer). */
const CASE_VIEWS = {front: [0, 34], angle: [-32, 24], detail: [-12, 32], scene: [-16, 28]};
/** How much closer the Detail view is than the Front view. */
const DETAIL_ZOOM = 2.7;
/** Screen y of the desk's back edge in the In-use scenes. */
const DESK_Y = 500;
/** Where the product sits in the In-use scenes (centre x, bottom y, max width and height). */
const SCENE_FIT = {cx: 400, bottom: 712, w: 560, h: 330};

/** Short invented panel legends. */
const LEGENDS = ["CUTOFF", "RES", "ENV", "LFO", "DRIVE", "TUNE", "FM", "PW", "WAVE", "ATK", "DEC", "SUS", "REL", "RATE",
  "DEPTH", "MIX", "GLIDE", "SUB", "NOISE", "VOL"];
/** Legends of jack sockets. */
const JACK_LEGENDS = ["IN", "CV", "OUT", "GATE", "CLK", "RST", "FM", "SYNC", "MOD", "MIX"];
/** Big legends of the filler modules in a case. */
const MODULE_TITLES = ["DRIFT", "PETAL", "STEM", "MOSS", "FERN", "DEW", "BLOOM", "POLLEN", "VINE", "SPORE", "THORN", "ROOT"];
/** Panel colours of the filler modules in a case. */
const MODULE_PANELS = ["#1d1f26", "#d9dce3", "#2c3166", "#f3efe6", "#3b4049", "#1d1f26", "#cfd6e4", "#26294f"];
/** Knob cap colours of the filler modules in a case. */
const MODULE_CAPS = ["#cfd6e4", "#ef7f6c", "#8fd3b6", "#f3efe6", "#1d1f26"];
/** Widths (HP) the filler modules in a case are picked from. */
const MODULE_HP = [4, 6, 8, 8, 10, 12, 14, 16, 20];
/** Positions (white-key index within an octave, C = 0) followed by a black key: C#, D#, F#, G#, A#. */
const BLACK_AFTER = new Set([0, 1, 3, 4, 5]);
/** One Eurorack HP in millimetres, and the panel height. */
const EURO = {hp: 5.08, height: 128.5};

// ---------------------------------------------------------------- small maths

/** Pure function. Vector sum. Example: add([1, 2, 3], [1, 1, 1])  // [2, 3, 4] */
function add(a, b) { return a.map((v, i) => v + b[i]); }
/** Pure function. Vector times a number. Example: scale([1, 2, 3], 2)  // [2, 4, 6] */
function scale(a, k) { return a.map(v => v * k); }
/** Pure function. Dot product. Example: dot([1, 2, 3], [1, 0, 1])  // 4 */
function dot(a, b) { return a.reduce((sum, v, i) => sum + v * b[i], 0); }
/** Pure function. Cross product of 3-vectors. Example: cross([1, 0, 0], [0, 1, 0])  // [0, 0, 1] */
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
/** Pure function. Unit vector. Example: unit([3, 0, 4])  // [0.6, 0, 0.8] */
function unit(a) { const len = Math.hypot(...a); return a.map(v => v / len); }
/** Pure function. Clamp a number. Example: clamp(7, 0, 5)  // 5 */
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
/** Pure function. Round to 4 decimals (matrix coefficients need more than 2). Example: n4(1.234567)  // 1.2346 */
function n4(v) { return Math.round(v * 10000) / 10000; }
/** Pure function. Point list to an SVG points string. Example: pts([[0, 1], [2.555, 3]])  // "0,1 2.56,3" */
function pts(list) { return list.map(([x, y]) => `${n(x)},${n(y)}`).join(" "); }
/** Pure function. The i-th item of a list, wrapping around. Example: cycle(["a", "b"], 3)  // "b" */
function cycle(list, i) { return list[((i % list.length) + list.length) % list.length]; }

/**
 * Pure function. Convex hull of 2D points (monotone chain), counter-clockwise in a y-up sense.
 *
 * Examples:
 *     convexHull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2]])  // [[0, 0], [2, 0], [2, 2], [0, 2]]
 */
function convexHull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => {
    const hull = [];
    for (const q of list) {
      while (hull.length >= 2 && turn(hull[hull.length - 2], hull[hull.length - 1], q) <= 0) hull.pop();
      hull.push(q);
    }
    hull.pop();
    return hull;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/**
 * Pure function. Euclidean rhythm: `pulses` hits spread as evenly as possible over `steps`, rotated.
 *
 * Examples:
 *     euclid(3, 8, 0)  // [true, false, false, true, false, false, true, false]
 */
function euclid(pulses, steps, rotate) {
  return Array.from({length: steps}, (_, i) => Math.floor(((i + rotate) * pulses) / steps) !== Math.floor(((i + rotate - 1) * pulses) / steps));
}

/**
 * Pure function. White keys of a keyboard with `keys` keys starting and ending on C (12 keys = 7 white per octave).
 *
 * Examples:
 *     whiteKeys(37)  // 22
 *     whiteKeys(61)  // 36
 */
function whiteKeys(keys) {
  return Math.round(((keys - 1) / 12) * 7) + 1;
}

/**
 * Near-pure function (the returned generator advances). A random generator for a product's layout, seeded by the
 * product id alone so every view of a product shows the same knob positions and lit LEDs.
 *
 * Examples:
 *     layoutRng({product: {id: "root-vco"}})()  // same number for every view of "root-vco"
 */
function layoutRng(ctx) {
  return seeded(hashString(`${ctx.product?.id ?? "voltage"}|layout`));
}

// ---------------------------------------------------------------- camera

/** Pure function. An orthographic camera (scale 1, no offset). Example: camera(0, 90).pitch  // 1.5708 */
function camera(yawDeg, pitchDeg) {
  return {yaw: yawDeg * DEG, pitch: pitchDeg * DEG, s: 1, ox: 0, oy: 0};
}

/**
 * Pure function. Screen offset of a 3D vector (no camera offset). World: x right, y away from the viewer, z up.
 *
 * Examples:
 *     projectVec(camera(0, 90), [10, 0, 0])  // [10, -0] (seen from straight above, x stays x)
 *     projectVec(camera(0, 0), [0, 0, 5])  // [0, -5] (up is up the screen)
 */
function projectVec(cam, [x, y, z]) {
  const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), depth = -x * s + y * c;
  return [cam.s * (x * c + y * s), -cam.s * (z * Math.cos(cam.pitch) + depth * Math.sin(cam.pitch))];
}

/** Pure function. Screen position of a 3D point. Example: project({...camera(0, 0), ox: 400, oy: 600}, [0, 0, 10])  // [400, 590] */
function project(cam, point) {
  const [x, y] = projectVec(cam, point);
  return [cam.ox + x, cam.oy + y];
}

/** Pure function. Unit vector from the scene towards the camera. Example: toward(camera(0, 90))  // [0, ~0, 1] */
function toward(cam) {
  return [Math.cos(cam.pitch) * Math.sin(cam.yaw), -Math.cos(cam.pitch) * Math.cos(cam.yaw), Math.sin(cam.pitch)];
}

/**
 * Pure function. Scale and place a camera so the projected points fit a box, centred on box.cx, bottom on box.bottom.
 *
 * Examples:
 *     fitCamera(camera(0, 0), [[-10, 0, 0], [10, 0, 10]], {cx: 400, bottom: 600, w: 200, h: 200}).s  // 10
 */
function fitCamera(cam, points, box) {
  const flat = points.map(p => projectVec({...cam, s: 1}, p));
  const xs = flat.map(p => p[0]), ys = flat.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min(box.w / (x1 - x0), box.h / (y1 - y0));
  return {...cam, s, ox: box.cx - (s * (x0 + x1)) / 2, oy: box.bottom - s * y1};
}

/**
 * Pure function. Move a camera `k` times closer, keeping the 3D point `focus` at screen (sx, sy).
 *
 * Examples:
 *     zoomCamera({...camera(0, 0), s: 2}, [0, 0, 0], 3, 400, 400)  // {…, s: 6, ox: 400, oy: 400}
 */
function zoomCamera(cam, focus, k, sx, sy) {
  const s = cam.s * k, [fx, fy] = projectVec({...cam, s}, focus);
  return {...cam, s, ox: sx - fx, oy: sy - fy};
}

/**
 * Pure function. A drawing plane: the SVG matrix mapping flat 2D panel coordinates (u along U, v along V, in mm) onto
 * the screen, plus `lift`, the panel-space offset of one millimetre of height along `normal`.
 *
 * Examples:
 *     plane(camera(0, 90), [0, 0, 0], [1, 0, 0], [0, -1, 0], [0, 0, 1]).matrix  // "matrix(1 0 0 1 0 0)" (top view)
 */
function plane(cam, origin, U, V, normal) {
  const [e, f] = project(cam, origin), [a, b] = projectVec(cam, U), [c, d] = projectVec(cam, V);
  const [ex, ey] = projectVec(cam, normal), det = a * d - b * c;
  const lift = Math.abs(det) < 1e-9 ? [0, 0] : [(d * ex - c * ey) / det, (a * ey - b * ex) / det];
  return {m: [a, b, c, d, e, f], matrix: `matrix(${[a, b, c, d, e, f].map(n4).join(" ")})`, lift};
}

/** Pure function. Screen position of panel point (u, v) on a plane. Example: toScreen({m: [2, 0, 0, 2, 10, 10]}, 1, 1)  // [12, 12] */
function toScreen(P, u, v) {
  const [a, b, c, d, e, f] = P.m;
  return [a * u + c * v + e, b * u + d * v + f];
}

/** Pure function. Wrap panel-space markup in the plane's transform. Example: onPlane({matrix: "matrix(1 0 0 1 0 0)"}, "<rect/>") */
function onPlane(P, inner) {
  return `<g transform="${P.matrix}">${inner}</g>`;
}

// ---------------------------------------------------------------- defs registry

/**
 * Near-pure function (the returned sheet records defs as drawings ask for them). A defs registry for one SVG:
 * `ref(name, make)` adds `make(id)` once and returns "url(#id)"; `defs()` gives the <defs> block.
 *
 * Examples:
 *     const s = sheet("p1"); s.ref("a", id => linear(id, [[0, "#fff"], [1, "#000"]]))  // "url(#p1-a)"
 */
function sheet(uid) {
  const defs = new Map();
  return {
    uid,
    ref(name, make) {
      const id = `${uid}-${name.replace(/[^a-zA-Z0-9-]/g, "")}`;
      if (!defs.has(id)) defs.set(id, make(id));
      return `url(#${id})`;
    },
    id(name, make) { return this.ref(name, make).slice(5, -1); },
    defs: () => `<defs>${[...defs.values()].join("")}</defs>`,
  };
}

/** Near-pure function (records a def in the sheet). Radial gradient of a knob cap lit from the top left. */
function capFill(S, colour) {
  return S.ref(`cap${colour}`, id => radial(id, [[0, shade(colour, 0.5)], [0.5, colour], [1, shade(colour, -0.32)]], 0.36, 0.3, 0.8));
}
/** Near-pure function (records a def in the sheet). Left-to-right cylinder shading for knob skirts and barrels. */
function barrelFill(S, colour) {
  return S.ref(`bar${colour}`, id => linear(id, [[0, shade(colour, 0.32)], [0.4, colour], [1, shade(colour, -0.5)]], 0, 0, 1, 0));
}
/** Near-pure function (records a def in the sheet). Top-to-bottom cylinder shading (for horizontal plugs and cables). */
function tubeFill(S, colour) {
  return S.ref(`tube${colour}`, id => linear(id, [[0, shade(colour, -0.35)], [0.28, shade(colour, 0.35)], [0.55, colour], [1, shade(colour, -0.45)]]));
}
/** Near-pure function (records a def in the sheet). A soft glow around a lit LED. */
function haloFill(S, colour) {
  return S.ref(`halo${colour}`, id => radial(id, [[0, mix(colour, "#ffffff", 0.4), 0.95], [0.3, colour, 0.45], [1, colour, 0]]));
}
/** Near-pure function (records a def in the sheet). A gentle sheen over flat faces (light from the top left). */
function sheenFill(S) {
  return S.ref("sheen", id => linear(id, [[0, "#ffffff", 0.18], [0.45, "#ffffff", 0.03], [1, "#000000", 0.08]], 0, 0, 0.5, 1));
}
/** Near-pure function (records a def in the sheet). Darkening towards the bottom of side faces. */
function fallFill(S) {
  return S.ref("fall", id => linear(id, [[0, "#000000", 0], [1, "#000000", 0.24]]));
}
/** Near-pure function (records a def in the sheet). Blur filter id for soft shadows of the given size (px). */
function blur(S, size) {
  return S.ref(`blur${size}`, id => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${size}"/></filter>`);
}

// ---------------------------------------------------------------- solids

/**
 * Pure function. A prism: a convex side profile [[y, z], …] (counter-clockwise, starting front-bottom, back-bottom,
 * back-top …) extruded along x from x0 to x1, with a material ({colour, wood?}) and an optional decorate(faces, cam, S).
 *
 * Examples:
 *     prism([[0, 0], [10, 0], [10, 5], [0, 5]], -20, 20, {colour: "#333"}).x1  // 20
 */
function prism(profile, x0, x1, material, decorate = null) {
  return {profile, x0, x1, material, decorate};
}

/**
 * Pure function. A face of a solid: its plane, outward normal, size, polygon (for caps) and visibility.
 * U and V must run right and down as seen from outside the face; the outward normal is then -(U x V).
 *
 * Examples:
 *     face(camera(0, 50), [0, 0, 10], [1, 0, 0], [0, -1, 0], 40, 20, null).visible  // true (a top face)
 */
function face(cam, origin, U, V, w, h, poly) {
  const normal = unit(scale(cross(U, V), -1));
  return {...plane(cam, origin, U, V, normal), normal, w, h, poly, visible: dot(normal, toward(cam)) > 1e-6};
}

/**
 * Pure function. All faces of a prism: `edges[i]` is the face on profile edge i (u along x, v along the edge) and
 * `caps` are the two end faces [left (x0), right (x1)] with their profile polygons.
 *
 * Examples:
 *     prismFaces(camera(0, 50), prism([[0, 0], [10, 0], [10, 5], [0, 5]], 0, 20, {})).edges[2].normal  // [0, 0, 1]
 */
function prismFaces(cam, solid) {
  const {profile: pr, x0, x1} = solid;
  const edges = pr.map((a, i) => {
    const b = pr[(i + 1) % pr.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return face(cam, [x0, a[0], a[1]], [1, 0, 0], [0, (b[0] - a[0]) / len, (b[1] - a[1]) / len], x1 - x0, len, null);
  });
  const left = face(cam, [x0, 0, 0], [0, -1, 0], [0, 0, -1], 0, 0, pr.map(([y, z]) => [-y, -z]));
  const right = face(cam, [x1, 0, 0], [0, 1, 0], [0, 0, -1], 0, 0, pr.map(([y, z]) => [y, -z]));
  return {edges, caps: [left, right]};
}

/** Pure function. Centre of a prism (for painter's sorting). Example: centroid(prism([[0, 0], [2, 0]], 0, 4)).x  // [2, 1, 0] */
function centroid(solid) {
  const k = solid.profile.length;
  return [(solid.x0 + solid.x1) / 2, solid.profile.reduce((s, p) => s + p[0], 0) / k, solid.profile.reduce((s, p) => s + p[1], 0) / k];
}

/** Pure function. All corners of a prism. Example: corners(prism([[0, 0], [1, 1]], 0, 2)).length  // 4 */
function corners(solid) {
  return solid.profile.flatMap(([y, z]) => [[solid.x0, y, z], [solid.x1, y, z]]);
}

/**
 * Pure function. A colour lit by the key light for a face normal (top faces keep their colour, the right side darkens).
 *
 * Examples:
 *     lit("#808080", [0, 0, 1])  // "#7f7f7f" (about the same)
 *     lit("#808080", [1, 0, 0])  // much darker
 */
function lit(colour, normal) {
  return shade(colour, clamp((dot(normal, LIGHT) - 0.72) * 0.55, -0.42, 0.06));
}

/**
 * Pure function. Wood grain lines on an end cap polygon (panel coords: u along the profile, v = -height), following
 * the top contour so they stay inside the convex polygon.
 *
 * Examples:
 *     grainLines([[0, 0], [-40, 0], [-40, -30], [0, -20]], "#a06a3c")  // '<path d="M…" …/>'
 */
function grainLines(poly, base) {
  const top = poly.filter(p => p[1] < -0.01).sort((a, b) => a[0] - b[0]);
  const [lo, hi] = [Math.min(...poly.map(p => p[0])), Math.max(...poly.map(p => p[0]))];
  const inset = (hi - lo) * 0.04;
  const at = (u, t) => {
    const i = top.findIndex(p => p[0] >= u), a = top[Math.max(0, i - 1)], b = top[i < 0 ? top.length - 1 : i];
    const k = b[0] === a[0] ? 0 : (u - a[0]) / (b[0] - a[0]);
    return (a[1] + (b[1] - a[1]) * k) * t;
  };
  const d = [0.22, 0.42, 0.6, 0.78].map((t, j) => {
    const us = Array.from({length: 7}, (_, i) => lo + inset + ((hi - lo - 2 * inset) * i) / 6);
    return "M" + us.map((u, i) => `${n(u)} ${n(at(u, t) + Math.sin(i * 1.7 + j) * 0.7)}`).join("L");
  }).join("");
  return `<path d="${d}" fill="none" stroke="${shade(base, -0.22)}" stroke-width="0.8" stroke-opacity="0.7"/>`;
}

/**
 * Near-pure function (records defs in S). The visible faces of one prism, shaded, as SVG.
 *
 * Returns:
 *     {svg: string, faces: {edges, caps}} — faces are passed on to the solid's decorate()
 */
function solidSvg(cam, solid, S) {
  const faces = prismFaces(cam, solid), m = solid.material, base = m.wood ? PAL.wood : m.colour;
  let svg = "";
  for (const f of faces.caps) {
    if (!f.visible) continue;
    const fill = lit(base, f.normal);
    svg += onPlane(f, `<polygon points="${pts(f.poly)}" fill="${fill}"/>` + (m.wood ? grainLines(f.poly, fill) : `<polygon points="${pts(f.poly)}" fill="${fallFill(S)}"/>`));
  }
  for (const f of faces.edges) {
    if (!f.visible) continue;
    const fill = lit(base, f.normal), topish = f.normal[2] > 0.3;
    let inner = `<rect width="${n(f.w)}" height="${n(f.h)}" fill="${fill}"/>`;
    if (m.wood) inner += `<path d="M0 ${n(f.h * 0.35)}H${n(f.w)}M0 ${n(f.h * 0.7)}H${n(f.w)}" stroke="${shade(fill, -0.2)}" stroke-width="0.6"/>`;
    inner += `<rect width="${n(f.w)}" height="${n(f.h)}" fill="${topish ? sheenFill(S) : fallFill(S)}"/>`;
    if (topish) inner += `<path d="M0 ${n(f.h - 0.4)}H${n(f.w)}" stroke="#ffffff" stroke-opacity="0.32" stroke-width="0.8"/>`;
    svg += onPlane(f, inner);
  }
  return {svg, faces};
}

/**
 * Near-pure function (records defs in S). A soft contact shadow under a footprint polygon of 3D floor points.
 *
 * Examples:
 *     contactShadow(cam, [[-50, -20, 0], [50, -20, 0], [50, 20, 0], [-50, 20, 0]], S)  // two blurred polygons
 */
function contactShadow(cam, footprint, S) {
  const flat = footprint.map(p => project(cam, p)), [cx, cy] = flat.reduce((a, p) => [a[0] + p[0] / flat.length, a[1] + p[1] / flat.length], [0, 0]);
  const grow = (k, dy) => flat.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k + dy]);
  const soft = Math.max(4, Math.round(cam.s * 6)), tight = Math.max(2, Math.round(cam.s * 1.2));
  return `<polygon points="${pts(grow(1.08, soft * 0.6))}" fill="#000" opacity="0.32" filter="${blur(S, soft)}"/>` +
    `<polygon points="${pts(grow(1.0, tight * 0.5))}" fill="#000" opacity="0.5" filter="${blur(S, tight)}"/>`;
}

/**
 * Near-pure function (records defs in S; decorations may record jack positions in the model). A whole model drawn
 * with a camera: contact shadow, then solids from far to near, each followed by its decorations.
 */
function modelSvg(model, cam, S) {
  const order = model.solids.map(s => ({s, depth: dot(centroid(s), toward(cam))})).sort((a, b) => a.depth - b.depth);
  let svg = contactShadow(cam, model.footprint, S);
  for (const {s} of order) {
    const {svg: body, faces} = solidSvg(cam, s, S);
    svg += body + (s.decorate ? s.decorate(faces, cam, S) : "");
  }
  return svg;
}

/** Pure function. Every corner of every solid of a model (for camera fitting). Example: modelPoints(model).length */
function modelPoints(model) {
  return model.solids.flatMap(corners);
}

// ---------------------------------------------------------------- panel parts (panel coordinates, mm)

/**
 * Pure function. A text legend in panel coordinates (generic font, escaped).
 *
 * Examples:
 *     legend(10, 20, "CUTOFF", 3, "#fff")  // '<text x="10" y="20" font-size="3" … >CUTOFF</text>'
 */
function legend(u, v, text, size, ink, anchor = "middle", opacity = 1, family = "monospace") {
  return `<text x="${n(u)}" y="${n(v)}" font-size="${n(size)}" font-family="${family}" font-weight="700" fill="${ink}"` +
    `${opacity === 1 ? "" : ` fill-opacity="${opacity}"`} text-anchor="${anchor}" letter-spacing="${n(size * 0.06)}">${esc(text)}</text>`;
}

/**
 * Pure function. Font size that fits `text` in `width` mm (monospace glyphs are about 0.6 em wide), at most `max`.
 *
 * Examples:
 *     fitFont("ROOT", 20, 8)  // 8
 *     fitFont("MYCELIUM", 20, 8)  // 3.75
 */
function fitFont(text, width, max) {
  return Math.min(max, width / (String(text).length * 0.6 + 0.4));
}

/**
 * Near-pure function (records defs in S). A round knob standing on a plane: contact shadow, cylindrical skirt
 * (silhouette from the plane's lift) and a lit cap with a pointer.
 *
 * Args:
 *     P (plane), u, v (centre, mm), r (radius, mm), h (height, mm), cap (hex), turn (0..1 pointer position), S (sheet)
 */
function knob(P, u, v, r, h, cap, turn, S, ticks = null) {
  const [lu, lv] = [P.lift[0] * h, P.lift[1] * h], len = Math.hypot(lu, lv) || 1, [tu, tv] = [(-lv / len) * r, (lu / len) * r];
  const angle = (-135 + 270 * turn) * DEG, [cu, cv] = [u + lu, v + lv];
  const tick = ticks ? `<circle cx="${n(u)}" cy="${n(v)}" r="${n(r * 1.38)}" fill="none" stroke="${ticks}" stroke-width="${n(r * 0.2)}" stroke-dasharray="${n(r * 0.07)} ${n((2 * Math.PI * r * 1.38) / 11 - r * 0.07)}" stroke-opacity="0.75"/>` : "";
  return tick + `<circle cx="${n(u + r * 0.3)}" cy="${n(v + r * 0.35)}" r="${n(r * 1.12)}" fill="#000" opacity="0.28"/>` +
    `<circle cx="${n(u)}" cy="${n(v)}" r="${n(r)}" fill="${barrelFill(S, PAL.skirt)}"/>` +
    `<polygon points="${pts([[u + tu, v + tv], [cu + tu, cv + tv], [cu - tu, cv - tv], [u - tu, v - tv]])}" fill="${barrelFill(S, PAL.skirt)}"/>` +
    `<circle cx="${n(cu)}" cy="${n(cv)}" r="${n(r * 0.86)}" fill="${capFill(S, cap)}" stroke="${shade(cap, -0.4)}" stroke-width="${n(r * 0.05)}"/>` +
    `<line x1="${n(cu + Math.sin(angle) * r * 0.25)}" y1="${n(cv - Math.cos(angle) * r * 0.25)}" x2="${n(cu + Math.sin(angle) * r * 0.78)}" y2="${n(cv - Math.cos(angle) * r * 0.78)}" stroke="${inkOn(cap, "#1b1c22", "#ffffff")}" stroke-width="${n(r * 0.16)}" stroke-linecap="round"/>`;
}

/** Near-pure function (records defs in S). An LED: lit with a glow, or dark. Example: led(10, 10, 1.4, "#ffb347", true, S) */
function led(u, v, r, colour, on, S) {
  return on ? `<circle cx="${n(u)}" cy="${n(v)}" r="${n(r * 3.6)}" fill="${haloFill(S, colour)}"/><circle cx="${n(u)}" cy="${n(v)}" r="${n(r)}" fill="${mix(colour, "#ffffff", 0.45)}"/>`
    : `<circle cx="${n(u)}" cy="${n(v)}" r="${n(r)}" fill="${shade(colour, -0.62)}" stroke="#000" stroke-opacity="0.3" stroke-width="${n(r * 0.2)}"/>`;
}

/** Near-pure function (records defs in S). A 3.5 mm jack socket: hex nut and dark hole. Example: jack(10, 10, 3, S) */
function jack(u, v, r, S) {
  return `<circle cx="${n(u + r * 0.25)}" cy="${n(v + r * 0.3)}" r="${n(r * 1.2)}" fill="#000" opacity="0.25"/>` +
    `<polygon points="${polygon(u, v, r * 1.18, 6, null, 0)}" fill="${capFill(S, PAL.metal)}"/>` +
    `<circle cx="${n(u)}" cy="${n(v)}" r="${n(r * 0.72)}" fill="${shade(PAL.metal, -0.35)}"/><circle cx="${n(u)}" cy="${n(v)}" r="${n(r * 0.5)}" fill="${PAL.hole}"/>`;
}

/**
 * Pure function. A raised rounded rectangle split into its side silhouette (hull between base and top) and its top,
 * without fills, so callers can batch many into two groups.
 *
 * Examples:
 *     raised({lift: [0, -1]}, 0, 0, 10, 5, 0, 2).top  // '<rect x="0" y="-2" width="10" height="5" rx="0.8"/>'
 */
function raised(P, x, y, w, h, z0, z1, rx = 0.8) {
  const [a, b] = [P.lift[0] * z0, P.lift[1] * z0], [c, d] = [P.lift[0] * z1, P.lift[1] * z1];
  const box = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const hull = convexHull([...box.map(([p, q]) => [p + a, q + b]), ...box.map(([p, q]) => [p + c, q + d])]);
  return {side: `<polygon points="${pts(hull)}"/>`, top: `<rect x="${n(x + c)}" y="${n(y + d)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}"/>`};
}

/** Pure function. A raised button with its own fills. Example: button(P, 0, 0, 8, 5, 2, "#ccc")  // '<polygon …/><rect …/>' */
function button(P, x, y, w, h, height, colour, rx = 1) {
  const r = raised(P, x, y, w, h, 0, height, rx);
  return r.side.replace("<polygon", `<polygon fill="${shade(colour, -0.45)}"`) + r.top.replace("<rect", `<rect fill="${colour}"`);
}

/** Near-pure function (records defs in S). A slider: slot, scale ticks and a raised cap at pos (0 top .. 1 bottom). */
function slider(P, u, v, len, pos, cap, ink, S) {
  const y = v + pos * len;
  return `<path d="M${n(u - 4)} ${n(v)}v${n(len)}M${n(u + 4)} ${n(v)}v${n(len)}" stroke="${ink}" stroke-opacity="0.45" stroke-width="0.4" stroke-dasharray="0.4 ${n(len / 8 - 0.4)}"/>` +
    `<rect x="${n(u - 0.9)}" y="${n(v - 1)}" width="1.8" height="${n(len + 2)}" rx="0.9" fill="${PAL.hole}"/>` +
    button(P, u - 3.4, y - 2.2, 6.8, 4.4, 4, cap, 0.8) + `<path d="M${n(u - 3.4 + P.lift[0] * 4)} ${n(y + P.lift[1] * 4)}h6.8" stroke="${inkOn(cap)}" stroke-width="0.5"/>`;
}

/**
 * Near-pure function (records defs in S). An OLED screen with a glowing waveform and a patch name.
 *
 * Args:
 *     x, y, w, h (mm), glow (hex), seed (0..1 picks the waveform), title (string)
 */
function oled(x, y, w, h, glow, seed, title, S) {
  const wave = t => seed < 0.33 ? Math.sin(t * Math.PI * 4) : seed < 0.66 ? ((t * 3) % 1) * 2 - 1 : Math.sin(t * Math.PI * 6) * Math.exp(-t * 2);
  const line = Array.from({length: 33}, (_, i) => [x + 3 + ((w - 6) * i) / 32, y + h * 0.62 - wave(i / 32) * h * 0.24]);
  const screenFill = S.ref("oled", id => linear(id, [[0, "#151a33"], [1, "#07080f"]]));
  return `<rect x="${n(x - 1.6)}" y="${n(y - 1.6)}" width="${n(w + 3.2)}" height="${n(h + 3.2)}" rx="1.6" fill="#0b0c12"/>` +
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="0.8" fill="${screenFill}"/>` +
    `<polyline points="${pts(line)}" fill="none" stroke="${glow}" stroke-width="2" stroke-opacity="0.22" stroke-linejoin="round"/>` +
    `<polyline points="${pts(line)}" fill="none" stroke="${mix(glow, "#ffffff", 0.3)}" stroke-width="0.55" stroke-linejoin="round"/>` +
    legend(x + 2.5, y + h * 0.24, title, h * 0.15, glow, "start") +
    `<path d="M${n(x + w * 0.62)} ${n(y + h * 0.18)}h${n(w * 0.3)}" stroke="${glow}" stroke-width="${n(h * 0.06)}" stroke-dasharray="${n(w * 0.04)} ${n(w * 0.015)}" opacity="0.7"/>` +
    `<path d="M${n(x)} ${n(y)}h${n(w)}" stroke="#ffffff" stroke-opacity="0.08" stroke-width="${n(h * 0.35)}" transform="translate(0 ${n(h * 0.17)})"/>`;
}

/** Pure function. A seven-segment style LED read-out (monospace digits with a soft glow). Example: ledDisplay(0, 0, 40, 14, "#ffb347", "120.0") */
function ledDisplay(x, y, w, h, colour, text) {
  const size = h * 0.72;
  return `<rect x="${n(x - 1.4)}" y="${n(y - 1.4)}" width="${n(w + 2.8)}" height="${n(h + 2.8)}" rx="1.4" fill="#0b0c12"/>` +
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="0.6" fill="#1b0d0a"/>` +
    `<text x="${n(x + w / 2)}" y="${n(y + h * 0.78)}" font-size="${n(size)}" font-family="monospace" font-weight="700" text-anchor="middle" fill="${colour}" stroke="${colour}" stroke-width="${n(size * 0.18)}" stroke-opacity="0.25" letter-spacing="${n(size * 0.15)}">${esc(text)}</text>`;
}

// ---------------------------------------------------------------- keyboard synth

/** Keyboard proportions (mm). */
const KB = {whiteW: 23, whiteLen: 140, blackW: 13, blackLen: 88, whiteH: 13, blackH: 7, gap: 8, lip: 10, slabH: 22,
  frontH: 56, backH: 68, panelBase: 52, rowPitch: 34, wheelZone: 72, margin: 26, cheek: 16, screenZone: 84, knobR: 7, knobH: 9};

/** Near-pure function (records defs in S). The keybed: white and black keys raised from the slab top plane. */
function keysSvg(P, whites, u0, v0, S) {
  const white = {side: "", top: ""}, black = {side: "", top: ""};
  for (let i = 0; i < whites; i++) {
    const r = raised(P, u0 + i * KB.whiteW + 0.45, v0, KB.whiteW - 0.9, KB.whiteLen, 0, KB.whiteH, 1.2);
    white.side += r.side; white.top += r.top;
  }
  for (let i = 0; i < whites - 1; i++) {
    if (!BLACK_AFTER.has(i % 7)) continue;
    const r = raised(P, u0 + (i + 1) * KB.whiteW - KB.blackW / 2, v0 - 1, KB.blackW, KB.blackLen, KB.whiteH, KB.whiteH + KB.blackH, 1);
    black.side += r.side; black.top += r.top;
  }
  const whiteTop = S.ref("wkey", id => linear(id, [[0, "#dcdcd8"], [0.12, "#f4f3ee"], [0.92, "#fbfaf6"], [1, "#ffffff"]]));
  const blackTop = S.ref("bkey", id => linear(id, [[0, "#3a3b43"], [0.8, "#1a1b20"], [1, "#4a4b55"]]));
  return `<rect x="${n(u0 - 2)}" y="${n(v0 - 5)}" width="${n(whites * KB.whiteW + 4)}" height="${n(KB.whiteLen + 7)}" fill="${PAL.hole}"/>` +
    `<g fill="#b4b5bb">${white.side}</g><g fill="${whiteTop}">${white.top}</g><g fill="#060608">${black.side}</g><g fill="${blackTop}">${black.top}</g>`;
}

/** Pure function. Pitch and mod wheels in their slots, left of the keys. Example: wheelsSvg(P, 0, 30, "#ef7f6c") */
function wheelsSvg(P, u0, v0, accent) {
  return [0, 1].map(i => {
    const x = u0 + 16 + i * 24, ribs = Array.from({length: 9}, (_, k) => `M${n(x + 1 + P.lift[0] * 10)} ${n(v0 + 6 + k * 6 + P.lift[1] * 10)}h10`).join("");
    return `<rect x="${n(x - 2.5)}" y="${n(v0 - 2)}" width="17" height="66" rx="2" fill="${PAL.hole}"/>` + button(P, x, v0 + 2, 12, 58, 10, "#2b2d34", 5) +
      `<path d="${ribs}" stroke="#000" stroke-opacity="0.5" stroke-width="0.8"/>` + (i ? `<path d="M${n(x + 6 + P.lift[0] * 10)} ${n(v0 + 4 + P.lift[1] * 10)}v54" stroke="${accent}" stroke-width="1.2"/>` : "");
  }).join("");
}

/**
 * Pure function. Knob grid positions for a panel area: rows x perRow knobs spread across [u0, u1], rows from v0.
 *
 * Examples:
 *     knobGrid(0, 100, 10, 2, 1, 30)  // [{u: 25, v: 10, row: 0, col: 0, i: 0}, {u: 75, …}]
 */
function knobGrid(u0, u1, v0, perRow, rows, pitchV) {
  const pitch = (u1 - u0) / perRow;
  return Array.from({length: rows * perRow}, (_, i) => ({u: u0 + pitch * ((i % perRow) + 0.5), v: v0 + Math.floor(i / perRow) * pitchV, row: Math.floor(i / perRow), col: i % perRow, i, pitch}));
}

/**
 * Near-pure function (records defs in S). Knobs with legends under them and an LED over each first-row knob.
 *
 * Args:
 *     grid (knobGrid output), r (radius), p ({accent, led}), ink (legend colour), rng (layout random), offset (legend start)
 */
function knobField(P, grid, r, p, ink, rng, offset, S) {
  return grid.map(k => {
    const lit = rng() < 0.55, cap = k.i % 7 === 0 ? p.accent : k.row % 2 ? shade(p.accent, -0.25) : p.accent;
    return knob(P, k.u, k.v, r, r * 1.25, cap, rng(), S, ink) + legend(k.u, k.v + r * 2.05, cycle(LEGENDS, k.i + offset), Math.min(3, k.pitch * 0.13), ink, "middle", 0.85) +
      (k.row === 0 ? led(k.u + r * 1.35, k.v - r * 1.45, 0.9, p.led, lit, S) : "");
  }).join("");
}

/** Pure function. Product name and brand, small, at the bottom of a panel. Example: nameplate(200, 80, "Nightjar 37", "Fernwire", "#222") */
function nameplate(w, v, name, brand, ink, margin = 12) {
  return legend(margin, v, name, 4.2, ink, "start", 1, "sans-serif") + legend(w - margin, v, String(brand ?? "").toUpperCase(), 2.8, ink, "end", 0.6, "sans-serif");
}

/**
 * Pure function. The keyboard synth as prisms: a low slab under the keys, a taller tilted panel block behind them,
 * optional wooden end cheeks. Params as in kinds["keyboard-synth"].defaults.
 */
function keyboardModel(p, ctx) {
  const whites = whiteKeys(p.keys), leftW = p.wheels ? KB.wheelZone : KB.margin, bodyW = leftW + whites * KB.whiteW + KB.margin;
  const keysD = KB.gap + KB.whiteLen + KB.lip, panelD = KB.panelBase + p.knobRows * KB.rowPitch, D = keysD + panelD;
  const yF = -D / 2, yP = yF + keysD, yB = D / 2, x0 = -bodyW / 2, x1 = bodyW / 2, body = {colour: p.colour};
  const ink = inkOn(p.colour, "#262a38", "#eef0f6"), name = ctx.product?.name ?? "", brand = ctx.product?.brand ?? "";
  const slab = prism([[yF, 0], [yP, 0], [yP, KB.slabH], [yF, KB.slabH]], x0, x1, body, (faces, cam, S) =>
    onPlane(faces.edges[2], keysSvg(faces.edges[2], whites, leftW, KB.gap, S) + (p.wheels ? wheelsSvg(faces.edges[2], 2, KB.gap + 30, p.accent) : "")) +
    (faces.edges[3].visible ? onPlane(faces.edges[3], `<path d="M0 3H${n(bodyW)}" stroke="${p.accent}" stroke-width="1.4"/>`) : ""));
  const panel = prism([[yP, 0], [yB, 0], [yB, KB.backH], [yP, KB.frontH]], x0, x1, body, (faces, cam, S) => {
    const P = faces.edges[2], rng = layoutRng(ctx), zone = p.screen === "none" ? 14 : KB.screenZone;
    const grid = knobGrid(zone, bodyW - 12, 22, p.knobsPerRow, p.knobRows, KB.rowPitch);
    const r = Math.min(KB.knobR, grid[0].pitch * 0.3);
    let inner = p.screen === "oled" ? oled(14, 14, 60, 30, PAL.mint, rng(), "PATCH 0" + Math.floor(rng() * 90 + 10), S)
      : p.screen === "leds" ? ledDisplay(14, 16, 56, 20, p.led, `${Math.floor(rng() * 80 + 90)}.0`) : "";
    if (p.screen !== "none") inner += [0, 1, 2, 3].map(i => button(P, 14 + i * 15, 52, 11, 6, 2, i === 0 ? p.accent : shade(p.colour, -0.3))).join("");
    inner += knobField(P, grid, r, p, ink, rng, 0, S);
    inner += nameplate(bodyW, P.h - 7, name, brand, ink) + `<path d="M0 ${n(P.h - 1.5)}H${n(bodyW)}" stroke="${p.accent}" stroke-width="1.2"/>`;
    return onPlane(P, inner);
  });
  const solids = [slab, panel];
  if (p.cheeks) {
    const prof = [[yF, 0], [yB, 0], [yB, KB.backH + 6], [yP - 8, KB.frontH + 6], [yF, KB.slabH + 12]];
    solids.push(prism(prof, x0 - KB.cheek, x0, {wood: true}), prism(prof, x1, x1 + KB.cheek, {wood: true}));
  }
  const xc = p.cheeks ? KB.cheek : 0;
  return {
    solids, footprint: [[x0 - xc, yF, 0], [x1 + xc, yF, 0], [x1 + xc, yB, 0], [x0 - xc, yB, 0]],
    focus: [x0 + (p.screen === "none" ? 60 : 90), yP + panelD * 0.42, KB.frontH + 4],
    anchors: [[x0 + bodyW * 0.3, yB, KB.backH], [x0 + bodyW * 0.55, yB, KB.backH], [x0 + bodyW * 0.8, yB, KB.backH]],
  };
}

// ---------------------------------------------------------------- desktop synth

/** Desktop synth proportions (mm). */
const DT = {margin: 14, screenW: 62, col: 30, row: 32, slider: 15, jackRow: 18, nameBand: 16, flatH: 42, wedgeFront: 26, wedgeBack: 66, cheek: 14};

/** Pure function. The desktop synth as a flat box or a wedge, with optional wooden sides. */
function desktopModel(p, ctx) {
  const screenW = p.screen === "oled" ? DT.screenW + 10 : 0;
  const W = 2 * DT.margin + screenW + p.knobCols * DT.col + p.sliders * DT.slider;
  const D = DT.jackRow + p.knobRows * DT.row + DT.nameBand + 8;
  const [hF, hB] = p.wedge ? [DT.wedgeFront, DT.wedgeBack] : [DT.flatH, DT.flatH];
  const x0 = -W / 2, x1 = W / 2, yF = -D / 2, yB = D / 2;
  const ink = inkOn(p.colour, "#262a38", "#eef0f6"), name = ctx.product?.name ?? "", brand = ctx.product?.brand ?? "";
  const body = prism([[yF, 0], [yB, 0], [yB, hB], [yF, hF]], x0, x1, {colour: p.colour}, (faces, cam, S) => {
    const P = faces.edges[2], rng = layoutRng(ctx), kx = DT.margin + screenW;
    const grid = knobGrid(kx, kx + p.knobCols * DT.col, DT.jackRow + 16, p.knobCols, p.knobRows, DT.row);
    let inner = Array.from({length: 5}, (_, i) => jack(DT.margin + 6 + i * 14, 8, 2.6, S) + legend(DT.margin + 6 + i * 14, 14.6, JACK_LEGENDS[i], 2.4, ink, "middle", 0.75)).join("");
    inner += legend(W - DT.margin, 10, "VOLTAGE", 2.6, ink, "end", 0.5);
    if (p.screen === "oled") inner += oled(DT.margin + 2, DT.jackRow + 6, DT.screenW, 34, p.accent, rng(), "BANK A" + Math.floor(rng() * 9 + 1), S);
    inner += knobField(P, grid, Math.min(8, DT.col * 0.27), p, ink, rng, 2, S);
    const sx = kx + p.knobCols * DT.col, top = DT.jackRow + 8, len = Math.max(20, p.knobRows * DT.row - 18);
    for (let i = 0; i < p.sliders; i++) {
      inner += slider(P, sx + DT.slider * (i + 0.5), top, len, rng() * 0.8 + 0.1, i % 2 ? p.accent : PAL.moon, ink, S) +
        legend(sx + DT.slider * (i + 0.5), top + len + 6, cycle(["A", "D", "S", "R", "LVL", "MIX", "VOL", "SUB"], i), 2.6, ink, "middle", 0.8);
    }
    inner += nameplate(W, P.h - 6, name, brand, ink, DT.margin);
    return onPlane(P, inner);
  });
  const solids = [body];
  if (p.cheeks) {
    const prof = [[yF - 3, 0], [yB + 3, 0], [yB + 3, hB + 6], [yF - 3, hF + 6]];
    solids.push(prism(prof, x0 - DT.cheek, x0, {wood: true}), prism(prof, x1, x1 + DT.cheek, {wood: true}));
  }
  const xc = p.cheeks ? DT.cheek : 0;
  return {
    solids, footprint: [[x0 - xc, yF, 0], [x1 + xc, yF, 0], [x1 + xc, yB, 0], [x0 - xc, yB, 0]],
    focus: [x0 + DT.margin + screenW + DT.col * 1.3, yB - DT.jackRow - DT.row * 0.8, (hF + hB) / 2 + 6],
    anchors: [[x0 + W * 0.2, yB, hB], [x0 + W * 0.5, yB, hB], [x0 + W * 0.75, yB, hB]],
  };
}

// ---------------------------------------------------------------- drum machine

/** Drum machine proportions (mm). */
const DM = {margin: 14, left: 96, pad: 34, padGap: 5, knobBand: 34, frontH: 30, backH: 44, padH: 3.5};

/** Pure function. The drum machine: a shallow wedge with a knob row, a screen and transport on the left, pads on the right. */
function drumModel(p, ctx) {
  const padsW = 4 * DM.pad + 3 * DM.padGap, padsD = p.padRows * DM.pad + (p.padRows - 1) * DM.padGap;
  const W = 2 * DM.margin + DM.left + 10 + padsW, D = DM.margin + DM.knobBand + Math.max(padsD, 100) + 22;
  const x0 = -W / 2, x1 = W / 2, yF = -D / 2, yB = D / 2;
  const ink = inkOn(p.colour, "#262a38", "#eef0f6"), name = ctx.product?.name ?? "", brand = ctx.product?.brand ?? "";
  const body = prism([[yF, 0], [yB, 0], [yB, DM.backH], [yF, DM.frontH]], x0, x1, {colour: p.colour}, (faces, cam, S) => {
    const P = faces.edges[2], rng = layoutRng(ctx), top = DM.margin + DM.knobBand;
    const grid = knobGrid(DM.margin, W - DM.margin, DM.margin + 8, p.knobs, 1, 0);
    let inner = knobField(P, grid, Math.min(6, grid[0].pitch * 0.26), p, ink, rng, 9, S);
    inner += p.screen === "oled" ? oled(DM.margin + 2, top + 4, DM.left - 6, 40, PAL.mint, rng(), "KIT " + Math.floor(rng() * 40 + 10), S)
      : ledDisplay(DM.margin + 2, top + 8, DM.left - 30, 22, p.led, `${Math.floor(rng() * 60 + 90)}`) + led(DM.left - 2, top + 14, 1.4, p.led, true, S) + led(DM.left - 2, top + 24, 1.4, p.led, false, S);
    const ty = top + 58, glyphs = [`<path d="M-2.4 -3L3 0L-2.4 3Z" fill="${PAL.mint}"/>`, `<rect x="-2.5" y="-2.5" width="5" height="5" fill="${PAL.moon}"/>`, `<circle r="2.8" fill="${PAL.coral}"/>`];
    inner += glyphs.map((g, i) => {
      const x = DM.margin + 4 + i * 26;
      return button(P, x, ty, 20, 12, 2.5, shade(p.colour, -0.35), 2) + `<g transform="translate(${n(x + 10 + P.lift[0] * 2.5)} ${n(ty + 6 + P.lift[1] * 2.5)})">${g}</g>`;
    }).join("");
    const px = DM.margin + DM.left + 10, side = {}, tops = [];
    for (let row = 0; row < p.padRows; row++) for (let col = 0; col < 4; col++) {
      const c = cycle(p.padColours, row), r = raised(P, px + col * (DM.pad + DM.padGap), top + 4 + row * (DM.pad + DM.padGap), DM.pad, DM.pad, 0, DM.padH, 3);
      side[c] = (side[c] ?? "") + r.side;
      tops.push(r.top.replace("<rect", `<rect fill="${S.ref(`pad${c}`, id => radial(id, [[0, mix(c, "#ffffff", 0.55)], [0.55, c], [1, shade(c, -0.22)]], 0.45, 0.42, 0.7))}"`));
    }
    inner += `<rect x="${n(px - 3)}" y="${n(top + 1)}" width="${n(padsW + 6)}" height="${n(padsD + 6)}" rx="3" fill="${shade(p.colour, -0.45)}"/>`;
    inner += Object.entries(side).map(([c, s]) => `<g fill="${shade(c, -0.45)}">${s}</g>`).join("") + tops.join("");
    inner += nameplate(W, P.h - 7, name, brand, ink, DM.margin) + `<path d="M0 ${n(P.h - 1.5)}H${n(W)}" stroke="${p.accent}" stroke-width="1.2"/>`;
    return onPlane(P, inner);
  });
  return {
    solids: [body], footprint: [[x0, yF, 0], [x1, yF, 0], [x1, yB, 0], [x0, yB, 0]],
    focus: [x1 - DM.margin - padsW * 0.55, yB - DM.margin - DM.knobBand - DM.pad, DM.backH],
    anchors: [[x0 + W * 0.25, yB, DM.backH], [x0 + W * 0.7, yB, DM.backH]],
  };
}

// ---------------------------------------------------------------- sequencer

/** Step sequencer proportions (mm). */
const SQ = {margin: 14, left: 66, step: 19, row: 30, knobRow: 30, nameBand: 16, frontH: 28, backH: 38};

/** Pure function. The step sequencer: rows of step buttons with LEDs, optional knob per step, tempo section on the left. */
function sequencerModel(p, ctx) {
  const W = 2 * SQ.margin + SQ.left + p.steps * SQ.step, top = SQ.margin + (p.stepKnobs ? SQ.knobRow : 4);
  const D = top + p.rows * SQ.row + SQ.nameBand, x0 = -W / 2, x1 = W / 2, yF = -D / 2, yB = D / 2;
  const ink = inkOn(p.colour, "#262a38", "#eef0f6"), name = ctx.product?.name ?? "", brand = ctx.product?.brand ?? "";
  const body = prism([[yF, 0], [yB, 0], [yB, SQ.backH], [yF, SQ.frontH]], x0, x1, {colour: p.colour}, (faces, cam, S) => {
    const P = faces.edges[2], rng = layoutRng(ctx), sx = SQ.margin + SQ.left, playing = Math.floor(rng() * p.steps);
    let inner = knob(P, SQ.margin + 22, SQ.margin + 12, 10, 10, p.accent, rng(), S, ink) + legend(SQ.margin + 22, SQ.margin + 28.5, "TEMPO", 2.8, ink);
    inner += ledDisplay(SQ.margin + 2, SQ.margin + 34, 42, 14, p.led, `${Math.floor(rng() * 50 + 100)}`);
    inner += button(P, SQ.margin + 2, SQ.margin + 54, 18, 10, 2.5, PAL.mint, 2) + button(P, SQ.margin + 25, SQ.margin + 54, 18, 10, 2.5, PAL.coral, 2);
    if (p.stepKnobs) inner += Array.from({length: p.steps}, (_, i) => knob(P, sx + SQ.step * (i + 0.5), SQ.margin + 10, 4.8, 6, shade(p.accent, i % 4 ? -0.1 : 0.15), rng(), S)).join("");
    const side = [], tops = {};
    for (let row = 0; row < p.rows; row++) {
      const hits = euclid([5, 3, 7, 4][row % 4], p.steps, row + Math.floor(rng() * 3)), v = top + row * SQ.row;
      inner += legend(sx - 3, v + 14, "ABCD"[row % 4], 3.2, ink, "end", 0.7);
      for (let i = 0; i < p.steps; i++) {
        const u = sx + SQ.step * i + 2.5, group = Math.floor(i / 4) % 2, c = i === playing ? p.accent : group ? shade(p.colour, 0.62) : shade(p.colour, 0.78);
        const r = raised(P, u, v + 7, SQ.step - 5, SQ.step - 5, 0, 2.6, 1.6);
        side.push(r.side); tops[c] = (tops[c] ?? "") + r.top;
        inner += led(u + (SQ.step - 5) / 2, v + 3, 1, p.led, hits[i] || i === playing, S);
      }
    }
    inner += `<g fill="${shade(p.colour, -0.5)}">${side.join("")}</g>` + Object.entries(tops).map(([c, t]) => `<g fill="${c}">${t}</g>`).join("");
    inner += Array.from({length: p.steps / 4}, (_, g) => legend(sx + SQ.step * (g * 4 + 0.5), top - 2.5 + (p.stepKnobs ? 0 : 0), String(g * 4 + 1), 2.4, ink, "middle", 0.6)).join("");
    inner += nameplate(W, P.h - 6, name, brand, ink, SQ.margin) + `<path d="M0 ${n(P.h - 1.5)}H${n(W)}" stroke="${p.accent}" stroke-width="1.2"/>`;
    return onPlane(P, inner);
  });
  return {
    solids: [body], footprint: [[x0, yF, 0], [x1, yF, 0], [x1, yB, 0], [x0, yB, 0]],
    focus: [x0 + SQ.margin + SQ.left + SQ.step * 2.5, yB - top - SQ.row * 0.4, SQ.backH],
    anchors: [[x0 + W * 0.3, yB, SQ.backH], [x0 + W * 0.75, yB, SQ.backH]],
  };
}

// ---------------------------------------------------------------- eurorack module

/** Control cells of a module panel (mm): size of one control incl. its legend, and its drawn radius / length. */
const CELLS = {
  knob: {w: 20, h: 25, r: 6.6}, small: {w: 13, h: 16, r: 3.8}, slider: {w: 11, h: 48, len: 32}, jack: {w: 11, h: 14, r: 2.9},
};
/** Module panel areas (mm): controls live between top and H - bottom (the title and name sit outside). */
const MODULE_AREA = {top: 20, bottom: 13};

/**
 * Pure function. Positions of a module's controls: groups (big knobs, small knobs, sliders, jacks) stacked top to
 * bottom, each in as many columns as the width allows, shrunk together when they would not fit the height.
 *
 * Examples:
 *     moduleLayout({knobs: 1, smallKnobs: 0, sliders: 0, jacks: 2}, 20.32, 128.5)
 *     // [{type: "knob", u: 10.16, v: …, size: 6.6, i: 0}, {type: "jack", …}, {type: "jack", …}]
 */
function moduleLayout(p, W, H) {
  const groups = [["knob", p.knobs], ["small", p.smallKnobs], ["slider", p.sliders], ["jack", p.jacks]].filter(([, c]) => c > 0);
  const shapes = groups.map(([type, count]) => {
    const cell = CELLS[type], cols = Math.min(count, Math.max(1, Math.floor((W - 3) / cell.w)));
    return {type, count, cell, cols, rows: Math.ceil(count / cols)};
  });
  const avail = H - MODULE_AREA.top - MODULE_AREA.bottom, total = shapes.reduce((s, g) => s + g.rows * g.cell.h, 0);
  const k = Math.min(1, avail / Math.max(total, 1)), gap = (avail - total * k) / (shapes.length + 1);
  const items = [];
  let cursor = MODULE_AREA.top + gap, index = 0;
  for (const g of shapes) {
    for (let i = 0; i < g.count; i++) {
      const row = Math.floor(i / g.cols), inRow = Math.min(g.cols, g.count - row * g.cols), col = i % g.cols;
      items.push({type: g.type, u: (W * (col + 0.5)) / inRow, v: cursor + (row + 0.42) * g.cell.h * k, size: (g.cell.r ?? g.cell.len) * k, k, i: g.type === "jack" ? i : index++});
    }
    cursor += g.rows * g.cell.h * k + gap;
  }
  return items;
}

/**
 * Near-pure function (records defs in S; pushes jack screen positions into opts.sink when given). A Eurorack panel in
 * panel coordinates (W x 128.5 mm): finish, mounting screws, title, controls with legends, product name.
 * opts.lite draws flat controls without legends (for the filler modules of a case); opts.offset is where the panel
 * sits on its plane (for screen positions).
 */
function modulePanel(P, p, W, name, S, opts = {}) {
  const H = EURO.height, ink = p.legend, [ou, ov] = opts.offset ?? [0, 0];
  const finish = S.ref(`brush${p.colour}`, id => linear(id, [[0, shade(p.colour, 0.14)], [0.5, p.colour], [1, shade(p.colour, -0.12)]], 0, 0, 1, 1));
  let svg = `<rect width="${n(W - 0.3)}" height="${n(H)}" fill="${finish}"/><rect x="0.2" y="0.2" width="${n(W - 0.7)}" height="${n(H - 0.4)}" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="0.4"/>`;
  const holes = W < 30 ? [[7.5, 3], [W - 7.5, H - 3]] : [[7.5, 3], [W - 7.5, 3], [7.5, H - 3], [W - 7.5, H - 3]];
  svg += holes.map(([u, v]) => `<circle cx="${n(Math.min(u, W - 3))}" cy="${v}" r="2.2" fill="${capFill(S, PAL.metal)}"/><path d="M${n(Math.min(u, W - 3) - 1.4)} ${v}h2.8" stroke="#555" stroke-width="0.5"/>`).join("");
  svg += legend(W / 2, 12.5, p.title, fitFont(p.title, W - 4, 7.5), ink, "middle", 1, "sans-serif") + `<path d="M3 16H${n(W - 3)}" stroke="${ink}" stroke-opacity="0.45" stroke-width="0.35"/>`;
  const rng = opts.rng;
  for (const it of moduleLayout(p, W, H)) {
    const label = it.type === "jack" ? cycle(JACK_LEGENDS, it.i) : cycle(p.labels, it.i), size = Math.min(2.7, 2.7 * it.k + 0.3);
    if (it.type === "jack") {
      if (opts.sink) opts.sink.push(toScreen(P, it.u + ou, it.v + ov));
      svg += (opts.lite ? `<circle cx="${n(it.u)}" cy="${n(it.v)}" r="${n(it.size * 0.85)}" fill="${PAL.hole}" stroke="${PAL.metal}" stroke-width="${n(it.size * 0.45)}"/>` : jack(it.u, it.v, it.size, S)) +
        (opts.lite ? "" : legend(it.u, it.v - it.size * 1.45 - 0.6, label, size * 0.9, ink, "middle", 0.85));
    } else if (it.type === "slider") {
      svg += slider(P, it.u, it.v - it.size * 0.42, it.size, rng(), p.accent, ink, S) + (opts.lite ? "" : legend(it.u, it.v + it.size * 0.62 + 2, label, size, ink));
    } else {
      const big = it.type === "knob", r = it.size, cap = big ? p.accent : shade(p.accent, -0.15);
      svg += (opts.lite ? `<circle cx="${n(it.u + r * 0.25)}" cy="${n(it.v + r * 0.3)}" r="${n(r * 1.05)}" fill="#000" opacity="0.35"/><circle cx="${n(it.u)}" cy="${n(it.v)}" r="${n(r)}" fill="${capFill(S, cap)}"/>`
        : knob(P, it.u, it.v, r, big ? 7 : 5, cap, rng(), S, big ? ink : null)) + (opts.lite ? "" : legend(it.u, it.v + r * (big ? 1.38 : 1) + 3.4, label, size, ink));
    }
  }
  if (!opts.lite) svg += legend(W / 2, H - 7.5, name, fitFont(name, W - 3, 2.6), ink, "middle", 0.75, "sans-serif") + led(W - 4, 20, 0.8, PAL.amber, true, S);
  return svg;
}

/** Pure function. A Eurorack module standing on its long edge: a thin front panel with the boards behind it. */
function moduleModel(p, ctx) {
  const W = p.hp * EURO.hp, H = EURO.height, x0 = -W / 2, x1 = W / 2, name = ctx.product?.name ?? "";
  const panel = prism([[-1, 0], [1, 0], [1, H], [-1, H]], x0, x1, {colour: p.colour}, (faces, cam, S) =>
    faces.edges[3].visible ? onPlane(faces.edges[3], modulePanel(faces.edges[3], p, W, name, S, {rng: layoutRng(ctx)})) : "");
  const boards = prism([[1, 9], [26, 9], [26, 119], [1, 119]], x0 + 1.5, x1 - 1.5, {colour: PAL.pcb}, (faces) => {
    const cap = faces.caps[0];
    if (!cap.visible) return "";
    const parts = `<rect x="-24" y="-112" width="20" height="9" fill="#111" /><rect x="-23" y="-111" width="18" height="2" fill="#c33"/>` +
      `<rect x="-20" y="-88" width="14" height="22" rx="1" fill="#16171b"/><rect x="-22" y="-56" width="7" height="12" rx="3" fill="#2b3b6e"/>` +
      `<rect x="-13" y="-58" width="7" height="14" rx="3" fill="#2b3b6e"/><rect x="-21" y="-36" width="16" height="10" fill="#d9c27a" opacity="0.8"/>`;
    return onPlane(cap, parts);
  });
  return {
    solids: [panel, boards], footprint: [[x0, -1, 0], [x1, -1, 0], [x1, 26, 0], [x0, 26, 0]],
    focus: [0, -1, H * 0.42], anchors: [],
  };
}

// ---------------------------------------------------------------- eurorack case

/** Eurorack case proportions (mm). */
const CASE = {frame: 9, railGap: 8, lip: 26, backTop: 46, cheek: 18};

/** Pure function. Face tilt from horizontal (degrees) for a case with this many rows: taller cases stand steeper. */
function caseTilt(rows) {
  return [32, 56, 66][clamp(rows, 1, 3) - 1];
}

/**
 * Pure function. Filler modules for a case: [{hp, params}], picked by a random generator until `fill` of the
 * rails is used. The rng advances.
 *
 * Examples:
 *     fillerModules(seeded(1), 84, 0.5, "#ffb347").reduce((s, m) => s + m.hp, 0)  // about 42
 */
function fillerModules(rng, hp, fill, accent) {
  const list = [];
  let used = 0;
  while (true) {
    const w = cycle(MODULE_HP, Math.floor(rng() * MODULE_HP.length));
    if (used + w > hp * fill + 2 || used + w > hp) break;
    const colour = cycle(MODULE_PANELS, Math.floor(rng() * MODULE_PANELS.length)), caps = rng() < 0.35 ? accent : cycle(MODULE_CAPS, Math.floor(rng() * MODULE_CAPS.length));
    const params = {colour, accent: caps === colour ? PAL.coral : caps, legend: inkOn(colour, "#1d1f26", "#f3efe6"), title: cycle(MODULE_TITLES, Math.floor(rng() * 12)),
      knobs: Math.max(1, Math.round(w / 5 + rng())), smallKnobs: Math.floor(rng() * (w / 4)), sliders: w >= 10 && rng() < 0.3 ? 2 : 0, jacks: Math.max(2, Math.round(w / 2 + rng() * 2)), labels: LEGENDS};
    list.push({hp: w, params});
    used += w;
  }
  return list;
}

/**
 * Pure function. The Eurorack case: a tolex shell whose module face tilts towards the viewer, rows of rails filled
 * with modules (inserts first, then fillers), optional wooden cheeks. `sink` (array) collects jack screen positions.
 */
function caseModel(p, ctx, inserts = [], sink = null) {
  const rowH = EURO.height + CASE.railGap, faceLen = p.rows * rowH + 2 * CASE.frame, tilt = caseTilt(p.rows) * DEG;
  const W = p.hp * EURO.hp + 2 * CASE.frame, depth = faceLen * Math.cos(tilt) + CASE.backTop, top = CASE.lip + faceLen * Math.sin(tilt);
  const x0 = -W / 2, x1 = W / 2, yF = -depth / 2, yB = depth / 2, yT = yF + faceLen * Math.cos(tilt);
  const prof = [[yF, 0], [yB, 0], [yB, top], [yT, top], [yF, CASE.lip]];
  const shell = prism(prof, x0, x1, {colour: p.colour}, (faces, cam, S) => {
    const P = faces.edges[3], rng = layoutRng(ctx), inner = W - 2 * CASE.frame;
    let svg = `<rect x="${CASE.frame - 1}" y="${CASE.frame - 1}" width="${n(inner + 2)}" height="${n(faceLen - 2 * CASE.frame + 2)}" fill="#08090c"/>`;
    for (let row = 0; row < p.rows; row++) {
      const v0 = CASE.frame + CASE.railGap / 2 + row * rowH;
      svg += [v0 - 3.5, v0 + EURO.height - 2.5].map(v => `<rect x="${CASE.frame}" y="${n(v)}" width="${n(inner)}" height="6" fill="${capFill(S, PAL.metal)}"/><path d="M${CASE.frame} ${n(v + 3)}H${n(CASE.frame + inner)}" stroke="#444" stroke-width="1.2" stroke-dasharray="1.2 ${n(EURO.hp - 1.2)}"/>`).join("");
      const mods = [...(row === 0 ? inserts : []), ...fillerModules(rng, p.hp - (row === 0 ? inserts.reduce((s, m) => s + m.hp, 0) : 0), p.fill, p.accent)];
      let u = CASE.frame + (row === 0 && inserts.length ? Math.round((p.hp - mods.reduce((s, m) => s + m.hp, 0)) / 2) * EURO.hp : 0);
      for (const m of mods) {
        const w = m.hp * EURO.hp;
        svg += `<g transform="translate(${n(u)} ${n(v0)})">${modulePanel(P, m.params, w, m.name ?? "", S, {lite: !m.detailed, rng, sink, offset: [u, v0]})}</g>`;
        u += w;
      }
    }
    return onPlane(P, svg);
  });
  const solids = [shell];
  if (p.cheeks) {
    const big = [[yF - 4, 0], [yB + 4, 0], [yB + 4, top + 5], [yT + 2, top + 5], [yF - 4, CASE.lip + 5]];
    solids.push(prism(big, x0 - CASE.cheek, x0, {wood: true}), prism(big, x1, x1 + CASE.cheek, {wood: true}));
  }
  const xc = p.cheeks ? CASE.cheek : 0;
  return {
    solids, footprint: [[x0 - xc, yF, 0], [x1 + xc, yF, 0], [x1 + xc, yB, 0], [x0 - xc, yB, 0]],
    focus: [x0 + W * 0.35, yF + faceLen * Math.cos(tilt) * 0.6, CASE.lip + faceLen * Math.sin(tilt) * 0.4],
    focusInsert: [0, yT - (CASE.frame + rowH / 2) * Math.cos(tilt), top - (CASE.frame + rowH / 2) * Math.sin(tilt)],
    anchors: [],
  };
}

// ---------------------------------------------------------------- views and scenes for prism kinds

/**
 * Near-pure function (records defs in S). A studio shot (views 0..2) of a prism model: fitted to the frame and
 * standing on the floor at REST_Y; the Detail view zooms in on the model's focus point and adds a soft vignette.
 */
function studioShot(model, ctx, S, views) {
  const [yaw, pitch] = ctx.view === 1 ? views.angle : ctx.view === 2 ? views.detail : views.front;
  let cam = fitCamera(camera(yaw, pitch), modelPoints(model), {cx: SHOT / 2, bottom: REST_Y, ...FIT});
  if (ctx.view !== 2) return modelSvg(model, cam, S);
  cam = zoomCamera(cam, model.focus, DETAIL_ZOOM, SHOT / 2, SHOT / 2);
  const vignette = S.ref("vig", id => radial(id, [[0.55, PAL.night, 0], [1, PAL.night, 0.45]], 0.5, 0.5, 0.75));
  return modelSvg(model, cam, S) + `<rect width="${SHOT}" height="${SHOT}" fill="${vignette}"/>`;
}

/**
 * Near-pure function (records defs in S). A patch cable as a sagging curve: dark underside, body and a highlight.
 *
 * Examples:
 *     cableSvg([[0, 0], [0, 80], [200, 80], [200, 0]], "#ef7f6c", 6)  // three stacked paths
 */
function cableSvg(curve, colour, width) {
  const d = `M${n(curve[0][0])} ${n(curve[0][1])}C${curve.slice(1).map(p => `${n(p[0])} ${n(p[1])}`).join(" ")}`;
  return `<path d="${d}" fill="none" stroke="${shade(colour, -0.5)}" stroke-width="${n(width * 1.25)}" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n(width)}" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="${n(width * 0.25)}" stroke-linecap="round" transform="translate(${n(-width * 0.2)} ${n(-width * 0.25)})"/>`;
}

/**
 * Near-pure function (records defs in S; advances rng). The night studio behind the In-use scenes: indigo wall,
 * a window with an aurora of waveforms, a warm desk lamp and a wooden desk from deskY down.
 */
function nightRoom(S, rng, deskY = DESK_Y, windowX = 450) {
  const wall = S.ref("wall", id => linear(id, [[0, "#191c3d"], [1, "#2e3368"]]));
  const sky = S.ref("sky", id => linear(id, [[0, "#0d1030"], [0.7, "#28306a"], [1, "#3c3f7c"]]));
  const desk = S.ref("desk", id => linear(id, [[0, "#6b4630"], [0.25, "#4c3122"], [1, "#24170f"]]));
  const lampGlow = S.ref("lamp", id => radial(id, [[0, "#ffcf8a", 0.75], [0.35, PAL.amber, 0.28], [1, PAL.amber, 0]]));
  const ribbon = S.ref("ribbon", id => linear(id, [[0, PAL.mint, 0], [0.5, PAL.mint, 0.55], [1, PAL.mint, 0]]));
  const ribbon2 = S.ref("ribbon2", id => linear(id, [[0, PAL.coral, 0], [0.5, PAL.coral, 0.4], [1, PAL.coral, 0]]));
  const [wx, wy, ww, wh] = [windowX, 50, 300, deskY - 120];
  const wave = (y0, amp, freq, phase) => Array.from({length: 13}, (_, i) => [wx + (ww * i) / 12, y0 + Math.sin(i * freq + phase) * amp]);
  const band = (line, thick) => `M${pts(line).replace(/ /g, "L")}L${pts([...line].reverse().map(([x, y]) => [x, y + thick])).replace(/ /g, "L")}Z`;
  const stars = Array.from({length: 16}, () => `<circle cx="${n(wx + 8 + rng() * (ww - 16))}" cy="${n(wy + 8 + rng() * wh * 0.55)}" r="${n(0.8 + rng() * 1.2)}" fill="#fff" opacity="${n(0.4 + rng() * 0.5)}"/>`).join("");
  return `<rect width="${SHOT}" height="${deskY}" fill="${wall}"/>` +
    `<rect x="${wx - 10}" y="${wy - 10}" width="${ww + 20}" height="${wh + 20}" fill="#121430"/><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${sky}"/>` + stars +
    `<path d="${band(wave(wy + wh * 0.32, 18, 0.7, rng() * 3), 44)}" fill="${ribbon}"/><path d="${band(wave(wy + wh * 0.5, 12, 0.9, rng() * 3), 26)}" fill="${ribbon2}"/>` +
    `<path d="M${wx + ww / 2} ${wy}v${wh}M${wx} ${wy + wh * 0.45}h${ww}" stroke="#121430" stroke-width="8"/>` +
    `<rect x="${wx - 16}" y="${wy + wh + 6}" width="${ww + 32}" height="10" fill="#14173a"/>` +
    `<circle cx="130" cy="${deskY - 150}" r="330" fill="${lampGlow}"/>` +
    `<path d="M60 ${deskY + 6}L95 ${deskY - 210}L150 ${deskY - 260}" fill="none" stroke="#14151c" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M120 ${deskY - 290}L200 ${deskY - 250}L168 ${deskY - 214}Z" fill="#1a1b24"/><ellipse cx="184" cy="${deskY - 232}" rx="22" ry="7" transform="rotate(42 184 ${deskY - 232})" fill="#ffe0a8"/>` +
    `<rect y="${deskY}" width="${SHOT}" height="${SHOT - deskY}" fill="${desk}"/>` +
    `<ellipse cx="200" cy="${deskY + 90}" rx="380" ry="110" fill="${lampGlow}" opacity="0.6"/>` +
    `<path d="M0 ${deskY}H${SHOT}" stroke="#000" stroke-opacity="0.35" stroke-width="3"/><path d="M0 ${deskY + 2}H${SHOT}" stroke="${PAL.amber}" stroke-opacity="0.18" stroke-width="1.5"/>` +
    `<ellipse cx="60" cy="${deskY + 8}" rx="40" ry="8" fill="#0d0e12"/>`;
}

/**
 * Near-pure function (records defs in S; advances ctx.rng). A small mug and a sprouting plant on the desk (props).
 */
function deskProps(S, x, y, size) {
  const mug = S.ref("mug", id => linear(id, [[0, "#f3efe6"], [0.5, "#d8d3c8"], [1, "#9b968c"]], 0, 0, 1, 0));
  const k = size / 60;
  return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(34 * k)}" ry="${n(8 * k)}" fill="#000" opacity="0.35"/>` +
    `<path d="M${n(x + 22 * k)} ${n(y - 44 * k)}c${n(18 * k)} 0 ${n(18 * k)} ${n(26 * k)} 0 ${n(26 * k)}" fill="none" stroke="#cfcac0" stroke-width="${n(6 * k)}"/>` +
    `<path d="M${n(x - 24 * k)} ${n(y - 60 * k)}v${n(56 * k)}a${n(24 * k)} ${n(6 * k)} 0 0 0 ${n(48 * k)} 0v${n(-56 * k)}Z" fill="${mug}"/>` +
    `<ellipse cx="${n(x)}" cy="${n(y - 60 * k)}" rx="${n(24 * k)}" ry="${n(6 * k)}" fill="#3a2417"/>` +
    `<path d="M${n(x - 6 * k)} ${n(y - 70 * k)}c${n(-6 * k)} ${n(-14 * k)} ${n(6 * k)} ${n(-22 * k)} 0 ${n(-36 * k)}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="${n(4 * k)}" stroke-linecap="round"/>`;
}

/**
 * Near-pure function (records defs in S; advances ctx.rng). The In-use scene of a desk instrument: the night room,
 * patch cables leaving the back of the instrument, the instrument itself, and a mug.
 */
function deskScene(model, ctx, S, views, cableColours) {
  const cam = fitCamera(camera(...views.scene), modelPoints(model), SCENE_FIT);
  const cables = model.anchors.map((a, i) => {
    const [x, y] = project(cam, a), colour = cycle(cableColours, i), end = [x + 260 + i * 90, -40];
    return cableSvg([[x, y + 4], [x + 10, y - 120 - i * 30], [end[0] - 60, end[1] + 220], end], colour, 7);
  }).join("");
  return nightRoom(S, ctx.rng) + cables + modelSvg(model, cam, S) + deskProps(S, 712, 760, 70);
}

/**
 * Near-pure function (records defs in S; advances ctx.rng). A Eurorack rack scene: a case on the desk filled with
 * modules (the inserts first, centred in the top row), patched with cables between its jacks.
 *
 * Args:
 *     inserts ([{hp, params, name, detailed}]), cableColours (hex list), cableCount (number), zoom (1 = whole case)
 */
function rackScene(ctx, S, inserts, cableColours, cableCount, zoom = 1, caseParams = {}) {
  const sink = [], params = {colour: "#2a2c33", accent: PAL.amber, hp: 84, rows: 2, cheeks: 1, fill: 0.92, ...caseParams};
  const model = caseModel(params, ctx, inserts, sink);
  let cam = fitCamera(camera(-6, caseTilt(params.rows) < 50 ? 50 : 36), modelPoints(model), {cx: 400, bottom: 760, w: 720, h: 600});
  if (zoom !== 1) cam = zoomCamera(cam, model.focusInsert ?? model.focus, zoom, 400, 380);
  const body = modelSvg(model, cam, S);
  const rng = layoutRng(ctx), cables = [];
  for (let i = 0; i < cableCount && sink.length > 1; i++) {
    const a = sink[Math.floor(rng() * sink.length)], b = sink[Math.floor(rng() * sink.length)];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 30) continue;
    const sag = 50 + Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.35, w = 5 * cam.s / 1.6;
    cables.push(cableSvg([a, [a[0], a[1] + sag], [b[0], b[1] + sag], b], cycle(cableColours, i), Math.max(4, w)) + [a, b].map(([x, y]) => plugHead(x, y, cycle(cableColours, i), Math.max(4, w), S)).join(""));
  }
  return nightRoom(S, ctx.rng, 560, 470) + body + cables.join("");
}

/** Near-pure function (records defs in S). A jack plug seen head-on, plugged into a socket. Example: plugHead(100, 100, "#ef7f6c", 6, S) */
function plugHead(x, y, colour, width, S) {
  return `<circle cx="${n(x + width * 0.3)}" cy="${n(y + width * 0.4)}" r="${n(width * 1.15)}" fill="#000" opacity="0.35"/>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(width * 1.05)}" fill="${capFill(S, colour)}"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(width * 0.45)}" fill="${shade(colour, -0.35)}"/>`;
}

// ---------------------------------------------------------------- headphones (2D)

/** Headphone proportions (px in the 800 frame) for the symmetric front view. */
const HP = {cupW: 74, cushionW: 46, cupH: 214, gap: 168, bandTop: 168, bandW: 30};

/**
 * Near-pure function (records defs in S). One headphone cup seen edge-on (front view): shell, trim ring, cushion.
 * `side` is -1 for the left cup (cushion faces right) and 1 for the right cup.
 */
function cupEdge(S, p, cx, cy, side) {
  const shell = barrelFill(S, p.colour), cushion = barrelFill(S, p.cushion), h = HP.cupH;
  const shellX = side < 0 ? cx - HP.cupW : cx + HP.cushionW * 0, cushX = side < 0 ? cx : cx - HP.cushionW;
  const sx = side < 0 ? cx - HP.cupW : cx;
  return `<rect x="${n(cushX + (side < 0 ? 4 : 0))}" y="${n(cy - h / 2 + 10)}" width="${HP.cushionW}" height="${h - 20}" rx="22" fill="${cushion}"/>` +
    `<path d="M${n(cushX + HP.cushionW / 2 + (side < 0 ? 4 : 0))} ${n(cy - h / 2 + 22)}v${h - 44}" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1.5" stroke-dasharray="4 4"/>` +
    `<rect x="${n(sx + (side < 0 ? 0 : 0))}" y="${n(cy - h / 2)}" width="${HP.cupW}" height="${h}" rx="34" fill="${shell}" transform="translate(${side < 0 ? 0 : 0} 0)"/>` +
    `<rect x="${n(side < 0 ? cx - 8 : cx)}" y="${n(cy - h / 2 + 6)}" width="8" height="${h - 12}" rx="4" fill="${p.accent}"/>` +
    `<rect x="${n(shellX + 14)}" y="${n(cy - h / 2 + 18)}" width="10" height="${h - 60}" rx="5" fill="#ffffff" opacity="0.16"/>`;
}

/**
 * Near-pure function (records defs in S). Headphones from the front: arched band with a padded underside, metal
 * yokes and both cups edge-on, resting on their cups at `rest`. `k` scales around (cx, rest).
 */
function headphonesFront(S, p, cx, rest, k = 1) {
  const cy = rest - HP.cupH / 2, lx = cx - HP.gap, rx = cx + HP.gap, top = HP.bandTop;
  const band = `M${lx - 30} ${cy - 70}C${lx - 40} ${top - 10} ${rx + 40} ${top - 10} ${rx + 30} ${cy - 70}`;
  const pad = `M${lx - 14} ${cy - 92}C${lx - 22} ${top + 32} ${rx + 22} ${top + 32} ${rx + 14} ${cy - 92}`;
  const yoke = side => {
    const x = side < 0 ? lx - 37 : rx + 37;
    return `<path d="M${x} ${cy - 74}V${cy - 112}" stroke="${PAL.metal}" stroke-width="8" stroke-linecap="round"/>` +
      `<path d="M${x - 2} ${cy - 112}V${cy - 140}" stroke="${shade(PAL.metal, -0.25)}" stroke-width="5"/>` +
      `<path d="M${x - 40} ${cy - 40}Q${x - 40} ${cy - 84} ${x} ${cy - 84}Q${x + 40} ${cy - 84} ${x + 40} ${cy - 40}" fill="none" stroke="${PAL.metal}" stroke-width="6" stroke-linecap="round" transform="translate(${side < 0 ? 0 : 0} 0)"/>`;
  };
  const coil = p.cable ? coilPath(lx - 37, rest - 4, 150, rest + 40, 14) : "";
  const g = `<path d="${band}" fill="none" stroke="${shade(p.colour, -0.35)}" stroke-width="${HP.bandW + 6}" stroke-linecap="round"/>` +
    `<path d="${band}" fill="none" stroke="${p.colour}" stroke-width="${HP.bandW}" stroke-linecap="round"/>` +
    `<path d="${band}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="6" stroke-linecap="round" transform="translate(-3 -8)"/>` +
    `<path d="${pad}" fill="none" stroke="${p.cushion}" stroke-width="22" stroke-linecap="round"/>` +
    `<path d="${pad}" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1.4" stroke-dasharray="5 4"/>` +
    yoke(-1) + yoke(1) + cupEdge(S, p, lx, cy, -1) + cupEdge(S, p, rx, cy, 1) +
    (coil ? `<path d="${coil}" fill="none" stroke="${shade(p.accent, -0.45)}" stroke-width="7"/><path d="${coil}" fill="none" stroke="${p.accent}" stroke-width="4.5"/>` : "");
  return k === 1 ? g : `<g transform="translate(${n(cx * (1 - k))} ${n(rest * (1 - k))}) scale(${k})">${g}</g>`;
}

/**
 * Pure function. A coiled cable lying on the floor: loops along a line from (x0, y0) to (x1, y1).
 *
 * Examples:
 *     coilPath(0, 0, 100, 0, 10)  // "M0 0L…" (a curly line)
 */
function coilPath(x0, y0, x1, y1, loops) {
  const count = loops * 10, r = 11;
  return "M" + Array.from({length: count + 1}, (_, i) => {
    const t = i / count, a = t * loops * 2 * Math.PI;
    return `${n(x0 + (x1 - x0) * t + Math.sin(a) * r * 0.9)} ${n(y0 + (y1 - y0) * t - Math.cos(a) * r * 0.45 + r * 0.45)}`;
  }).join("L");
}

/**
 * Near-pure function (records defs in S). A headphone cup seen from outside at 3/4: the cup's depth as an offset
 * ellipse, the shell face, the trim ring, an embossed name. (cx, cy) centre, rx/ry face radii, depth offset (px).
 */
function cupFace(S, p, cx, cy, rx, ry, depth, name) {
  const face = S.ref(`cupface${p.colour}`, id => radial(id, [[0, shade(p.colour, 0.3)], [0.6, p.colour], [1, shade(p.colour, -0.3)]], 0.35, 0.3, 0.8));
  return `<ellipse cx="${n(cx + depth)}" cy="${n(cy + depth * 0.15)}" rx="${n(rx)}" ry="${n(ry)}" fill="${p.cushion}"/>` +
    `<ellipse cx="${n(cx + depth * 0.55)}" cy="${n(cy + depth * 0.08)}" rx="${n(rx)}" ry="${n(ry)}" fill="${shade(p.colour, -0.45)}"/>` +
    `<ellipse cx="${n(cx + depth * 0.4)}" cy="${n(cy + depth * 0.06)}" rx="${n(rx)}" ry="${n(ry)}" fill="${p.accent}"/>` +
    `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${face}"/>` +
    `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * 0.62)}" ry="${n(ry * 0.62)}" fill="none" stroke="${shade(p.colour, -0.25)}" stroke-width="${n(rx * 0.03)}"/>` +
    `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * 0.6)}" ry="${n(ry * 0.6)}" fill="none" stroke="#ffffff" stroke-opacity="0.15" stroke-width="${n(rx * 0.012)}" transform="translate(${n(-rx * 0.01)} ${n(-ry * 0.012)})"/>` +
    `<path d="M${n(cx - rx * 0.55)} ${n(cy - ry * 0.5)}A${n(rx * 0.85)} ${n(ry * 0.85)} 0 0 1 ${n(cx + rx * 0.2)} ${n(cy - ry * 0.8)}" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="${n(rx * 0.06)}" stroke-linecap="round"/>` +
    `<text x="${n(cx)}" y="${n(cy + ry * 0.05)}" font-size="${n(Math.min(rx * 0.16, rx * 1.1 / (name.length * 0.66)))}" font-family="sans-serif" font-weight="700" letter-spacing="${n(rx * 0.01)}" text-anchor="middle" fill="${shade(p.colour, 0.38)}">${esc(name)}</text>` +  // the name fits inside the cup: about 0.66 em per letter, at most 1.1 cup radii wide
    `<circle cx="${n(cx)}" cy="${n(cy + ry * 0.28)}" r="${n(rx * 0.035)}" fill="${p.accent}"/>`;
}

/** Near-pure function (records defs in S). Headphones at a 3/4 angle: far cup cushion, band over the top, near cup face. */
function headphonesAngle(S, p, name) {
  const far = `<ellipse cx="575" cy="420" rx="62" ry="118" fill="${shade(p.colour, -0.3)}"/><ellipse cx="560" cy="422" rx="52" ry="104" fill="${barrelFill(S, p.cushion)}"/>` +
    `<ellipse cx="560" cy="422" rx="26" ry="62" fill="${shade(p.cushion, -0.3)}"/><ellipse cx="562" cy="422" rx="40" ry="88" fill="none" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  const band = "M262 330C230 120 560 60 590 300";
  const g = `<path d="${band}" fill="none" stroke="${shade(p.colour, -0.35)}" stroke-width="38" stroke-linecap="round"/>` +
    `<path d="${band}" fill="none" stroke="${p.colour}" stroke-width="31" stroke-linecap="round"/>` +
    `<path d="M268 310C246 150 520 92 572 230" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M300 320C282 170 540 120 566 300" fill="none" stroke="${p.cushion}" stroke-width="18" stroke-linecap="round"/>`;
  const yoke = `<path d="M232 470Q232 296 330 296Q428 296 428 470" fill="none" stroke="${PAL.metal}" stroke-width="9" stroke-linecap="round"/><path d="M330 296V250" stroke="${PAL.metal}" stroke-width="10" stroke-linecap="round"/>`;
  const cable = p.cable ? (() => { const c = coilPath(330, 610, 600, 650, 13); return `<path d="M330 560Q332 600 330 612" stroke="${shade(p.accent, -0.4)}" stroke-width="8" fill="none"/><path d="${c}" fill="none" stroke="${shade(p.accent, -0.45)}" stroke-width="7"/><path d="${c}" fill="none" stroke="${p.accent}" stroke-width="4.5"/>`; })() : "";
  return `<ellipse cx="420" cy="${REST_Y - 4}" rx="260" ry="22" fill="#000" opacity="0.28" filter="${blur(S, 14)}"/>` + far + g + cable + yoke + cupFace(S, p, 330, 470, 118, 150, 34, name);
}

/** Near-pure function (records defs in S). Close-up of the near cup: face, trim, yoke pivot and cushion stitching. */
function headphonesDetail(S, p, name) {
  return `<ellipse cx="560" cy="470" rx="360" ry="420" fill="${barrelFill(S, p.cushion)}"/>` +
    `<ellipse cx="560" cy="470" rx="330" ry="390" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="3" stroke-dasharray="10 8"/>` +
    `<path d="M120 -40Q60 300 150 470" fill="none" stroke="${PAL.metal}" stroke-width="26" stroke-linecap="round"/><path d="M118 -40Q62 300 148 470" fill="none" stroke="#ffffff" stroke-opacity="0.4" stroke-width="5"/>` +
    cupFace(S, p, 400, 470, 300, 360, 70, name) +
    `<circle cx="150" cy="470" r="24" fill="${capFill(S, PAL.metal)}"/><path d="M140 470h20" stroke="#666" stroke-width="4"/>`;
}

/** Near-pure function (records defs in S; advances ctx.rng). Headphones hanging on a stand next to a keyboard at night. */
function headphonesScene(S, p, ctx) {
  const keys = keyboardModel({...KINDS_DEFAULTS["keyboard-synth"], colour: PAL.graphite, accent: PAL.mint, keys: 49, knobsPerRow: 8}, {product: {id: "scene-keys", name: "", brand: ""}});
  const cam = fitCamera(camera(-14, 30), modelPoints(keys), {cx: 300, bottom: 720, w: 620, h: 300});
  const stand = `<ellipse cx="600" cy="742" rx="90" ry="20" fill="#000" opacity="0.4" filter="${blur(S, 6)}"/><ellipse cx="600" cy="736" rx="80" ry="16" fill="#1a1b22"/>` +
    `<rect x="592" y="300" width="16" height="436" fill="${barrelFill(S, "#2b2d36")}"/><path d="M560 300Q600 270 640 300" fill="none" stroke="#2b2d36" stroke-width="18" stroke-linecap="round"/>`;
  return nightRoom(S, ctx.rng) + modelSvg(keys, cam, S) + stand + headphonesFront(S, {...p, cable: 0}, 600, 640, 0.62);
}

// ---------------------------------------------------------------- patch cables (2D)

/**
 * Near-pure function (records defs in S). A 3.5 mm jack plug along +x in local units (barrel diameter = 1), placed
 * at (x, y), rotated by `angle` degrees and scaled so the barrel is `size` px thick. The cable leaves towards -x.
 */
function plug(S, x, y, angle, colour, size) {
  const metal = tubeFill(S, PAL.metal), body = tubeFill(S, colour);
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)}) scale(${n(size)})">` +
    `<path d="M-1.6 -0.24L0 -0.42V0.42L-1.6 0.24Z" fill="${body}"/>` +
    `<rect x="0" y="-0.5" width="2.6" height="1" rx="0.22" fill="${body}"/>` +
    `<path d="M0.9 -0.5v1M1.25 -0.5v1M1.6 -0.5v1" stroke="#000" stroke-opacity="0.25" stroke-width="0.06"/>` +
    `<rect x="2.6" y="-0.22" width="1.45" height="0.44" fill="${metal}"/><rect x="4.05" y="-0.22" width="0.12" height="0.44" fill="#111"/>` +
    `<path d="M4.17 -0.22H4.4A0.22 0.22 0 0 1 4.4 0.22H4.17Z" fill="${metal}"/></g>`;
}

/** Pure function. Colours of a cable bundle: the main colour then the others, cycling, `count` long. Example: bundleColours({colour: "#f00", colours: ["#0f0"], count: 3})  // ["#f00", "#0f0", "#f00"] */
function bundleColours(p) {
  const list = [p.colour, ...(p.colours ?? [])];
  return Array.from({length: p.count}, (_, i) => cycle(list, i));
}

/** Near-pure function (records defs in S). Cables laid on the floor as concentric arcs, plugs at both ends. */
function cablesFront(S, p) {
  const colours = bundleColours(p), cy = REST_Y - 30, inner = 120, outer = 340, step = (outer - inner) / Math.max(1, p.count - 1);
  const arcs = colours.map((c, i) => {
    const rx = outer - i * step, ry = rx * 0.48, d = `M${n(400 - rx)} ${cy}A${n(rx)} ${n(ry)} 0 0 1 ${n(400 + rx)} ${cy}`;
    return {d, c, rx};
  });
  const shadow = `<g filter="${blur(S, 4)}" opacity="0.4" transform="translate(4 8)">${arcs.map(a => `<path d="${a.d}" fill="none" stroke="#000" stroke-width="9"/>`).join("")}</g>`;
  const bodies = arcs.map(a => `<path d="${a.d}" fill="none" stroke="${shade(a.c, -0.45)}" stroke-width="10" stroke-linecap="round"/><path d="${a.d}" fill="none" stroke="${a.c}" stroke-width="7.5"/><path d="${a.d}" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2" transform="translate(-1 -2)"/>`).join("");
  const plugs = arcs.map(a => plug(S, 400 - a.rx, cy - 2, 90, a.c, 13) + plug(S, 400 + a.rx, cy - 2, 90, a.c, 13)).join("");
  return shadow + bodies + plugs;
}

/** Near-pure function (records defs in S). A coiled hank of cables tied with a strap, ends fanning out with plugs. */
function cablesAngle(S, p) {
  const colours = bundleColours(p);
  const loops = colours.map((c, i) => {
    const off = (i - colours.length / 2) * 5;
    return `<ellipse cx="${n(390 + off)}" cy="${n(430 + off * 0.6)}" rx="${n(205 - Math.abs(off) * 0.4)}" ry="${n(150 - Math.abs(off) * 0.3)}" fill="none" stroke="${shade(c, -0.45)}" stroke-width="10" transform="rotate(-14 390 430)"/>` +
      `<ellipse cx="${n(390 + off)}" cy="${n(430 + off * 0.6)}" rx="${n(205 - Math.abs(off) * 0.4)}" ry="${n(150 - Math.abs(off) * 0.3)}" fill="none" stroke="${c}" stroke-width="7" transform="rotate(-14 390 430)"/>`;
  }).join("");
  const ends = colours.slice(0, Math.min(colours.length, 6)).map((c, i) => {
    const sx = 540 + i * 6, sy = 520 + i * 4, ex = 470 + i * 52, ey = REST_Y - 6 - (i % 2) * 20;
    const d = `M${sx} ${sy}C${sx + 30} ${sy + 50} ${ex - 40} ${ey} ${ex} ${ey}`;
    return `<path d="${d}" fill="none" stroke="${shade(c, -0.45)}" stroke-width="10"/><path d="${d}" fill="none" stroke="${c}" stroke-width="7"/>` + plug(S, ex, ey, -6 + i * 4, c, 13);
  }).join("");
  const strap = `<path d="M196 360l40 -12l40 150l-40 12z" fill="${shade(PAL.graphite, -0.2)}"/><path d="M206 366l24 -7l34 130l-24 7z" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2" stroke-dasharray="5 4"/>`;
  return `<ellipse cx="420" cy="${REST_Y - 10}" rx="300" ry="34" fill="#000" opacity="0.3" filter="${blur(S, 16)}"/>` + loops + strap + ends;
}

/** Near-pure function (records defs in S). Close-up of four plugs crossing the frame. */
function cablesDetail(S, p) {
  const colours = bundleColours(p).slice(0, 4);
  return colours.map((c, i) => {
    const y = 230 + i * 120, x = 170 + i * 50, angle = -18 + i * 6, size = 58;
    const back = [x - Math.cos(angle * DEG) * size * 1.5, y - Math.sin(angle * DEG) * size * 1.5];
    const d = `M${n(back[0])} ${n(back[1])}C${n(back[0] - 160)} ${n(back[1] - 40)} -60 ${n(y + 80)} -200 ${n(y + 160)}`;
    return `<g filter="${blur(S, 10)}" opacity="0.35" transform="translate(16 26)"><path d="${d}" stroke="#000" stroke-width="28" fill="none"/>${plug(S, x, y, angle, "#000000", size)}</g>` +
      `<path d="${d}" fill="none" stroke="${shade(c, -0.45)}" stroke-width="30"/><path d="${d}" fill="none" stroke="${c}" stroke-width="24"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="5" transform="translate(-2 -6)"/>` +
      plug(S, x, y, angle, c, size);
  }).join("");
}

// ---------------------------------------------------------------- kinds

/** Default params per kind (shared with the 3D models; see agents/.scratchpad/store/voltage/kinds.md). */
const KINDS_DEFAULTS = {
  "keyboard-synth": {colour: "#cfd6e4", accent: "#ef7f6c", led: "#ffb347", keys: 37, knobRows: 2, knobsPerRow: 6, cheeks: 1, screen: "oled", wheels: 1},
  "desktop-synth": {colour: "#3b4049", accent: "#8fd3b6", led: "#ffb347", knobCols: 5, knobRows: 2, sliders: 0, screen: "oled", wedge: 0, cheeks: 0},
  "drum-machine": {colour: "#2c3166", accent: "#ffb347", led: "#ffb347", padRows: 4, padColours: ["#ef7f6c", "#ffb347", "#8fd3b6", "#7aa7ff"], knobs: 6, screen: "oled"},
  "eurorack-module": {colour: "#1d1f26", accent: "#cfd6e4", legend: "#f3efe6", hp: 10, knobs: 3, smallKnobs: 2, sliders: 0, jacks: 6, labels: ["TUNE", "FM", "PW", "WAVE"], title: "ROOT"},
  "sequencer": {colour: "#3a3f7a", accent: "#8fd3b6", led: "#ffb347", steps: 16, rows: 2, stepKnobs: 1},
  "patch-cables": {colour: "#ef7f6c", colours: ["#8fd3b6", "#ffb347", "#7aa7ff", "#cfd6e4"], count: 8},
  "headphones": {colour: "#3b4049", accent: "#ffb347", cushion: "#1c1d22", cable: 1},
  "case": {colour: "#2a2c33", accent: "#ffb347", hp: 84, rows: 2, cheeks: 1, fill: 0.85},
};

/**
 * Pure function. A kind entry for a prism-built instrument: studio views 0..2 and a scene for view 3.
 *
 * Examples:
 *     prismKind("Drum machine", "drum-machine", {}, drumModel, DESK_VIEWS, null).label  // "Drum machine"
 */
function prismKind(label, key, spec, build, views, scene) {
  return {
    label, defaults: KINDS_DEFAULTS[key], spec,
    draw(params, ctx) {
      const S = sheet(ctx.uid), p = {...KINDS_DEFAULTS[key], ...params};
      const body = ctx.view === 3 ? scene(p, ctx, S) : studioShot(build(p, ctx), ctx, S, views);
      return S.defs() + body;
    },
  };
}

/** Pure function. A kind entry drawn directly in 2D: draw2d(S, p, ctx) gives the markup for any view. */
function flatKind(label, key, spec, draw2d) {
  return {
    label, defaults: KINDS_DEFAULTS[key], spec,
    draw(params, ctx) {
      const S = sheet(ctx.uid), p = {...KINDS_DEFAULTS[key], ...params}, body = draw2d(S, p, ctx);
      return S.defs() + body;
    },
  };
}

export const kinds = {
  "keyboard-synth": prismKind("Keyboard synth", "keyboard-synth",
    {keys: {min: 25, max: 61, step: 12}, knobRows: {min: 1, max: 3, step: 1}, knobsPerRow: {min: 3, max: 10, step: 1}, cheeks: {min: 0, max: 1, step: 1}, wheels: {min: 0, max: 1, step: 1}},
    keyboardModel, DESK_VIEWS, (p, ctx, S) => deskScene(keyboardModel(p, ctx), ctx, S, DESK_VIEWS, [PAL.coral, PAL.mint, PAL.amber])),
  "desktop-synth": prismKind("Desktop synth", "desktop-synth",
    {knobCols: {min: 3, max: 8, step: 1}, knobRows: {min: 1, max: 3, step: 1}, sliders: {min: 0, max: 8, step: 1}, wedge: {min: 0, max: 1, step: 1}, cheeks: {min: 0, max: 1, step: 1}},
    desktopModel, DESK_VIEWS, (p, ctx, S) => deskScene(desktopModel(p, ctx), ctx, S, DESK_VIEWS, [PAL.mint, PAL.coral, PAL.amber])),
  "drum-machine": prismKind("Drum machine", "drum-machine",
    {padRows: {min: 2, max: 4, step: 1}, knobs: {min: 2, max: 10, step: 1}},
    drumModel, DESK_VIEWS, (p, ctx, S) => deskScene(drumModel(p, ctx), ctx, S, DESK_VIEWS, [PAL.amber, PAL.coral])),
  "eurorack-module": prismKind("Eurorack module", "eurorack-module",
    {hp: {min: 4, max: 42, step: 2}, knobs: {min: 0, max: 8, step: 1}, smallKnobs: {min: 0, max: 8, step: 1}, sliders: {min: 0, max: 6, step: 1}, jacks: {min: 0, max: 16, step: 1}},
    moduleModel, UPRIGHT_VIEWS, (p, ctx, S) => rackScene(ctx, S, [{hp: p.hp, params: p, name: ctx.product?.name ?? "", detailed: true}], [PAL.coral, PAL.mint, PAL.amber, PAL.sky], 5, 1.7)),
  "sequencer": prismKind("Step sequencer", "sequencer",
    {steps: {min: 8, max: 16, step: 8}, rows: {min: 1, max: 4, step: 1}, stepKnobs: {min: 0, max: 1, step: 1}},
    sequencerModel, DESK_VIEWS, (p, ctx, S) => deskScene(sequencerModel(p, ctx), ctx, S, DESK_VIEWS, [PAL.mint, PAL.coral, PAL.amber])),
  "patch-cables": flatKind("Patch cables", "patch-cables", {count: {min: 3, max: 12, step: 1}}, (S, p, ctx) =>
    ctx.view === 0 ? cablesFront(S, p) : ctx.view === 1 ? cablesAngle(S, p) : ctx.view === 2 ? cablesDetail(S, p)
      : rackScene(ctx, S, [], bundleColours(p), p.count, 1)),
  "headphones": flatKind("Headphones", "headphones", {cable: {min: 0, max: 1, step: 1}}, (S, p, ctx) =>
    ctx.view === 0 ? `<ellipse cx="400" cy="${REST_Y}" rx="280" ry="20" fill="#000" opacity="0.3" filter="${blur(S, 12)}"/>` + headphonesFront(S, p, 400, REST_Y)
      : ctx.view === 1 ? headphonesAngle(S, p, ctx.product?.name ?? "") : ctx.view === 2 ? headphonesDetail(S, p, ctx.product?.name ?? "") : headphonesScene(S, p, ctx)),
  "case": prismKind("Eurorack case", "case",
    {hp: {min: 84, max: 104, step: 20}, rows: {min: 1, max: 3, step: 1}, cheeks: {min: 0, max: 1, step: 1}, fill: {min: 0, max: 1, step: 0.05}},
    caseModel, CASE_VIEWS, (p, ctx, S) => deskScene(caseModel(p, ctx), ctx, S, CASE_VIEWS, [PAL.coral, PAL.mint])),
};

// ---------------------------------------------------------------- backdrop, hero, logo

/**
 * Pure function. The studio backdrop for views 0..2: a mid blue-grey wall lit from the top left, a warm amber kiss on
 * the right, and a floor from HORIZON_Y down. Reads in both light and dark UIs.
 *
 * Examples:
 *     backdrop({uid: "p1"})  // '<defs>…</defs><rect …/>…'
 */
export function backdrop(ctx) {
  const id = ctx.uid;
  const wall = linear(`${id}-bwall`, [[0, "#6c7591"], [1, "#8d96ae"]]);
  const floor = linear(`${id}-bfloor`, [[0, "#9098ae"], [0.35, "#858ea6"], [1, "#6d7690"]]);
  const key = radial(`${id}-bkey`, [[0, "#ffffff", 0.32], [1, "#ffffff", 0]], 0.28, 0.2, 0.7);
  const warm = radial(`${id}-bwarm`, [[0, PAL.amber, 0.22], [1, PAL.amber, 0]], 0.95, 0.55, 0.55);
  const cool = radial(`${id}-bcool`, [[0, PAL.mint, 0.12], [1, PAL.mint, 0]], 0.1, 0.95, 0.5);
  const seam = linear(`${id}-bseam`, [[0, "#000000", 0], [0.5, "#000000", 0.1], [1, "#000000", 0]]);
  return `<defs>${wall}${floor}${key}${warm}${cool}${seam}</defs><rect width="${SHOT}" height="${HORIZON_Y}" fill="url(#${id}-bwall)"/>` +
    `<rect y="${HORIZON_Y}" width="${SHOT}" height="${SHOT - HORIZON_Y}" fill="url(#${id}-bfloor)"/>` +
    `<rect y="${HORIZON_Y - 30}" width="${SHOT}" height="60" fill="url(#${id}-bseam)"/>` +
    `<rect width="${SHOT}" height="${SHOT}" fill="url(#${id}-bkey)"/><rect width="${SHOT}" height="${SHOT}" fill="url(#${id}-bwarm)"/><rect width="${SHOT}" height="${SHOT}" fill="url(#${id}-bcool)"/>`;
}

/**
 * Near-pure function (advances ctx.rng). The store banner (1600 x 600): an aurora of waveforms over a night sky, a
 * keyboard synth and a drum machine on a desk, patch cables arcing, a lamp's warm glow. The left 45% stays calm.
 */
export function hero(ctx) {
  const S = sheet(ctx.uid), rng = ctx.rng, W = 1600, H = 600, deskY = 440;
  const sky = S.ref("hsky", id => linear(id, [[0, "#101334"], [0.55, "#262c62"], [1, "#3e4384"]]));
  const desk = S.ref("hdesk", id => linear(id, [[0, "#5c3c29"], [0.3, "#3d281c"], [1, "#1d130d"]]));
  const glow = S.ref("hglow", id => radial(id, [[0, "#ffcf8a", 0.6], [0.4, PAL.amber, 0.22], [1, PAL.amber, 0]]));
  const aur = (c, o) => S.ref(`haur${c}`, id => linear(id, [[0, c, 0], [0.5, c, o], [1, c, 0]]));
  const ribbon = (y0, amp, freq, phase, thick, x0) => {
    const top = Array.from({length: 25}, (_, i) => [x0 + ((W - x0) * i) / 24, y0 + Math.sin(i * freq + phase) * amp]);
    return `M${pts(top).replace(/ /g, "L")}L${pts([...top].reverse().map(([x, y], i) => [x, y + thick * (0.6 + 0.4 * Math.sin(i * 0.5))])).replace(/ /g, "L")}Z`;
  };
  const stars = Array.from({length: 50}, () => {
    const x = 500 + Math.pow(rng(), 0.7) * 1100, y = rng() * 330;
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.8 + rng() * 1.6)}" fill="#fff" opacity="${n(0.3 + rng() * 0.6)}"/>`;
  }).join("");
  const synthCtx = {product: {id: "hero-synth", name: "Nightbloom 37", brand: "Voltage Garden"}};
  const synth = keyboardModel({...KINDS_DEFAULTS["keyboard-synth"], colour: PAL.moon, accent: PAL.coral, knobsPerRow: 7}, synthCtx);
  const synthCam = fitCamera(camera(-12, 30), modelPoints(synth), {cx: 1010, bottom: 545, w: 600, h: 250});
  const drums = drumModel({...KINDS_DEFAULTS["drum-machine"]}, {product: {id: "hero-drums", name: "Firefly", brand: "Voltage Garden"}});
  const drumCam = fitCamera(camera(-22, 34), modelPoints(drums), {cx: 1420, bottom: 520, w: 250, h: 140});
  const anchors = synth.anchors.map(a => project(synthCam, a));
  const cables = [
    cableSvg([[anchors[0][0], anchors[0][1] + 6], [anchors[0][0] - 40, 120], [700, 40], [560, -40]], PAL.coral, 7),
    cableSvg([[anchors[1][0], anchors[1][1] + 6], [anchors[1][0] + 30, 150], [1300, 180], [project(drumCam, drums.anchors[0])[0], project(drumCam, drums.anchors[0])[1] + 4]], PAL.mint, 7),
    cableSvg([[anchors[2][0], anchors[2][1] + 6], [anchors[2][0] + 60, 60], [1560, 80], [1660, 150]], PAL.amber, 7),
  ].join("");
  const body = `<rect width="${W}" height="${H}" fill="${sky}"/>` + stars +
    `<path d="${ribbon(150, 34, 0.55, 0.4, 70, 640)}" fill="${aur(PAL.mint, 0.42)}"/><path d="${ribbon(210, 24, 0.7, 2.1, 40, 760)}" fill="${aur(PAL.coral, 0.32)}"/>` +
    `<path d="${ribbon(110, 20, 0.9, 1.2, 26, 900)}" fill="${aur(PAL.sky, 0.3)}"/>` +
    `<circle cx="1480" cy="300" r="420" fill="${glow}"/>` +
    `<rect y="${deskY}" width="${W}" height="${H - deskY}" fill="${desk}"/><path d="M0 ${deskY}H${W}" stroke="${PAL.amber}" stroke-opacity="0.25" stroke-width="2"/>` +
    `<ellipse cx="1300" cy="${deskY + 70}" rx="520" ry="90" fill="${glow}" opacity="0.7"/>` +
    cables + modelSvg(drums, drumCam, S) + modelSvg(synth, synthCam, S) + sprout(S, 600, deskY + 70, 1.1);
  return S.defs() + body;
}

/** Near-pure function (records defs in S). A small pot with a waveform sprout (the store's motif) as a desk prop. */
function sprout(S, x, y, k) {
  const pot = S.ref("pot", id => linear(id, [[0, "#d98a6c"], [1, "#9a5040"]], 0, 0, 1, 0));
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(k)})"><ellipse cx="0" cy="0" rx="40" ry="9" fill="#000" opacity="0.35"/>` +
    `<path d="M-30 -60L-24 -2Q0 6 24 -2L30 -60Z" fill="${pot}"/><ellipse cx="0" cy="-60" rx="30" ry="7" fill="#3a2417"/>` +
    `<path d="M0 -60C2 -90 -4 -110 2 -130" fill="none" stroke="${PAL.mint}" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M1 -112C-10 -140 -44 -140 -50 -122C-38 -112 -18 -108 1 -112Z" fill="${PAL.mint}"/>` +
    `<path d="M3 -124L44 -160L44 -128Z" fill="${PAL.coral}" stroke="${PAL.coral}" stroke-width="3" stroke-linejoin="round"/></g>`;
}

/**
 * Pure function. The logo mark (120 x 120): an indigo tile with a sprout whose leaves are a sine lobe (mint) and a
 * saw tooth (coral), and an amber LED seed. Thick shapes so it reads at 20 px.
 *
 * Examples:
 *     logo({uid: "logo-voltage"})  // '<defs>…</defs><rect …/>…'
 */
export function logo(ctx) {
  const id = ctx.uid, tile = linear(`${id}-tile`, [[0, "#3a3f7a"], [1, "#1e2147"]], 0, 0, 1, 1);
  const sine = Array.from({length: 17}, (_, i) => { const t = i / 16; return [58 - t * 44, 62 - Math.sin(t * Math.PI) * 24 - t * 12]; });
  return `<defs>${tile}</defs><rect x="4" y="4" width="112" height="112" rx="28" fill="url(#${id}-tile)"/>` +
    `<path d="M58 62L${pts(sine).replace(/ /g, "L")}Q34 66 58 62Z" fill="${PAL.mint}"/>` +
    `<path d="M62 54L104 24V60Z" fill="${PAL.coral}" stroke="${PAL.coral}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M60 98C60 82 58 70 60 52" fill="none" stroke="${PAL.mint}" stroke-width="9" stroke-linecap="round"/>` +
    `<circle cx="60" cy="100" r="9" fill="${PAL.amber}"/><circle cx="60" cy="100" r="15" fill="${PAL.amber}" opacity="0.25"/>`;
}
