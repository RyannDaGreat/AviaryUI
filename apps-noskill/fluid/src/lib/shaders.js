// All GLSL ES 3.00 fragment shaders for the fluid engine.

const H = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
`;

const NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,3.7); a*=.5; } return s; }
`;

export const copy = H + `
uniform sampler2D uTex; uniform float uScale;
void main(){ o = texture(uTex, vUv) * uScale; }`;

export const clearV = H + `
uniform vec4 uValue;
void main(){ o = uValue; }`;

export const advect = H + `
uniform sampler2D uVel, uSrc, uSolid;
uniform vec2 uUvScale; uniform float uDt, uOpen, uSolidOn; uniform vec4 uDiss;
void main(){
  vec2 v = texture(uVel, vUv).xy;
  vec2 mid = vUv - 0.5*uDt*v*uUvScale;
  vec2 vm = texture(uVel, mid).xy;
  vec2 c = vUv - uDt*vm*uUvScale;
  vec4 r = texture(uSrc, c);
  if (uOpen > 0.5 && (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1.)) r = vec4(0.);
  r *= exp(-uDiss*uDt);
  if (uSolidOn > 0.5) r *= 1.0 - smoothstep(0.35, 0.65, texture(uSolid, vUv).r);
  o = r;
}`;

export const mac = H + `
uniform sampler2D uVel, uSrc, uHat, uSolid;
uniform vec2 uUvScale, uTexel; uniform float uDt, uOpen;
uniform vec4 uDiss, uMask;
void main(){
  vec2 v = texture(uVel, vUv).xy;
  vec2 vm = texture(uVel, vUv - 0.5*uDt*v*uUvScale).xy;
  vec2 c = vUv - uDt*vm*uUvScale;
  vec2 vm2 = texture(uVel, vUv + 0.5*uDt*v*uUvScale).xy;
  vec2 f = vUv + uDt*vm2*uUvScale;
  vec4 hat = texture(uHat, vUv);
  vec4 q0 = texture(uSrc, vUv);
  vec4 back = (uOpen > 0.5 && (f.x < 0. || f.y < 0. || f.x > 1. || f.y > 1.)) ? q0 : texture(uHat, f);
  vec4 r = hat + 0.5*(q0 - back);
  vec2 st = c/uTexel - 0.5; vec2 b0 = (floor(st)+0.5)*uTexel;
  vec4 q00 = texture(uSrc, b0), q10 = texture(uSrc, b0+vec2(uTexel.x,0.)), q01 = texture(uSrc, b0+vec2(0.,uTexel.y)), q11 = texture(uSrc, b0+uTexel);
  vec4 mn = min(min(q00,q10),min(q01,q11)), mx = max(max(q00,q10),max(q01,q11));
  r = clamp(r, mn, mx);
  r = mix(hat, r, uMask);
  if (uOpen > 0.5 && (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1.)) r = vec4(0.);
  r *= exp(-uDiss*uDt);
  r *= 1.0 - smoothstep(0.35, 0.65, texture(uSolid, vUv).r);
  o = r;
}`;

export const curl = H + `
uniform sampler2D uVel; uniform vec2 uTexel;
void main(){
  float L = texture(uVel, vUv - vec2(uTexel.x,0.)).y;
  float R = texture(uVel, vUv + vec2(uTexel.x,0.)).y;
  float B = texture(uVel, vUv - vec2(0.,uTexel.y)).x;
  float T = texture(uVel, vUv + vec2(0.,uTexel.y)).x;
  o = vec4(0.5*((R-L)-(T-B)), 0., 0., 1.);
}`;

export const vorticity = H + `
uniform sampler2D uVel, uCurl, uSolid; uniform vec2 uTexel; uniform float uConf, uDt, uOpen;
void main(){
  float L = texture(uCurl, vUv - vec2(uTexel.x,0.)).x;
  float R = texture(uCurl, vUv + vec2(uTexel.x,0.)).x;
  float B = texture(uCurl, vUv - vec2(0.,uTexel.y)).x;
  float T = texture(uCurl, vUv + vec2(0.,uTexel.y)).x;
  float C = texture(uCurl, vUv).x;
  vec2 f = 0.5*vec2(abs(T)-abs(B), abs(R)-abs(L));
  f /= length(f) + 1e-4;
  f *= uConf*C; f.y *= -1.0;
  if (uOpen > 0.5) f *= smoothstep(0.0, 0.08, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  vec2 v = texture(uVel, vUv).xy + f*uDt;
  v *= 1.0 - step(0.5, texture(uSolid, vUv).r);
  o = vec4(v, 0., 1.);
}`;

