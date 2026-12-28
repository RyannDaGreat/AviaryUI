/*
  3D PBR material preview on the engine's WebGL2 context. A sphere, cube or plane is lit with a metallic-roughness model
  (GGX, Smith, Schlick) by two lights and a procedural sky, with a tangent-space normal map, parallax from the height map,
  ambient occlusion and emission. Each material map is first copied into a texture of its own with mipmaps (the engine's
  textures have none), so a texture repeated over the model stays calm instead of shimmering.

  Conventions: texture uv has (0, 0) at the top-left, so the normal map's green channel points to smaller v (up).
  Object space is world space; the camera orbits the origin. Base colour is read as sRGB.
*/

const SPHERE_SEGMENTS = {around: 96, down: 48};
const SPHERE_RADIUS = 1;
const CUBE_HALF = 0.85;
const PLANE_HALF = 1.15;
const FIELD_OF_VIEW = 38 * Math.PI / 180;
const NEAR = 0.1, FAR = 50;
const MAX_ANISOTROPY = 8;
const PARALLAX_STEPS = 20;
const FLOATS_PER_VERTEX = 11;  // position 3, normal 3, tangent 3, uv 2
const MAP_CHANNELS = ["baseColor", "normal", "roughness", "metallic", "height", "ao", "emissive"];
/** What an unconnected map reads as (colour maps [r, g, b], gray maps a number) */
const MAP_DEFAULTS = {baseColor: [0.8, 0.8, 0.8], normal: [0.5, 0.5, 1], roughness: 0.5, metallic: 0, height: 0.5, ao: 1, emissive: [0, 0, 0]};

const VERTEX = /* glsl */ `#version 300 es
in vec3 a_pos; in vec3 a_normal; in vec3 a_tangent; in vec2 a_uv;
uniform mat4 u_viewProj;
uniform float u_tiling;
out vec3 v_pos; out vec3 v_normal; out vec3 v_tangent; out vec2 v_uv;
void main() {
  v_pos = a_pos; v_normal = a_normal; v_tangent = a_tangent; v_uv = a_uv * u_tiling;
  gl_Position = u_viewProj * vec4(a_pos, 1.0);
}`;

const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec3 v_pos; in vec3 v_normal; in vec3 v_tangent; in vec2 v_uv;
uniform sampler2D u_baseColor, u_normal, u_roughness, u_metallic, u_height, u_ao, u_emissive;
uniform vec3 u_eye;
uniform vec3 u_keyDir;        // direction towards the key light
uniform float u_heightScale;  // parallax depth in uv units
uniform float u_tiling;
out vec4 o_color;
const float PI = 3.14159265;
const int STEPS = ${PARALLAX_STEPS};

vec3 srgbToLinear(vec3 c) { return pow(c, vec3(2.2)); }
// A soft studio sky: blue above, pale at the horizon, a dark warm floor, plus a bright softbox where the key light is.
vec3 sky(vec3 d, vec3 key) {
  float t = d.y;
  vec3 top = vec3(0.30, 0.42, 0.70), horizon = vec3(0.78, 0.80, 0.86), ground = vec3(0.12, 0.11, 0.10);
  vec3 c = t > 0.0 ? mix(horizon, top, pow(t, 0.6)) : mix(horizon, ground, pow(-t, 0.5));
  float box = pow(max(dot(d, key), 0.0), 24.0);
  return c + vec3(1.0, 0.92, 0.80) * box * 6.0;
}
float distributionGGX(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float visibilitySmith(float nv, float nl, float a) { float k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) + 1e-4); }
vec3 fresnel(vec3 f0, float vh) { return f0 + (1.0 - f0) * pow(1.0 - vh, 5.0); }
// Karis' analytic fit of the split-sum environment BRDF.
vec3 envBrdf(vec3 f0, float rough, float nv) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022), c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
  return f0 * ab.x + ab.y;
}

