// The compositor: draws a document's layer tree into a premultiplied document-sized texture on the GPU, then onto the
// screen with the view (zoom, pan), transparency checks, the selection's marching ants and the pixel grid.
//
// Render state an editor may add on top of its document (all optional, read from `scene`):
//   stroke:    {layerId, target: "pixels"|"mask", surface, mode: "paint"|"erase", opacity} — a live brush stroke
//   overrides: Map(layerId → {texture, rect, premultiplied}) — live filter previews replacing a layer's pixels
//   transform: {layerId, ids?, matrix} — live move/free-transform preview of one layer (or every id in ids; affine,
//              layer document pixels → document pixels)
import {BLEND_GLSL, DISSOLVE, blendCode} from "../blendModes.js";
import {adjustmentType} from "../adjustments.js";
import {docToUv, invert, multiply, toMat3, IDENTITY} from "../affine.js";

const SAMPLE_GLSL = `
vec4 sampleRect(sampler2D t, mat3 m, vec2 p) {
  vec2 uv = (m * vec3(p, 1.0)).xy;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return texture(t, uv);
}
vec4 unpremultiply(vec4 c) { return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0); }
`;

const LAYER_FRAGMENT = `
uniform sampler2D uBackdrop;
uniform int uSourceKind;  // 0 texture, 1 solid colour
uniform sampler2D uSource;
uniform mat3 uSourceMatrix;
uniform bool uSourcePremult;
uniform vec4 uFillColor;
uniform bool uHasMask;
uniform sampler2D uMask;
uniform mat3 uMaskMatrix;
uniform float uMaskOutside;
uniform float uOpacity;
uniform int uMode;
uniform bool uAtop;
uniform int uStrokeMode;  // 0 none, 1 paint pixels, 2 erase pixels, 3 paint mask
uniform sampler2D uStroke;
uniform mat3 uStrokeMatrix;
uniform float uStrokeOpacity;
uniform bool uHasSel;
uniform sampler2D uSel;
uniform vec2 uDocSize;
${BLEND_GLSL}
${SAMPLE_GLSL}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec4 bd = texelFetch(uBackdrop, ivec2(p), 0);
  vec4 src = uSourceKind == 1 ? uFillColor : sampleRect(uSource, uSourceMatrix, p);
  if (uSourcePremult) src = unpremultiply(src);
  float strokeA = 0.0;
  vec3 strokeRgb = vec3(0.0);
  if (uStrokeMode > 0) {
    vec4 s = sampleRect(uStroke, uStrokeMatrix, p);
    float sel = uHasSel ? texture(uSel, p / uDocSize).r : 1.0;
    strokeA = s.a * uStrokeOpacity * sel;
    strokeRgb = s.rgb;
  }
  if (uStrokeMode == 1) {
    float a = strokeA + src.a * (1.0 - strokeA);
    src = vec4(a > 0.0 ? (strokeRgb * strokeA + src.rgb * src.a * (1.0 - strokeA)) / a : vec3(0.0), a);
  } else if (uStrokeMode == 2) {
    src.a *= 1.0 - strokeA;
  }
  float m = 1.0;
  if (uHasMask) {
    vec2 uv = (uMaskMatrix * vec3(p, 1.0)).xy;
    m = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? uMaskOutside : texture(uMask, uv).r;
    if (uStrokeMode == 3) m = mix(m, strokeRgb.r, strokeA);
  }
  float a = src.a * m * uOpacity;
  if (uMode == ${DISSOLVE}) a = hash12(floor(p)) < a ? 1.0 : 0.0;
  vec3 cb = bd.a > 0.0 ? bd.rgb / bd.a : vec3(0.0);
  vec3 blended = blendColor(cb, src.rgb, uMode);
  vec3 cs = mix(src.rgb, blended, bd.a);
  if (uAtop) outColor = vec4(bd.a * (a * cs + (1.0 - a) * cb), bd.a);
  else outColor = vec4(a * cs + (1.0 - a) * bd.rgb, a + bd.a * (1.0 - a));
}`;