export const buoyancy = H + `
uniform sampler2D uVel, uInk, uGlow; uniform vec2 uTexel;
uniform vec2 uDown; uniform float uDt, uGravity, uInkWeight, uBuoy, uSmokeLift, uAmbient, uWax;
void main(){
  vec2 v = texture(uVel, vUv).xy;
  vec4 a = vec4(0.); vec4 b = vec4(0.);
  vec2 d = uTexel*0.7;
  a += texture(uInk, vUv+vec2(-d.x,-d.y)); a += texture(uInk, vUv+vec2(d.x,-d.y)); a += texture(uInk, vUv+vec2(-d.x,d.y)); a += texture(uInk, vUv+vec2(d.x,d.y));
  b += texture(uGlow, vUv+vec2(-d.x,-d.y)); b += texture(uGlow, vUv+vec2(d.x,-d.y)); b += texture(uGlow, vUv+vec2(-d.x,d.y)); b += texture(uGlow, vUv+vec2(d.x,d.y));
  a *= 0.25; b *= 0.25;
  float ink = 1.0 - exp(-(a.r+a.g+a.b)*0.4);
  float T = b.a - uAmbient;
  vec2 f;
  if (uWax > 0.5) f = -uDown*uBuoy*clamp(a.a, 0., 1.)*(T - 0.5)*2.0;
  else f = uDown*(uGravity*uInkWeight*ink) - uDown*(uBuoy*T + uSmokeLift*a.a*0.2);
  o = vec4(v + f*uDt, 0., 1.);
}`;

export const diffuse = H + `
uniform sampler2D uX, uB, uSolid; uniform vec2 uTexel; uniform float uAlpha;
void main(){
  vec2 L = texture(uX, vUv - vec2(uTexel.x,0.)).xy;
  vec2 R = texture(uX, vUv + vec2(uTexel.x,0.)).xy;
  vec2 B = texture(uX, vUv - vec2(0.,uTexel.y)).xy;
  vec2 T = texture(uX, vUv + vec2(0.,uTexel.y)).xy;
  vec2 b = texture(uB, vUv).xy;
  vec2 r = (L+R+B+T + uAlpha*b)/(4.0+uAlpha);
  r *= 1.0 - step(0.5, texture(uSolid, vUv).r);
  o = vec4(r, 0., 1.);
}`;

export const divergence = H + `
uniform sampler2D uVel, uSolid; uniform vec2 uTexel; uniform float uOpen;
void main(){
  vec2 vL = vUv - vec2(uTexel.x,0.), vR = vUv + vec2(uTexel.x,0.), vB = vUv - vec2(0.,uTexel.y), vT = vUv + vec2(0.,uTexel.y);
  vec2 C = texture(uVel, vUv).xy;
  float L = texture(uVel, vL).x, R = texture(uVel, vR).x, B = texture(uVel, vB).y, T = texture(uVel, vT).y;
  if (vL.x < 0.) L = uOpen > 0.5 ? C.x : -C.x;
  if (vR.x > 1.) R = uOpen > 0.5 ? C.x : -C.x;
  if (vB.y < 0.) B = uOpen > 0.5 ? C.y : -C.y;
  if (vT.y > 1.) T = uOpen > 0.5 ? C.y : -C.y;
  if (texture(uSolid, vL).r > 0.5) L = -C.x;
  if (texture(uSolid, vR).r > 0.5) R = -C.x;
  if (texture(uSolid, vB).r > 0.5) B = -C.y;
  if (texture(uSolid, vT).r > 0.5) T = -C.y;
  float d = 0.5*(R - L + T - B);
  if (texture(uSolid, vUv).r > 0.5) d = 0.;
  o = vec4(d, 0., 0., 1.);
}`;

const PNEIGH = `
float pn(vec2 uv, float C){
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return uOpen > 0.5 ? 0.0 : C;
  if (texture(uSolid, uv).r > 0.5) return C;
  return texture(uP, uv).x;
}`;