void main() {
  vec3 N0 = normalize(v_normal);
  vec3 T = normalize(v_tangent - N0 * dot(N0, v_tangent));
  vec3 B = cross(N0, T);
  if (!gl_FrontFacing) { N0 = -N0; B = -B; }
  mat3 tbn = mat3(T, B, N0);
  vec3 V = normalize(u_eye - v_pos);

  vec2 uv = v_uv;
  vec2 dx = dFdx(v_uv), dy = dFdy(v_uv);
  vec3 vt = normalize(transpose(tbn) * V);
  if (u_heightScale > 0.0) {  // steep parallax: march down through the height field; tangent y points to smaller v
    vec2 total = vec2(vt.x, -vt.y) / max(vt.z, 0.5) * u_heightScale * u_tiling;
    float layer = 1.0 / float(STEPS), depth = 0.0;
    float h = textureGrad(u_height, uv, dx, dy).r;
    for (int i = 0; i < STEPS; i++) {
      if (depth >= 1.0 - h) break;
      uv -= total * layer;
      h = textureGrad(u_height, uv, dx, dy).r;
      depth += layer;
    }
  }

  vec3 base = srgbToLinear(textureGrad(u_baseColor, uv, dx, dy).rgb);
  vec3 nm = textureGrad(u_normal, uv, dx, dy).rgb * 2.0 - 1.0;
  float rough = clamp(textureGrad(u_roughness, uv, dx, dy).r, 0.045, 1.0);
  float metal = clamp(textureGrad(u_metallic, uv, dx, dy).r, 0.0, 1.0);
  float ao = clamp(textureGrad(u_ao, uv, dx, dy).r, 0.0, 1.0);
  vec3 emissive = srgbToLinear(textureGrad(u_emissive, uv, dx, dy).rgb);
  vec3 N = normalize(tbn * normalize(nm));

  float a = rough * rough;
  vec3 f0 = mix(vec3(0.04), base, metal);
  vec3 diffuseColor = base * (1.0 - metal);
  float nv = max(dot(N, V), 1e-3);
  vec3 color = vec3(0.0);

  // two directional lights: a warm key and a cool fill from the other side
  vec3 key = normalize(u_keyDir);
  vec3 lights[2] = vec3[2](key, normalize(vec3(-key.x, 0.25, -key.z)));
  vec3 radiance[2] = vec3[2](vec3(3.2, 3.0, 2.7), vec3(0.55, 0.65, 0.9));
  for (int i = 0; i < 2; i++) {
    vec3 L = lights[i], H = normalize(L + V);
    float nl = max(dot(N, L), 0.0), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
    vec3 spec = distributionGGX(nh, a) * visibilitySmith(nv, nl, a) * fresnel(f0, vh);
    color += (diffuseColor / PI * (1.0 - fresnel(f0, vh)) + spec) * radiance[i] * nl;
  }

  // image-based ambient from the procedural sky: diffuse from the normal, specular from the reflection, blurred by roughness
  vec3 R = reflect(-V, N);
  vec3 irradiance = mix(sky(N, key), vec3(0.45), 0.35);
  vec3 reflected = mix(sky(R, key), mix(vec3(0.45), irradiance, 0.5), rough * rough);
  color += (diffuseColor * irradiance * 0.5 + reflected * envBrdf(f0, rough, nv)) * ao;
  color += emissive;

  color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);  // ACES filmic
  o_color = vec4(pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const COPY_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
uniform int u_gray;
out vec4 o_color;
void main() { vec4 c = texture(u_src, v_uv); o_color = u_gray == 1 ? vec4(c.rrr, 1.0) : c; }`;

/**
 * Pure function. A 4x4 matrix product a * b (column-major, as WebGL wants).
 *
 * @param {Float32Array|number[]} a
 * @param {Float32Array|number[]} b
 * @returns {Float32Array}
 *
 * @example multiply([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1], [1,0,0,0, 0,1,0,0, 0,0,1,0, 5,6,7,1])[12] // 5
 */
export function multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
    out[col * 4 + row] = sum;
  }
  return out;
}

/**
 * Pure function. A perspective projection.
 *
 * @param {number} fovY - Vertical field of view, radians
 * @param {number} aspect - Width / height
 * @returns {Float32Array}
 *
 * @example perspective(Math.PI / 2, 1, 1, 10)[0] // 1 (cot of half the angle)
 */
export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), range = near - far;
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / range, -1, 0, 0, 2 * far * near / range, 0]);
}

/**
 * Pure function. A view matrix looking from `eye` at `target` with +Y up.
 *
 * @param {number[]} eye
 * @param {number[]} target
 * @returns {Float32Array}
 *
 * @example lookAt([0, 0, 5], [0, 0, 0])[14] // -5
 */
export function lookAt(eye, target) {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

/**
 * Pure function. The camera position for an orbit around the origin.
 *
 * @param {number} yaw - Radians around the vertical axis (0 looks from +Z)
 * @param {number} pitch - Radians above the horizon
 * @param {number} distance
 * @returns {number[]} [x, y, z]
 *
 * @example orbitEye(0, 0, 4) // [0, 0, 4]
 */
export function orbitEye(yaw, pitch, distance) {
  return [distance * Math.cos(pitch) * Math.sin(yaw), distance * Math.sin(pitch), distance * Math.cos(pitch) * Math.cos(yaw)];
}

/**
 * Pure function. Mesh data for a sphere: interleaved vertices (position, normal, tangent, uv) and triangle indices.
 * u grows eastward seen from outside, v grows downward from the north pole, so texture (0, 0) is the top-left.
 *
 * @param {number} around - Segments around
 * @param {number} down - Segments pole to pole
 * @returns {{vertices: Float32Array, indices: Uint32Array}}
 *
 * @example sphereMesh(4, 2).indices.length // 24
 */
export function sphereMesh(around, down, radius = SPHERE_RADIUS) {
  const vertices = [], indices = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= around; i++) {
    const u = i / around, v = j / down, phi = u * 2 * Math.PI, theta = v * Math.PI;
    const n = [Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi)];
    const t = [Math.cos(phi), 0, -Math.sin(phi)];  // direction of growing u; finite at the poles too
    vertices.push(...n.map(c => c * radius), ...n, ...t, u, v);
  }
  for (let j = 0; j < down; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i, b = a + around + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return {vertices: new Float32Array(vertices), indices: new Uint32Array(indices)};
}

/**
 * Pure function. Mesh data for a flat quad per face; each face is (normal, tangent = growing u, up = growing -v).
 *
 * @param {Array<{n: number[], t: number[], up: number[]}>} faces
 * @param {number} half - Half the side
 * @returns {{vertices: Float32Array, indices: Uint32Array}}
 *
 * @example quadMesh([{n: [0, 0, 1], t: [1, 0, 0], up: [0, 1, 0]}], 1).vertices.length // 44
 */
export function quadMesh(faces, half) {
  const vertices = [], indices = [];
  faces.forEach(({n, t, up}, f) => {
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const p = n.map((c, k) => c * half + t[k] * (u - 0.5) * 2 * half + up[k] * (0.5 - v) * 2 * half);
      vertices.push(...p, ...n, ...t, u, v);
    }
    const base = f * 4;
    indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  });
  return {vertices: new Float32Array(vertices), indices: new Uint32Array(indices)};
}

const CUBE_FACES = [
  {n: [0, 0, 1], t: [1, 0, 0], up: [0, 1, 0]}, {n: [0, 0, -1], t: [-1, 0, 0], up: [0, 1, 0]},
  {n: [1, 0, 0], t: [0, 0, -1], up: [0, 1, 0]}, {n: [-1, 0, 0], t: [0, 0, 1], up: [0, 1, 0]},
  {n: [0, 1, 0], t: [1, 0, 0], up: [0, 0, -1]}, {n: [0, -1, 0], t: [1, 0, 0], up: [0, 0, 1]},
];

/**
 * Command. Creates the 3D preview renderer on the engine's WebGL2 context.
 *
 * @param {WebGL2RenderingContext} gl
 * @param {{program: Function, where: Function, quad: WebGLVertexArrayObject}} tools - From the engine
 * @returns {{render: Function}}
 */
export function createPreview3D(gl, {program, where, quad}) {
  const meshes = {};
  const attributes = ["a_pos", "a_normal", "a_tangent", "a_uv"];
  const anisotropy = gl.getExtension("EXT_texture_filter_anisotropic");
  const mipped = new Map();      // channel -> {source, revision, tex}
  const defaults = new Map();    // channel -> 1x1 texture
  const framebuffer = gl.createFramebuffer();

  /** Command. Builds (once) the vertex array of a mesh kind. */
  function meshFor(kind) {
    if (meshes[kind]) return meshes[kind];
    const data = kind === "sphere" ? sphereMesh(SPHERE_SEGMENTS.around, SPHERE_SEGMENTS.down)
      : kind === "cube" ? quadMesh(CUBE_FACES, CUBE_HALF) : quadMesh([CUBE_FACES[0]], PLANE_HALF);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
    const stride = FLOATS_PER_VERTEX * 4;
    [[3, 0], [3, 3], [3, 6], [2, 9]].forEach(([size, offset], index) => {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset * 4);
    });
    gl.bindVertexArray(null);
    return meshes[kind] = {vao, count: data.indices.length};
  }

  /** Command. A repeating, mipmapped RGBA16F texture of a size. */
  function mipTexture(size) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, size, size, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(MAX_ANISOTROPY, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return tex;
  }

  /** Command. Copies an engine texture (gray or colour) into a mipmapped colour texture of its own. */
  function copyWithMips(entry, source, gray, size) {
    const tex = entry?.tex ?? mipTexture(size);
    if (entry && entry.size !== size) { gl.deleteTexture(entry.tex); return copyWithMips(null, source, gray, size); }
    const shader = program(COPY_FRAGMENT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, size, size);
    gl.useProgram(shader.program);
    gl.bindVertexArray(quad);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, source);
    gl.uniform1i(where(shader, "u_src"), 0);
    gl.uniform1i(where(shader, "u_gray"), gray ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    return {tex, size};
  }

  /** Command. The 1x1 texture a missing map reads as. */
  function defaultTexture(channel) {
    if (defaults.has(channel)) return defaults.get(channel);
    const value = MAP_DEFAULTS[channel], rgb = typeof value === "number" ? [value, value, value] : value;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...rgb.map(c => Math.round(c * 255)), 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    defaults.set(channel, tex);
    return tex;
  }

  /** Command. The texture to bind for a channel: the mipmapped copy of its map (refreshed when the map changed), or the default. */
  function textureFor(channel, map, revision) {
    if (!map) return defaultTexture(channel);
    const entry = mipped.get(channel);
    if (entry && entry.source === map.tex && entry.revision === revision && entry.size === map.resolution) return entry.tex;
    const next = copyWithMips(entry, map.tex, map.type === "gray", map.resolution);
    mipped.set(channel, {...next, source: map.tex, revision});
    return next.tex;
  }

  return {
    /**
     * Command. Draws the model into the current viewport of the default framebuffer.
     *
     * @param {number} w
     * @param {number} h
     * @param {Object<string, {tex: WebGLTexture, type: string, resolution: number}|null>} maps - by material channel
     * @param {{mesh: string, yaw: number, pitch: number, distance: number, lightAngle: number, tiling: number, heightScale: number, revision: number, background: number[]}} view
     */
    render(w, h, maps, view) {
      const textures = MAP_CHANNELS.map(channel => textureFor(channel, maps[channel] ?? null, view.revision));  // may render copies: do it before the view is set up
      gl.viewport(0, 0, w, h);
      gl.clearColor(...view.background);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const mesh = meshFor(view.mesh);
      const entry = program(FRAGMENT, VERTEX, attributes);
      const eye = orbitEye(view.yaw, view.pitch, view.distance);
      const viewProj = multiply(perspective(FIELD_OF_VIEW, w / h, NEAR, FAR), lookAt(eye, [0, 0, 0]));
      gl.useProgram(entry.program);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      MAP_CHANNELS.forEach((channel, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
        gl.uniform1i(where(entry, `u_${channel}`), unit);
      });
      gl.uniformMatrix4fv(where(entry, "u_viewProj"), false, viewProj);
      gl.uniform3fv(where(entry, "u_eye"), eye);
      const light = view.lightAngle * Math.PI / 180;
      gl.uniform3f(where(entry, "u_keyDir"), Math.sin(light) * 0.8, 0.65, Math.cos(light) * 0.8);
      gl.uniform1f(where(entry, "u_heightScale"), view.heightScale);
      gl.uniform1f(where(entry, "u_tiling"), view.tiling);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
    },
  };
}