/** Fragment for an adjustment type: the backdrop's colour through adjust(), mixed in by mask × opacity. */
const adjustFragment = glsl => `
uniform sampler2D uBackdrop;
uniform bool uHasMask;
uniform sampler2D uMask;
uniform mat3 uMaskMatrix;
uniform float uMaskOutside;
uniform float uOpacity;
uniform int uMode;
uniform int uStrokeMode;
uniform sampler2D uStroke;
uniform mat3 uStrokeMatrix;
uniform float uStrokeOpacity;
uniform sampler2D uLut;
${BLEND_GLSL}
${SAMPLE_GLSL}
${glsl}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec4 bd = texelFetch(uBackdrop, ivec2(p), 0);
  vec3 cb = bd.a > 0.0 ? bd.rgb / bd.a : vec3(0.0);
  float m = 1.0;
  if (uHasMask) {
    vec2 uv = (uMaskMatrix * vec3(p, 1.0)).xy;
    m = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? uMaskOutside : texture(uMask, uv).r;
    if (uStrokeMode == 3) { vec4 s = sampleRect(uStroke, uStrokeMatrix, p); m = mix(m, s.r, s.a * uStrokeOpacity); }
  }
  vec3 adjusted = clamp(adjust(cb), 0.0, 1.0);
  vec3 blended = blendColor(cb, adjusted, uMode);
  float a = m * uOpacity;
  outColor = vec4(mix(cb, blended, a) * bd.a, bd.a);
}`;

const COPY_FRAGMENT = `
uniform sampler2D uSource;
void main() { outColor = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0); }`;

const MIX_FRAGMENT = `
uniform sampler2D uBackdrop;
uniform sampler2D uSource;
uniform bool uHasMask;
uniform sampler2D uMask;
uniform mat3 uMaskMatrix;
uniform float uMaskOutside;
uniform float uOpacity;
void main() {
  vec2 p = gl_FragCoord.xy;
  float m = 1.0;
  if (uHasMask) {
    vec2 uv = (uMaskMatrix * vec3(p, 1.0)).xy;
    m = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? uMaskOutside : texture(uMask, uv).r;
  }
  outColor = mix(texelFetch(uBackdrop, ivec2(p), 0), texelFetch(uSource, ivec2(p), 0), m * uOpacity);
}`;

const UNPREMULTIPLY_FRAGMENT = `
uniform sampler2D uSource;
uniform vec4 uMatte;  // straight colour under the image; alpha 0 keeps transparency
void main() {
  vec4 c = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0);
  c = c + vec4(uMatte.rgb * uMatte.a, uMatte.a) * (1.0 - c.a);
  outColor = c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}`;

const PRESENT_FRAGMENT = `
uniform sampler2D uImage;
uniform vec2 uDocSize;
uniform vec3 uView;  // device pixels per document pixel, pan x, pan y (device pixels)
uniform vec2 uScreen;
uniform vec4 uPasteboard;
uniform vec4 uCheckA;
uniform vec4 uCheckB;
uniform float uCheckSize;
uniform bool uHasSel;
uniform sampler2D uSel;
uniform float uTime;
uniform bool uGrid;
uniform vec4 uGridColor;
uniform bool uQuickMask;
float selAt(vec2 d) { return texture(uSel, d / uDocSize).r; }
void main() {
  vec2 s = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y);
  vec2 d = (s - uView.yz) / uView.x;
  if (d.x < 0.0 || d.y < 0.0 || d.x >= uDocSize.x || d.y >= uDocSize.y) { outColor = uPasteboard; return; }
  vec4 c = texture(uImage, d / uDocSize);
  vec2 cell = floor(s / uCheckSize);
  vec4 check = mod(cell.x + cell.y, 2.0) < 1.0 ? uCheckA : uCheckB;
  vec3 rgb = c.rgb + check.rgb * (1.0 - c.a);
  if (uHasSel) {
    float here = selAt(d);
    if (uQuickMask) rgb = mix(rgb, vec3(1.0, 0.15, 0.2), 0.5 * (1.0 - here));
    float px = 1.0 / uView.x;
    bool inside = here >= 0.5;
    bool edge = inside && (selAt(d + vec2(px, 0.0)) < 0.5 || selAt(d - vec2(px, 0.0)) < 0.5 || selAt(d + vec2(0.0, px)) < 0.5 || selAt(d - vec2(0.0, px)) < 0.5
      || d.x < px || d.y < px || d.x >= uDocSize.x - px || d.y >= uDocSize.y - px);
    if (edge) rgb = mod(floor((s.x + s.y) / 4.0 + uTime * 8.0), 2.0) < 1.0 ? vec3(0.0) : vec3(1.0);
  }
  if (uGrid && uView.x >= 8.0) {
    vec2 f = fract(d);
    if (f.x * uView.x < 1.0 || f.y * uView.x < 1.0) rgb = mix(rgb, uGridColor.rgb, uGridColor.a);
  }
  outColor = vec4(rgb, 1.0);
}`;

