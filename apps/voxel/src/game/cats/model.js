/**
 * The house cat's coats, its box model and its poses (cats/index.js has the behaviour). One model, nine coats: the colours here, the
 * patterns (stripes, patches, socks, a mask) in skins/specs.js. A kitten is the same model at KITTEN_SCALE.
 */
/** Scale of a kitten's whole model, and how much bigger its head is against its body (a kitten has a big head). */
export const KITTEN_SCALE = 0.62, KITTEN_HEAD = 1.3;
/** Eye colour of a coat that does not name one. */
const GREEN_EYES = "#7ad060";

/**
 * Coats: body and ear colours; optional `leg` (socks and points), `tail` and `eye`. The pattern of each coat is in skins/specs.js (cat).
 * The keys are saved with a friend cat, so they never change.
 */
export const CAT_LOOKS = {
  tabby: {body: "#d08a48", ear: "#a86a30"},
  grey: {body: "#8e949c", ear: "#6a7078"},
  black: {body: "#2e2d33", ear: "#1e1e24", eye: "#e8c040"},
  cream: {body: "#eadfc8", ear: "#c8b898"},
  white: {body: "#f2f0ea", ear: "#e8b8b0", eye: "#6ab0e8"},
  ginger: {body: "#d8742e", ear: "#b25a1c"},
  calico: {body: "#f0ece2", ear: "#d8742e", eye: "#c8a040"},
  tuxedo: {body: "#26252b", ear: "#1a1a20", leg: "#f0ece2", eye: "#e8c040"},
  siamese: {body: "#e8dcc2", ear: "#4a3a34", leg: "#4a3a34", tail: "#4a3a34", eye: "#5aa0e8"},
};

/**
 * Pure function. The part list of a house cat (parent first). y = 0 is the feet, the front is -z.
 *
 * @param {{look: string}} variant
 * @param {Function} part - animals.js `part` (passed in so this file imports nothing: animals.js reads it while it loads)
 * @returns {object[]}
 * @example catModel({look: "siamese"}, (name, parent, size, pivot, offset, hex) => ({name, hex})).find(p => p.name === "legFL").hex // "#4a3a34"
 * @example catModel({look: "tabby"}, () => ({})).length // 11
 */
export function catModel({look}, part) {
  const c = CAT_LOOKS[look];
  if (!c) throw new Error(`cats: no coat "${look}"`);
  const legs = c.leg ?? c.body;
  return [
    ...[[-1, -1, "legFL"], [1, -1, "legFR"], [-1, 1, "legBL"], [1, 1, "legBR"]].map(([sx, sz, name]) => part(name, "root", [0.08, 0.2, 0.08], [sx * 0.07, 0.2, sz * 0.16], [0, -0.1, 0], legs)),
    part("body", "root", [0.2, 0.2, 0.46], [0, 0.3, 0], [0, 0, 0], c.body),
    part("head", "body", [0.2, 0.18, 0.18], [0, 0.06, -0.26], [0, 0.04, -0.04], c.body),
    ...[-1, 1].map(s => part(s < 0 ? "earL" : "earR", "head", [0.06, 0.08, 0.04], [s * 0.06, 0.16, -0.04], [0, 0, 0], c.ear)),
    ...[-1, 1].map(s => part(s < 0 ? "eyeL" : "eyeR", "head", [0.04, 0.04, 0.02], [s * 0.05, 0.06, -0.135], [0, 0, 0], c.eye ?? GREEN_EYES, {decal: true})), // painted on the head: a flat eye, not a box
    part("tail", "body", [0.05, 0.3, 0.05], [0, 0.06, 0.23], [0, 0.14, 0.02], c.tail ?? c.body, {rot: [0.7, 0, 0]}),
  ];
}

/**
 * Pure function. How a cat's pose is built: the heights of its body and hips standing, sitting and curled up, so one pose function serves the
 * house cat and the wild cats of cats/wild.js.
 * @typedef {{stand: number, hip: number, sit: number, sitHip: number, curl: number, curlHip: number}} CatShape
 */

/** The house cat's heights (blocks above the feet): body and back-leg pivot standing, sitting and curled. */
export const HOUSE_SHAPE = {stand: 0.3, hip: 0.2, sit: 0.26, sitHip: 0.13, curl: 0.13, curlHip: 0.07};

/**
 * Command. Poses the model of any cat for this frame from its state: walking (legs swing), sitting, sleeping (curled, breathing), rubbing against
 * your legs (back arched, tail straight up), hissing (arched, tail bushed), stalking (low), a kitten (smaller, bigger head). Resets what it scales.
 * Part names needed: body, head, tail, legFL, legFR, legBL, legBR.
 *
 * @param {object} m - the creature (state, sitting, crouch, fleeTimer, hiss, speedNow, age, variant.young)
 * @param {{g: object, P: object, set: Function, swing: number}} pose - root group, parts, rotation setter, walk swing
 * @param {CatShape} shape
 */
export function poseCat(m, {g, P, set, swing}, shape) {
  const sleeping = m.state === "sleep", rubbing = m.state === "rub", hissing = m.hiss > 0;
  const sit = !sleeping && !rubbing && !hissing && (m.sitting || (m.state !== "walk" && m.speedNow < 0.2 && m.fleeTimer <= 0 && !m.crouch));
  P.body.scale.set(1, 1, 1); P.tail.scale.set(1, 1, 1);
  if (sleeping) { // curled on its side: low, legs tucked, head down on its paws, breathing
    set("body", 0); P.body.position.y = shape.curl; P.legBL.position.y = P.legBR.position.y = shape.curlHip;
    set("legFL", -1.45); set("legFR", -1.45); set("legBL", 1.45); set("legBR", 1.45);
    set("head", -0.9, 0.5); set("tail", 1.5, 0, 0.5);
    P.body.scale.y = 1 + Math.sin(m.age * 2.2 + m.id) * 0.05;
  } else if (sit) {
    set("body", 0.85); P.body.position.y = shape.sit;
    set("legFL", 0); set("legFR", 0); set("legBL", 1.4); set("legBR", 1.4); P.legBL.position.y = P.legBR.position.y = shape.sitHip;
    set("head", -0.5 + (m.state === "idle" ? Math.sin(m.age * 0.9 + m.id) * 0.12 : 0));
    set("tail", 1.1, 0, Math.sin(m.age * 1.6) * 0.35);
  } else {
    P.body.position.y = shape.stand - (m.crouch ? shape.stand * 0.33 : 0); P.legBL.position.y = P.legBR.position.y = shape.hip;
    const swingNow = rubbing ? swing * 0.5 : swing;
    set("legFL", swingNow); set("legBR", swingNow); set("legFR", -swingNow); set("legBL", -swingNow);
    if (rubbing) { set("body", -0.12, Math.sin(m.age * 2.5) * 0.12); set("head", 0.2, Math.sin(m.age * 2.5 + 1) * 0.3); set("tail", 0.15, 0, Math.sin(m.age * 4) * 0.15); } // tail up, the head pushes into your leg
    else if (hissing) { set("body", -0.25); set("head", 0.25); set("tail", 0.4, 0, Math.sin(m.age * 12) * 0.2); P.tail.scale.set(2.2, 1, 2.2); P.body.scale.set(1.12, 1.15, 1); }
    else { set("body", 0); set("head", 0); set("tail", 0.7, 0, Math.sin(m.age * 3) * 0.35); }
  }
  const young = m.variant.young;
  g.scale.setScalar(young ? KITTEN_SCALE : 1);
  P.head.scale.setScalar(young ? KITTEN_HEAD : 1);
}