export const pressure = H + `
uniform sampler2D uP, uDiv, uSolid; uniform vec2 uTexel; uniform float uOpen;
${PNEIGH}
void main(){
  float C = texture(uP, vUv).x;
  float L = pn(vUv - vec2(uTexel.x,0.), C), R = pn(vUv + vec2(uTexel.x,0.), C);
  float B = pn(vUv - vec2(0.,uTexel.y), C), T = pn(vUv + vec2(0.,uTexel.y), C);
  float d = texture(uDiv, vUv).x;
  float p = (L + R + B + T - d)*0.25;
  if (texture(uSolid, vUv).r > 0.5) p = 0.;
  o = vec4(p, 0., 0., 1.);
}`;

export const gradient = H + `
uniform sampler2D uP, uVel, uSolid; uniform vec2 uTexel; uniform float uOpen;
${PNEIGH}
void main(){
  float C = texture(uP, vUv).x;
  float L = pn(vUv - vec2(uTexel.x,0.), C), R = pn(vUv + vec2(uTexel.x,0.), C);
  float B = pn(vUv - vec2(0.,uTexel.y), C), T = pn(vUv + vec2(0.,uTexel.y), C);
  vec2 v = texture(uVel, vUv).xy - 0.5*vec2(R - L, T - B);
  if (texture(uSolid, vUv).r > 0.5) v = vec2(0.);
  v *= min(1.0, 3.2/max(length(v), 1e-4));
  o = vec4(v, 0., 1.);
}`;

export const splat = H + NOISE + `
uniform sampler2D uBase;
uniform vec2 uP0, uP1; uniform float uAspect, uRadius, uHard, uNoise, uTime, uSwirl, uClear;
uniform vec4 uAdd, uTarget, uMix;
void main(){
  vec2 p = vec2(vUv.x*uAspect, vUv.y);
  vec2 a = vec2(uP0.x*uAspect, uP0.y), b = vec2(uP1.x*uAspect, uP1.y);
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa,ba)/max(dot(ba,ba),1e-8), 0., 1.);
  vec2 d2 = pa - ba*h;
  float x = length(d2)/uRadius;
  float w = mix(exp(-x*x*3.0), 1.0 - smoothstep(0.78, 1.0, x), uHard);
  if (uNoise > 0.0) {
    float n = fbm(p*(9.0/uRadius)*0.12 + vec2(0., -uTime*1.7) + uP0*13.0);
    w *= mix(1.0, clamp(n*2.2 - 0.15, 0., 1.6), uNoise);
  }
  vec4 base = texture(uBase, vUv);
  vec4 r = mix(base, uTarget, clamp(w*uMix, 0., 1.));
  r *= (1.0 - clamp(w*uClear, 0., 1.));
  r += uAdd*w;
  r.xy += uSwirl * vec2(-d2.y, d2.x) / uRadius * w;
  o = r;
}`;

export const thermo = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv;
layout(location=0) out vec4 oA;
layout(location=1) out vec4 oB;
uniform sampler2D uInk, uGlow;
uniform vec2 uTexel;
uniform float uDt, uCool, uYield, uHeater, uCooler, uPhase, uBand;
void main(){
  vec4 a = texture(uInk, vUv), b = texture(uGlow, vUv);
  float T = b.a;
  float hm = 1.0 - smoothstep(0.0, uBand, vUv.y);
  float cm = smoothstep(1.0 - uBand, 1.0, vUv.y);
  T += (1.0 - T)*clamp(uHeater*hm*uDt, 0., 1.);
  T -= T*clamp(uCooler*cm*uDt, 0., 1.);
  if (uPhase > 0.0) {
    float nb = (texture(uInk, vUv+vec2(uTexel.x,0.)).a + texture(uInk, vUv-vec2(uTexel.x,0.)).a + texture(uInk, vUv+vec2(0.,uTexel.y)).a + texture(uInk, vUv-vec2(0.,uTexel.y)).a)*0.25;
    a.a += (nb - a.a)*min(0.2, 0.03*uPhase);
  }
  float ph = clamp(a.a, 0., 1.5);
  a.a += uPhase*uDt*ph*(1.0 - ph)*(ph - 0.5)*4.0;
  float c = 1.0 - exp(-uCool*uDt);
  float lost = T*c;
  T -= lost;
  a.a += lost*uYield;
  oA = a; oB = vec4(b.rgb, clamp(T, 0., 3.));
}`;

export const importImg = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv;
layout(location=0) out vec4 oA;
layout(location=1) out vec4 oB;
uniform sampler2D uInk, uGlow, uImg;
uniform float uMode, uAmount, uReplace;
void main(){
  vec4 a = texture(uInk, vUv), b = texture(uGlow, vUv);
  vec4 im = texture(uImg, vUv);
  float al = im.a;
  if (uReplace > 0.5) { a = vec4(0.); b = vec4(0.); }
  if (uMode < 0.5) {
    vec3 c = clamp(im.rgb, 0.03, 1.0);
    a.rgb += -log(c)*uAmount*al;
  } else if (uMode < 1.5) {
    b.rgb += pow(im.rgb, vec3(2.2))*uAmount*al;
  } else {
    float l = dot(im.rgb, vec3(0.299,0.587,0.114));
    a.a += l*l*uAmount*al;
  }
  oA = a; oB = b;
}`;

