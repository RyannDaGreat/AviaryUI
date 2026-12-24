import{p as Xt,o as Yt,H as at,S as Vt,a as qt,N as Zt,q as jt,r as Nt,t as S,I as F,v as Qt,w as st,f as D,x as Jt,y as te,W as ee,z as se,A as ie,D as oe,E as ht,s as N}from"./index-D69rrz5W.js";import{e as ae,f as re,b as ne,a5 as le,a as he,k as L,j as y,d as O,V as _,Q as ce,S as rt,v as nt,a0 as ue,G as de,a1 as fe,z as me,ae as pe}from"./three-Bdj0oMXM.js";import{f as Bt,c as ct,D as ve,s as ge,w as we,k as Ae,K as ut,a as xe}from"./model-CV7fUvbU.js";import{overcastSky as Wt}from"./weather-C__nv3la.js";import"./vendor-BJHCmeF9.js";const m=48,x=64,dt=48,E=255,z=(a,t)=>(a%t+t)%t;function ye(a){const t=a.rain+a.snow,e=Math.max(t,a.sand),s=a.sand>t?1:t>0?.5*a.snow/t:0;return[a.cover,e,s,a.charge].map(i=>Math.round(Math.min(1,Math.max(0,i))*E))}class _e{constructor(t){this.source=t,this.data=new Uint8Array(m*m*4),this.texture=new ae(this.data,m,m,re,ne),this.texture.wrapS=this.texture.wrapT=le,this.texture.minFilter=this.texture.magFilter=he,this.texture.needsUpdate=!0,this.sites=new Array(m*m).fill(null),this.siteCell=new Int32Array(m*m*2).fill(2147483647),this.cursor=0,this.any=0,this.anyCharge=0}reset(){this.data.fill(0),this.sites.fill(null),this.siteCell.fill(2147483647),this.cursor=0,this.any=0,this.anyCharge=0,this.texture.needsUpdate=!0}siteOfCell(t,e,s){return(this.siteCell[t*2]!==e||this.siteCell[t*2+1]!==s)&&(this.sites[t]=this.source.siteAt((e+.5)*x,(s+.5)*x),this.siteCell[t*2]=e,this.siteCell[t*2+1]=s),this.sites[t]}update(t,e,s,i=dt){const o=Math.floor(t/x)-m/2,r=Math.floor(e/x)-m/2,h=this.source.forced();for(let n=0;n<i;n++){const l=this.cursor;this.cursor=(this.cursor+1)%(m*m);const c=l%m,u=l/m|0,d=o+z(c-o,m),f=r+z(u-r,m),g=this.siteOfCell(l,d,f),w=h?Bt(h,g.cold):this.source.sample((d+.5)*x,(f+.5)*x,s,g);this.data.set(ye(w),l*4)}if(this.texture.needsUpdate=!0,this.cursor<i){let n=0,l=0;for(let c=0;c<this.data.length;c+=4)n=Math.max(n,this.data[c+1]),l=Math.max(l,this.data[c+3]);this.any=n/E,this.anyCharge=l/E}}sampleAt(t,e){const s=(z(Math.floor(e/x),m)*m+z(Math.floor(t/x),m))*4;return{cover:this.data[s]/E,precip:this.data[s+1]/E,kind:this.data[s+2]/E,charge:this.data[s+3]/E}}fill(t,e,s){for(let i=0;i<m*m/dt;i++)this.update(t,e,s)}dispose(){this.texture.dispose()}}const I=9e3,R=6e3,P=5e3,B=1400,Se=[44,30,44],be=[40,26,40],Ee=[34,16,34],Me=30,W={fall:27,length:1.9,lean:16,width:1},H={fall:1.6,length:1.5,lean:19,width:2},Re=.9,ft=[.72,.8,.92],Te=[.86,.7,.45],Fe=[.97,.99,1],G=[1.3,1.7],Ce=1.5,De=.9,Le=.1,ke=7,Oe=2,ze=.3,Ie=3,Pe=.18,$e=.3,mt=2.5,pt=4,U=[.35,.7],Ne=.9,k=5,Ht=4,vt=`
attribute vec4 seed; attribute vec2 corner;
uniform float uTime, uStrength, uLength, uWidthPx, uResY;
uniform vec3 uCentre, uBox, uVel; uniform vec2 uAspect;
varying float vAlpha;
${at}
void main() {
  vec3 vel = uVel * (0.85 + 0.3 * seed.w);
  vec3 low = uCentre - uBox * 0.5;
  vec3 rel = mod(seed.xyz * uBox - uTime * vel - low, uBox);
  vec3 head = low + rel;
  vec3 tail = head - normalize(vel) * uLength * (0.7 + 0.6 * seed.w);
  mat4 vp = projectionMatrix * viewMatrix;
  vec4 ch = vp * vec4(head, 1.0), ct = vp * vec4(tail, 1.0);
  float visible = step(fract(seed.x * 37.17 + seed.z * 91.7), uStrength * 1.1);
  float open = openAlong(head, vel.xz, -vel.y); // wind blows rain a few blocks in under a roof on the windward side
  float side = min(min(rel.x, uBox.x - rel.x) / ${k}.0, min(rel.z, uBox.z - rel.z) / ${k}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${Ht}.0;
  float far = 1.0 - smoothstep(0.55, 1.0, length(head - uCentre) / (uBox.x * 0.5));
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * open * far * (0.5 + 0.5 * seed.w) * mix(1.0, 0.35, corner.x);
  if (ch.w < 0.05 || ct.w < 0.05 || vAlpha <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlpha = 0.0; return; }
  vec2 sh = ch.xy / ch.w, st = ct.xy / ct.w;
  vec2 d = (st - sh) * uAspect;
  float l = length(d);
  vec2 dn = l > 1e-6 ? d / l : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dn.y, dn.x) / uAspect;
  vec2 pos = mix(sh, st, corner.x) + nrm * corner.y * uWidthPx / uResY;
  vec4 base = corner.x < 0.5 ? ch : ct;
  gl_Position = vec4(pos * base.w, base.z, base.w);
}`,gt=`
uniform vec3 uColor; uniform float uLight, uAlpha;
varying float vAlpha;
void main() {
  float a = floor(vAlpha * ${pt}.0 + 0.5) / ${pt}.0;
  if (a <= 0.01) discard;
  gl_FragColor = vec4(uColor * uLight, a * uAlpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,Be=`
attribute vec4 seed;
uniform float uTime, uPrevTime, uStrength, uScale; uniform vec3 uCentre, uBox; uniform vec2 uWind, uWindOff, uPrevWindOff;
varying float vAlpha, vPlus;
${at}
${qt}
/**
 * Where a flake is at time t before it is wrapped into the box: its seed spot, the fall, the distance the wind has carried the snow (windOff,
 * summed on the CPU so a change of wind does not move every flake at once) and a sway. The fall speed swings by FLUTTER_FALL around its mean:
 * the height is the integral of that speed (so the flake never jumps, however long the clock has run).
 */
