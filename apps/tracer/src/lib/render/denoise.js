/**
 * Preview denoiser: an edge-avoiding À-Trous wavelet filter guided by a raster G-buffer (Dammertz et al. 2010,
 * "Edge-Avoiding À-Trous Wavelet Transform for fast Global Illumination Filtering"; the albedo demodulation follows SVGF).
 *
 *   1. G-buffer: the scene is rasterized twice at the image size: view-space normal + linear depth, and albedo
 *      (surface colour; white for glass, so what is seen through it is filtered by its own luminance).
 *   2. Demodulate: illumination = radiance / albedo, so texture detail is not blurred away. A pixel more than
 *      FIREFLY_RATIO times brighter than all eight neighbours (a lone lucky path) takes its brightest neighbour.
 *   3. Five À-Trous passes (5x5 B3-spline taps spaced 1, 2, 4, 8, 16 px). A tap's weight falls with normal angle, depth
 *      difference and log-luminance difference; the luminance tolerance shrinks as 1/√samples, so a converged image is
 *      barely touched while a one-sample preview becomes smooth.
 *   4. Remodulate by albedo.
 * The G-buffer is only redrawn when the image restarts (options.version changes) or changes size.
 */
import * as THREE from "three";

const ITERATIONS = 5;            // 5 passes reach a 2·(1+2+4+8+16) = 62 px footprint
const LUMINANCE_SIGMA = 1.6;     // log-luminance tolerance at one sample; divided by √samples
const NORMAL_POWER = 64;         // cos^64: neighbours past ~25° apart barely mix
const DEPTH_SIGMA = 0.015;       // relative depth tolerance per pixel of tap distance
const ALBEDO_FLOOR = 0.02;       // dark albedos would blow up the demodulated illumination
const FIREFLY_RATIO = 4;        // brighter than 4x its brightest neighbour: a firefly, replaced by that neighbour
const SPECULAR_ROUGHNESS = 0.35; // surfaces smoother than this count as (partly) mirror-like
const SPECULAR_SHARPEN = 0.12;   // a mirror pixel's luminance tolerance, as a fraction of a matte one's

const quadVertex = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const normalDepthMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    varying vec3 vNormal; varying float vDepth;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vDepth = -view.z;
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vNormal; varying float vDepth;
    void main() { vec3 n = normalize(vNormal); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n, vDepth); }`,
});

const albedoMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: {color: {value: new THREE.Color()}, map: {value: null}, useMap: {value: false}, specular: {value: 0}},
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec3 color; uniform sampler2D map; uniform bool useMap; uniform float specular; varying vec2 vUv;
    void main() { vec3 albedo = color; if (useMap) albedo *= texture2D(map, vUv).rgb; gl_FragColor = vec4(albedo, specular); }`,
});