export const initGalaxy = H + NOISE + `
uniform sampler2D uBase;
uniform float uAspect, uOut, uSeed, uK, uPhase;
vec2 gvel(vec2 p, float r){
  float sp = 0.30*(1.0 - exp(-r*9.0))/(1.0 + r*2.2);
  vec2 t = r > 1e-4 ? vec2(-p.y, p.x)/r : vec2(0.);
  return t*sp;
}
void main(){
  vec2 p = (vUv - 0.5)*vec2(uAspect, 1.0);
  float r = length(p);
  float th = atan(p.y, p.x);
  if (uOut > 0.5 && uOut < 1.5) { o = vec4(gvel(p, r), 0., 1.); return; }
  if (uOut > 1.5 && uOut < 2.5) { o = vec4(mix(texture(uBase, vUv).xy, gvel(p, r), uK), 0., 1.); return; }
  float ph = 2.0*th - 5.2*log(r + 0.04) - uPhase;
  float arm = pow(0.5 + 0.5*cos(ph), 2.2);
  float n = fbm(p*7.0 + uSeed);
  float n2 = fbm(p*22.0 - uSeed);
  float disk = exp(-r*4.0)*smoothstep(0.0, 0.05, r);
  float dens = arm*disk*(0.35 + 1.5*n)*(0.5 + n2);
  float core = exp(-r*r*140.0);
  vec3 cArm = mix(vec3(0.25,0.38,1.0), vec3(0.8,0.3,1.0), smoothstep(0.35,0.75,n));
  cArm = mix(cArm, vec3(1.0,0.45,0.6), smoothstep(0.72,0.9,n2)*0.8);
  vec3 cCore = vec3(1.0,0.72,0.38);
  vec3 col = cArm*dens*0.8 + cCore*core*1.2;
  float st = step(0.9965, hash12(floor(vUv*vec2(uAspect,1.0)*520.0) + uSeed));
  col += vec3(0.9,0.95,1.0)*st*(0.8 + 2.0*dens)*smoothstep(0.7, 0.05, r);
  if (uOut > 2.5) {
    vec4 b = texture(uBase, vUv);
    float em = (dens*0.9 + core*0.5)*uK;
    o = vec4(b.rgb + cArm*em*0.8 + cCore*core*uK*0.8, b.a);
    return;
  }
  o = vec4(col, 0.0);
}`;

// Save encoding: float field -> RGBA8 (sqrt-compressed).
export const encode = H + `
uniform sampler2D uTex; uniform vec4 uScale; uniform float uMode;
void main(){
  vec4 v = texture(uTex, vUv);
  if (uMode > 0.5) { o = vec4(clamp(0.5 + 0.5*v.xy/uScale.x, 0., 1.), 0., 1.); return; }
  o = sqrt(clamp(v/uScale, 0., 1.));
}`;

export const decode = H + `
uniform sampler2D uTex; uniform vec4 uScale; uniform float uMode;
void main(){
  vec4 e = texture(uTex, vUv);
  if (uMode > 0.5) { o = vec4((e.xy*2.0 - 1.0)*uScale.x, 0., 1.); return; }
  o = e*e*uScale;
}`;

export const decodeWall = H + `
uniform sampler2D uTex;
void main(){ o = vec4(texture(uTex, vUv).r, 0., 0., 1.); }`;

