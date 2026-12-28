/**
 * Prop kinds of the landmarks (registered in finds/propkinds.js): `textplane`, a sign or a screen that shows words, and `ferry`, a big
 * harbour boat that runs a route. Both follow the prop rules of propkinds.js: a pure function of the world clock, built only near the player.
 */
import * as THREE from "three";
import {shadedBox} from "../animals.js";
import {roundTrip, cumulative, alongPolyline, hash01} from "../finds/motion.js";
import {shopIconCanvas} from "../shops/signicon.js";
import {STYLES, PIXELS_PER_BLOCK, LINE_SPACING, wrapText, fitText, growthFor, textBox} from "../signs/layout.js";
import {makeSign} from "../signs/text.js";

export {wrapText};

/** Distance from the player (blocks) within which a text plane or a ferry exists. */
export const TEXT_RADIUS = 70, FERRY_RADIUS = 220;
/** Seconds each line of a screen stays up, and how long its glitch lasts. */
const SCREEN_HOLD = 5, SCREEN_GLITCH = 0.25;
/** Font used on the canvas: the pixel faces of the game are loaded as web fonts, with a monospace fallback. */
const FONT_FAMILY = "'Jersey 10', 'Micro 5', monospace";
/** Share of a sign's height left empty round its icon. */
const ICON_PAD = 0.1;

/** Command. Draws a text into a canvas in a style; with an `icon` (an item key) its picture stands in a square at the left and the words take the rest. */
function paint(canvas, text, style, glitch = 0, icon = null, colors = null) {
  const ctx = canvas.getContext("2d"), {height: H} = canvas, st = colors ?? STYLES[style] ?? STYLES.sign;
  const box = textBox(canvas.width, H, !!icon), {x: left, y: top, w: W, h: room} = box.text; // where the words go (signs/layout.js textBox)
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = st.bg; ctx.fillRect(0, 0, canvas.width, H);
  ctx.strokeStyle = st.edge; ctx.lineWidth = Math.max(2, H / 20); ctx.strokeRect(0, 0, canvas.width, H);
  if (icon) { const {x, y, side} = box.icon, pad = side * ICON_PAD, beside = left > 0; ctx.drawImage(shopIconCanvas(icon), x + pad, y + pad + (beside ? (H - side) / 2 : 0), side - 2 * pad, side - 2 * pad); }
  const {size, lines} = fitText(text, W, room, (line, fontSize) => { ctx.font = `bold ${fontSize}px ${FONT_FAMILY}`; return ctx.measureText(line).width; });
  ctx.font = `bold ${size}px ${FONT_FAMILY}`;
  ctx.fillStyle = st.fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const total = lines.length * size * LINE_SPACING;
  lines.forEach((l, i) => ctx.fillText(l, left + W / 2 + (glitch ? (Math.random() - 0.5) * glitch * W * 0.08 : 0), top + room / 2 - total / 2 + (i + 0.5) * size * LINE_SPACING));
  if (style === "screen") {
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, canvas.width, 1);
  }
}

/**
 * Command. A sign or a screen. spec: {x, y, z (centre), rot (facing 0..3 of its front), w, h (blocks), text or texts[], style}.
 * A screen with several texts shows them in turn, with a short glitch between them. Optional, for shop signs (shops/fronts.js): `colors` {bg, fg, edge}
 * replaces the style's colours, `yaw` turns the sign about its middle (radians, the sign swung on its bracket) and `tilt` leans it sideways (radians).
 */
export function makeTextPlane(spec) {
  const texts = spec.texts ?? [spec.text], style = spec.style ?? "sign", icon = spec.icon ?? null;
  const grow = Math.max(...texts.map(text => growthFor({text, w: spec.w ?? 3, h: spec.h ?? 1.5, icon, colors: spec.colors}))); // a board too small for its words grows until the font is readable (signs/layout.js LEGIBLE)
  const w = (spec.w ?? 3) * grow, h = (spec.h ?? 1.5) * grow;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(32, Math.round(w * PIXELS_PER_BLOCK)); canvas.height = Math.max(16, Math.round(h * PIXELS_PER_BLOCK));
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  paint(canvas, texts[0], style, 0, spec.icon ?? null, spec.colors ?? null); tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({map: tex, side: THREE.DoubleSide, toneMapped: false});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = -(spec.rot ?? 0) * Math.PI / 2 + (spec.yaw ?? 0);
  group.rotation.z = spec.tilt ?? 0;
  group.add(mesh);
  mesh.position.z = -0.02 + (spec.lean ?? 0); // the front of a facing-n plane looks toward -z; `lean` moves it back toward the wall behind it
  mesh.rotation.y = Math.PI;
  mesh.position.y = (h - (spec.h ?? 1.5)) / 2; // a board that grew keeps its bottom edge (it stands on a post or an awning) and grows upward
  let shown = 0, glitching = false;
  const emissive = style === "screen";
  const phase = hash01(spec.x * 7 + spec.z * 3) * 20;
  return {group, bright: emissive ? mat : null, lit: emissive ? null : mat, dispose: () => { tex.dispose(); mat.dispose(); mesh.geometry.dispose(); },
    /** Query. The words on the board now (a screen shows its texts in turn), as a sign record (signs/text.js): what the reading view shows. */
    getSignText: () => makeSign({style, text: texts[shown], icon, colors: spec.colors ?? null}),
    /** Query. The board's face in the world: its middle, the way it looks out (unit), its right (unit) and its size, for the crosshair test (signs/runtime.js). */
    face: () => {
      mesh.updateWorldMatrix(true, false);
      const centre = mesh.getWorldPosition(new THREE.Vector3()), q = mesh.getWorldQuaternion(new THREE.Quaternion());
      return {centre, normal: new THREE.Vector3(0, 0, 1).applyQuaternion(q), right: new THREE.Vector3(1, 0, 0).applyQuaternion(q), w, h};
    },
    update: texts.length > 1 || emissive ? clock => {
      const t = clock + phase, idx = Math.floor(t / SCREEN_HOLD) % texts.length, into = t % SCREEN_HOLD;
      const g = into < SCREEN_GLITCH;
      if (idx !== shown || g !== glitching || (g && Math.random() < 0.5)) { shown = idx; glitching = g; paint(canvas, texts[idx], style, g ? 1 : 0, null, spec.colors ?? null); tex.needsUpdate = true; }
    } : null};
}

