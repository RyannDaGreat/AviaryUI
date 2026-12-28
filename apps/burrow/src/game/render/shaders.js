/**
 * GLSL ES 3.00 sources: the world pass (walls, liquids, tiles, light), the sprite pass and the background pass.
 * All drawing is pixelated: every screen pixel maps to a world pixel; the tile art is 16 x 16 px.
 */
import {ATLAS_SIZE, COLS} from "./atlas.js";

const LIGHT_COMMON = `
uniform sampler2D uLight;
uniform vec4 uLightRect;  // x0, y0, w, h in tiles
uniform float uAmbient;
vec4 sampleLight(vec2 worldPx) {
  vec2 lp = (worldPx / 16.0 - uLightRect.xy) / uLightRect.zw;
  return texture(uLight, lp);
}
`;

export const WORLD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uT1;
uniform usampler2D uT2;
uniform usampler2D uInfo;
uniform usampler2D uWallInfo;
uniform sampler2D uAtlas;
uniform vec2 uCam;
uniform float uScale;
uniform vec2 uRes;
uniform ivec2 uWorld;
uniform float uTime;
uniform vec4 uLiquid[4];  // rgb colour, a = opacity, indexed by liquid type
${LIGHT_COMMON}
out vec4 outColor;

const int COLS = ${COLS};

uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
uint hash2(ivec2 p, uint s) { return hash(uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ (s * 83492791u + 12345u)); }

vec4 atlasAt(int cell, ivec2 p) {
  return texelFetch(uAtlas, ivec2((cell % COLS) * 16 + p.x, (cell / COLS) * 16 + p.y), 0);
}

vec4 over(vec4 dst, vec4 src) {
  float a = src.a + dst.a * (1.0 - src.a);
  if (a <= 0.0) return vec4(0.0);
  return vec4((src.rgb * src.a + dst.rgb * dst.a * (1.0 - src.a)) / a, a);
}

bool shapeInside(int shape, ivec2 p) {
  if (shape == 0) return true;
  if (shape == 1) return p.y >= 8;
  if (shape == 2) return p.y >= 15 - p.x;
  if (shape == 3) return p.y >= p.x;
  if (shape == 4) return p.y <= p.x;
  return p.y <= 15 - p.x;
}

// join bits: 1 N, 2 NE, 4 E, 8 SE, 16 S, 32 SW, 64 W, 128 NW (set = the neighbour continues the block)
bool cutPixel(ivec2 q, int join, bool rag, ivec2 t) {
  bool oN = (join & 1) == 0, oE = (join & 4) == 0, oS = (join & 16) == 0, oW = (join & 64) == 0;
  if (oN && oW && q.x + q.y < 2) return true;
  if (oN && oE && (15 - q.x) + q.y < 2) return true;
  if (oS && oW && q.x + (15 - q.y) < 2) return true;
  if (oS && oE && (15 - q.x) + (15 - q.y) < 2) return true;
  if (!oN && !oE && (join & 2) == 0 && (15 - q.x) + q.y < 2) return true;
  if (!oS && !oE && (join & 8) == 0 && (15 - q.x) + (15 - q.y) < 2) return true;
  if (!oS && !oW && (join & 32) == 0 && q.x + (15 - q.y) < 2) return true;
  if (!oN && !oW && (join & 128) == 0 && q.x + q.y < 2) return true;
  if (rag) {
    ivec2 wp = t * 16 + q;
    bool bite = (hash2(wp, 1u) & 3u) == 0u;
    if (bite && ((oN && q.y == 0) || (oS && q.y == 15) || (oW && q.x == 0) || (oE && q.x == 15))) return true;
  }
  return false;
}

bool filled(ivec2 q, int join, int shape, bool rag, ivec2 t) {
  if (q.x < 0) return (join & 64) != 0;
  if (q.x > 15) return (join & 4) != 0;
  if (q.y < 0) return (join & 1) != 0;
  if (q.y > 15) return (join & 16) != 0;
  if (!shapeInside(shape, q)) return false;
  if (shape == 0) return !cutPixel(q, join, rag, t);
  return true;
}

vec4 wallColor(ivec2 t, ivec2 p, int wall, int wallOpen) {
  uvec4 wi = texelFetch(uWallInfo, ivec2(wall, 0), 0);
  int variant = int(hash2(t, 3u) & 3u);
  vec3 c = atlasAt(int(wi.r) + 256 * int(wi.g) + variant, p).rgb;
  bool edge = ((wallOpen & 1) != 0 && p.y < 1) || ((wallOpen & 2) != 0 && p.x > 14) || ((wallOpen & 4) != 0 && p.y > 14) || ((wallOpen & 8) != 0 && p.x < 1);
  if (edge) c *= 0.62;
  return vec4(c, 1.0);
}

