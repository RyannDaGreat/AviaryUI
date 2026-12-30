/**
 * The character designer: turns an appearance record (appearance.js) into the part list of a box figure.
 *
 * The result is a list of `part(...)` rows (animals.js) in the same shape as `gnomeParts`: movable base parts named legL, legR, body, armL, armR, head (so every pose function and
 * every gear node that hangs on them keeps working) and, on them, many small `deco` boxes (clothes, hair, face, tools) that never move against their host. `bakedParts` folds all the
 * decos into the host's box, so a person is SIX meshes however much they wear (a flat gnome was 15), and the merged geometry is cached by the record's `key`: people who look
 * alike share one geometry. Glowing parts (a flame) stay their own part, since they need the bright material. The cache is counted by users and trimmed to a byte budget (see Looks below).
 */
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {part, shadedBox} from "../animals.js";
import {skinOf, partSkin} from "../skins/index.js";
import "../skins/specs.js"; // registers the `person` skin
import {tintBox, tintRatio} from "../skins/tint.js";
import {shareOf, showsAsPaint} from "../skins/flatdetail.js";
import {separateParts} from "../zfight/separate.js";
import {walkPoses, armPoses} from "../zfight/rig.js";
import {texels, TEXELS_PER_BLOCK, hashText} from "../skins/paint.js";
import {HATS, HAIRS, BEARDS, EYES, BROWS, MOUTHS, NOSES, EARS, TOPS, BOTTOMS, BOOTS, APRONS, BELTS, CAPES, SCARVES, GLASSES, BAGS, TOOLS, BADGES, PAINTS, QUIRKS, shade} from "./parts.js";

/** Body proportions per template (blocks): legs, body, arms, head; `armY` is the shoulder in the body's frame. "gnome" is the village gnome; "human" the 1.7-block people of the cities and stories. */
export const TEMPLATES = {
  gnome: {legW: 0.2, legH: 0.4, legD: 0.22, legX: 0.13, bodyW: 0.5, bodyH: 0.45, bodyD: 0.32, armW: 0.14, armH: 0.4, armD: 0.16, armX: 0.32, armY: 0.4, headW: 0.4, headH: 0.36, headD: 0.36},
  human: {legW: 0.22, legH: 0.7, legD: 0.26, legX: 0.14, bodyW: 0.58, bodyH: 0.72, bodyD: 0.32, armW: 0.16, armH: 0.66, armD: 0.2, armX: 0.37, armY: 0.64, headW: 0.42, headH: 0.44, headD: 0.42},
};
/** The gnome numbers the parts are authored in (parts.js): a template's host scale is its size over these. */
const AUTHORED = TEMPLATES.gnome;
/** How an age and a build change a body: [width factor, length factor] of the limbs and trunk, and the head factor. A child has a large head on a short body. */
const AGE_BODY = {child: {trunk: [0.9, 0.8], limb: [0.9, 0.72], head: 1.12}, adult: {trunk: [1, 1], limb: [1, 1], head: 1}, elder: {trunk: [1, 0.96], limb: [1, 0.96], head: 1}};
const BUILD_WIDTH = {lean: 0.88, average: 1, stout: 1.15};
/** How much of the gnome's height a stilt walker's stilts add (gnome units; the legs end at -0.4, the stilt poles go to the ground). */
const STILT = 0.9;
/** Where the elbow and the knee are along a limb (share of its length from the shoulder or hip): half way, so the two boxes of a limb are equal. Not approved by owner. */
const JOINT_AT = 0.5;
/** Blocks (authored gnome frame) the arm box reaches above its shoulder pivot: the arm has always been drawn this much above the pivot. */
const SHOULDER_RISE = 0.03;
/** Where a hand holds a tool, in the authored gnome frame: blocks below the shoulder pivot (the old occupations/gear.js HAND) and forward (-z) of the arm's middle. */
const GRIP_DROP = 0.34, GRIP_Z = -0.02;

/**
 * Pure function. The size of every host (a body part's box) and the factor from the authored gnome frame to it.
 *
 * @param {object} a - appearance record
 * @returns {{dims: object, scale: Record<string, number[]>}} dims: sizes of every base part (blocks); scale: [x, y, z] per host name
 * @example hostScales({template: "gnome", age: "adult", build: "average"}).scale.head // [1, 1, 1]
 * @example hostScales({template: "gnome", age: "child", build: "average"}).scale.legL[1] < 1 // true (short legs)
 * @example hostScales({template: "gnome", age: "adult", build: "stout"}).scale.body[0] > 1 // true (wider)
 */
