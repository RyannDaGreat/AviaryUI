/**
 * Creature skins: pixel-art textures for every box creature, the player's penguin and online players, painted from a small spec per kind
 * at the blocks' density (16 texels per block) into one shared atlas (skins/atlas.js). Subtle by design: the coats vary value by about
 * 4 to 10 percent; contrast goes into a few deliberate marks (hooves, a belly, a nose, stripes, a face).
 *
 * ---------- the skin spec ----------
 * A kind gets its skin from, in order: `registerSkins({kind: spec})` (skins/specs.js holds the built-in ones), or a `skin` field in its
 * kind definition (`def.skin`, the easy way for a new bestiary or Buddy kind), or a registered family key ending in "*" ("buddy_trainer_*"),
 * or else DEFAULT_SKIN (gentle grain). Every field is optional:
 *
 *   {
 *     coat: "fur",               // base pattern of every part: one of COATS in skins/paint.js (grain fur hide wool feather scale skin wrinkle
 *                                //   horn shell stone chitin metal crystal cloth knit leather wood leaf cap jelly smooth flat)
 *     amount: 1,                 // how strong the coat is (1 = its own 4-10 percent; 0.5 calmer, 1.5 rougher)
 *     rules: true,               // false turns off the part-name rules below for the whole kind
 *     parts: {                   // per part name: exact, a prefix ending in "*" ("leg*"), or several joined by "|" ("head|snout")
 *       "leg*": {coat: "skin", amount: 0.5, marks: [{band: "bottom", rows: 2, c: "#3a2a20"}]},
 *       body: {marks: [{stripes: -0.12, period: 3, axis: "z"}], rules: false},   // rules: false drops the generic marks of this part
 *     },
 *     looks: {spotted: {parts: {body: {marks: [{spots: "#4a3a30", chance: 0.2}]}}}},  // merged over the spec for that variant look
 *   }
 *
 * Marks paint over the coat, in order. `c` is a number (an OKLab lightness step: -0.1 darker, +0.08 lighter) or a colour "#rrggbb".
 *   {band: side, rows, c}             a strip `rows` texels deep along one side of the box (bottom top front back left right), on every face
 *                                     it crosses; rows "auto" = 2 on long boxes, 1 on short ones (hooves, paws, socks, a dark back)
 *   {face: name | [names], c}         whole faces (right left top bottom back front; the front is the face a creature looks out of)
 *   {inset: name, c, border: 1}       a face inside a border (an inner ear, a belly panel)
 *   {spots: c, chance: 0.2, size: 2, faces}            blobs, size texels across, coherent across edges
 *   {stripes: c, period: 4, width: 1, axis: "z", faces} bands across an axis (z: front to back, like a zebra; y: rings)
 *   {px: ["..ab..", ...], on: face, at: [col, row], pal: {a: c, b: c}, mirror: false}
 *                                     hand-placed pixel art; "." is clear; at: "c" centres, a negative number counts from the right or bottom;
 *                                     rows run down the face as you look at it (on the top face row 0 is the front edge)
 *
 * Generic part-name rules (RULES below) run first unless turned off: eyes are flat, noses and snouts are skin, horns and beaks ring like
 * horn, legs and feet darken at the bottom, bodies lighten underneath, ears get a darker inside, manes and tufts get stronger fur.
 *
 * ---------- how it is drawn ----------
 * `skinGeometry` gives a box geometry a `skin` attribute (atlas texel x, y, a flag, the face shade) and sets each face's vertex colour to
 * the mean of its painted texels; shaders/mob.js fetches the texel and fades to that mean as the creature gets small on screen (a cheap
 * stand-in for mipmaps, so far creatures do not shimmer). Geometry is cached per kind, look and part and shared by every copy, so a herd
 * costs no more geometry than one animal; the material count and draw calls are what they were.
 */
import * as THREE from "three";
import {FACE_NAMES, TEXELS_PER_BLOCK, texels, paintBox, hashText} from "./paint.js";
import {placeBox, SKIN_UNIFORM, atlasStats} from "./atlas.js";
import {bindFog} from "../shaders/fog.js";
import {autoSkin} from "./auto.js";
import {TINT_FLAG, NEUTRAL_LINEAR} from "./tint.js";

export {SKIN_UNIFORM, atlasStats, TEXELS_PER_BLOCK};

