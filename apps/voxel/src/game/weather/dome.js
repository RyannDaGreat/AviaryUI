/**
 * The weather sky: a dome drawn after the terrain, only on pixels that still show sky (the clouds themselves are the cloud layer, clouds/layer.js,
 * which reads the same weather map). It adds
 *   - rain, snow and dust shafts on the horizon: a short ray march along the sight line through the map, so a storm 800 blocks away is a grey
 *     curtain under a dark cloud with streaks falling in it;
 *   - lightning flashes in the clouds, and a rainbow after rain: seven colour bands opposite the sun, dithered into the sky pixel by pixel.
 * Drawn with the depth of the far plane, so terrain in front hides it and the shader never runs on pixels of the ground.
 */
import * as THREE from "three";
import {NOISE_GLSL, SKY_GLSL} from "../shaders/common.js";
import {SIZE, CELL} from "./map.js";
import {wrap} from "./dropfield.js";
import {CLOUD_BASE_Y} from "../clouds/cells.js";
export {CLOUD_BASE_Y};

/** Radius of the dome in blocks: inside the far plane (600) and the sky sphere (400). */
const DOME_RADIUS = 380;
/** The ground height the rain shafts reach down to (world y); they start at the cloud base (clouds/cells.js CLOUD_BASE_Y, re-exported here). */
const GROUND_Y = 38;
/** Alpha levels of the whole dome (ordered dither, so the sky is made of pixels). */
const ALPHA_STEPS = 5;
/** Shafts fade in between these distances (blocks): nearer than that the falling particles draw the rain. */
const SHAFT_NEAR_FADE = [150, 480];
/** Rain shaft march: steps, and the nearest and farthest ground distance in blocks. */
const SHAFT_STEPS = 9, SHAFT_NEAR = 70, SHAFT_FAR = 1400;
/** Streak cells per radian across the sky and down it, how fast streaks fall (rows per second) and how long a streak is (rows). */
const STREAK_COLUMNS = 520, STREAK_ROWS = 300, STREAK_SPEED = 2.6, STREAK_LENGTH = 7;
/** Rainbow: angle from the point opposite the sun (radians), width of the whole bow, and the colour bands. */
const BOW_RADIUS = 0.73, BOW_WIDTH = 0.075;
const BOW_COLORS = ["1.0, 0.18, 0.18", "1.0, 0.5, 0.12", "1.0, 0.9, 0.2", "0.25, 0.85, 0.3", "0.2, 0.75, 0.95", "0.3, 0.35, 0.95", "0.6, 0.25, 0.85"];