vec3 flakeAt(float t, vec2 windOff) {
  float rate = ${mt.toFixed(2)} * (0.6 + seed.y);
  float fall = ${G[0].toFixed(2)} + seed.w * ${(G[1]-G[0]).toFixed(2)};
  vec3 p = seed.xyz * uBox;
  p.y -= fall * (t + ${Pe.toFixed(2)} * sin(t * rate + seed.x * 40.0) / rate);
  p.xz += windOff + vec2(sin(t * (0.4 + 0.5 * seed.y) + seed.x * 31.0), cos(t * (0.35 + 0.5 * seed.w) + seed.z * 27.0)) * ${De.toFixed(2)};
  return p;
}
void main() {
  float flutter = sin(uTime * ${mt.toFixed(2)} * (0.6 + seed.y) + seed.x * 40.0);
  vec3 p = flakeAt(uTime, uWindOff);
  vec3 low = uCentre - uBox * 0.5;
  vec3 rel = mod(p - low, uBox);
  vec3 world = low + rel;
  vec3 prevWorld = world - (p - flakeAt(uPrevTime, uPrevWindOff)); // the flake's own motion since the last frame, unaffected by the box wrap
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float visible = step(fract(seed.x * 53.1 + seed.z * 17.9), uStrength * 1.1);
  float open = openAlong(world, uWind, ${Ce.toFixed(2)});
  float side = min(min(rel.x, uBox.x - rel.x) / ${k}.0, min(rel.z, uBox.z - rel.z) / ${k}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${Ht}.0;
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * open * (0.6 + 0.4 * seed.w) * (1.0 - ${$e.toFixed(2)} * (0.5 + 0.5 * flutter));
  float px = clamp(floor(${Le.toFixed(3)} * (0.6 + 0.8 * seed.w) * uScale / -mv.z), ${Oe.toFixed(1)}, ${ke.toFixed(1)});
  vPlus = step(fract(seed.y * 7.31), ${ze.toFixed(2)}) * step(${Ie.toFixed(1)}, px);
  // the flake steps from pixel to pixel: its centre is snapped to the pixel grid
  gl_Position = streakCorner(world, prevWorld, vPlus > 0.5 ? 3.0 * floor(px / 3.0) : px, position.xy, 1.0);
}`,We=`
uniform vec3 uColor; uniform float uLight;
varying float vAlpha, vPlus;
${Vt}
void main() {
  vec2 pc = streakCoord(); // the spot on the flake's square, along its sweep
  if (vAlpha <= 0.01 || pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  if (vPlus > 0.5) { // a plus: the middle row and the middle column of a 3 x 3 square
    vec2 q = min(floor(pc * 3.0), 2.0);
    if (q.x != 1.0 && q.y != 1.0) discard;
  }
  gl_FragColor = vec4(uColor * uLight, vAlpha * 0.9 * vStreakShare);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,He=`
attribute vec4 seed;
uniform float uTime, uStrength, uScale; uniform vec3 uCentre; uniform float uBoxXZ;
varying float vPhase, vWater, vAlpha;
${at}
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float period = ${U[0].toFixed(2)} + ${(U[1]-U[0]).toFixed(2)} * seed.w;
  float t = uTime / period + seed.w * 5.0;
  float cyc = floor(t);
  vPhase = fract(t);
  vec2 r = vec2(h11(seed.x * 91.0 + cyc * 1.7), h11(seed.z * 53.0 + cyc * 2.3));
  vec2 low = uCentre.xz - vec2(uBoxXZ) * 0.5;
  vec2 rel = mod(r * uBoxXZ - low, vec2(uBoxXZ));
  vec3 w = vec3(low.x + rel.x, 0.0, low.y + rel.y);
  vec2 top = columnTop(w);
  w.y = top.x + 0.03;
  vWater = step(0.75, top.y);
  float solid = step(top.y, 0.25) + vWater;
  float visible = step(h11(seed.y * 71.0 + cyc * 3.1), uStrength) * step(0.5, top.x) * solid;
  float side = min(min(rel.x, uBoxXZ - rel.x), min(rel.y, uBoxXZ - rel.y)) / ${k}.0;
  vAlpha = clamp(side, 0.0, 1.0) * visible * (1.0 - smoothstep(0.55, 1.0, length(w - uCentre) / (uBoxXZ * 0.5)));
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(${Ne.toFixed(2)} * uScale / -mv.z, 3.0, 40.0);
}`,Ge=`
uniform vec3 uColor; uniform float uLight;
varying float vPhase, vWater, vAlpha;
void main() {
  if (vAlpha <= 0.01) discard;
  vec2 c = floor((gl_PointCoord - 0.5) * 12.0) / 6.0 + 1.0 / 12.0;
  float a;
  if (vWater > 0.5) {
    // a ring that grows and fades, flattened because the water lies flat
    float cheb = max(abs(c.x), abs(c.y * 2.0));
    a = step(abs(cheb - vPhase * 0.95), 0.17) * (1.0 - vPhase) * 0.85;
  } else {
    // a crown: two drops thrown up and out from the spot where the drop landed
    float rise = 0.9 * sin(vPhase * 3.14159) - 0.35;
    vec2 d1 = abs(c - vec2(0.55 * vPhase, rise)), d2 = abs(c - vec2(-0.55 * vPhase, rise));
    a = max(step(max(d1.x, d1.y), 0.17), step(max(d2.x, d2.y), 0.17)) * (1.0 - vPhase) * 0.8;
  }
  if (a <= 0.01) discard;
  gl_FragColor = vec4(uColor * uLight, a * vAlpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,K=a=>new _(a[0],a[1],a[2]);function wt(a){const t=new Float32Array(a*16),e=new Float32Array(a*8),s=new Uint32Array(a*6);for(let o=0;o<a;o++){const r=[Math.random(),Math.random(),Math.random(),Math.random()];[[0,-1],[0,1],[1,-1],[1,1]].forEach((h,n)=>{t.set(r,(o*4+n)*4),e.set(h,(o*4+n)*2)}),s.set([o*4,o*4+1,o*4+2,o*4+1,o*4+3,o*4+2],o*6)}const i=new nt;return i.setAttribute("position",new y(new Float32Array(a*12),3)),i.setAttribute("seed",new y(t,4)),i.setAttribute("corner",new y(e,2)),i.setIndex(new y(s,1)),i}function Ue(a){const t=new Float32Array(a*4).map(Math.random),e=new nt;return e.setAttribute("position",new y(new Float32Array(a*3),3)),e.setAttribute("seed",new y(t,4)),e}class Ke{constructor(t,e,s){const i={value:e},o=(n,l,c)=>new rt({vertexShader:n,fragmentShader:l,transparent:!0,depthWrite:!1,uniforms:{uHeight:i,uTime:{value:0},uCentre:{value:new _},uStrength:{value:0},uLight:{value:1},...c}}),r=(n,l,c)=>({uBox:{value:new _(...n)},uVel:{value:new _(0,-c.fall,0)},uLength:{value:c.length},uWidthPx:{value:c.width},uResY:{value:540},uAspect:{value:new O(1.78,1)},uColor:{value:K(l)},uAlpha:{value:Re}});this.rain=new L(wt(I),o(vt,gt,r(Se,ft,W))),this.sand=new L(wt(P),o(vt,gt,{...r(Ee,Te,H),uAlpha:{value:.75}}));const h=Xt(R);h.setAttribute("seed",new y(Yt(new Float32Array(R*4).map(Math.random),4,new Float32Array(R*16),0,R),4)),this.snow=new L(h,o(Be,We,{uBox:{value:new _(...be)},uWind:{value:new O},uScale:{value:600},uColor:{value:K(Fe)},uPrevTime:{value:0},uWindOff:{value:new O},uPrevWindOff:{value:new O},...s.uniforms})),this.snowTime=null,s.onEnd(()=>{const n=this.snow.material.uniforms;n.uPrevTime.value=n.uTime.value,n.uPrevWindOff.value.copy(n.uWindOff.value)}),this.splash=new ce(Ue(B),o(He,Ge,{uBoxXZ:{value:Me},uScale:{value:600},uColor:{value:K(ft)}})),this.parts=[this.rain,this.sand,this.snow,this.splash];for(const[n,l]of[[this.rain,4],[this.sand,4],[this.snow,4],[this.splash,4]])n.frustumCulled=!1,n.visible=!1,n.renderOrder=l,t.add(n);this.rainMax=I,this.sandMax=P}update(t){const e=(n,l,c,u)=>{n.visible=l>.005;const d=n.material.uniforms;d.uTime.value=t.time,d.uCentre.value.set(t.centre[0],t.centre[1],t.centre[2]),d.uStrength.value=l,d.uLight.value=t.light;const f=Math.floor(Math.min(c,u*t.density));return n.geometry.index?n.geometry.setDrawRange(0,f*6):n.geometry.setDrawRange(0,f),d},s=e(this.rain,t.rain,I,I/2);s.uVel.value.set(t.wind[0]*W.lean,-27,t.wind[1]*W.lean),s.uResY.value=t.resY,s.uAspect.value.set(t.aspect,1);const i=e(this.sand,t.sand,P,P/2);i.uVel.value.set(t.wind[0]*H.lean,-1.6,t.wind[1]*H.lean),i.uResY.value=t.resY,i.uAspect.value.set(t.aspect,1);const o=e(this.snow,t.snow,R,R/2);o.uWind.value.set(t.wind[0]*3,t.wind[1]*3),o.uScale.value=t.resY*.9;const r=this.snowTime===null?0:Math.max(0,t.time-this.snowTime);o.uWindOff.value.addScaledVector(o.uWind.value,r),this.snowTime=t.time;const h=e(this.splash,t.rain,B,B/2);h.uScale.value=t.resY*.9}dispose(){for(const t of this.parts)t.removeFromParent(),t.geometry.dispose(),t.material.dispose()}}const Xe=380,Ye=22,Ve=.45,it=105,qe=120,Ze=38,je=.3,At=4,xt=5,yt=[150,480],_t=9,St=70,Qe=1400,Je=520,ts=300,es=2.6,ss=7,is=.73,os=.075,b=["1.0, 0.18, 0.18","1.0, 0.5, 0.12","1.0, 0.9, 0.2","0.25, 0.85, 0.3","0.2, 0.75, 0.95","0.3, 0.35, 0.95","0.6, 0.25, 0.85"],as=`
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,rs=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform sampler2D uMap;
uniform vec3 uCam, uFlashDir;
uniform float uMapInv, uTime, uFlash, uPrecipAny, uClouds, uRainbow, uStormDark, uDay, uUnder;
uniform vec2 uCloudDrift;
in vec3 vDir;
${Zt}
${jt}

float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
float cloudDensity(vec2 cell) { vec2 c = cell * ${Ve.toFixed(2)}; return vnoise(c * 0.17) * 0.55 + vnoise(c * 0.43 + 5.0) * 0.3 + hash21(cell) * 0.15; }
vec4 mapAt(vec2 w) { return texture(uMap, w * uMapInv); }
/** How much of the light the sun and moon give is left: dark clouds at night are nearly black. */
float lightK() { return mix(1.0, 0.04, uNight) * (0.55 + 0.45 * uDay + 0.3 * uDusk); }

void main() {
  if (uUnder > 0.5) discard;
  vec3 d = normalize(vDir);
  float horiz = length(d.xz) + 1e-4;
  vec2 dir = d.xz / horiz;
  float k = lightK();
  vec3 cloudCol = vec3(0.0); float cloudA = 0.0;
  vec3 shaftCol = vec3(0.0); float shaftA = 0.0;
  vec3 bowCol = vec3(0.0); float bowA = 0.0;

  // ---- cloud deck: blocks on a plane, cover from the map at the point of the ground under that part of the deck
  if (d.y > 0.02 && uClouds > 0.0) {
    float reach = ${(m*x*.42).toFixed(1)};
    float r = min(${qe.toFixed(1)} * horiz / d.y, reach);
    vec4 m = mapAt(uCam.xz + dir * r);
    vec2 p = d.xz / (d.y + 0.12) * 0.9 - uCloudDrift; // carried downwind (wind/index.js)
    vec2 cell = floor(p * ${Ye.toFixed(1)});
    float thr = 0.97 - 0.88 * m.r;
    float dens = cloudDensity(cell);
    float here = step(thr, dens);
    float thick = smoothstep(thr, thr + 0.2, dens);
    float shadowed = step(thr, cloudDensity(cell + floor(normalize(uSunDir.xz + 1e-4) * 1.5 + 0.5)));
    vec3 lit = mix(vec3(1.0), uHorizon * 1.4 + 0.1, uDusk * 0.6);
    vec3 shade = mix(lit * vec3(0.72, 0.78, 0.92), uZenith * 2.0, 0.15);
    vec3 c = mix(lit, shade, shadowed * 0.85);
    // rain clouds are dark grey, storm clouds darker still, thick parts darkest
    float dark = clamp(m.g * 0.85 + m.a * 0.5 + uStormDark + ${je.toFixed(2)} * smoothstep(0.55, 1.0, m.r), 0.0, 1.0);
    dark = floor(dark * ${At.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${At.toFixed(1)}; // a few grey levels, dithered: pixels, not a smooth gradient
    c = mix(c, vec3(0.34, 0.36, 0.42) * (1.0 - 0.45 * thick), dark);
    // lightning lights the clouds: everywhere a little, strongly toward the strike
    float flash = uFlash * (0.35 + 1.4 * pow(max(dot(d, uFlashDir), 0.0), 5.0));
    cloudCol = c * k + vec3(0.72, 0.8, 1.0) * flash * (0.4 + 0.6 * dens);
    cloudA = here * smoothstep(0.03, 0.2, d.y) * mix(0.96, 0.6, uNight) * uClouds; // uClouds 0..1: the clouds fade out as a ship climbs into space (space/sky.js cloudShare)
  }

  // ---- shafts: rain, snow or dust far away, seen as grey curtains with falling streaks (near to far, each over the farther ones)
  if (uPrecipAny > 0.01 && d.y > -0.2) {
    float tanE = d.y / horiz;
    float az = atan(d.x, -d.z), el = atan(tanE);
    float groundRel = ${Ze.toFixed(1)} - uCam.y, baseRel = ${it.toFixed(1)} - uCam.y;
    float column = floor(az * ${Je.toFixed(1)});
    float row = floor((el * ${ts.toFixed(1)} + uTime * ${es.toFixed(1)} * 60.0 * (0.6 + 0.8 * hash21(vec2(column, 1.0)))) / ${ss.toFixed(1)});
    float streak = step(0.58, hash21(vec2(column, row)));
    for (int i = 0; i < ${_t}; i++) {
      float f = (float(i) + 0.5) / ${_t}.0;
      float r = ${St.toFixed(1)} * pow(${(Qe/St).toFixed(3)}, f);
      vec4 m = mapAt(uCam.xz + dir * r);
      float torus = 1.0 - smoothstep(0.6, 1.0, r * uMapInv * 2.0);
      float h = tanE * r;
      float inside = smoothstep(groundRel, groundRel + 8.0, h) * (1.0 - smoothstep(baseRel - 30.0, baseRel, h));
      float dust = step(0.75, m.b);
      float far = smoothstep(${yt[0].toFixed(1)}, ${yt[1].toFixed(1)}, r); // the particles around the camera draw the near rain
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
    float x = (ang - ${is.toFixed(3)}) / ${os.toFixed(3)} + 0.5;
    if (x > 0.0 && x < 1.0) {
      int band = int(floor(x * 7.0));
      vec3 bc = band == 0 ? vec3(${b[0]}) : band == 1 ? vec3(${b[1]}) : band == 2 ? vec3(${b[2]}) : band == 3 ? vec3(${b[3]}) : band == 4 ? vec3(${b[4]}) : band == 5 ? vec3(${b[5]}) : vec3(${b[6]});
      float want = uRainbow * sin(x * 3.14159) * 0.85 * smoothstep(-0.02, 0.1, d.y);
      bowA = step(bayer4(gl_FragCoord.xy), want) * 0.9;
      bowCol = bc * (1.1 * k + 0.2);
    }
  }

  // front to back: rainbow, shafts, clouds
  vec3 premult = bowCol * bowA; float a = bowA;
  premult += shaftCol * (1.0 - a); a += shaftA * (1.0 - a);
  premult += cloudCol * cloudA * (1.0 - a); a += cloudA * (1.0 - a);
  if (a <= 0.002) discard;
  float aq = floor(a * ${xt.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${xt.toFixed(1)}; // ordered dither: everything is drawn in whole pixels
  if (aq <= 0.0) discard;
  outColor = vec4(premult / a, aq);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class ns{constructor(t,e,s){this.uniforms={...e,uMap:{value:s},uCam:{value:new _},uFlashDir:{value:new _(0,1,0)},uMapInv:{value:1/(m*x)},uFlash:{value:0},uPrecipAny:{value:0},uClouds:{value:1},uRainbow:{value:0},uStormDark:{value:0}},this.material=new rt({glslVersion:de,vertexShader:as,fragmentShader:rs,side:ue,transparent:!0,depthWrite:!1,depthTest:!0,uniforms:this.uniforms}),this.mesh=new L(new fe(Xe,32,16),this.material),this.mesh.frustumCulled=!1,this.mesh.renderOrder=-5,t.add(this.mesh)}update(t){const e=this.uniforms;this.mesh.position.set(t.camera[0],t.camera[1],t.camera[2]),e.uCam.value.set(t.camera[0],t.camera[1],t.camera[2]),e.uFlash.value=t.flash,e.uFlashDir.value.set(t.flashDir[0],t.flashDir[1],t.flashDir[2]),e.uPrecipAny.value=t.precipAny,e.uClouds.value=Number(t.clouds),e.uRainbow.value=t.rainbow,e.uStormDark.value=t.stormDark}setVisible(t){this.mesh.visible=t}dispose(){this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.material.dispose()}}const ls=6,hs=.2,cs=.62,us=3,X=[.25,.8],ds=.28,bt=.5,fs=.35,ms=.008,ps=.45,vs=.3,gs=.65,ws=.25,Et=[[0,.07,.8],[.07,.13,.12],[.13,.26,1],[.26,.55,.35]],As=.55,xs=4,ys=`
attribute float side;
varying float vSide;
void main() { vSide = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,_s=`
uniform float uAlpha;
varying float vSide;
void main() {
  // three hard steps across the ribbon (white core, blue glow, faint halo): pixel style, no smooth falloff
  float edge = abs(vSide);
  float core = step(edge, ${vs.toFixed(2)});
  float glow = step(edge, ${gs.toFixed(2)});
  vec3 c = mix(vec3(0.45, 0.6, 1.0), vec3(1.0), core) * 3.2;
  gl_FragColor = vec4(c, uAlpha * mix(${ws.toFixed(2)}, mix(0.6, 1.0, core), glow));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;function Gt(a,t,e,s=ls){let i=[t,e],o=hs;for(let r=0;r<s;r++){const h=[];for(let n=0;n<i.length-1;n++){const l=i[n],c=i[n+1],u=Math.hypot(c[0]-l[0],c[1]-l[1],c[2]-l[2]),d=[(l[0]+c[0])/2+(a()-.5)*2*o*u,(l[1]+c[1])/2,(l[2]+c[2])/2+(a()-.5)*2*o*u];h.push(l,d)}h.push(i[i.length-1]),i=h,o*=cs}return i}function Ss(a,t,e){const s=[];for(let i=0;i<e;i++){const o=Math.floor((X[0]+a()*(X[1]-X[0]))*(t.length-1)),r=t[o],h=(t[0][1]-t[t.length-1][1])*ds*(.5+a()*.5),n=a()*Math.PI*2,l=[r[0]+Math.cos(n)*h*bt,r[1]-h,r[2]+Math.sin(n)*h*bt];s.push(Gt(a,r,l,4))}return s}function bs(a){for(const[t,e,s]of Et)if(a>=t&&a<e)return a>=Et[3][0]?s*(1-(a-t)/(e-t)):s;return 0}function Es(a,t){const e=a.reduce((h,n)=>h+n.length-1,0),s=new Float32Array(e*12),i=new Float32Array(e*4),o=new Uint32Array(e*6);let r=0;return a.forEach((h,n)=>{for(let l=0;l<h.length-1;l++,r++){const c=h[l],u=h[l+1],d=[u[0]-c[0],u[1]-c[1],u[2]-c[2]],f=[(c[0]+u[0])/2-t[0],(c[1]+u[1])/2-t[1],(c[2]+u[2])/2-t[2]],g=Math.hypot(...f)||1,w=(fs+ms*g)*(n===0?1:ps)/2;let v=d[1]*f[2]-d[2]*f[1],A=d[2]*f[0]-d[0]*f[2],p=d[0]*f[1]-d[1]*f[0];const M=Math.hypot(v,A,p)||1;v=v/M*w,A=A/M*w,p=p/M*w,s.set([c[0]-v,c[1]-A,c[2]-p,c[0]+v,c[1]+A,c[2]+p,u[0]-v,u[1]-A,u[2]-p,u[0]+v,u[1]+A,u[2]+p],r*12),i.set([-1,1,-1,1],r*4),o.set([r*4,r*4+1,r*4+2,r*4+1,r*4+3,r*4+2],r*6)}}),{position:s,side:i,index:o}}class Ms{constructor(t){this.scene=t,this.bolts=[],this.flash=0,this.flashDir=[0,1,0]}strike(t,e,s,i,o=Math.random){const r=[t[0]+(o()-.5)*30,e,t[2]+(o()-.5)*30],h=Gt(o,r,t),{position:n,side:l,index:c}=Es([h,...Ss(o,h,us)],s),u=new nt;u.setAttribute("position",new y(n,3)),u.setAttribute("side",new y(l,1)),u.setIndex(new y(c,1));const d=new rt({vertexShader:ys,fragmentShader:_s,transparent:!0,depthWrite:!1,blending:pe,side:me,uniforms:{uAlpha:{value:1}}}),f=new L(u,d);f.frustumCulled=!1,f.renderOrder=5,this.scene.add(f),this.bolts.length>=xs&&this.remove(this.bolts[0]);const g=[t[0]-s[0],t[1]-s[1],t[2]-s[2]],w=Math.hypot(...g)||1;this.bolts.push({mesh:f,age:0,strength:i,center:t,dir:g.map(v=>v/w)})}update(t){let e=0;for(const s of[...this.bolts]){if(s.age+=t,s.age>=As){this.remove(s);continue}const i=bs(s.age);s.mesh.material.uniforms.uAlpha.value=i,i*s.strength>e&&(e=i*s.strength,this.flashDir=s.dir)}this.flash=e}remove(t){t.mesh.removeFromParent(),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.bolts=this.bolts.filter(e=>e!==t)}clear(){for(const t of[...this.bolts])this.remove(t);this.flash=0}}const Rs=.7,Ts=.9,Mt=.38,Fs=.45,Y=[.78,.55,.3],Cs=.8,Ds=.55,V=[.82,.86,.92],q=.3,Ls=[.74,.78,.82],ks=.6,Os=.55,C={rain:.42,snow:.55,blizzard:.65,sand:.8,fog:.72},zs=.16,Rt=.22,Is=.25,Ps=.2,$s=34,Ns=60;function Bs(a,t){const e=S(Math.max(t.cover*Rs,t.rain,t.snow*Ts),0,1);let s=Wt(a,e);const i=(o,r,h)=>{const n=(o.x+o.y+o.z)/3*1.6;return o.clone().lerp(new _(r[0]*n,r[1]*n,r[2]*n),h)};if(t.charge>0&&(s={...s,zenith:s.zenith.clone().multiplyScalar(1-Mt*t.charge),horizon:s.horizon.clone().multiplyScalar(1-Mt*.7*t.charge),lightColor:s.lightColor.clone().multiplyScalar(1-Fs*t.charge),skyAmb:s.skyAmb.clone().multiplyScalar(1-.3*t.charge)}),t.snow>0&&(s={...s,zenith:i(s.zenith,V,q*t.snow),horizon:i(s.horizon,V,q*t.snow),skyAmb:i(s.skyAmb,V,q*t.snow)}),t.sand>0){const o=Cs*t.sand;s={...s,zenith:i(s.zenith,Y,o),horizon:i(s.horizon,Y,o),skyAmb:i(s.skyAmb,Y,o),sunColor:s.sunColor.clone().multiplyScalar(1-Ds*t.sand),lightColor:s.lightColor.clone().multiplyScalar(1-.35*t.sand).multiply(new _(1,.86,.62).lerp(new _(1,1,1),1-t.sand))}}return t.fog>0&&(s={...s,horizon:i(s.horizon,Ls,ks*t.fog),sunColor:s.sunColor.clone().multiplyScalar(1-Os*t.fog),lightColor:s.lightColor.clone().multiplyScalar(1-.3*t.fog)}),s}function Ws(a){const t=a.snow*S((a.wind-.5)*2,0,1),e=1-(1-C.rain*a.rain)*(1-C.snow*a.snow)*(1-C.blizzard*t)*(1-C.sand*a.sand)*(1-C.fog*a.fog);return S(1-e,zs,1)}function Hs(a){return{mist:S(Rt+Is*a.rain+Ps*a.snow+(1-Rt)*a.fog,0,1),top:Nt($s,Ns,a.fog)}}const Z=[7,17],Gs=.3,Us=1,Ks=.25,Xs=.5,Ut=80,Ys=9,Tt=2,Vs=.3,qs=24,Zs=.5,js=16,Qs=4,j=[1,.5,.12],T=[16,6],Js=1.5,ti=.3,ei=45,si=16,ii=64,Q=1,oi=Uint8Array.from(D,a=>!a.key.includes("~")&&(a.leaf||/(^|_)(log|planks)(_|$)|^thatch|^fluff_|^dry_brush$|^tallgrass$|^fern$|^reed$|^hangvine$|^berry_bush$|^crop_/.test(a.key))?1:0),Ft=a=>a>0&&oi[a]===1,ot=[[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]],ai=(a,t,e,s)=>ot.some(([i,o,r])=>{const h=a.getBlock(t+i,e+o,s+r);return h>0&&D[h].liquid==="water"});class ri{constructor(t){this.g=t,this.map=new Map,this.clock=0,this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}clear(){this.map.clear(),this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}get count(){return this.map.size}ignite(t,e,s){const i=`${t},${e},${s}`,o=this.g.world.getBlock(t,e,s);return this.map.has(i)||!Ft(o)?!1:(this.map.set(i,{key:i,x:t,y:e,z:s,age:0,seen:this.clock,life:Z[0]+Math.random()*(Z[1]-Z[0])}),this.g.sound("fire_ignite",t+.5,e+.5,s+.5,{volume:.5}),!0)}update(t,e){this.clock+=t,this.cursor>=this.queue.length&&(this.queue=[...this.map.keys()],this.cursor=0);const s=this.g.player.body,i=performance.now();for(;this.cursor<this.queue.length;){const o=this.queue[this.cursor++],r=this.map.get(o);if(r&&Math.hypot(r.x-s.x,r.z-s.z)<=Ut&&(this.step(r,o,this.clock-r.seen,e),r.seen=this.clock,performance.now()-i>Us))break}}step(t,e,s,i){const o=this.g.world,r=o.getBlock(t.x,t.y,t.z);if(!Ft(r)){this.map.delete(e);return}if(ai(o,t.x,t.y,t.z)){this.putOut(t,e);return}t.age+=s;const h=i(t.x+.5,t.y+1,t.z+.5);if(h>.05&&Math.random()<s*h*Xs){this.putOut(t,e);return}if(this.emit(t,s),Math.random()<s*Vs&&Math.hypot(t.x-this.g.player.body.x,t.z-this.g.player.body.z)<qs&&this.g.sound("fire_crackle",t.x+.5,t.y+.5,t.z+.5,{volume:Zs}),t.age>1.5&&Math.random()<s*Gs){const[n,l,c]=ot[Math.floor(Math.random()*ot.length)];this.ignite(t.x+n,t.y+l,t.z+c)}t.age>=t.life&&this.burnAway(t,e)}emit(t,e){const s=this.g.particles;for(let i=Math.floor(e*js+Math.random());i>0;i--)s.add([t.x+Math.random(),t.y+.4+Math.random()*.6,t.z+Math.random()],[(Math.random()-.5)*.6,1.1+Math.random(),(Math.random()-.5)*.6],[j[0],j[1]+Math.random()*.4,j[2]],.12+Math.random()*.08,.5+Math.random()*.4,-1.5);for(let i=Math.floor(e*Qs+Math.random());i>0;i--)s.add([t.x+Math.random(),t.y+1+Math.random()*.5,t.z+Math.random()],[.2,.9,.1],[.3,.3,.32],.2+Math.random()*.12,1.4+Math.random(),-.4)}burnAway(t,e){this.g.world.setBlock(t.x,t.y,t.z,0,!1),this.g.sim?.notify(t.x,t.y,t.z),this.g.particles.chips(t.x,t.y,t.z,[.12,.1,.1],8,2),this.map.delete(e)}putOut(t,e){this.g.particles.burst([t.x+.5,t.y+.8,t.z+.5],[.75,.78,.8],6,.8,.18,.9,-.5),this.g.sound("steam_hiss",t.x+.5,t.y+.5,t.z+.5,{volume:.35}),this.g.sound("fire_extinguish",t.x+.5,t.y+.5,t.z+.5,{volume:.5}),this.map.delete(e)}lights(t){if(this.clock>=this.litAt+Ks||this.clock<this.litAt){this.litAt=this.clock;const e=[];for(const s of this.map.values()){const i=(s.x-t[0])**2+(s.z-t[2])**2;e.length===Tt&&i>=e[e.length-1][0]||(e.push([i,s]),e.sort((o,r)=>o[0]-r[0]),e.length>Tt&&e.pop())}this.lit=e.map(([,s])=>s)}return this.lit.filter(e=>this.map.get(e.key)===e).map(e=>[e.x+.5,e.y+.7,e.z+.5,Ys*(.8+.2*Math.sin(e.age*17+e.x))])}}class ni{constructor(t){this.g=t,this.timer=0,this.doused=new Map}clear(){this.doused.clear(),this.timer=0}update(t,e,s,i){if(this.timer-=t,this.timer>0)return;this.timer=Js;const o=this.g,r=o.world,h=o.player.body;if(e>ti){const n=Math.floor(h.x),l=Math.floor(h.y),c=Math.floor(h.z);for(let u=l-T[1];u<=l+T[1];u++)for(let d=c-T[0];d<=c+T[0];d++)for(let f=n-T[0];f<=n+T[0];f++)r.getBlock(f,u,d)!==F.campfire||!i(f+.5,u+1,d+.5)||(r.setBlock(f,u,d,F.basalt_slab,!1),this.doused.set(`${f},${u},${d}`,{x:f,y:u,z:d,since:s}),o.particles.burst([f+.5,u+.6,d+.5],[.8,.82,.85],10,1.1,.2,1.1,-.6),o.sound("steam_hiss",f+.5,u+.5,d+.5,{volume:.6}))}for(const[n,l]of this.doused){const c=r.getBlock(l.x,l.y,l.z);if(c!==F.basalt_slab&&c!==-1){this.doused.delete(n);continue}c===F.basalt_slab&&e<.05&&s-l.since>ei&&(r.setBlock(l.x,l.y,l.z,F.campfire,!1),o.particles.burst([l.x+.5,l.y+.5,l.z+.5],[1,.6,.2],8,1.2,.12,.7,-1),this.doused.delete(n))}}}function li(a,t,e,s,i=Math.random){const o=(l,c,u)=>{const d=a.getBlock(l,c,u);return d===0||d>0&&!D[d].solid&&D[d].liquid===null},r=(l,c,u)=>{const d=a.getBlock(l,c,u);return d>0&&D[d].solid};let h=null,n=1/0;for(let l=0;l<ii;l++){const c=i()*Math.PI*2,u=2+Math.sqrt(i())*(si-2),d=Math.floor(e.x+Math.cos(c)*u),f=Math.floor(e.z+Math.sin(c)*u),g=t.columnAt(d,f);if(g.top<e.y+3||g.kind===st.WATER||s&&g.kind===st.LEAF)continue;let w=null;for(let p=Math.floor(e.y)+2;p>=Math.floor(e.y)-3;p--)if(r(d,p-1,f)&&o(d,p,f)&&o(d,p+1,f)){w=p;break}if(w===null||g.top<w+3)continue;const v=Math.hypot(d+.5-e.x,f+.5-e.z);if(v>=n)continue;let A=!0;for(let p=1;p*Q<v&&A;p++){const M=Math.floor(e.x+(d+.5-e.x)*p*Q/v),lt=Math.floor(e.z+(f+.5-e.z)*p*Q/v);A=o(M,Math.floor(e.y),lt)&&o(M,Math.floor(e.y)+1,lt)}A&&(h=[d+.5,f+.5],n=v)}return h}function hi(a,t){const e=a.world,s=a.weather.heightmap,i=a.player.body;for(const o of a.mobs.list){const r=Qt(o).shelter;if(!r||Math.hypot(o.body.x-i.x,o.body.z-i.z)>Ut)continue;if(!t){o.spots.shelter=null;continue}const h=s.columnAt(Math.floor(o.body.x),Math.floor(o.body.z));if(o.body.y+2<h.top&&h.kind!==st.WATER)continue;const n=li(e,s,o.body,r==="roof");n&&(o.spots.shelter=n,o.state="idle",o.timer=0)}}const J=["cover","rain","snow","sand","fog","charge","wind","windX","windZ"],ci=.5,ui=.25,di=12,fi=160,mi=20,Ct=.004,pi=3,vi=.15,gi=90,wi=.03,Ai=150,Dt=.2,xi=1,Lt=[3,32],yi=.6,_i=1/15,kt=240,Si=.7,bi=.3,Ot=.08,tt=[.4,1.2],Ei=[24,520],Mi=700,Ri=.22,Ti=.4,Fi=[24,160],$=6,zt=3,Ci=.3,Di=1.2,Li=48,ki=220,Oi=220,zi=2,Ii=.3,Pi=.55,$i=.5,Ni=.5,Bi=150,Wi=-Math.PI/2,Hi=.8,It=[.9,2.3],Gi=.15,Ui=.5,et={x:.8,z:.6,strength:.12,gust:0,vector:[.096,.072]},Pt=[.7,2.6],$t=.25;function Kt(a){return Math.asin(Math.sin(a*Math.PI*2))*180/Math.PI}function Ki(a){const t=Kt(a);return t>=Lt[0]&&t<=Lt[1]}class Ji{constructor(t){const e=t.renderer;this.g=t,this.heightmap=new Jt,this.map=new _e({sample:(s,i,o,r)=>this.model.sample(s,i,o,r),siteAt:(s,i)=>this.siteAt(s,i,null),forced:()=>this.forced}),this.precip=new Ke(e.scene,this.heightmap.texture,e.motion),this.live=te(e),this.field=new ee(e),this.dome=new ns(e.scene,e.uniforms,this.map.texture),this.bolts=new Ms(e.scene),this.dome.setVisible(!1),this.fires=new ri(t),this.campfires=new ni(t),this.windGainBase=1,this.cost=0,this.running=!1,this.reset()}reset(){this.model=ct(0),this.t=0,this.seed=0,this.forced=null,this.clock={t:0,tod:0},this.site={humid:0,cold:0,arid:0,harbour:0,biome:0},this.local=Object.fromEntries(J.map(t=>[t,0])),this.local.windX=1,this.wind={...et,vector:[...et.vector]},this.damp=0,this.puddle=0,this.rainbow=0,this.rainbowFor=0,this.peakRain=0,this.siteTimer=0,this.strikeTimer=1,this.shelterTimer=0,this.wet=!1,this.fires.clear(),this.campfires.clear(),this.bolts.clear(),this.heightmap.detach(),this.map.reset()}get active(){const t=this.g;return this.running&&t.settings.weather!==!1&&!t.ages?.id&&!t.backdrop&&t.deepShare<1}start(t={}){const e=this.g;this.reset(),this.seed=se(e.seed),this.model=ct(this.seed,(t.fronts??[]).map(i=>({...i}))),this.model.state.calm=t.calm??0,this.t=t.t??ie(oe(this.seed,77,0,0))*pi*ve,this.forced=t.forced??null,this.heightmap.attach(e.world),this.running=!0,this.refreshClock();const s=e.player.body;this.site=this.siteAt(s.x,s.z,s.y),this.map.fill(s.x,s.z,this.clock),this.snap(),t.go&&this.go(t.go)}stop(){this.running=!1,this.reset(),this.hide()}toJSON(){return{t:Math.round(this.t),forced:this.forced,fronts:this.model.fronts,calm:this.model.state.calm}}siteAt(t,e,s){const i=this.g.world.terrain.profile(Math.floor(t),Math.floor(e));return ge(i,s??i.h??ht+4)}refreshClock(){this.clock.t=this.t,this.clock.tod=this.g.timeOfDay}fieldsAt(t,e,s){if(!this.forced)return this.model.sample(t,e,this.clock,s);const[i,o]=we(this.seed,this.t,t,e);return{...Bt(this.forced,s.cold),windX:i,windZ:o}}snap(){const t=this.g.player.body,e=this.fieldsAt(t.x,t.z,this.site);for(const s of J)this.local[s]=e[s]}get kind(){return Ae(this.local,this.site.harbour)}set(t){if(t==="auto")this.forced=null;else if(ut.includes(t))this.forced=t;else throw new Error(`weather: unknown kind "${t}" (use ${ut.join(", ")} or auto)`);this.map.reset(),this.map.fill(this.g.player.body.x,this.g.player.body.z,this.clock),this.snap()}addFront({radius:t=320,seconds:e=120,distance:s=700,bearing:i=Math.random()*Math.PI*2,boost:o=.9,charge:r=1}={}){const h=this.g.player.body,n=s/e,l={x:h.x+Math.cos(i)*s,z:h.z+Math.sin(i)*s,vx:-Math.cos(i)*n,vz:-Math.sin(i)*n,radius:t,t0:this.t,boost:o,charge:r};return this.model.fronts.push(l),l}go(t){if(t!=="front"){this.set(t);return}this.set("auto"),this.model.fronts.length=0,this.model.state.calm=Ni,this.addFront({seconds:Bi,bearing:Wi}),this.snap()}forceRainbow(){this.rainbowFor=kt}status(){const t=this.local,e=s=>s.toFixed(2);return`${xe[this.kind]}${this.forced?" (forced)":""}: cover ${e(t.cover)} rain ${e(t.rain)} snow ${e(t.snow)} dust ${e(t.sand)} fog ${e(t.fog)} charge ${e(t.charge)} wind ${e(t.wind)}; ground damp ${e(this.damp)} puddles ${e(this.puddle)}; fires ${this.fires.count}; ${this.cost.toFixed(2)} ms/frame`}hide(){this.precip.update({time:0,centre:[0,0,0],rain:0,snow:0,sand:0,wind:[0,0],light:1,density:1,resY:540,aspect:1}),this.dome.setVisible(!1),this.live.wetness.set(0,0),this.live.rainNow.value=0,this.live.windGain.value=1,this.bolts.clear()}update(t){if(!this.active){this.shown&&(this.hide(),this.shown=!1),this.field.set(et);return}const e=performance.now(),s=this.g,i=s.player.body,o=this.local;this.shown=!0,this.t+=t,this.refreshClock(),this.siteTimer-=t,this.siteTimer<=0&&(this.site=this.siteAt(i.x,i.z,i.y),this.siteTimer=ui);const r=this.fieldsAt(i.x,i.z,this.site),h=1-Math.exp(-t*ci);for(const l of J)o[l]+=(r[l]-o[l])*h;const n=o.rain+o.snow+o.sand>Ct;this.heightmap.update(i.x,i.z,n?fi:di),this.map.update(i.x,i.z,this.clock,mi),this.updateGround(t),this.updateRainbow(t),this.updateLightning(t),this.updateEffects(t),this.cost+=(performance.now()-e-this.cost)*.05}updateGround(t){const e=this.local,s=N(this.g.timeOfDay).day,i=e.rain>Ct,o=(1+xi*s)*t;this.damp=S(this.damp+(i?e.rain*vi*t:-o/gi)-e.snow*Dt*t,0,1),this.puddle=S(this.puddle+(i?e.rain*wi*t:-o/Ai)-e.snow*Dt*t*.5,0,1),this.live.wetness.set(this.damp,this.puddle),this.live.rainNow.value=e.rain}updateRainbow(t){const e=this.local,s=this.g.timeOfDay;this.peakRain=Math.max(this.peakRain,e.rain),this.peakRain>bi&&e.rain<Ot&&(Ki(s)&&Math.random()<yi&&(this.rainbowFor=kt),this.peakRain=0),this.rainbowFor=Math.max(0,this.rainbowFor-t);const i=this.rainbowFor>0&&e.cover<Si&&e.rain<Ot&&Kt(s)>0?1:0;this.rainbow=S(this.rainbow+(i>this.rainbow?_i:-.011111111111111112)*t,0,1)}updateLightning(t){if(this.bolts.update(t),this.strikeTimer-=t,this.strikeTimer>0||(this.strikeTimer=tt[0]+Math.random()*(tt[1]-tt[0]),this.map.anyCharge<.05&&this.local.charge<.05))return;const e=this.g,s=e.player.body,i=Math.random()<Ti,[o,r]=i?Fi:Ei,h=Math.random()*Math.PI*2,n=o+Math.sqrt(Math.random())*(r-o),l=s.x+Math.cos(h)*n,c=s.z+Math.sin(h)*n,u=this.map.sampleAt(l,c);Math.random()>u.charge*u.precip*Ri*4||u.kind>.25||this.strike(l,c)}strike(t,e){const s=this.g,i=s.player.body;let o=Math.floor(t),r=Math.floor(e),h=this.heightmap.scanAt(o,r).top;for(let c=-$;c<=$;c+=zt)for(let u=-$;u<=$;u+=zt){const d=this.heightmap.scanAt(Math.floor(t)+u,Math.floor(e)+c).top;d>h&&(h=d,o=Math.floor(t)+u,r=Math.floor(e)+c)}const n=h>0?h:ht+2,l=Math.hypot(o-i.x,r-i.z);if(!(l>Mi)&&(this.bolts.strike([o+.5,n,r+.5],it,s.player.eye,1/(1+(l/Oi)**2)),s.sfxWire.thunder(o+.5,n,r+.5),h>0&&!s.net.running&&Math.random()<Ci*(1-this.local.rain*.6))){for(const[c,u,d]of[[0,-1,0],[0,0,0],[1,-1,0],[-1,-1,0],[0,-1,1],[0,-1,-1]])if(this.fires.ignite(o+c,n+u,r+d))break}}updateEffects(t){const e=this.g,s=this.local,i=e.renderer,o=N(e.timeOfDay).day,r=i.gl.getDrawingBufferSize(i.sizeScratch),h=this.wind=Xi(e.windTurn?{...s,windX:-s.windX,windZ:-s.windZ}:s,this.t),[n,l]=[h.x,h.z];this.precip.update({time:this.t,centre:e.player.eye,rain:s.rain,snow:s.snow,sand:s.sand,wind:h.vector,light:$t+(1-$t)*o,density:e.settings.weatherParticles??1,resY:r.y,aspect:r.x/r.y}),this.dome.setVisible(!0),this.dome.update({camera:e.player.eye,flash:this.bolts.flash,flashDir:this.bolts.flashDir,precipAny:Math.max(this.map.any,s.rain,s.snow,s.sand),clouds:e.settings.clouds!==!1?e.space?.cloudAlpha()??1:0,rainbow:this.rainbow,stormDark:s.charge}),i.uniforms.uWindDir.value.set(n,l),this.field.set(h),this.live.windGain.value=Nt(Pt[0],Pt[1],h.strength);const c=e.soundscape;Math.abs(s.rain-(this.soundSent??-1))>.02&&(c.rain=s.rain,this.soundSent=s.rain),e.sim.growSpeed=1+Hi*s.rain,!e.net.running&&(this.fires.update(t,(u,d,f)=>this.heightmap.exposed(u,d,f)?s.rain:0),this.campfires.update(t,s.rain,this.t,(u,d,f)=>this.heightmap.exposed(u,d,f)),this.shelterTimer-=t,this.shelterTimer<=0&&(this.shelterTimer=zi,this.wet=s.rain>Ii||s.snow>Pi||s.sand>$i,hi(e,this.wet)))}renderArgs(t,e){if(!this.active)return{};const s=this.local,i=this.g.landmarkWeather.gloom,o=Hs(s);this.g.renderer.uniforms.uMistLevel.value=o.top;const r=this.bolts.flash;return{sky:Bs(Wt(N(t),i),s),fogScale:Ws(s)*(1-.45*i),mist:o.mist,brightness:e*(1+Di*r),clouds:!1}}lights(t){if(!this.active)return[];const e=this.fires.lights(t);for(const s of this.bolts.bolts){const i=s.mesh.material.uniforms.uAlpha.value,o=s.center;o&&Math.hypot(o[0]-t[0],o[2]-t[2])<ki&&i>.05&&e.push([o[0],o[1]+it*.1,o[2],Li*i])}return e}dispose(){this.precip.dispose(),this.dome.dispose(),this.bolts.clear(),this.heightmap.dispose(),this.map.dispose()}}function Xi(a,t){const[e,s]=Yi(a.windX,a.windZ),i=(Math.sin(t*It[0])+Math.sin(t*It[1]+1.7))/2,o=S(a.wind*(1+(Gi+Ui*a.charge)*i),0,1);return{x:e,z:s,strength:o,gust:i,vector:[e*o,s*o]}}const Yi=(a,t)=>{const e=Math.hypot(a,t);return e<1e-6?[1,0]:[a/e,t/e]};export{Ji as Weather,Ki as rainbowLight,Kt as sunElevation,Xi as windNow};