vec4 liquidColor(ivec2 t, ivec2 p, int liq, int liqType, bool liqAbove) {
  float level = liqAbove ? 1.0 : clamp(float(liq) / 255.0, 0.0, 1.0);
  int top = 16 - int(ceil(level * 16.0));
  if (!liqAbove) {
    float wave = sin(uTime * 2.2 + float(t.x * 16 + p.x) * 0.55);
    if (wave > 0.55 && top > 0 && level < 0.97) top -= 1;
  }
  if (p.y < top) return vec4(0.0);
  vec4 base = uLiquid[liqType];
  vec3 c = base.rgb;
  bool surface = p.y == top && !liqAbove;
  uint r = hash2(ivec2(t.x * 16 + p.x, t.y * 16 + p.y), uint(floor(uTime * (liqType == 2 ? 2.0 : 1.2))));
  if (liqType == 2) {  // lava: bright flecks and a hot surface
    if ((r & 15u) == 0u) c = mix(c, vec3(1.0, 0.9, 0.4), 0.8);
    if (surface) c = mix(c, vec3(1.0, 0.85, 0.35), 0.7);
    return vec4(c, base.a);
  }
  if (surface) return vec4(mix(c, vec3(1.0), 0.55), min(1.0, base.a + 0.2));
  if ((r & 63u) == 0u) c = mix(c, vec3(1.0), 0.35);
  float depthShade = liqAbove ? 0.9 : 1.0;
  return vec4(c * depthShade, base.a);
}

vec4 tileColor(ivec2 t, ivec2 p, int id, int join, int blendMat, int bsides, int shape, int frame) {
  uvec4 inf0 = texelFetch(uInfo, ivec2(id, 0), 0);
  int kind = int(inf0.b);
  int base = int(inf0.r) + 256 * int(inf0.g);
  int variant = int(hash2(t, 5u) & 3u);
  if (kind == 2 || kind == 4) {
    int w = int(inf0.a) & 15, h = (int(inf0.a) >> 4) & 15;
    int dx = frame & 7, dy = (frame >> 3) & 7, st = (frame >> 6) & 3;
    int cell = kind == 4 ? base + dx : base + st * w * h + dy * w + dx;
    vec4 c = atlasAt(cell, p);
    return c.a < 0.5 ? vec4(0.0) : vec4(c.rgb, 1.0);
  }
  if (kind == 3) {  // platform: a thin plank across the top
    if (p.y > 3) return vec4(0.0);
    vec4 c = atlasAt(base + variant, ivec2(p.x, p.y));
    if (p.y == 0 || p.y == 3) c.rgb *= 0.72;
    return vec4(c.rgb, 1.0);
  }
  uvec4 inf1 = texelFetch(uInfo, ivec2(id, 1), 0);
  int fmode = int(inf1.a) & 3;
  bool rag = (int(inf1.a) & 4) != 0;
  if (!filled(p, join, shape, rag, t)) return vec4(0.0);
  vec4 col = atlasAt(base + variant, p);
  if (col.a < 0.5) return vec4(0.0);
  if (blendMat != 0 && bsides != 0) {
    int depthN = 1 + int(hash2(ivec2(t.x * 16 + p.x, 0), 11u) % 3u);
    int depthS = 1 + int(hash2(ivec2(t.x * 16 + p.x, 1), 11u) % 3u);
    int depthW = 1 + int(hash2(ivec2(0, t.y * 16 + p.y), 13u) % 3u);
    int depthE = 1 + int(hash2(ivec2(1, t.y * 16 + p.y), 13u) % 3u);
    bool bl = ((bsides & 1) != 0 && p.y < depthN) || ((bsides & 2) != 0 && 15 - p.x < depthE) || ((bsides & 4) != 0 && 15 - p.y < depthS) || ((bsides & 8) != 0 && p.x < depthW);
    if (bl) {
      uvec4 bi = texelFetch(uInfo, ivec2(blendMat, 0), 0);
      vec4 bc = atlasAt(int(bi.r) + 256 * int(bi.g) + variant, p);
      if (bc.a > 0.5) col = bc;
    }
  }
  if (fmode > 0) {
    uvec4 inf1b = inf1;
    vec3 fc = vec3(inf1b.rgb) / 255.0;
    uint r = hash2(ivec2(t.x * 16 + p.x, t.y * 16), 7u);
    int depthTop = 2 + int(r % 2u);
    int depthSide = 1 + int((r >> 3) % 2u);
    bool on = (join & 1) == 0 && p.y < depthTop;
    if (fmode == 2) on = on || ((join & 64) == 0 && p.x < depthSide) || ((join & 4) == 0 && 15 - p.x < depthSide) || ((join & 16) == 0 && 15 - p.y < depthSide);
    if (on) { float k = 0.82 + 0.3 * float((r >> 6) & 7u) / 7.0; col = vec4(fc * k, 1.0); }
  }
  bool edge = !filled(p + ivec2(1, 0), join, shape, rag, t) || !filled(p + ivec2(-1, 0), join, shape, rag, t) || !filled(p + ivec2(0, 1), join, shape, rag, t) || !filled(p + ivec2(0, -1), join, shape, rag, t);
  if (edge) {
    uvec4 inf2 = texelFetch(uInfo, ivec2(id, 2), 0);
    col = vec4(vec3(inf2.rgb) / 255.0, 1.0);
  } else {
    bool hi = !filled(p + ivec2(0, -2), join, shape, rag, t) || !filled(p + ivec2(-2, 0), join, shape, rag, t);
    bool lo = !filled(p + ivec2(0, 2), join, shape, rag, t) || !filled(p + ivec2(2, 0), join, shape, rag, t);
    if (hi) col.rgb = mix(col.rgb, vec3(1.0), 0.13); else if (lo) col.rgb *= 0.86;
  }
  return vec4(col.rgb, 1.0);
}