const VERT = `
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;

const FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform sampler2D uMap;
uniform vec3 uCam; // x, z: the camera's place on the weather map's torus (SIZE * CELL blocks, wrap()), y: its height
uniform float uMapInv, uTime, uFlash, uPrecipAny, uRainbow, uDay, uUnder, uCloudFog;
in vec3 vDir;
${NOISE_GLSL}
${SKY_GLSL}

float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
vec4 mapAt(vec2 w) { return texture(uMap, w * uMapInv); }
/** How much of the light the sun and moon give is left: shafts at night are nearly black. */
float lightK() { return mix(1.0, 0.04, uNight) * (0.55 + 0.45 * uDay + 0.3 * uDusk); }

void main() {
  if (uUnder > 0.5) discard;
  vec3 d = normalize(vDir);
  float horiz = length(d.xz) + 1e-4;
  vec2 dir = d.xz / horiz;
  float k = lightK();
  vec3 shaftCol = vec3(0.0); float shaftA = 0.0;
  vec3 bowCol = vec3(0.0); float bowA = 0.0;

  // ---- shafts: rain, snow or dust far away, seen as grey curtains with falling streaks (near to far, each over the farther ones)
  if (uPrecipAny > 0.01 && d.y > -0.2) {
    float tanE = d.y / horiz;
    float az = atan(d.x, -d.z), el = atan(tanE);
    float groundRel = ${GROUND_Y.toFixed(1)} - uCam.y, baseRel = ${CLOUD_BASE_Y.toFixed(1)} - uCam.y;
    float column = floor(az * ${STREAK_COLUMNS.toFixed(1)});
    float row = floor((el * ${STREAK_ROWS.toFixed(1)} + uTime * ${STREAK_SPEED.toFixed(1)} * 60.0 * (0.6 + 0.8 * hash21(vec2(column, 1.0)))) / ${STREAK_LENGTH.toFixed(1)});
    float streak = step(0.58, hash21(vec2(column, row)));
    for (int i = 0; i < ${SHAFT_STEPS}; i++) {
      float f = (float(i) + 0.5) / ${SHAFT_STEPS}.0;
      float r = ${SHAFT_NEAR.toFixed(1)} * pow(${(SHAFT_FAR / SHAFT_NEAR).toFixed(3)}, f);
      vec4 m = mapAt(uCam.xz + dir * r);
      float torus = 1.0 - smoothstep(0.6, 1.0, r * uMapInv * 2.0);
      float h = tanE * r;
      float inside = smoothstep(groundRel, groundRel + 8.0, h) * (1.0 - smoothstep(baseRel - 30.0, baseRel, h));
      float dust = step(0.75, m.b);
      float far = smoothstep(${SHAFT_NEAR_FADE[0].toFixed(1)}, ${SHAFT_NEAR_FADE[1].toFixed(1)}, r); // the particles around the camera draw the near rain
      float body = m.g * inside * torus * far;
      float snow = step(0.25, m.b) * (1.0 - step(0.75, m.b));
      float a = body * mix(0.1 + 0.5 * mix(streak, 0.35, snow), 0.42, dust);
      vec3 tint = mix(mix(vec3(0.55, 0.6, 0.7), vec3(0.88, 0.9, 0.95), step(0.25, m.b)), vec3(0.78, 0.6, 0.38), dust);
      shaftCol += tint * a * (1.0 - shaftA); shaftA += a * (1.0 - shaftA);
    }
    shaftCol = shaftCol * k + vec3(0.7, 0.8, 1.0) * uFlash * 0.5 * shaftA;
  }

  // ---- rainbow: bands around the point opposite the sun, dithered so it is built of pixels
  if (uRainbow > 0.01 && d.y > -0.02) {
    float ang = acos(clamp(dot(d, -uSunDir), -1.0, 1.0));
    float x = (ang - ${BOW_RADIUS.toFixed(3)}) / ${BOW_WIDTH.toFixed(3)} + 0.5;
    if (x > 0.0 && x < 1.0) {
      int band = int(floor(x * 7.0));
      vec3 bc = band == 0 ? vec3(${BOW_COLORS[0]}) : band == 1 ? vec3(${BOW_COLORS[1]}) : band == 2 ? vec3(${BOW_COLORS[2]}) : band == 3 ? vec3(${BOW_COLORS[3]}) : band == 4 ? vec3(${BOW_COLORS[4]}) : band == 5 ? vec3(${BOW_COLORS[5]}) : vec3(${BOW_COLORS[6]});
      float want = uRainbow * sin(x * 3.14159) * 0.85 * smoothstep(-0.02, 0.1, d.y);
      bowA = step(bayer4(gl_FragCoord.xy), want) * 0.9;
      bowCol = bc * (1.1 * k + 0.2);
    }
  }

  // front to back: rainbow, shafts
  vec3 premult = bowCol * bowA; float a = bowA;
  premult += shaftCol * (1.0 - a); a += shaftA * (1.0 - a);
  a *= 1.0 - uCloudFog; // inside a cloud nothing far shows
  if (a <= 0.002) discard;
  float aq = floor(a * ${ALPHA_STEPS.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${ALPHA_STEPS.toFixed(1)}; // ordered dither: everything is drawn in whole pixels
  if (aq <= 0.0) discard;
  outColor = vec4(premult / a, aq);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class WeatherDome {
  /**
   * @param {THREE.Scene} scene
   * @param {Record<string, {value: any}>} sharedUniforms - the renderer's uniforms (sun, sky and time of day)
   * @param {THREE.Texture} mapTexture - the weather map texture
   */
  constructor(scene, sharedUniforms, mapTexture) {
    this.uniforms = {
      ...sharedUniforms,
      uMap: {value: mapTexture}, uCam: {value: new THREE.Vector3()}, uMapInv: {value: 1 / (SIZE * CELL)},
      uFlash: {value: 0}, uPrecipAny: {value: 0}, uRainbow: {value: 0},
    };
    this.material = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true, uniforms: this.uniforms});
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(DOME_RADIUS, 32, 16), this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -5;
    scene.add(this.mesh);
  }

  /**
   * Command. Sets the per-frame inputs.
   *
   * @param {object} f
   * @param {number[]} f.camera - [x, y, z]
   * @param {number} f.flash - 0..1 lightning light
   * @param {number} f.precipAny - strongest precipitation anywhere in the map, 0..1 (0 skips the shaft march)
   * @param {number} f.rainbow - 0..1
   */
  update(f) {
    const u = this.uniforms;
    this.mesh.position.set(f.camera[0], f.camera[1], f.camera[2]);
    u.uCam.value.set(wrap(f.camera[0], SIZE * CELL), f.camera[1], wrap(f.camera[2], SIZE * CELL)); // the map is a torus of that period: the camera's place on it, small and exact however far out
    u.uFlash.value = f.flash;
    u.uPrecipAny.value = f.precipAny; u.uRainbow.value = f.rainbow;
  }

  /** Command. Shows or hides the dome. */
  setVisible(v) { this.mesh.visible = v; }

  /** Command. Removes the dome and frees its buffers. */
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); }
}