/**
 * Pure function. Parse "#rrggbb" or "#rgb" into straight [r, g, b, a] floats.
 *
 * @example hexToRgba("#ff8000") // [1, 0.5019607843137255, 0, 1]
 */
export function hexToRgba(hex, alpha = 1) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map(ch => ch + ch).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha];
}

export class Compositor {
  /** Command. @param {import("./gpu.js").Gpu} gpu */
  constructor(gpu) {
    this.gpu = gpu;
    this.textures = new WeakMap();  // Surface → {texture}
    this.maskTextures = new WeakMap();  // Mask → texture
    this.cache = new WeakMap();  // editor → {key, target}
    this.empty = gpu.createTexture(1, 1, "rgba8");
    const free = texture => gpu.deleteTexture(texture);
    this.finalizer = new FinalizationRegistry(free);  // a surface or mask that is gone takes its GPU texture with it
  }

  /** Command. The GPU texture of a surface, uploading pending pixel changes first. */
  surfaceTexture(surface) {
    const gl = this.gpu.gl;
    let entry = this.textures.get(surface);
    if (!entry) {
      entry = {texture: this.gpu.createTexture(surface.width, surface.height, "rgba8")};
      this.textures.set(surface, entry);
      this.finalizer.register(surface, entry.texture);
      surface.full = true;
    }
    if (surface.full || surface.dirty) {
      gl.bindTexture(gl.TEXTURE_2D, entry.texture.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (surface.full) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, surface.canvas);
      else {
        const r = surface.dirty, x = r.x - surface.x, y = r.y - surface.y;
        const data = surface.ctx.getImageData(x, y, r.w, r.h).data;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      }
      surface.full = false;
      surface.dirty = null;
    }
    return entry.texture;
  }

  /** Command. The R8 texture of a selection mask (uploaded once; masks never change). */
  maskTexture(mask) {
    let texture = this.maskTextures.get(mask);
    if (texture) return texture;
    const gl = this.gpu.gl;
    texture = this.gpu.createTexture(mask.width, mask.height, "r8");
    gl.bindTexture(gl.TEXTURE_2D, texture.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, mask.width, mask.height, gl.RED, gl.UNSIGNED_BYTE, mask.data);
    this.maskTextures.set(mask, texture);
    this.finalizer.register(mask, texture);
    return texture;
  }

  /** Command. The 256×1 lookup texture for an adjustment's table. */
  lutTexture(table) {
    const gl = this.gpu.gl;
    this.lut ??= this.gpu.createTexture(256, 1, "rgba8");
    gl.bindTexture(gl.TEXTURE_2D, this.lut.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, table);
    return this.lut;
  }

  /** Command. Mask and live-stroke uniforms shared by layer, adjustment and mix passes. */
  maskUniforms(node, scene) {
    const stroke = scene.stroke?.layerId === node.id ? scene.stroke : null;
    const out = {uHasMask: false, uMaskOutside: 1, uStrokeMode: {int: 0}, uMask: this.empty, uStroke: this.empty, uSel: this.empty, uHasSel: false};
    if (node.mask && node.maskEnabled) {
      const moving = this.movingMatrix(node, scene);
      Object.assign(out, {uHasMask: true, uMask: this.surfaceTexture(node.mask), uMaskOutside: node.maskOutside, uMaskMatrix: this.matrixFor(node.mask.rect, moving)});
    }
    if (stroke) {
      const mode = stroke.target === "mask" ? 3 : stroke.mode === "erase" ? 2 : 1;
      if (mode === 3 && !out.uHasMask) return out;
      Object.assign(out, {uStrokeMode: {int: mode}, uStroke: this.surfaceTexture(stroke.surface), uStrokeMatrix: toMat3(docToUv(stroke.surface.rect)), uStrokeOpacity: stroke.opacity});
      if (stroke.selection) Object.assign(out, {uHasSel: true, uSel: this.maskTexture(stroke.selection)});
    }
    return out;
  }

  /** Pure function (method). The live transform for a node (scene.transform names one layerId or several ids), or null. */
  movingMatrix(node, scene) {
    const t = scene.transform;
    return t && (t.layerId === node.id || t.ids?.includes(node.id)) ? t.matrix : null;
  }

  /** Pure function (method). The document → texture UV matrix for a rect, under an optional live transform. */
  matrixFor(rect, transform = null) {
    return toMat3(transform ? multiply(docToUv(rect), invert(transform)) : docToUv(rect));
  }