export function hostScales({template, age, build}) {
  const t = TEMPLATES[template], A = AGE_BODY[age], w = BUILD_WIDTH[build];
  const trunk = [A.trunk[0] * w, A.trunk[1], A.trunk[0] * w], limb = [A.limb[0] * w, A.limb[1], A.limb[0] * w], head = [A.head, A.head, A.head];
  const sizes = {
    body: [t.bodyW * trunk[0], t.bodyH * trunk[1], t.bodyD * trunk[2]], head: [t.headW * head[0], t.headH * head[1], t.headD * head[2]],
    leg: [t.legW * limb[0], t.legH * limb[1], t.legD * limb[2]], arm: [t.armW * limb[0], t.armH * limb[1], t.armD * limb[2]],
  };
  const ratio = (s, w0, h0, d0) => [s[0] / w0, s[1] / h0, s[2] / d0];
  const sBody = ratio(sizes.body, AUTHORED.bodyW, AUTHORED.bodyH, AUTHORED.bodyD), sHead = ratio(sizes.head, AUTHORED.headW, AUTHORED.headH, AUTHORED.headD);
  const sLeg = ratio(sizes.leg, AUTHORED.legW, AUTHORED.legH, AUTHORED.legD), sArm = ratio(sizes.arm, AUTHORED.armW, AUTHORED.armH, AUTHORED.armD);
  return {dims: {...sizes, t}, scale: {body: sBody, head: sHead, legL: sLeg, legR: sLeg, armL: sArm, armR: sArm}};
}

/**
 * Pure function. What a worn box is made of, for its texture (skins/specs.js `person`): the colour key it was drawn in wins (a metal buckle on a belt is metal, a wooden handle wood),
 * else the material of the list it came from.
 *
 * @param {string} hex - the box colour @param {object} k - the person's colours @param {string} fallback - the list's material
 * @returns {string} a material: cloth, knit, leather, hair, skin, wood, metal or flat
 * @example materialOf("#8a8a90", {metal: "#8a8a90", wood: "#6a4a2a"}, "leather") // "metal"
 * @example materialOf("#112233", {metal: "#8a8a90"}, "knit") // "knit"
 */
export function materialOf(hex, k, fallback) {
  for (const [key, mat] of [["metal", "metal"], ["wood", "wood"], ["skin", "skin"], ["hair", "hair"], ["beard", "hair"]]) if (k[key] === hex) return mat;
  return fallback;
}

/** The printed face colours. They do not depend on the person's hair or clothes: a painted face costs atlas texels per skin tone and feature style, and a colour taken from the hair would cost one per hair colour as well (measured: 10000 looks took 1146 atlas rows). */
const EYE_COLOUR = "#2a2a2a", BROW_COLOUR = "#4a3a32";