const lightMarkerMaterial = new THREE.ShaderMaterial({  // a light seen by the camera: depth -1 marks it, so it never mixes with the surface behind
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, -1.0); }`,
});
const lightAlbedoMaterial = new THREE.MeshBasicMaterial({color: 0xffffff, side: THREE.DoubleSide});

const atrousMaterial = new THREE.ShaderMaterial({
  uniforms: {albedo: {value: null}, illumination: {value: null}, gbuffer: {value: null}, stepSize: {value: 1}, lumaSigma: {value: 1}, texel: {value: new THREE.Vector2()}},
  vertexShader: quadVertex,
  fragmentShader: /* glsl */`
    uniform sampler2D albedo; uniform sampler2D illumination; uniform sampler2D gbuffer; uniform float stepSize; uniform float lumaSigma; uniform vec2 texel;
    varying vec2 vUv;
    float logLuma(vec3 c) { return log(1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))); }
    void main() {
      const float kernel[3] = float[3](0.375, 0.25, 0.0625);
      vec4 center = texture2D(illumination, vUv);
      vec4 g = texture2D(gbuffer, vUv);
      float lc = logLuma(center.rgb);
      float sigma = lumaSigma * mix(1.0, ${SPECULAR_SHARPEN}, texture2D(albedo, vUv).a);
      vec3 sum = vec3(0.0); float weights = 0.0;
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
        vec2 uv = vUv + vec2(float(x), float(y)) * stepSize * texel;
        vec3 c = texture2D(illumination, uv).rgb;
        vec4 gq = texture2D(gbuffer, uv);
        float w = kernel[abs(x)] * kernel[abs(y)];
        float kind = sign(g.w), kindQ = sign(gq.w);  // 1 surface, 0 background, -1 a visible light
        if (kind != kindQ) w = 0.0;
        else if (kind > 0.0) {
          w *= pow(max(dot(g.xyz, gq.xyz), 0.0), ${NORMAL_POWER.toFixed(1)});
          w *= exp(-abs(g.w - gq.w) / (${DEPTH_SIGMA} * g.w * stepSize * length(vec2(x, y)) + 1e-4));
        }
        w *= exp(-abs(logLuma(c) - lc) / sigma);
        sum += c * w; weights += w;
      }
      gl_FragColor = vec4(sum / max(weights, 1e-6), center.a);
    }`,
  depthTest: false, depthWrite: false,
});

const modulateMaterial = new THREE.ShaderMaterial({
  uniforms: {map: {value: null}, albedo: {value: null}, divide: {value: true}, texel: {value: new THREE.Vector2()}},
  vertexShader: quadVertex,
  fragmentShader: /* glsl */`
    uniform sampler2D map; uniform sampler2D albedo; uniform bool divide; uniform vec2 texel; varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    vec3 clean(vec3 c) { return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : c; }  // one NaN sample would spread over the whole 62 px filter footprint as a black block
    void main() {
      vec4 c = texture2D(map, vUv);
      c.rgb = clean(c.rgb);
      vec3 a = max(texture2D(albedo, vUv).rgb, vec3(${ALBEDO_FLOOR}));
      if (!divide) { gl_FragColor = vec4(c.rgb * a, c.a); return; }
      vec3 brightest = vec3(0.0);  // firefly suppression: a pixel far brighter than all 8 neighbours is a lone lucky path, not detail
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) continue;
        vec3 n = clean(texture2D(map, vUv + vec2(float(x), float(y)) * texel).rgb);
        if (luma(n) > luma(brightest)) brightest = n;
      }
      if (luma(c.rgb) > ${FIREFLY_RATIO.toFixed(1)} * luma(brightest) + 1e-4) c.rgb = brightest;
      gl_FragColor = vec4(c.rgb / a, c.a);
    }`,
  depthTest: false, depthWrite: false,
});

/**
 * Near-pure function (allocates). A float render target for filter passes.
 *
 * Examples:
 *   >>> // floatTarget(640, 360).texture.type === THREE.FloatType -> true
 */
function floatTarget(width, height, depth = false) {
  return new THREE.WebGLRenderTarget(width, height, {type: THREE.FloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: depth});  // linear: the quarter-size preview is shown smoothly enlarged; filter taps sit on texel centres, so they read exact values
}

export class Denoiser {
  constructor(renderer) {
    this.renderer = renderer;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), atrousMaterial);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene().add(this.quad);
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.targets = null;
    this.size = "";
    this.version = null;
    this.albedoMaterials = new Map();  // scene material -> its albedo stand-in
  }

  /** Command. (Re)allocates the targets for an image size. */
  allocate(width, height) {
    const key = `${width}x${height}`;
    if (this.size === key) return;
    this.targets?.forEach(target => target.dispose());
    this.targets = [floatTarget(width, height, true), floatTarget(width, height, true), floatTarget(width, height), floatTarget(width, height)];  // gbuffer, albedo, ping, pong
    this.size = key;
    this.version = null;
  }

  /**
   * Query (with cache). The stand-in that rasterizes a material's albedo (rgb) and specularity (alpha: 1 for a mirror or
   * clear glass, 0 for a matte surface). Mirror-like pixels show reflections, which the G-buffer knows nothing about, so
   * the filter keeps their luminance edges sharp.
   */
  albedoOf(material) {
    let stand = this.albedoMaterials.get(material);
    if (!stand) { stand = albedoMaterial.clone(); this.albedoMaterials.set(material, stand); }
    const clear = material.transmission > 0.5;  // glass: what shows through has its own colour
    const smooth = 1 - Math.min(1, material.roughness / SPECULAR_ROUGHNESS);
    const uniforms = stand.uniforms;
    uniforms.color.value.copy(clear ? new THREE.Color(1, 1, 1) : material.color);
    uniforms.map.value = clear ? null : material.map;
    uniforms.useMap.value = Boolean(uniforms.map.value);
    uniforms.specular.value = Math.max(material.metalness, material.transmission, material.clearcoat * 0.5) * smooth;
    return stand;
  }

  /**
   * Near-pure function (allocates meshes). Flat stand-ins for the area lights the camera sees, placed where they are.
   *
   * Returns:
   *   THREE.Mesh[]
   */
  lightProxies(scene) {
    const proxies = [];
    scene.traverseVisible(node => {
      if (!node.isRectAreaLight) return;
      const geometry = node.isCircular ? new THREE.CircleGeometry(node.width / 2, 32) : new THREE.PlaneGeometry(node.width, node.height);
      const proxy = new THREE.Mesh(geometry, lightMarkerMaterial);
      node.updateWorldMatrix(true, false);
      proxy.matrixAutoUpdate = false;
      proxy.matrix.copy(node.matrixWorld);
      proxy.matrixWorld.copy(node.matrixWorld);
      proxies.push(proxy);
    });
    return proxies;
  }

  /** Command. Rasterizes normals, depth and albedo of the scene (and the visible lights) into the G-buffer targets. */
  drawGBuffer(scene, camera, width, height, lightsVisible) {
    const renderer = this.renderer, [gbuffer, albedo] = this.targets;
    const proxies = lightsVisible ? this.lightProxies(scene) : [];
    const lights = new THREE.Scene();
    proxies.forEach(proxy => lights.add(proxy));
    lights.matrixWorldAutoUpdate = false;  // the proxies already carry their world matrices
    const view = camera.clone();
    view.aspect = width / height;
    view.updateProjectionMatrix();
    const background = scene.background, environment = scene.environment;
    scene.background = null;
    scene.environment = null;
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    scene.overrideMaterial = normalDepthMaterial;
    renderer.setRenderTarget(gbuffer);
    renderer.clear();
    renderer.render(scene, view);
    renderer.autoClear = false;
    renderer.render(lights, view);
    renderer.autoClear = true;
    scene.overrideMaterial = null;
    const swapped = [];
    scene.traverse(node => { if (node.isMesh) { swapped.push([node, node.material]); node.material = this.albedoOf(node.material); } });
    renderer.setClearColor(0xffffff, 1);
    renderer.setRenderTarget(albedo);
    renderer.clear();
    renderer.render(scene, view);
    proxies.forEach(proxy => { proxy.material = lightAlbedoMaterial; });
    renderer.autoClear = false;
    renderer.render(lights, view);
    renderer.autoClear = true;
    proxies.forEach(proxy => proxy.geometry.dispose());
    for (const [node, material] of swapped) node.material = material;
    renderer.setClearColor(clear, alpha);
    scene.background = background;
    scene.environment = environment;
    renderer.setRenderTarget(null);
  }

  /** Command. Draws one full-screen pass of a material into a target. */
  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  /**
   * Command (renders to internal targets). Denoises a linear HDR image.
   *
   * Args:
   *   texture (THREE.Texture): linear HDR radiance, (H, W) RGBA float
   *   options ({samples, scene, camera, version, lightsVisible}): samples accumulated so far, the scene and camera the
   *     image was traced from, a number that changes whenever the image restarts (the G-buffer is redrawn then), and
   *     whether the camera sees the area lights
   *
   * Returns:
   *   THREE.Texture: denoised linear HDR radiance, (H, W)
   */
  process(texture, {samples, scene, camera, version, lightsVisible}) {
    const width = texture.image.width, height = texture.image.height;
    this.allocate(width, height);
    const renderer = this.renderer, previous = renderer.getRenderTarget(), autoClear = renderer.autoClear;
    renderer.autoClear = true;
    if (this.version !== version) { this.drawGBuffer(scene, camera, width, height, lightsVisible); this.version = version; }
    const [gbuffer, albedo, ping, pong] = this.targets;
    const modulate = modulateMaterial.uniforms;  // set .value: three keeps references to the uniform objects
    modulate.map.value = texture; modulate.albedo.value = albedo.texture; modulate.divide.value = true; modulate.texel.value.set(1 / width, 1 / height);
    this.pass(modulateMaterial, ping);
    let source = ping, destination = pong;
    const uniforms = atrousMaterial.uniforms;
    uniforms.gbuffer.value = gbuffer.texture;
    uniforms.albedo.value = albedo.texture;
    uniforms.texel.value.set(1 / width, 1 / height);
    uniforms.lumaSigma.value = LUMINANCE_SIGMA / Math.sqrt(Math.max(1, samples));
    for (let i = 0; i < ITERATIONS; i++) {
      uniforms.illumination.value = source.texture;
      uniforms.stepSize.value = 2 ** i;
      this.pass(atrousMaterial, destination);
      [source, destination] = [destination, source];
    }
    modulate.map.value = source.texture; modulate.divide.value = false;
    this.pass(modulateMaterial, destination);
    renderer.setRenderTarget(previous);
    renderer.autoClear = autoClear;
    return destination.texture;
  }

  dispose() {
    this.targets?.forEach(target => target.dispose());
    this.albedoMaterials.forEach(material => material.dispose());
    this.quad.geometry.dispose();
  }
}