/** Face brightness baked into unlit boxes (+x, -x, +y, -y, +z, -z), the same as animals.js FACE_SHADE. */
const FACE_SHADE = [0.82, 0.82, 1, 0.5, 0.92, 0.7];
/** Inset (texels) of each face's corner coordinates from its edges: keeps the interpolated coordinate inside the face's own texels. */
const EDGE_INSET = 0.01;
/** Vertices of one three.js BoxGeometry (and of each box in a merged one): 6 faces x 4 corners. */
const BOX_VERTS = 24;

/** The skin of a kind with no spec: gentle grain, plus the part-name rules. */
export const DEFAULT_SKIN = Object.freeze({coat: "grain"});

/**
 * Generic part-name rules: [pattern, part skin]. They run before a kind's own parts. A kind's spec can switch them off (rules: false).
 */
const RULES = [
  [/^(eye|pup|iris|glint|lens|lamp|core|glow)/, {coat: "flat"}],
  [/^(nose|nostril|snout|muzzle|mouth|lip|tongue|jaw)/, {coat: "skin"}],
  [/^(beak|bill|horn|antler|tusk|claw|talon|fang|tooth|teeth|tine|spike|hoof)/, {coat: "horn"}],
  [/^(leg|foot|feet|paw|shin)/, {marks: [{band: "bottom", rows: "auto", c: -0.07}]}],
  [/^(body|torso|chest)$/, {marks: [{face: "bottom", c: 0.05}, {band: "bottom", rows: 1, c: 0.025, faces: ["right", "left", "front", "back"]}]}],
  [/^ear/, {marks: [{inset: "front", c: -0.05}]}],
  [/^(mane|hair|beard|plume|crest|tuft|fleece)/, {coat: "fur", amount: 1.4}],
  [/^(shell|plate|carapace)/, {coat: "shell"}],
  [/^(boot|belt|strap|sash)/, {coat: "leather"}],
];

/** Registered specs by kind. */
const SKINS = new Map();

/**
 * Command. Adds or replaces skin specs.
 * @param {Record<string, object|((variant: object) => object)>} table - kind -> spec (or a function of the creature's variant that returns one)
 */
export function registerSkins(table) {
  for (const [kind, spec] of Object.entries(table)) SKINS.set(kind, spec);
}

/**
 * Pure function. Whether a part name matches a parts key: exact, a "prefix*", or several of those joined by "|".
 * @example partMatch("legFL", "leg*") // true
 * @example partMatch("head", "head|snout") // true
 * @example partMatch("header", "head") // false
 */
export const partMatch = (name, key) => key.split("|").some(k => k.endsWith("*") ? name.startsWith(k.slice(0, -1)) : name === k);

/**
 * Pure function. A spec with its look's overrides merged in (parts merge by key; the look's entries come last, so they win).
 * @example lookSpec({coat: "fur", looks: {black: {amount: 0.5}}}, "black") // {coat: "fur", amount: 0.5, parts: {}}
 */
export function lookSpec(spec, look) {
  const over = spec.looks?.[look];
  const {looks, ...base} = spec;
  if (!over) return {...base, parts: {...(base.parts ?? {})}};
  const parts = {...(base.parts ?? {})};
  for (const [k, p] of Object.entries(over.parts ?? {})) parts[k] = parts[k] ? {...parts[k], ...p, marks: [...(parts[k].marks ?? []), ...(p.marks ?? [])]} : p;
  return {...base, ...over, parts};
}

/**
 * Pure function. Whether a mark is deliberate contrast (a colour, pixel art, or a lightness step of 0.05 or more) rather than a faint hint.
 * @example strongMark({band: "bottom", c: "#202020"}) // true
 * @example strongMark({spots: -0.03, chance: 0.12}) // false
 */
export const strongMark = m => !!m.px || [m.c, m.spots, m.stripes].some(v => typeof v === "string" || Math.abs(v) >= STRONG_STEP);
/** The smallest OKLab lightness step of a mark that counts as the author's own contrast (a coat's grain is 0.04 or less). */
const STRONG_STEP = 0.05;

/**
 * Pure function. The resolved skin of one part: coat, amount and the marks to paint, from the rules and the kind's parts.
 *
 * @param {object} spec - a looked-up spec (lookSpec)
 * @param {string} name - part name
 * @param {{kind: string, dims: number[]}|null} [ctx] - the kind and the part's [nx, ny, nz] texels: with it, a part the spec put no marks on gets the generic skin of skins/auto.js (`spec.auto: false` turns that off)
 * @returns {{coat: string, amount: number, marks: object[]}}
 *
 * @example partSkin({coat: "fur"}, "legFL").marks[0].band // "bottom" (the leg rule)
 * @example partSkin({coat: "fur"}, "eyeL").coat // "flat"
 * @example partSkin({coat: "fur", parts: {"leg*": {coat: "skin"}}}, "legBR").coat // "skin"
 * @example partSkin({coat: "fur", rules: false}, "legFL").marks // []
 */