void main() {
  vec2 wpos = uCam + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  ivec2 wp = ivec2(floor(wpos));
  ivec2 t = ivec2(floor(wpos / 16.0));
  if (t.x < 0 || t.y < 0 || t.x >= uWorld.x || t.y >= uWorld.y) { outColor = vec4(0.0); return; }
  ivec2 p = wp - t * 16;
  uvec4 a = texelFetch(uT1, t, 0);
  uvec4 b = texelFetch(uT2, t, 0);
  int id = int(a.r), join = int(a.g), wall = int(a.b), liq = int(a.a);
  int blendMat = int(b.r), bsides = int(b.g) & 15, shape = (int(b.g) >> 4) & 7, frame = int(b.b);
  bool liqAbove = (int(b.g) & 128) != 0;
  int liqType = int(b.a) & 3, wallOpen = (int(b.a) >> 2) & 15;

  vec4 col = vec4(0.0);
  if (wall > 0) col = wallColor(t, p, wall, wallOpen);
  if (liq > 0 && liqType > 0) col = over(col, liquidColor(t, p, liq, liqType, liqAbove));
  if (id > 0) col = over(col, tileColor(t, p, id, join, blendMat, bsides, shape, frame));

  vec4 L = sampleLight(wpos);
  vec3 lit = clamp(L.rgb + uAmbient, 0.0, 1.0);
  vec3 rgb = col.rgb * lit * col.a;
  float dark = (1.0 - max(max(lit.r, lit.g), lit.b)) * (1.0 - L.a);
  outColor = vec4(rgb, col.a + (1.0 - col.a) * dark);
}
`;

export const SPRITE_VERTEX = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUV;
in vec4 aColor;
in vec2 aFx;  // x: white flash 0..1, y: emit (1 = ignores light)
uniform vec2 uCam;
uniform float uScale;
uniform vec2 uRes;
out vec2 vUV;
out vec4 vColor;
out vec2 vFx;
out vec2 vWorld;
void main() {
  vec2 s = (aPos - uCam) * uScale;
  gl_Position = vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, 0.0, 1.0);
  vUV = aUV; vColor = aColor; vFx = aFx; vWorld = aPos;
}`;