/** Pure function. The resolved box rows of everything a person wears, in the authored frame: `[host, size, at, hex, flags]`; flags.mat is the material (materialOf). */
function allBoxes(a, {tool}) {
  const k = a.colours, L = a.look, hat = HATS[L.hat], rows = [];
  const add = (mat, label, ...lists) => { for (const l of lists) for (const [host, size, at, hex, flags = {}] of l) rows.push([host, size, at, hex, {...flags, mat: materialOf(hex, k, mat), src: label}]); };
  const f = a.face;
  add("cloth", `top:${L.top}`, TOPS[L.top](k)); add("cloth", `bottom:${L.bottom}`, BOTTOMS[L.bottom].boxes(k)); add("leather", `boots:${L.boots}`, BOOTS[L.boots](k)); add("cloth", `apron:${L.apron}`, APRONS[L.apron](k)); add("leather", `belt:${L.belt}`, BELTS[L.belt](k)); add("cloth", `cape:${L.cape}`, CAPES[L.cape](k));
  add("knit", `scarf:${L.scarf}`, SCARVES[L.scarf](k)); add("leather", `bag:${L.bag}`, BAGS[L.bag](k)); add("metal", `badge:${L.badge}`, BADGES[L.badge](k));
  add("skin", `nose:${a.face.nose}`, NOSES[a.face.nose](k)); add("skin", `ears:${a.face.ears}`, EARS[a.face.ears](k)); add("skin", `paint:${L.paint}`, PAINTS[L.paint](k)); add("metal", `glasses:${L.glasses}`, GLASSES[L.glasses](k));
  const face = []; // eyes, brows, mouth, lashes and lips are printed colour: painted on the head's front face (mergeDecos), never boxes
  for (const [w, h, d, x, y] of EYES[f.eyes]()) for (const s of [-1, 1]) face.push(["head", [w, h, d], [s * x, y, -0.185], EYE_COLOUR]);
  if (BROWS[f.brows]) { const [w, h] = BROWS[f.brows], y = f.brows === "raised" ? 0.31 : 0.285; for (const s of [-1, 1]) face.push(["head", [w, h, 0.03], [s * 0.1, y, -0.185], BROW_COLOUR]); }
  const [mw, mh] = MOUTHS[f.mouth]; face.push(["head", [mw, mh, 0.02], [0, 0.07, -0.187], "#8a4a3a"]);
  if (a.presentation === "feminine") { // lashes over the eyes and a coloured lip
    for (const s of [-1, 1]) face.push(["head", [0.08, 0.02, 0.03], [s * 0.115, 0.255, -0.186], "#1a1612"]);
    face.push(["head", [0.1, 0.03, 0.025], [0, 0.07, -0.189], "#c8606a"]);
  }
  for (const [host, size, at, hex] of face) rows.push([host, size, at, hex, {mat: "flat", src: "face", decal: true}]);
  add("hair", `beard:${a.beard.style}`, BEARDS[a.beard.style]({...k, beard: a.beard.colour})); add("hair", `hair:${a.hair.style}`, HAIRS[a.hair.style](k).filter(b => !(hat.covers && b[4]?.top)));
  add("cloth", `hat:${L.hat}`, hat.boxes(k));
  if (tool) add("wood", `tool:${L.tool}`, TOOLS[L.tool](k));
  for (const q of a.quirks) add("cloth", `quirk:${q}`, QUIRKS[q](k));
  return rows;
}

/**
 * Pure function. The part list of a person (parent first), with `deco` boxes for everything worn, ready for `bakedParts`. y = 0 is the ground, the front is -z.
 *
 * @param {object} a - an appearance record (appearance.js makeAppearance)
 * @param {{tool?: boolean, apart?: boolean}} [o] - tool: false leaves the hand tool out (a gnome with a job brings its own gear); apart: false skips the layer separation (tests/zfight.mjs counts what it fixes)
 * @returns {object[]} parts; `deco` parts must be folded in by `bakedParts`
 * @example designParts(makeAppearance({seed: 1}), {}).filter(p => !p.deco).map(p => p.name).slice(0, 6) // ["legL", "legR", "body", "armL", "armR", "head"]
 */