export function partSkin(spec, name, ctx = null) {
  let coat = spec.coat ?? "grain", amount = spec.amount ?? 1, marks = [], authored = false;
  if (spec.rules !== false) for (const [re, r] of RULES) if (re.test(name)) { coat = r.coat ?? coat; amount = r.amount ?? amount; marks = [...marks, ...(r.marks ?? [])]; }
  for (const [key, p] of Object.entries(spec.parts ?? {})) {
    if (!partMatch(name, key)) continue;
    if (p.rules === false) { marks = []; coat = spec.coat ?? "grain"; amount = spec.amount ?? 1; }
    coat = p.coat ?? coat; amount = p.amount ?? amount; marks = [...marks, ...(p.marks ?? [])];
    authored = authored || !!p.marks?.some(strongMark);
  }
  // a part whose author marked nothing gets the generic skin (skins/auto.js): its family's coat, a two-tone body, wear. The generic marks go first, so rule marks (hooves) paint over them.
  if (ctx && !authored && spec.auto !== false) {
    const auto = autoSkin(ctx.kind, name, ctx.dims, {coat, amount: spec.amount === undefined && coat === "grain" ? undefined : amount});
    return {coat: auto.coat, amount: auto.amount, marks: [...auto.marks, ...marks]};
  }
  return {coat, amount, marks};
}

/**
 * Query. The spec of a kind for a variant: registered, else the definition's own `skin`, else DEFAULT_SKIN; with its look merged in.
 * @param {string} kind
 * @param {object} [variant] - {look} or {hue}
 * @param {object} [def] - the kind definition (its `skin` field)
 * @returns {object}
 */
export function skinOf(kind, variant = {}, def = null) {
  let spec = SKINS.get(kind) ?? def?.skin ?? [...SKINS].find(([k]) => k.endsWith("*") && partMatch(kind, k))?.[1] ?? DEFAULT_SKIN; // "buddy_trainer_*" covers a family
  if (typeof spec === "function") spec = spec(variant);
  return lookSpec(spec, lookKey(variant));
}

/** Pure function. The look name of a variant: its `look`, else its `hue`, else "". @example lookKey({hue: "a"}) // "a" */
export const lookKey = variant => String(variant?.look ?? variant?.hue ?? "");

/* ---------- geometry ---------- */

/** Skinned geometry by cache key (shared by every creature of a kind, look and part). */
const CACHE = new Map();

const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();

/**
 * Query. Texel counts [nx, ny, nz] of the box whose vertices start at `v0` (BoxGeometry layout): from its +x face (depth by height) and
 * its +y face (width), so a box turned by a deco matrix is measured in its own frame.
 */
function boxDims(pos, v0, perUnit) {
  const len = (i, j) => pa.fromBufferAttribute(pos, v0 + i).distanceTo(pb.fromBufferAttribute(pos, v0 + j));
  return [texels(len(8, 9), perUnit), texels(len(0, 2), perUnit), texels(len(0, 1), perUnit)];
}