export const SPRITE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSprites;
uniform float uAdditive;
${LIGHT_COMMON}
in vec2 vUV;
in vec4 vColor;
in vec2 vFx;
in vec2 vWorld;
out vec4 outColor;
void main() {
  vec4 c = texture(uSprites, vUV / ${ATLAS_SIZE}.0);
  if (c.a < 0.02) discard;
  vec3 lit = mix(clamp(sampleLight(vWorld).rgb + uAmbient, 0.0, 1.0), vec3(1.0), vFx.y);
  vec3 rgb = c.rgb * vColor.rgb * lit;
  rgb = mix(rgb, vec3(1.0), vFx.x);
  float a = c.a * vColor.a;
  outColor = vec4(rgb * a, uAdditive > 0.5 ? 0.0 : a);
}`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uCam;
uniform float uScale;
uniform vec2 uRes;
uniform float uHour;
uniform float uTime;
uniform float uHorizon;      // world px y of the surface line under the camera
uniform vec3 uTop;           // sky colours (already for the hour)
uniform vec3 uBottom;
uniform vec3 uHillA;
uniform vec3 uHillB;
uniform float uRough;        // hill roughness 0 rolling .. 1 jagged
uniform float uNight;        // 0 day .. 1 night
uniform float uStorm;        // 0..1 darkness from weather / events
uniform vec3 uUnder;         // colour below the surface line
out vec4 outColor;

uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
float hash1(vec2 p) { return float(hash(uint(int(p.x) * 73856093) ^ uint(int(p.y) * 19349663)) & 65535u) / 65535.0; }
float hill(float x, float seed, float rough) {
  float h = sin(x * 0.011 + seed) * 22.0 + sin(x * 0.027 + seed * 2.3) * 11.0 + sin(x * 0.061 + seed * 4.1) * 4.0;
  float jag = abs(fract(x * 0.02 + seed) - 0.5) * 60.0;
  return mix(h, jag - 20.0, rough);
}

void main() {
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = floor(sp / uScale);                     // world-pixel-sized blocks
  float wy = uCam.y + q.y;
  float wx = uCam.x + q.x;
  float skyFade = smoothstep(uHorizon + 90.0, uHorizon + 40.0, wy);   // 1 in the sky, 0 well underground
  float t = clamp((wy - (uHorizon - 600.0)) / 700.0, 0.0, 1.0);
  vec3 sky = mix(uTop, uBottom, t);
  // stars
  float night = uNight;
  vec2 sg = floor(vec2(wx, wy) / 3.0 + vec2(uCam.x * 0.0));
  float sr = hash1(sg);
  if (sr > 0.992 && night > 0.05) { float tw = 0.6 + 0.4 * sin(uTime * 3.0 + sr * 90.0); sky = mix(sky, vec3(1.0), night * tw * (1.0 - t)); }
  // sun and moon travel an arc over the screen by the hour
  float dayT = (uHour - 5.0) / 14.0;
  float nightT = (mod(uHour + 24.0 - 19.0, 24.0)) / 10.0;
  vec2 sunC = vec2(uRes.x / uScale * clamp(dayT, -0.2, 1.2), uRes.y / uScale * (0.65 - 0.5 * sin(clamp(dayT, 0.0, 1.0) * 3.14159)));
  vec2 moonC = vec2(uRes.x / uScale * clamp(nightT, -0.2, 1.2), uRes.y / uScale * (0.65 - 0.5 * sin(clamp(nightT, 0.0, 1.0) * 3.14159)));
  float sd = length(q - sunC), md = length(q - moonC);
  if (dayT > -0.05 && dayT < 1.05 && sd < 11.0) sky = mix(sky, vec3(1.0, 0.95, 0.7), sd < 9.0 ? 1.0 : 0.5);
  if (nightT > -0.05 && nightT < 1.05 && md < 8.0) { sky = mix(sky, vec3(0.88, 0.92, 1.0), md < 7.0 ? 1.0 : 0.5); if (length(q - moonC - vec2(3.0, -2.0)) < 6.0 && md < 7.0) sky = mix(sky, uTop, 0.65); }
  // clouds
  vec2 cq = floor(vec2(wx * 0.5 + uTime * 1.5 + uCam.x * 0.18, wy * 0.5 - uCam.y * 0.1) / 6.0);
  float cr = hash1(floor(cq / vec2(5.0, 2.0)));
  if (cr > 0.7) {
    float inCloud = step(0.35, hash1(cq + 17.0));
    float cy = fract((wy * 0.5 - uCam.y * 0.1) / 6.0 / 2.0);
    if (inCloud > 0.5 && cy > 0.3 && cy < 0.8) sky = mix(sky, mix(vec3(1.0), uTop, 0.3 + 0.5 * night), 0.55 * (1.0 - night * 0.7));
  }
  // parallax hills
  float h1 = uHorizon - 40.0 - hill(wx * 0.5 + uCam.x * 0.25 * 0.0 + uCam.x * 0.5 * 0.0 + uCam.x * 0.35, 1.7, uRough) * 1.4;
  float h2 = uHorizon - 8.0 - hill(wx * 0.8 + uCam.x * 0.0 + uCam.x * 0.35 * 0.0 + 90.0 + uCam.x * 0.15, 5.3, uRough) * 1.0;
  vec3 lightTint = mix(vec3(1.0), vec3(0.2, 0.24, 0.4), night);
  if (wy > h1) sky = mix(uHillB, uBottom, 0.35) * lightTint;
  if (wy > h2) sky = uHillA * lightTint;
  sky *= 1.0 - uStorm * 0.5;
  vec3 col = mix(uUnder, sky, skyFade);
  outColor = vec4(col, 1.0);
}`;