  /**
   * Command. Blend one node into `accum` (a target, released here) and return the new accumulated target.
   *
   * @param {object} node
   * @param {object} accum
   * @param {object} doc
   * @param {object} scene
   * @param {{atop?: boolean}} [options] - atop: inside a clipping group (keeps the backdrop's alpha)
   */
  blendNode(node, accum, doc, scene, {atop = false} = {}) {
    const gpu = this.gpu;
    const {width, height} = doc;
    const base = {uBackdrop: accum, uOpacity: node.opacity, uMode: {int: blendCode(node.blend)}, uAtop: atop, uDocSize: [width, height], ...this.maskUniforms(node, scene)};
    if (node.kind === "adjust") {
      const type = adjustmentType(node.adjust.type);
      const out = gpu.acquire(width, height, "half", true);
      const lut = type.lut ? {uLut: this.lutTexture(type.lut(node.adjust.params))} : {uLut: this.empty};
      gpu.draw(adjustFragment(type.glsl), out, {...base, ...type.uniforms(node.adjust.params), ...lut});
      gpu.release(accum);
      return out;
    }
    if (node.kind === "group") {
      if (node.blend === "pass" && !atop) {
        const inner = gpu.acquire(width, height, "half", true);
        gpu.draw(COPY_FRAGMENT, inner, {uSource: accum});
        const children = this.compositeList(node.children, inner, doc, scene);
        const out = gpu.acquire(width, height, "half", true);
        gpu.draw(MIX_FRAGMENT, out, {...base, uSource: children});
        gpu.release(children);
        gpu.release(accum);
        return out;
      }
      const isolated = this.compositeList(node.children, gpu.acquire(width, height), doc, scene);
      const out = gpu.acquire(width, height, "half", true);
      const mode = node.blend === "pass" ? blendCode("normal") : blendCode(node.blend);
      gpu.draw(LAYER_FRAGMENT, out, {...base, uMode: {int: mode}, uSourceKind: {int: 0}, uSource: isolated, uSourcePremult: true, uSourceMatrix: toMat3(docToUv({x: 0, y: 0, w: width, h: height}))});
      gpu.release(isolated);
      gpu.release(accum);
      return out;
    }
    const out = gpu.acquire(width, height, "half", true);
    if (node.kind === "fill") {
      gpu.draw(LAYER_FRAGMENT, out, {...base, uSourceKind: {int: 1}, uSource: this.empty, uFillColor: hexToRgba(node.fill.color), uSourcePremult: false});
    } else {
      const override = scene.overrides?.get(node.id);
      const moving = this.movingMatrix(node, scene);
      const source = override ? override.texture : this.surfaceTexture(node.surface);
      const rect = override ? override.rect : node.surface.rect;
      gpu.draw(LAYER_FRAGMENT, out, {...base, uSourceKind: {int: 0}, uSource: source, uSourcePremult: Boolean(override?.premultiplied), uSourceMatrix: this.matrixFor(rect, moving)});
    }
    gpu.release(accum);
    return out;
  }