export function designParts(a, {tool = true, apart = true} = {}) {
  const {dims, scale} = hostScales(a), t = dims.t, k = a.colours, L = a.look;
  const lift = L.stilts ? STILT * scale.legL[1] : 0, hip = dims.leg[1] + lift;
  const legColour = k[BOTTOMS[L.bottom].legs], fullSleeve = ["robe", "parka", "labcoat", "fur_mantle"].includes(L.top) || L.sleeves === "long";
  // Each limb is two boxes: the upper segment (named as before: armL, legL) and a lower one hung from it at the joint (foreL, shinL), so every old pose that turns only armL or legL moves the whole limb as it always did.
  const upperLen = dims.arm[1] * JOINT_AT, foreLen = dims.arm[1] - upperLen, elbowY = SHOULDER_RISE - upperLen, thighLen = dims.leg[1] * JOINT_AT, shinLen = dims.leg[1] - thighLen;
  const armColour = L.sleeves === "short" && !fullSleeve ? a.skin : k.top, gripY = -GRIP_DROP * scale.armL[1] - elbowY;
  const arm = side => part(`arm${side}`, "body", [dims.arm[0], upperLen, dims.arm[2]], [(side === "L" ? -1 : 1) * t.armX * dims.body[0] / t.bodyW, dims.body[1] - (t.bodyH - t.armY) * scale.body[1], 0], [0, SHOULDER_RISE - upperLen / 2, 0], armColour);
  const fore = side => part(`fore${side}`, `arm${side}`, [dims.arm[0], foreLen, dims.arm[2]], [0, elbowY, 0], [0, -foreLen / 2, 0], armColour, {lowerOf: true, rig: {tip: [0, gripY, GRIP_Z]}});
  const leg = side => part(`leg${side}`, "root", [dims.leg[0], thighLen, dims.leg[2]], [(side === "L" ? -1 : 1) * t.legX * scale.legL[0], hip, 0], [0, -thighLen / 2, 0], legColour, {skinName: `thigh${side}`});
  const shin = side => part(`shin${side}`, `leg${side}`, [dims.leg[0], shinLen, dims.leg[2]], [0, -thighLen, 0], [0, -shinLen / 2, 0], legColour, {skinName: `leg${side}`, lowerOf: true, rig: {tip: [0, -shinLen, 0]}});
  const parts = [
    leg("L"), leg("R"),
    part("body", "root", dims.body, [0, hip, 0], [0, dims.body[1] / 2, 0], k.top),
    arm("L"), arm("R"),
    part("head", "body", dims.head, [0, dims.body[1], 0], [0, dims.head[1] / 2, 0], a.skin),
    fore("L"), fore("R"), shin("L"), shin("R"),
  ];
  const joints = {armL: elbowY, armR: elbowY, legL: -thighLen, legR: -thighLen}, lowerOf = {armL: "foreL", armR: "foreR", legL: "shinL", legR: "shinR"};
  for (const p of parts) if (p.hex === a.skin && p.name !== "head" && !p.bare) p.skinName = "hand"; // bare arms and legs: skin, not cloth
  const rows = allBoxes(a, {tool});
  // hands, forearms, short sleeves, and stilts
  rows.push(["armL", [0.15, 0.09, 0.17], [0, -0.33, 0], a.skin, {mat: "skin"}], ["armR", [0.15, 0.09, 0.17], [0, -0.33, 0], a.skin, {mat: "skin"}]);
  if (L.sleeves === "rolled" && !fullSleeve) rows.push(["armL", [0.15, 0.2, 0.17], [0, -0.26, 0], a.skin, {mat: "skin"}], ["armR", [0.15, 0.2, 0.17], [0, -0.26, 0], a.skin, {mat: "skin"}]);
  if (L.sleeves === "short" && !fullSleeve) rows.push(["armL", [0.155, 0.16, 0.175], [0, -0.07, 0], k.top, {mat: "cloth"}], ["armR", [0.155, 0.16, 0.175], [0, -0.07, 0], k.top, {mat: "cloth"}]);
  if (L.stilts) for (const s of ["L", "R"]) rows.push([`leg${s}`, [0.07, STILT + 0.05, 0.07], [0, -0.4 - STILT / 2, 0], k.wood, {mat: "wood", rigid: true}], [`leg${s}`, [0.18, 0.03, 0.22], [0, -0.41, -0.02], k.wood, {mat: "wood", rigid: true}]);
  let n = 0;
  for (const [row, size, rowAt, hex, flags = {}] of rows) {
    const s = scale[row], name = `${flags.glow ? "flame" : "d"}${n++}`;
    let host = row, at = rowAt.map((v, i) => v * s[i]);
    if (joints[row] !== undefined && !flags.rigid && at[1] < joints[row]) { host = lowerOf[row]; at = [at[0], at[1] - joints[row], at[2]]; } // a worn box centred below the joint hangs from the lower segment (stilts stay on the thigh: they do not bend)
    else if (row === "head" && flags.src?.startsWith("hat:")) { host = "hat"; if (!parts.some(p => p.name === "hat")) parts.push(part("hat", "head", [0, 0, 0], [0, 0, 0], [0, 0, 0], a.skin, {bare: true, lowerOf: true})); } // the hat: no box of its own, only the worn boxes; a bare head has no hat part
    parts.push(part(name, host, size.map((v, i) => v * s[i]), at, [0, 0, 0], hex, flags.glow ? {glow: true} : {deco: true, mat: flags.mat ?? materialOf(hex, k, "cloth"), src: flags.src ?? "limb", ...(flags.decal ? {decal: true} : {})}));
  }
  return apart ? separateParts(parts, [...walkPoses(parts), ...armPoses(parts)]) : parts; // no two worn layers share a plane (zfight/separate.js); `apart: false` is the raw list, for the z-fight test
}