export const composite = H + NOISE + `
uniform sampler2D uInk, uGlow, uSolid;
uniform vec2 uTexel, uLight, uLightUv;
uniform float uAspect, uTime;
uniform vec3 uBg0, uBg1, uSmokeCol, uWallCol, uLightCol, uWaxA, uWaxB;
uniform float uInkK, uOpaque, uSpec, uShadow, uSmokeK, uFireGain, uGlowGain, uTempStyle, uBump, uBgGlow;

vec3 fireRamp(float t){
  t = max(t, 0.);
  vec3 c = vec3(1.0,0.10,0.02)*smoothstep(0.03,0.38,t)
         + vec3(0.0,0.50,0.05)*smoothstep(0.22,0.75,t)
         + vec3(0.0,0.32,0.42)*smoothstep(0.70,1.35,t);
  return c*(0.25 + 2.4*t*t/(1.0 + 0.9*t));
}
float hfun(vec4 a, vec4 b){
  if (uTempStyle > 0.5) return smoothstep(0.3, 0.65, a.a)*0.9;
  float ink = (1.0 - exp(-(a.r+a.g+a.b)*0.33*uInkK*0.5))*0.55;
  float sm = (1.0 - exp(-a.a*uSmokeK*0.6))*0.3;
  return ink + sm;
}
void main(){
  vec2 uv = vUv;
  vec4 A = texture(uInk, uv), B = texture(uGlow, uv);
  vec2 e = uTexel*2.0;
  float hL = hfun(texture(uInk, uv-vec2(e.x,0.)), texture(uGlow, uv-vec2(e.x,0.)));
  float hR = hfun(texture(uInk, uv+vec2(e.x,0.)), texture(uGlow, uv+vec2(e.x,0.)));
  float hB = hfun(texture(uInk, uv-vec2(0.,e.y)), texture(uGlow, uv-vec2(0.,e.y)));
  float hT = hfun(texture(uInk, uv+vec2(0.,e.y)), texture(uGlow, uv+vec2(0.,e.y)));
  vec3 n = normalize(vec3(-(hR-hL)*uBump, -(hT-hB)*uBump, 1.0));
  vec3 Ld = normalize(vec3(uLight, 0.75));
  vec3 Hh = normalize(Ld + vec3(0.,0.,1.));
  bool wax = uTempStyle > 0.5;

  vec2 q = (uv - 0.5)*vec2(uAspect, 1.0);
  vec3 bg = mix(uBg0, uBg1, uv.y);
  bg *= 0.82 + 0.36*exp(-dot(q,q)*1.6);
  bg += uBgGlow*vec3(1.0,0.55,0.25)*exp(-pow(uv.y*2.6, 2.0))*0.9;

  // light cast by nearby flames / luminous dye
  vec3 fl = vec3(0.);
  if (uFireGain + uGlowGain > 0.0 && !wax) {
    for (int i = 0; i < 6; i++) {
      float ang = float(i)*1.0472;
      vec2 off = vec2(cos(ang), sin(ang))*0.045/vec2(uAspect,1.0);
      vec4 bb = texture(uGlow, uv + off);
      fl += fireRamp(bb.a)*0.5*uFireGain + bb.rgb*0.4*uGlowGain;
    }
    fl /= 6.0;
  }

  // ink: subtractive transmittance blended with a lit opaque paint look
  vec3 Tr = exp(-A.rgb*uInkK);
  vec3 sub = bg*Tr;
  float mx = max(A.r, max(A.g, A.b));
  vec3 Pn = exp(-A.rgb*min(1.0, 2.2/max(mx, 1e-3)));
  float cov = 1.0 - exp(-mx*uInkK*1.3);
  vec3 paint = mix(bg, Pn*0.95, cov);
  vec3 col = mix(sub, paint, uOpaque);
  float inkCov = 1.0 - exp(-mx*uInkK*0.8);
  float diff = 0.72 + 0.5*dot(n, Ld);
  col *= mix(1.0, diff, inkCov);
  float sp = pow(max(dot(n, Hh), 0.), 70.0);
  col += uLightCol*sp*uSpec*(inkCov*0.8 + (wax ? 0.0 : (1.0-exp(-A.a*uSmokeK))*0.15));

  // smoke with marched self-shadow and warm glow from nearby flames
  float d = wax ? 0.0 : A.a*uSmokeK;
  if (d > 0.002) {
    float acc = 0.;
    float jit = hash12(gl_FragCoord.xy + fract(uTime)*17.0);
    for (int i = 1; i <= 6; i++) acc += texture(uInk, uv + uLightUv*(float(i) + jit - 0.5)*0.012).a;
    float sh = exp(-acc*uSmokeK*0.30*uShadow);
    vec3 sc = uSmokeCol*(0.16 + 0.95*sh)*(0.9 + 0.2*dot(n, Ld)) + uSmokeCol*fl*1.6;
    float al = 1.0 - exp(-d);
    col = mix(col, sc, al);
  }

  // wax (lava lamp): phase field in ink.a, temperature in glow.a
  if (wax) {
    vec2 bo = uTexel*1.3;
    float ab = (A.a*2.0 + texture(uInk, uv+bo).a + texture(uInk, uv-bo).a + texture(uInk, uv+vec2(bo.x,-bo.y)).a + texture(uInk, uv+vec2(-bo.x,bo.y)).a)/6.0;
    float m = smoothstep(0.38, 0.62, ab);
    float dp = 0.;
    for (int i = 0; i < 8; i++) {
      float ang = float(i)*0.7854;
      vec2 off = vec2(cos(ang), sin(ang))*0.02/vec2(uAspect,1.0);
      dp += texture(uInk, uv + off).a + texture(uInk, uv + off*2.2).a*0.7;
    }
    dp /= 13.6;
    float core = smoothstep(0.35, 1.0, dp);
    float heat = smoothstep(0.1, 1.0, B.a)*0.65;
    vec3 wc = mix(uWaxA, uWaxB, heat);
    vec3 w2 = wc*(0.42 + 0.62*core) + uWaxB*0.12*pow(core, 3.0)*heat;
    float df = 0.65 + 0.6*dot(n, Ld);
    vec3 shaded = w2*df + uLightCol*pow(max(dot(n,Hh),0.), 40.0)*uSpec*0.8 + wc*0.2;
    col += wc*0.22*exp(-pow((1.0-dp)*2.2, 2.0))*(1.0-m);
    col = mix(col, shaded, m);
  }

  // walls
  float s = texture(uSolid, uv).r;
  if (s > 0.02) {
    vec2 e3 = uTexel*3.0;
    float sx = texture(uSolid, uv+vec2(e3.x,0.)).r - texture(uSolid, uv-vec2(e3.x,0.)).r;
    float sy = texture(uSolid, uv+vec2(0.,e3.y)).r - texture(uSolid, uv-vec2(0.,e3.y)).r;
    vec3 wn = normalize(vec3(-sx*1.8, -sy*1.8, 1.0));
    float wd = 0.30 + 0.75*max(dot(wn, Ld), 0.);
    vec2 gp = uv*vec2(uAspect,1.0);
    float grain = vnoise(gp*140.0)*0.16 + vnoise(gp*38.0)*0.18 + vnoise(gp*9.0)*0.12;
    float edge = smoothstep(0.6, 0.0, abs(sx) + abs(sy));
    vec3 wc = uWallCol*(wd + grain)*(0.75 + 0.25*edge);
    wc += uLightCol*pow(max(dot(wn, Hh), 0.), 30.0)*0.07*(1.0 - edge);
    wc += uWallCol*fl*6.0;
    col = mix(col, wc, smoothstep(0.38, 0.62, s));
  }

  // emission: flames (blackbody ramp) and luminous dye
  vec3 em = vec3(0.);
  if (!wax) em += fireRamp(B.a)*uFireGain;
  em += B.rgb*uGlowGain;
  col += em*(1.0 - smoothstep(0.38, 0.62, s));
  o = vec4(col, 1.0);
}`;

