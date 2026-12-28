/*
  The GPU engine: one hidden WebGL2 canvas renders every node pass into textures, then paints the node thumbnails, the 2D
  view and the 3D view into their own 2D canvases with drawImage (one context, so textures are never copied).

  Evaluation is incremental: each node gets a key hashed from its type, params, resolution and its inputs' keys. A node
  whose key did not change keeps its textures, so a slider drag re-renders only that node and what is downstream of it.
*/
import {VERTEX_SHADER, fragmentSource, passesOf, resolveType, sampleCurve, sampleRamp} from "./compile.js";
import {defOf} from "./registry.js";
import {hashString, incomingLinks, topoOrder, upstreamOf} from "./graph-math.js";
import {createPreview3D} from "./preview3d.js";

const LUT_SIZE = 256;  // curve and ramp lookup textures: one texel per 8-bit level

const DISPLAY_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform int u_gray;        // 1: the texture is a gray (R) texture
uniform int u_channel;     // 0 RGB, 1 R, 2 G, 3 B, 4 A
uniform int u_tile;        // 1: repeat outside 0..1, else show the background there
uniform int u_nearest;     // 1: show texels as squares (zoomed in)
uniform int u_flipGreen;   // 1: DirectX normal maps (export)
uniform int u_raw;         // 1: write the clamped value with its alpha (export), no checker
uniform vec2 u_viewport;   // target size in pixels
uniform vec2 u_origin;     // texture uv at the target's top-left corner
uniform vec2 u_span;       // texture uv across the whole target
uniform vec4 u_background; // shown outside 0..1 when not tiling
uniform vec4 u_checkerA, u_checkerB;  // behind transparent texels
uniform float u_checker;   // checker square size in target pixels
out vec4 o_color;
void main() {
  vec2 frag = vec2(gl_FragCoord.x, u_viewport.y - gl_FragCoord.y);
  vec2 uv = u_origin + frag / u_viewport * u_span;
  if (u_tile == 0 && (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0)) { o_color = u_background; return; }
  vec2 res = vec2(textureSize(u_tex, 0));
  vec2 p = fract(uv);
  vec4 c = u_nearest == 1 ? texelFetch(u_tex, ivec2(min(floor(p * res), res - 1.0)), 0) : texture(u_tex, p);
  if (u_gray == 1) c = vec4(c.rrr, 1.0);
  if (u_flipGreen == 1) c.g = 1.0 - c.g;
  if (u_channel == 1) c = vec4(c.rrr, 1.0); else if (u_channel == 2) c = vec4(c.ggg, 1.0);
  else if (u_channel == 3) c = vec4(c.bbb, 1.0); else if (u_channel == 4) c = vec4(c.aaa, 1.0);
  if (u_raw == 1) { o_color = clamp(c, 0.0, 1.0); return; }
  vec2 cell = floor(frag / u_checker);
  vec4 back = mod(cell.x + cell.y, 2.0) < 1.0 ? u_checkerA : u_checkerB;
  c = clamp(c, 0.0, 1.0);
  o_color = vec4(mix(back.rgb, c.rgb, c.a), 1.0);
}
`;

/**
 * Pure function. Float uniform values of a param, converted for GLSL (angles to radians, bools to 0/1).
 *
 * @param {object} param - Param def
 * @param {any} value
 * @returns {number|number[]|boolean}
 *
 * @example uniformValue({kind: "angle"}, 180) // 3.141592653589793
 * @example uniformValue({kind: "color"}, [1, 0, 0, 1]) // [1, 0, 0, 1]
 */
export function uniformValue(param, value) {
  if (param.kind === "angle") return value * Math.PI / 180;
  return value;
}

/**
 * Pure function. The key of a node: changes exactly when its rendered result can change.
 *
 * @param {object} node - Node instance
 * @param {Object<string, object>} incoming - Input port -> link
 * @param {Map<string, string>} keys - Keys of the nodes already visited
 * @param {{resolution: number, seed: number, time: number|null}} context - time is null unless this node animates
 * @returns {string}
 *
 * @example nodeKey({type: "perlin", params: {scale: 4}}, {}, new Map(), {resolution: 512, seed: 0, time: null}).length > 0 // true
 */
export function nodeKey(node, incoming, keys, context) {
  const inputs = Object.entries(incoming).sort().map(([port, link]) => `${port}=${keys.get(link.from)}:${link.fromPort}`);
  return hashString(JSON.stringify([node.type, node.params, context.resolution, context.seed, context.time, inputs]));
}

/**
 * Command. Creates the engine and its WebGL2 context. Throws when WebGL2 is unavailable.
 *
 * @returns {object} engine API (see the returned object's methods)
 */
export function createEngine() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const gl = canvas.getContext("webgl2", {antialias: true, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false});
  if (!gl) throw new Error("This browser has no WebGL2, which Penguin Nodes needs to render on the GPU.");
  const floatTargets = Boolean(gl.getExtension("EXT_color_buffer_float"));  // 16-bit float textures we can render into
  gl.getExtension("OES_texture_float_linear");
  const contextLost = {value: false};
  canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); contextLost.value = true; console.error("WebGL context lost"); });

  const FORMATS = floatTargets
    ? {gray: [gl.R16F, gl.RED, gl.HALF_FLOAT], color: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT]}
    : {gray: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], color: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]};

  // One triangle covering the viewport.
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const framebuffer = gl.createFramebuffer();

  const programs = new Map();  // source -> {program, uniforms: Map}

  /** Command. Compiles (once per source) and returns a program; throws with the GLSL log on failure. */
  function program(fragment, vertex = VERTEX_SHADER, attributes = ["a_pos"]) {
    const cacheKey = vertex + fragment;
    if (programs.has(cacheKey)) return programs.get(cacheKey);
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        const numbered = source.split("\n").map((line, i) => `${String(i + 1).padStart(4)} ${line}`).join("\n");
        throw new Error(`Shader compile failed: ${log}\n${numbered}`);
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fragment));
    attributes.forEach((name, index) => gl.bindAttribLocation(p, index, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Shader link failed: ${gl.getProgramInfoLog(p)}`);
    const entry = {program: p, uniforms: new Map()};
    programs.set(cacheKey, entry);
    return entry;
  }

  /** Query. Uniform location, cached per program. */
  function where(entry, name) {
    if (!entry.uniforms.has(name)) entry.uniforms.set(name, gl.getUniformLocation(entry.program, name));
    return entry.uniforms.get(name);
  }

  /** Command. Creates a texture of a port type at a resolution, wrapping (tileable) and linearly filtered. */
  function makeTexture(type, size) {
    const [internal, format, kind] = FORMATS[type];
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, size, size, 0, format, kind, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  /** Command. Uploads a 256x1 lookup texture (curve: R only; ramp: RGBA). */
  function lutTexture(existing, data, channels) {
    const tex = existing ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const rgba = channels === 4 ? data : Float32Array.from({length: LUT_SIZE * 4}, (_, i) => i % 4 === 3 ? 1 : data[Math.floor(i / 4)]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, LUT_SIZE, 1, 0, gl.RGBA, gl.FLOAT, rgba);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /** Command. Binds a texture to the next free unit and points a sampler uniform at it. */
  function bindSampler(entry, name, tex, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(where(entry, name), unit);
  }

  /** Command. Sets one param uniform. */
  function setParam(entry, param, value, luts, unit) {
    const loc = where(entry, `p_${param.id}`);
    if (param.kind === "curve" || param.kind === "ramp") { bindSampler(entry, `p_${param.id}`, luts[param.id], unit); return unit + 1; }
    if (loc === null) return unit;  // the compiler dropped an unused uniform
    const v = uniformValue(param, value);
    if (param.kind === "int" || param.kind === "enum") gl.uniform1i(loc, v);
    else if (param.kind === "bool") gl.uniform1i(loc, v ? 1 : 0);
    else if (param.kind === "color") gl.uniform4fv(loc, v);
    else if (param.kind === "vec2") gl.uniform2fv(loc, v);
    else gl.uniform1f(loc, v);
    return unit;
  }

  /** Command. Frees a node state's textures. */
  function freeState(state) {
    for (const tex of [...Object.values(state.outputs), ...state.stages, ...Object.values(state.luts)]) gl.deleteTexture(tex);
  }

  /**
   * Command. Renders every node whose key changed into the given cache. Returns the ids of re-rendered nodes and per-node
   * errors (a node with an error keeps no textures; its consumers read its inputs' defaults).
   */
  function evaluateInto(cache, doc, {resolution, time = 0, playing = false, only = null, release = false}) {
    const incoming = incomingLinks(doc.links);
    const wanted = only ? upstreamOf(doc.links, only) : null;
    const nodes = wanted ? doc.nodes.filter(node => wanted.has(node.id)) : doc.nodes;
    const order = topoOrder(nodes, doc.links);
    const byId = new Map(doc.nodes.map(node => [node.id, node]));
    const keys = new Map(), changed = [], errors = new Map();
    const consumers = new Map();  // for release: how many later passes still read a node
    if (release) for (const link of doc.links) if (wanted?.has(link.to) ?? true) consumers.set(link.from, (consumers.get(link.from) ?? 0) + 1);
    const seed = doc.settings?.seed ?? 0;
    const started = performance.now();
    for (const id of order) {
      const node = byId.get(id), def = defOf(node.type);
      const links = incoming.get(id) ?? {};
      const animated = Boolean(def.animated?.(node.params));  // the clock is part of an animated node's key even while paused, so a rewind re-renders it
      const key = nodeKey(node, links, keys, {resolution, seed, time: animated ? time : null});
      keys.set(id, key);
      let state = cache.get(id);
      if (state && state.key === key) continue;
      if (state && state.resolution !== resolution) { freeState(state); state = null; }
      if (!state) {
        state = {key: null, resolution, type: node.type, outputs: {}, types: {}, stages: [], luts: {}, lutJson: {}, error: null};
        cache.set(id, state);
      }
      if (state.type !== node.type) { freeState(state); Object.assign(state, {type: node.type, outputs: {}, types: {}, stages: [], luts: {}, lutJson: {}}); }
      try {
        renderNode(node, def, links, cache, state, resolution, time, seed);
        state.key = key; state.error = null;
      } catch (error) {
        console.error(`Node ${id} (${def.name}) failed:`, error);
        state.key = key; state.error = error.message.split("\n")[0];
        errors.set(id, state.error);
      }
      changed.push(id);
      if (release) for (const link of Object.values(links)) {  // free inputs nobody else still needs
        const left = consumers.get(link.from) - 1;
        consumers.set(link.from, left);
        if (left === 0 && !only?.includes(link.from)) { freeState(cache.get(link.from)); cache.delete(link.from); }
      }
    }
    if (!only) for (const [id, state] of cache) if (!byId.has(id)) { freeState(state); cache.delete(id); }
    return {changed, errors, ms: performance.now() - started};
  }

  /** Command. Runs all passes of one node. */
  function renderNode(node, def, links, cache, state, resolution, time, seed) {
    const sources = {}, inputTextures = {};
    for (const input of def.inputs) {
      const link = links[input.id];
      const upstream = link && cache.get(link.from);
      const tex = upstream?.outputs[link.fromPort];
      if (!tex) continue;  // unconnected, or the upstream node failed: use the default
      sources[input.id] = upstream.types[link.fromPort];
      inputTextures[input.id] = tex;
    }
    for (const param of def.params) if (param.kind === "curve" || param.kind === "ramp") {
      const json = JSON.stringify(node.params[param.id]);
      if (state.lutJson[param.id] === json) continue;
      const data = param.kind === "curve" ? sampleCurve(node.params[param.id], LUT_SIZE) : sampleRamp(node.params[param.id], LUT_SIZE);
      state.luts[param.id] = lutTexture(state.luts[param.id], data, param.kind === "curve" ? 1 : 4);
      state.lutJson[param.id] = json;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, resolution, resolution);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(quad);
    for (const pass of passesOf(def)) {
      const type = pass.output ? resolveType(def, def.outputs.find(port => port.id === pass.output).type, sources) : "color";
      let target = pass.output ? state.outputs[pass.output] : state.stages[pass.stage];
      if (target && pass.output && state.types[pass.output] !== type) { gl.deleteTexture(target); target = null; }  // an "any" output changed type
      if (pass.output) state.types[pass.output] = type;
      if (!target) {
        target = makeTexture(type, resolution);
        if (pass.output) state.outputs[pass.output] = target; else state.stages[pass.stage] = target;
      }
      const entry = program(fragmentSource(def, pass, sources));
      gl.useProgram(entry.program);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
      gl.uniform2f(where(entry, "u_res"), resolution, resolution);
      gl.uniform2f(where(entry, "u_texel"), 1 / resolution, 1 / resolution);
      gl.uniform1f(where(entry, "u_time"), time);
      gl.uniform1f(where(entry, "u_seed"), seed);
      let unit = 0;
      for (const [id, tex] of Object.entries(inputTextures)) bindSampler(entry, `i_${id}`, tex, unit++);
      const stageCount = pass.stage ?? def.stages?.length ?? 0;
      for (let k = 0; k < stageCount; k++) bindSampler(entry, `s_${k}`, state.stages[k], unit++);
      for (const param of def.params) unit = setParam(entry, param, node.params[param.id] ?? param.default, state.luts, unit);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Command. Grows the hidden canvas to at least w x h. */
  function ensureSize(w, h) {
    if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
  }

  /** Command. Renders with draw(w, h) into the hidden canvas's lower-left w x h, then copies it into a 2D context. */
  function paint(ctx, w, h, draw) {
    if (w < 1 || h < 1) return;
    ensureSize(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    draw(w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  }

  /** Command. Draws a texture with the display shader into the current viewport. */
  function drawTexture(tex, gray, w, h, view) {
    const entry = program(DISPLAY_FRAGMENT);
    gl.useProgram(entry.program);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(quad);
    bindSampler(entry, "u_tex", tex, 0);
    gl.uniform1i(where(entry, "u_gray"), gray ? 1 : 0);
    gl.uniform1i(where(entry, "u_channel"), view.channel ?? 0);
    gl.uniform1i(where(entry, "u_tile"), view.tile ? 1 : 0);
    gl.uniform1i(where(entry, "u_nearest"), view.nearest ? 1 : 0);
    gl.uniform1i(where(entry, "u_flipGreen"), view.flipGreen ? 1 : 0);
    gl.uniform1i(where(entry, "u_raw"), view.raw ? 1 : 0);
    gl.uniform2f(where(entry, "u_viewport"), w, h);
    gl.uniform2fv(where(entry, "u_origin"), view.origin ?? [0, 0]);
    gl.uniform2fv(where(entry, "u_span"), view.span ?? [1, 1]);
    gl.uniform4fv(where(entry, "u_background"), view.background ?? [0, 0, 0, 1]);
    gl.uniform4fv(where(entry, "u_checkerA"), view.checkerA ?? [0.8, 0.8, 0.8, 1]);
    gl.uniform4fv(where(entry, "u_checkerB"), view.checkerB ?? [0.6, 0.6, 0.6, 1]);
    gl.uniform1f(where(entry, "u_checker"), view.checker ?? 8);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const live = new Map();  // the editor's cache: node id -> state
  let preview3d = null;

  return {
    gl, floatTargets, contextLost,
    renderer: gl.getParameter(gl.RENDERER),

    /** Command. Brings the live textures up to date with the document. */
    evaluate(doc, options) { return evaluateInto(live, doc, options); },

    /** Query. A node output's live texture and type, or null. */
    output(nodeId, port) {
      const state = live.get(nodeId);
      const tex = state?.outputs[port];
      if (!tex) return null;
      return {tex, type: state.types[port], resolution: state.resolution};
    },

    /** Query. A node's last error message, or null. */
    error(nodeId) { return live.get(nodeId)?.error ?? null; },

    /** Command. Paints a node output into a 2D canvas context of size w x h (view: see DISPLAY_FRAGMENT uniforms). */
    paintOutput(ctx, w, h, nodeId, port, view = {}) {
      const out = this.output(nodeId, port);
      paint(ctx, w, h, () => {
        if (out) drawTexture(out.tex, out.type === "gray", w, h, view);
        else { gl.clearColor(...(view.background ?? [0, 0, 0, 1])); gl.clear(gl.COLOR_BUFFER_BIT); }
      });
    },

    /** Command. Paints the 3D material preview. maps: channel -> texture info or null; view: camera and lighting. */
    paint3D(ctx, w, h, maps, view) {
      preview3d ??= createPreview3D(gl, {program, where, quad, makeTexture});
      paint(ctx, w, h, () => preview3d.render(w, h, maps, view));
    },

    /** Query. Reads one texel of a node output as [r, g, b, a] (for the 2D view's readout). */
    readTexel(nodeId, port, x, y) {
      const out = this.output(nodeId, port);
      if (!out) return null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out.tex, 0);
      const pixel = new Float32Array(4);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, pixel);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return out.type === "gray" ? [pixel[0], pixel[0], pixel[0], 1] : Array.from(pixel);
    },

    /**
     * Command. Renders the given node outputs at a resolution and returns their pixels as 8-bit RGBA, top row first.
     * Uses its own cache and frees each intermediate texture once nothing downstream needs it, so 4K exports fit in memory.
     *
     * @param {object} doc
     * @param {number} resolution
     * @param {Array<{nodeId: string, port: string, flipGreen?: boolean}>} targets
     * @returns {Array<{width: number, height: number, data: Uint8ClampedArray}>}
     */
    exportPixels(doc, resolution, targets) {
      const cache = new Map();
      try {
        const {errors} = evaluateInto(cache, doc, {resolution, only: targets.map(t => t.nodeId), release: true});
        if (errors.size) throw new Error(`Export failed: ${[...errors.values()].join("; ")}`);
        const result = [];
        const fb8 = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, fb8);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, resolution, resolution, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const t of targets) {
          const state = cache.get(t.nodeId);
          gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fb8, 0);
          gl.viewport(0, 0, resolution, resolution);
          drawTexture(state.outputs[t.port], state.types[t.port] === "gray", resolution, resolution, {flipGreen: t.flipGreen, raw: true});
          const raw = new Uint8Array(resolution * resolution * 4);
          gl.readPixels(0, 0, resolution, resolution, gl.RGBA, gl.UNSIGNED_BYTE, raw);
          // The display shader puts uv.y = 0 (the image top) at the target's last GL row, as on screen; readPixels starts at
          // GL row 0, so reverse the rows to get the image top row first.
          const data = new Uint8ClampedArray(raw.length), row = resolution * 4;
          for (let y = 0; y < resolution; y++) data.set(raw.subarray(y * row, (y + 1) * row), (resolution - 1 - y) * row);
          result.push({width: resolution, height: resolution, data});
        }
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteTexture(fb8);
        return result;
      } finally {
        for (const state of cache.values()) freeState(state);
      }
    },
  };
}