/** Query. The sRGB colour of a box from its vertex colours (linear, maybe face-shaded: the top face is unshaded in both cases). */
function boxColour(col, v0) {
  const i = v0 + 8; // the +y face carries the base colour (FACE_SHADE 1)
  pc.set(col.getX(i), col.getY(i), col.getZ(i));
  return [pc.x, pc.y, pc.z].map(v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
}

/**
 * Command (paints into the atlas). A copy of a box geometry (one BoxGeometry, or several merged, each 24 vertices in BoxGeometry order) with
 * a `skin` attribute and face-mean vertex colours. The first box is the part itself; later boxes (merged decorations) get the part's coat
 * at half strength and none of its marks.
 *
 * @param {THREE.BufferGeometry} source - not changed
 * @param {{kind: string, part: string, spec: object, shade?: boolean, perUnit?: number, decals?: Array<Array<{lo: number[], hi: number[], c: string}>>}} o - shade: bake FACE_SHADE (unlit materials); decals: per box, the flat parts painted on it
 * @returns {THREE.BufferGeometry}
 */
function paintGeometry(source, {kind, part, spec, shade = false, perUnit = TEXELS_PER_BLOCK, decals}) {
  const g = source.clone(), pos = g.getAttribute("position"), col = g.getAttribute("color");
  if (!col || pos.count % BOX_VERTS) throw new Error(`skins: ${kind}.${part} is not made of boxes with vertex colours (${pos.count} vertices)`);
  const uv = g.getAttribute("uv"), skin = new Float32Array(pos.count * 4), colours = new Float32Array(pos.count * 3);
  const own = partSkin(spec, part, {kind, dims: boxDims(pos, 0, perUnit)}), deco ={...own, amount: own.amount * 0.5, marks: []};
  for (let v0 = 0; v0 < pos.count; v0 += BOX_VERTS) {
    const dims = boxDims(pos, v0, perUnit), rgb = boxColour(col, v0), base = v0 === 0 ? own : deco;
    const ps = {...base, marks: [...base.marks, ...(decals?.[v0 / BOX_VERTS] ?? []).map(d => ({decal: d, c: d.c}))]}; // flat model parts painted on this box last, over its marks (skins/flatdetail.js)
    const faces = paintBox(rgb, dims, ps, hashText(`${kind}|${part}|${v0}`));
    const corners = placeBox(faces);
    for (let f = 0; f < 6; f++) {
      const {w, h, mean} = faces[f], [x0, y0] = corners[f], k = shade ? FACE_SHADE[f] : 1;
      for (let c = 0; c < 4; c++) {
        const i = v0 + f * 4 + c, u = uv.getX(i), vv = uv.getY(i);
        // uv (0, 1) is the face's top-left corner, the atlas row 0 of the face is its top row
        skin.set([x0 + EDGE_INSET + u * (w - 2 * EDGE_INSET), y0 + EDGE_INSET + (1 - vv) * (h - 2 * EDGE_INSET), 1, k], i * 4);
        colours.set([mean[0] * k, mean[1] * k, mean[2] * k], i * 3);
      }
    }
  }
  g.setAttribute("skin", new THREE.Float32BufferAttribute(skin, 4));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  g.userData.shared = true; // shared by every copy: mobs.js and the avatars leave it alone when a model goes away
  return g;
}

/**
 * Command (cached; paints into the atlas the first time). The skinned version of a part's geometry for a kind and variant.
 *
 * @param {THREE.BufferGeometry|null} geometry - shared box geometry the model brings (bestiary/kit.js bake), or null to build a box
 * @param {object} o
 * @param {string} o.kind @param {object} [o.variant] @param {object} [o.def] - the kind definition (its `skin`; its `skinAs` names the kind whose skin it wears, so
 *   a rotted animal reuses the living animal's atlas texels and adds none: the plague tint is a colour multiplier, not paint)
 * @param {string} o.part - part name @param {number[]} [o.size] - [w, h, d] when geometry is null @param {string} [o.hex] - colour when geometry is null
 * @param {boolean} [o.shade] - bake the face shade (unlit materials) @param {number} [o.scale] - the model's scale (keeps 16 texels per block in the world)
 * @param {Array<Array<{lo: number[], hi: number[], c: string}>>} [o.decals] - per box of the geometry, the flat model parts painted on it (skins/flatdetail.js `flatten`); `decalKey` is the same list as one string for the cache
 * @returns {THREE.BufferGeometry} marked userData.shared: never dispose it
 */
export function skinGeometry(geometry, {kind, variant = {}, def = null, part, size, hex, shade = false, scale = 1, decals, decalKey = decals ? JSON.stringify(decals) : ""}) {
  kind = def?.skinAs ?? kind;
  const key = `${kind}|${lookKey(variant)}|${part}|${geometry ? geometry.uuid : `${size.join(",")}|${hex}`}|${shade ? 1 : 0}|${scale}|${decalKey}`;
  let g = CACHE.get(key);
  if (!g) {
    const source = geometry ?? plainBox(size, hex);
    g = paintGeometry(source, {kind, part, spec: skinOf(kind, variant, def), shade, perUnit: TEXELS_PER_BLOCK * scale, decals});
    if (!geometry) source.dispose();
    CACHE.set(key, g);
  }
  return g;
}

/**
 * Command (cached; paints into the atlas the first time). A box geometry painted from a kind's skin, for props and ships built straight from boxes
 * (finds/propkinds.js, finds/skyships.js, sleds/model.js). Use it with skinBasicMaterial or the mob material (shaders/mob.js).
 *
 * @param {string} kind - skin kind (skins/specs.js: "prop_wood", "prop_metal", ...)
 * @param {number[]} size - [w, h, d] blocks @param {string} hex - base colour
 * @param {boolean} [shade] - bake the face shade: true for unlit materials, false for the mob material
 * @param {string} [part] - part name for the skin rules and the generic skin (skins/auto.js): "body" by default
 * @returns {THREE.BufferGeometry} marked userData.shared: never dispose it
 */
export const skinnedBox = (kind, size, hex, shade = true, part = "body") => skinGeometry(null, {kind, part, size, hex, shade, scale: boxDensity(size)});

/** The longest edge of a box in texels: a bigger box is painted at fewer texels per block. Hard limit: every face is stored in the one shared atlas (skins/atlas.js, 1024 x 2048, which throws when full), and an airship hull 100 blocks long at 16 texels per block would take 1600 x 190 texels for one face. */
const MAX_EDGE_TEXELS = 96;

/**
 * Pure function. The density scale (share of TEXELS_PER_BLOCK) at which a box is painted: 1 up to MAX_EDGE_TEXELS / TEXELS_PER_BLOCK blocks (6) on its longest edge, less beyond.
 * @example boxDensity([1, 0.5, 2]) // 1
 * @example boxDensity([60, 10, 20]) // 0.1
 */
export const boxDensity = size => Math.min(1, MAX_EDGE_TEXELS / (TEXELS_PER_BLOCK * Math.max(...size)));

/** Query. A plain box with its colour in vertex colours. */
function plainBox(size, hex) {
  const g = new THREE.BoxGeometry(size[0], size[1], size[2]), c = new THREE.Color(hex), colors = new Float32Array(BOX_VERTS * 3);
  for (let i = 0; i < BOX_VERTS; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

/**
 * Command. Frees the GPU buffers of every cached skin geometry (the cache keeps the geometry itself: the next draw uploads it again). Called when a world stops: the cache has one
 * entry per creature kind, variant and part ever seen (hundreds after a few world hops: 235 to 600 uploaded geometries over 40 hops, agents/reports/leak295.md) and nothing
 * evicts it, so without this every kind a player ever met keeps its buffers on the GPU for the rest of the session.
 */
export function freeSkinGeometries() { for (const g of CACHE.values()) g.dispose(); }

/** Query. How many skinned geometries exist (for the memory report). */
export const skinnedCount = () => CACHE.size;

/* ---------- materials ---------- */

/** GLSL: sRGB (0..1) to linear. */
export const SKIN_DECODE_GLSL = `vec3 skinLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`;

/**
 * GLSL: the skinned albedo. `skin` = (atlas x, y, flag, face shade); `base` = the vertex colour (the face mean). Fades to the mean when a
 * texel is smaller than a pixel. `fade` must be computed outside any branch (derivatives): skinFade(vSkin).
 */
export const SKIN_ALBEDO_GLSL = `
float skinFade(vec4 skin) { return clamp(max(fwidth(skin.x), fwidth(skin.y)) - 1.0, 0.0, 1.0); }
vec3 skinAlbedo(vec4 skin, vec3 base, float fade) {
  if (skin.z < 0.5) return base;
  vec3 t = skinLinear(texelFetch(uSkinAtlas, ivec2(skin.xy), 0).rgb);
  // flag ${TINT_FLAG}: a neutral grey texel (skins/tint.js) that multiplies the vertex colour; flag 1: the texel is the colour, times the face shade
  t = skin.z > 1.5 ? base * (t / ${NEUTRAL_LINEAR}) : t * skin.w;
  return mix(t, base, fade);
}`;

/**
 * Command. An unlit vertex-colour material that reads skins (the avatars' MeshBasicMaterial with the atlas lookup): `color` stays the
 * light multiplier its owner sets. Boxes without a skin attribute draw as before.
 * @returns {THREE.MeshBasicMaterial}
 */
export function skinBasicMaterial() {
  const m = new THREE.MeshBasicMaterial({vertexColors: true});
  m.defaultAttributeValues = {...m.defaultAttributeValues, skin: [0, 0, 0, 1]};
  m.onBeforeCompile = shader => {
    bindFog(shader);
    shader.uniforms.uSkinAtlas = SKIN_UNIFORM;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute vec4 skin;\nvarying vec4 vSkin;\nvoid main() {\n  vSkin = skin;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `uniform sampler2D uSkinAtlas;\nvarying vec4 vSkin;\n${SKIN_DECODE_GLSL}\n${SKIN_ALBEDO_GLSL}\nvoid main() {\n  float skinFadeK = skinFade(vSkin);`)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= skinAlbedo(vSkin, vColor, skinFadeK);");
  };
  m.customProgramCacheKey = () => "skin-basic";
  return m;
}

/** The face names, for specs written elsewhere. */
export {FACE_NAMES};