export const bloomPre = H + `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThresh, uKnee;
vec3 pf(vec3 c){
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThresh + uKnee, 0., 2.*uKnee);
  soft = soft*soft/(4.*uKnee + 1e-4);
  float k = max(soft, br - uThresh)/max(br, 1e-4);
  return c*k;
}
void main(){
  vec2 t = uTexel;
  vec3 c = pf(texture(uTex, vUv + t*vec2(-0.5,-0.5)).rgb) + pf(texture(uTex, vUv + t*vec2(0.5,-0.5)).rgb)
         + pf(texture(uTex, vUv + t*vec2(-0.5,0.5)).rgb) + pf(texture(uTex, vUv + t*vec2(0.5,0.5)).rgb);
  o = vec4(c*0.25, 1.);
}`;

export const bloomDown = H + `
uniform sampler2D uTex; uniform vec2 uTexel;
void main(){
  vec2 t = uTexel;
  vec3 c = texture(uTex, vUv + t*vec2(-1.,-1.)).rgb + texture(uTex, vUv + t*vec2(1.,-1.)).rgb
         + texture(uTex, vUv + t*vec2(-1.,1.)).rgb + texture(uTex, vUv + t*vec2(1.,1.)).rgb;
  o = vec4(c*0.25, 1.);
}`;