/** Bytes of one vertex of a merged person geometry: position, normal, colour and skin (3 floats each; the box's uv is dropped, skins/tint.js). */
const VERTEX_BYTES = 48;
/**
 * Bytes of merged person geometry kept while nobody uses it (the cache of looks recently seen, so walking back to a village finds its people ready). The budget is a hard memory
 * limit: every look owns about 60 KB of geometry on the heap and the GPU, and a long walk meets thousands of different people.
 */
export const IDLE_LOOK_BYTES = 24 * 1024 * 1024;

/** Looks by id: {parts, users, bytes, lastUsed}. */
const LOOKS = new Map();
let clock = 0, idleBytes = 0;

/** The skin kind of every designer person (skins/specs.js). */
const PERSON_KIND = "person";

/**
 * Query (reads the registered skin spec). The resolved skin of one part of `designParts`, the one the game paints and tests/entity_texture.mjs measures: a base part (legL, body, armL, head)
 * goes through the generic skin by its own size; a worn box (deco) is its material's patch (skins/specs.js PERSON_MATERIALS).
 *
 * @param {{name: string, size: number[], deco?: boolean, mat?: string, skinName?: string}} p
 * @returns {{coat: string, amount: number, marks: object[]}}
 * @example personSkin({name: "d3", deco: true, mat: "hair", size: [0.4, 0.1, 0.4]}).coat // "fur"
 * @example personSkin({name: "head", size: [0.4, 0.36, 0.36]}).coat // "skin"
 */
export function personSkin(p) {
  const spec = skinOf(PERSON_KIND);
  return p.deco ? partSkin(spec, p.mat, null) : partSkin(spec, p.skinName ?? p.name, {kind: PERSON_KIND, dims: p.size.map(l => texels(l, TEXELS_PER_BLOCK))});
}

/**
 * Query. Folds every deco of a part list into the box of its host: one merged geometry per movable part. Decos hang directly on a host and never turn, so each is only shifted.
 * Glowing parts stay their own part (they need the bright material). The geometry is marked shared so mobs.js leaves it alone; `releaseLook` disposes it.
 * A `decal` deco (the printed face: eyes, brows, mouth) is not a box: it is painted on its host's tinted faces (skins/tint.js `tintRatio`: the texel that shows its colour on the host's colour),
 * so the face sits flat on the head. Its texels depend on the skin colour and the face, a bounded set (skin tones x eye, brow and mouth styles), not on the whole look.
 *
 * @param {object[]} parts - from designParts
 * @param {boolean} shaded - bake the per-face shading into the colours (unlit materials)
 * @returns {{parts: object[], bytes: number}} parts carry `geometry` with the tint skin (skins/tint.js); `plain` tells mobs.js not to skin them again
 */