  /**
   * Command. Composite a list of nodes (bottom to top) over `accum`; returns the new accumulated target.
   * A node followed by clipped nodes forms a clipping group: those draw only where the base has alpha.
   */
  compositeList(nodes, accum, doc, scene) {
    const gpu = this.gpu;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      let end = i + 1;
      while (end < nodes.length && nodes[end].clip) end++;
      const clipped = nodes.slice(i + 1, end).filter(child => child.visible);
      if (!node.visible) { i = end - 1; continue; }
      if (!clipped.length || node.kind === "adjust") {
        accum = this.blendNode(node, accum, doc, scene);
        if (node.kind === "adjust") for (const child of clipped) accum = this.blendNode(child, accum, doc, scene);
        i = end - 1;
        continue;
      }
      let group = this.blendNode({...node, opacity: 1, blend: node.kind === "group" && node.blend === "pass" ? "pass" : "normal"}, gpu.acquire(doc.width, doc.height), doc, scene);
      for (const child of clipped) group = this.blendNode(child, group, doc, scene, {atop: true});
      const out = gpu.acquire(doc.width, doc.height, "half", true);
      gpu.draw(LAYER_FRAGMENT, out, {uBackdrop: accum, uOpacity: node.opacity, uMode: {int: blendCode(node.blend === "pass" ? "normal" : node.blend)}, uAtop: false, uDocSize: [doc.width, doc.height],
        uHasMask: false, uStrokeMode: {int: 0}, uMask: this.empty, uStroke: this.empty, uSel: this.empty, uHasSel: false,
        uSourceKind: {int: 0}, uSource: group, uSourcePremult: true, uSourceMatrix: toMat3(docToUv({x: 0, y: 0, w: doc.width, h: doc.height}))});
      gpu.release(group);
      gpu.release(accum);
      accum = out;
      i = end - 1;
    }
    return accum;
  }

  /**
   * Command. The composite of a document as a premultiplied half-float target owned by the compositor (cached until
   * `key` changes). Do not release it.
   *
   * @param {object} owner - Cache owner (the editor)
   * @param {object} doc
   * @param {object} scene - Live render state (see top of file)
   * @param {any} key - Changes whenever pixels, the tree or the scene changed
   */
  composite(owner, doc, scene, key) {
    const cached = this.cache.get(owner);
    if (cached && cached.key === key && cached.target.width === doc.width && cached.target.height === doc.height) return cached.target;
    if (cached) this.gpu.release(cached.target);
    const target = this.compositeList(doc.layers, this.gpu.acquire(doc.width, doc.height), doc, scene);
    this.cache.set(owner, {key, target, mipped: false});
    return target;
  }

  /** Command. Forget an editor's cached composite (document closed). */
  drop(owner) {
    const cached = this.cache.get(owner);
    if (cached) this.gpu.release(cached.target);
    this.cache.delete(owner);
  }

  /**
   * Command. Draw a composite onto the screen canvas.
   *
   * @param {object} target - From composite()
   * @param {object} doc
   * @param {{zoom:number, panX:number, panY:number}} view - CSS pixels
   * @param {object} options - {dpr, pasteboard, checkA, checkB, checkSize, selection, time, grid, gridColor, quickMask}
   */
  present(owner, target, doc, view, options) {
    const gpu = this.gpu;
    const zoom = view.zoom * options.dpr;
    const cached = this.cache.get(owner);
    const mode = zoom >= 1 ? "nearest" : "mipmap";
    if (mode === "mipmap" && cached && !cached.mipped) { gpu.sampling(target.tex, "mipmap"); cached.mipped = true; }
    else gpu.sampling(target.tex, mode === "mipmap" ? "mipmap-built" : mode);
    gpu.draw(PRESENT_FRAGMENT, null, {
      uImage: target, uDocSize: [doc.width, doc.height], uView: [zoom, view.panX * options.dpr, view.panY * options.dpr],
      uScreen: [gpu.gl.drawingBufferWidth, gpu.gl.drawingBufferHeight], uPasteboard: options.pasteboard, uCheckA: options.checkA, uCheckB: options.checkB,
      uCheckSize: options.checkSize * options.dpr, uHasSel: Boolean(options.selection), uSel: options.selection ? this.maskTexture(options.selection) : this.empty,
      uTime: options.time, uGrid: options.grid, uGridColor: options.gridColor, uQuickMask: Boolean(options.quickMask),
    });
  }

  /**
   * Command. The document's composite as straight-alpha ImageData (export, sampling, thumbnails).
   *
   * @param {object} owner
   * @param {object} doc
   * @param {object} scene
   * @param {any} key
   * @param {string|null} [matte] - "#rrggbb" to flatten onto (JPEG), or null to keep transparency
   * @param {{x:number,y:number,w:number,h:number}} [rect] - Part to read; default the whole document
   * @returns {ImageData}
   */
  readComposite(owner, doc, scene, key, matte = null, rect = undefined) {
    const target = this.composite(owner, doc, scene, key);
    const out = this.gpu.acquire(doc.width, doc.height, "rgba8", true);
    this.gpu.draw(UNPREMULTIPLY_FRAGMENT, out, {uSource: target, uMatte: matte ? hexToRgba(matte) : [0, 0, 0, 0]});
    const image = this.gpu.read(out, rect);
    this.gpu.release(out);
    return image;
  }

  /**
   * Command. Composite an arbitrary node list (for "sample all layers", merge and flatten) as straight ImageData.
   * @returns {ImageData}
   */
  readNodes(nodes, doc, scene = {}) {
    const gpu = this.gpu;
    const target = this.compositeList(nodes, gpu.acquire(doc.width, doc.height), doc, scene);
    const out = gpu.acquire(doc.width, doc.height, "rgba8", true);
    gpu.draw(UNPREMULTIPLY_FRAGMENT, out, {uSource: target, uMatte: [0, 0, 0, 0]});
    const image = gpu.read(out);
    gpu.release(out);
    gpu.release(target);
    return image;
  }
}

export {IDENTITY};