export const bloomUp = H + `
uniform sampler2D uLow, uHigh; uniform vec2 uTexel; uniform float uRadius;
void main(){
  vec2 t = uTexel*uRadius;
  vec3 c = texture(uLow, vUv).rgb*4.
    + (texture(uLow, vUv+vec2(t.x,0.)).rgb + texture(uLow, vUv-vec2(t.x,0.)).rgb + texture(uLow, vUv+vec2(0.,t.y)).rgb + texture(uLow, vUv-vec2(0.,t.y)).rgb)*2.
    + texture(uLow, vUv+t).rgb + texture(uLow, vUv-t).rgb + texture(uLow, vUv+vec2(t.x,-t.y)).rgb + texture(uLow, vUv+vec2(-t.x,t.y)).rgb;
  c /= 16.;
  o = vec4(c + texture(uHigh, vUv).rgb, 1.);
}`;

export const finalPass = H + NOISE + `
uniform sampler2D uScene, uBloom; uniform float uBloomI, uExposure, uVig, uTime; uniform vec2 uRes;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0., 1.); }
void main(){
  vec3 c = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb*uBloomI;
  c *= uExposure;
  c = aces(c);
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVig*dot(q,q)*1.5;
  c = pow(c, vec3(1.0/2.2));
  c += (hash12(vUv*uRes + fract(uTime)*37.0) - 0.5)/255.0;
  o = vec4(c, 1.0);
}`;

export const initWalls = H + `
uniform float uAspect, uShape;
float sdCapsule(vec2 p, vec2 a, vec2 b, float r){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
float sdBox(vec2 p, vec2 c, vec2 hb, float ang){ vec2 q=p-c; float cs=cos(ang), sn=sin(ang); q=vec2(cs*q.x+sn*q.y, -sn*q.x+cs*q.y); vec2 d=abs(q)-hb; return length(max(d,0.))+min(max(d.x,d.y),0.); }
void main(){
  vec2 p = vec2((vUv.x-0.5)*uAspect, vUv.y);
  float d = 1e3;
  if (uShape < 0.5) {
    float y = vUv.y;
    float hw = mix(0.215, 0.10, smoothstep(0.10, 0.90, y)) + 0.012*sin(y*3.1416);
    float inside = min(hw - abs(p.x), min(y - 0.075, 0.935 - y));
    d = inside;
  } else if (uShape < 1.5) {
    d = p.y - 0.05 - 0.012*sin(p.x*7.0) - 0.006*sin(p.x*23.0);
    d = min(d, sdCapsule(p, vec2(-0.17,0.085), vec2(0.15,0.155), 0.032));
    d = min(d, sdCapsule(p, vec2(-0.15,0.15), vec2(0.17,0.085), 0.032));
    d = min(d, length(p - vec2(-0.27,0.07)) - 0.034);
    d = min(d, length(p - vec2(-0.33,0.065)) - 0.025);
    d = min(d, length(p - vec2(0.27,0.07)) - 0.036);
    d = min(d, length(p - vec2(0.34,0.062)) - 0.026);
  } else if (uShape < 2.5) {
    d = length(p - vec2(-0.32,0.5)) - 0.085;
    d = min(d, sdBox(p, vec2(0.10,0.29), vec2(0.06,0.06), 0.785));
    d = min(d, sdBox(p, vec2(0.16,0.74), vec2(0.014,0.11), 0.25));
    d = min(d, length(p - vec2(0.34,0.52)) - 0.045);
  }
  o = vec4(smoothstep(0.004, -0.004, d), 0., 0., 1.);
}`;