function mergeDecos(parts, shaded) {
  const decosOf = new Map(), geometries = [];
  for (const p of parts) if (p.deco && !p.decal) decosOf.set(p.parent, [...(decosOf.get(p.parent) ?? []), p]);
  const printed = p => parts.filter(d => d.decal && d.parent === p.name && showsAsPaint(d.size)).map(d => ({decal: shareOf(p.size, p.offset, d.size, d.pivot), c: tintRatio(d.hex, p.hex)}));
  let bytes = 0;
  const out = parts.filter(p => !p.deco).map(p => {
    const marks = printed(p), signature = marks.length ? `|${p.hex}|${JSON.stringify(marks)}` : "";
    // every lit box is tinted (skins/tint.js): the vertex colour is the colour, the atlas holds a neutral texture. A base box paints its own size, a worn box a window of its material.
    const tinted = (q, patch, variety) => {
      const skin = personSkin(q), painted = q === p && marks.length ? {...skin, marks: [...skin.marks, ...marks]} : skin;
      return tintBox(shadedBox(q.size, q.hex, shaded), q.size, painted, {key: `${PERSON_KIND}|${patch ? q.mat : q.skinName ?? q.name}${q === p ? signature : ""}`, seedKey: `${PERSON_KIND}|${patch ? q.mat : q.skinName ?? q.name}`, patch, variety});
    };
    const worn = (decosOf.get(p.name) ?? []);
    const geos = p.glow ? [shadedBox(p.size, p.hex, true)] : [...(p.bare ? [] : [tinted(p, false, 0)]), ...worn.map((d, i) => tinted(d, true, hashText(p.name) + i).translate(d.pivot[0] - p.offset[0], d.pivot[1] - p.offset[1], d.pivot[2] - p.offset[2]))];
    const g = geos.length > 1 ? mergeGeometries(geos) : geos[0];
    if (!g) throw new Error(`people: could not merge the parts of ${p.name}`);
    if (geos.length > 1) for (const x of geos) x.dispose();
    g.userData.shared = true;
    bytes += g.getAttribute("position").count * VERTEX_BYTES;
    geometries.push(g);
    return {...p, geometry: g, plain: true};
  });
  for (const lower of out.filter(p => p.lowerOf)) { // the whole mesh of a joint (people/joints.js): the lower part's geometry moved into the upper part's mesh frame, merged with the upper's
    const upper = out.find(p => p.name === lower.parent), to = [0, 1, 2].map(i => lower.pivot[i] + lower.offset[i] - upper.offset[i]);
    const low = lower.geometry.clone().translate(...to), up = upper.geometry.clone();
    upper.wholeGeometry = mergeGeometries([up, low]);
    upper.wholeGeometry.userData.shared = true;
    up.dispose(); low.dispose();
    bytes += upper.wholeGeometry.getAttribute("position").count * VERTEX_BYTES;
  }
  return {parts: out, bytes};
}

/** Pure function. The cache id of a look. */
const lookId = (a, tool, shaded) => `${a.key}|${tool ? 1 : 0}|${shaded ? 1 : 0}`;

/**
 * Command (cached, counted). Takes a look for one user (a creature or a figure) and returns its part list with every deco folded into its host box. Two records with the
 * same `key` share one geometry. Every call must be matched by `releaseLook` when the user goes away.
 *
 * @param {object} a - appearance record
 * @param {{tool?: boolean, shaded?: boolean}} [o] - tool: false leaves out the hand tool (a gnome with a job brings its own gear); shaded: bake the face shading for unlit materials (buildFigure), the creature material shades by the light and wants false
 * @returns {object[]} parts; each non-deco part has `geometry` (shared) and `plain: true`
 */
export function acquireLook(a, {tool = true, shaded = false} = {}) {
  const id = lookId(a, tool, shaded);
  let look = LOOKS.get(id);
  if (!look) { look = {...mergeDecos(designParts(a, {tool}), shaded), users: 0, id, idle: false}; LOOKS.set(id, look); }
  if (look.idle) idleBytes -= look.bytes;
  look.idle = false; look.users++; look.lastUsed = ++clock;
  return look.parts;
}

/**
 * Command. Gives a look back. Looks nobody uses stay cached until the idle total passes IDLE_LOOK_BYTES, then the least recently used are disposed.
 * @param {object} a - the same record and options given to acquireLook
 */
export function releaseLook(a, {tool = true, shaded = false} = {}) {
  const look = LOOKS.get(lookId(a, tool, shaded));
  if (!look || look.users <= 0) throw new Error(`people: releaseLook of a look that is not in use (${a.key})`);
  look.users--; look.lastUsed = ++clock;
  if (look.users) return;
  look.idle = true; idleBytes += look.bytes;
  if (idleBytes <= IDLE_LOOK_BYTES) return;
  for (const old of [...LOOKS.values()].filter(l => l.idle).sort((x, y) => x.lastUsed - y.lastUsed)) {
    if (idleBytes <= IDLE_LOOK_BYTES) break;
    for (const p of old.parts) { p.geometry.dispose(); p.wholeGeometry?.dispose(); }
    LOOKS.delete(old.id); idleBytes -= old.bytes;
  }
}

/** Query. How many looks are cached, how many are in use, and their bytes (for the memory report and the tests). */
export const lookStats = () => { const all = [...LOOKS.values()]; return {looks: all.length, inUse: all.filter(l => l.users).length, bytes: all.reduce((s, l) => s + l.bytes, 0)}; };