/** Colours of the ferry: hull, deck house, trim and funnel. */
const FERRY = {hull: "#1f5a4a", white: "#e8e8e2", trim: "#c8a64a", dark: "#2a2e34", glass: "#6ab0c8"};
/** Ferry model size in blocks: length, width, hull height. */
const FERRY_LEN = 22, FERRY_WID = 7, FERRY_HULL = 2;

/** Command. A harbour ferry that runs a route back and forth. spec: {x, y, z, route [[x, z], ...], rate (blocks per second)}. */
export function makeFerry(spec) {
  const lit = new THREE.MeshBasicMaterial({vertexColors: true}), bright = new THREE.MeshBasicMaterial({vertexColors: true});
  const group = new THREE.Group(), boat = new THREE.Group();
  group.add(boat);
  const add = (size, hex, at, mat = lit) => { const m = new THREE.Mesh(shadedBox(size, hex), mat); m.position.set(...at); boat.add(m); return m; };
  add([FERRY_WID, FERRY_HULL, FERRY_LEN], FERRY.hull, [0, FERRY_HULL / 2, 0]);
  add([FERRY_WID - 1.2, 0.5, FERRY_LEN - 4], FERRY.dark, [0, FERRY_HULL + 0.25, -0.5]);
  add([FERRY_WID - 0.4, 0.4, 5], FERRY.hull, [0, FERRY_HULL + 0.2, FERRY_LEN / 2 - 1.5]);
  add([FERRY_WID - 1.4, 3, FERRY_LEN - 10], FERRY.white, [0, FERRY_HULL + 2, 1]);
  add([FERRY_WID - 1.2, 0.5, FERRY_LEN - 9], FERRY.trim, [0, FERRY_HULL + 3.7, 1]);
  for (const side of [-1, 1]) add([0.06, 1, FERRY_LEN - 12], FERRY.glass, [side * (FERRY_WID - 1.4) / 2, FERRY_HULL + 2.2, 1], bright);
  add([FERRY_WID - 3, 2, 6], FERRY.white, [0, FERRY_HULL + 4.9, -1]);
  add([FERRY_WID - 3.2, 0.5, 5.4], FERRY.glass, [0, FERRY_HULL + 5.1, -1.2], bright);
  add([1.6, 2.6, 2.2], FERRY.trim, [0, FERRY_HULL + 7.2, 3.4]);
  add([1.7, 0.4, 2.3], FERRY.dark, [0, FERRY_HULL + 8.7, 3.4]);
  add([0.15, 3, 0.15], FERRY.dark, [0, FERRY_HULL + 7.5, -3]);
  add([0.5, 0.3, 0.5], "#ffe9a0", [0, FERRY_HULL + 9.1, -3], bright);
  const route = spec.route ?? [[spec.x, spec.z]], cum = cumulative(route), len = cum[cum.length - 1];
  const phase = hash01(spec.x * 3 + spec.z * 5) * 90, rate = spec.rate ?? 1.6, bob = hash01(spec.x + spec.z) * 6;
  return {group, lit, bright, update: clock => {
    let x = route[0][0], z = route[0][1], yaw = 0;
    if (len > 0) {
      const t = roundTrip(len, clock + phase, rate, 14), p = alongPolyline(route, cum, t.s);
      x = p.x; z = p.z; yaw = Math.atan2(-p.dx * t.dir, -p.dz * t.dir);
    }
    group.position.set(x + 0.5, spec.y + Math.sin(clock * 0.9 + bob) * 0.08, z + 0.5);
    boat.rotation.y = yaw; boat.rotation.z = Math.sin(clock * 0.7 + bob) * 0.015;
  }};
}

/** The kinds to add to PROP_KINDS in finds/propkinds.js. */
export const LANDMARK_PROP_KINDS = {
  textplane: {radius: TEXT_RADIUS, make: makeTextPlane},
  ferry: {radius: FERRY_RADIUS, make: makeFerry},
};
