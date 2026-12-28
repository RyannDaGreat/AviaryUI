/**
 * The display pass: linear HDR radiance -> exposure -> tone map -> sRGB. Used for the viewport and for the PNG
 * export, so both look the same. Tone mapping is done here, not by three.js (which skips it for render targets).
 */
import * as THREE from "three";

export const TONE_MAPPINGS = [
  {value: "agx", label: "AgX"},
  {value: "aces", label: "ACES filmic"},
  {value: "neutral", label: "Neutral"},
  {value: "linear", label: "Linear"},
];
const TONE_MAPPING_INDEX = {linear: 0, aces: 1, agx: 2, neutral: 3};

const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragmentShader = /* glsl */`
  uniform sampler2D map;
  uniform float exposure;
  uniform int toneMapping;
  uniform bool flipY;
  varying vec2 vUv;
  ${THREE.ShaderChunk.tonemapping_pars_fragment}

  vec3 linearToSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

  void main() {
    vec2 uv = flipY ? vec2(vUv.x, 1.0 - vUv.y) : vUv;
    vec3 color = texture2D(map, uv).rgb;
    if (any(isnan(color)) || any(isinf(color))) color = vec3(0.0);  // a rare NaN sample shows as black, not as undefined colour
    color = max(color, 0.0) * exposure;
    if (toneMapping == 1) color = ACESFilmicToneMapping(color);
    else if (toneMapping == 2) color = AgXToneMapping(color);
    else if (toneMapping == 3) color = NeutralToneMapping(color);
    gl_FragColor = vec4(linearToSrgb(clamp(color, 0.0, 1.0)), 1.0);
  }
`;

export class DisplayPass {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {map: {value: null}, exposure: {value: 1}, toneMapping: {value: 2}, toneMappingExposure: {value: 1}, flipY: {value: false}},
      vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene().add(this.mesh);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  /**
   * Command. Draws a radiance texture to the current render target (or the canvas) tone mapped.
   *
   * Args:
   *   renderer (THREE.WebGLRenderer)
   *   texture (THREE.Texture): linear HDR radiance
   *   settings ({exposure, toneMapping}): document render settings
   *   flipY (boolean): flip vertically (for reading pixels top row first)
   */
  render(renderer, texture, settings, flipY = false) {
    const {uniforms} = this.material;
    uniforms.map.value = texture;
    uniforms.exposure.value = settings.exposure;
    uniforms.toneMapping.value = TONE_MAPPING_INDEX[settings.toneMapping];
    uniforms.flipY.value = flipY;
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}
