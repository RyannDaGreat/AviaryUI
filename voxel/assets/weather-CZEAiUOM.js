import{h as Yt,k as Kt,a9 as te,N as ee,b as se,E as oe,a as ie,e as N,Z as ut,d as B,V as S,S as nt,Y as lt,B as _,w as ae,G as re,x as ne,aa as le,a8 as he}from"./three-D8i5r_O_.js";import{C as I,b as k,N as ce,e as ue,l as Xt,f as E,I as D,i as de,g as fe,r as pe,j as me,k as dt,s as H}from"./index-BRpGdLWK.js";import{f as Vt,c as ft,D as ve,s as ge,w as we,k as Ae,K as pt,a as xe}from"./model-CReSchqv.js";import{overcastSky as qt}from"./weather-CetYAAUy.js";import"./vendor-R-ObxCGt.js";import"./runtime-0lkgB1Xk.js";const p=64,W=4,ye=160,Se=1<<20,b={SOLID:0,LEAF:.5,WATER:1};function _e(){return Uint8Array.from(k,a=>a.leaf?2:a.liquid!==null?3:a.solid||a.opaque?1:0)}const be=[0,b.SOLID,b.LEAF,b.WATER];function mt(a,t,e,s){for(let o=a.top;o>=0;o--){const i=s[a.get(t,o,e)];if(!i)continue;let r=o;if(i===3)r=0;else for(;r>0&&s[a.get(t,r-1,e)]&&s[a.get(t,r-1,e)]!==3;)r--;return[i===3?o+.9:o+1,be[i],r]}return[0,b.SOLID,0]}class Ee{constructor(){this.stop=_e(),this.data=new Float32Array(p*p*W),this.texture=new Yt(this.data,p,p,Kt,te),this.texture.minFilter=this.texture.magFilter=ee,this.texture.needsUpdate=!0,this.world=null,this.cursor=0,this.keys=new Map,this.base=[0,0]}attach(t){this.world=t,this.cursor=0,this.keys=new Map,this.data.fill(0),t.on("block",(e,s,o)=>this.keys.set(e*Se+o,[e,o]))}detach(){this.world=null,this.keys.clear()}refresh(t,e){const s=this.world.column(t>>4,e>>4),o=((e&p-1)*p+(t&p-1))*W;if(!s||!s.ready){this.data[o]=0,this.data[o+1]=b.SOLID,this.data[o+2]=0;return}const[i,r,n]=mt(s,t&I-1,e&I-1,this.stop);this.data[o]=i,this.data[o+1]=r,this.data[o+2]=n}update(t,e,s=ye){if(!this.world)return;const o=p/2,i=Math.floor(t)-o,r=Math.floor(e)-o;this.base=[i,r];for(const[n,h]of this.keys.values())Math.abs(n-t)<o&&Math.abs(h-e)<o&&this.refresh(n,h);this.keys.clear();for(let n=0;n<s;n++){const h=this.cursor;this.cursor=(this.cursor+1)%(p*p);const l=h%p,c=h/p|0;this.refresh(i+((l-i)%p+p)%p,r+((c-r)%p+p)%p)}this.texture.needsUpdate=!0}columnAt(t,e){const[s,o]=this.base;if(t>=s&&t<s+p&&e>=o&&e<o+p){const i=((e&p-1)*p+(t&p-1))*W;return{top:this.data[i],kind:this.data[i+1],under:this.data[i+2]}}return this.scanAt(t,e)}scanAt(t,e){const s=this.world?.column(t>>4,e>>4);if(!s||!s.ready)return{top:0,kind:b.SOLID,under:0};const[o,i,r]=mt(s,t&I-1,e&I-1,this.stop);return{top:o,kind:i,under:r}}exposed(t,e,s){return e>=this.columnAt(Math.floor(t),Math.floor(s)).top-.01}dispose(){this.texture.dispose()}}const Me=8,Re=1.1,Te=.05,ht=`
uniform highp sampler2D uHeight;
vec4 columnInfo(vec3 w) {
  ivec2 c = ivec2(int(mod(floor(w.x), ${p}.0)), int(mod(floor(w.z), ${p}.0)));
  return texelFetch(uHeight, c, 0);
}
vec2 columnTop(vec3 w) { return columnInfo(w).rg; }
/**
 * 1 when a drop at w can have fallen from the open sky, 0 when a roof, an overhang or the ground above a cave stops it. A drop falls at \`fall\` blocks
 * per second and drifts sideways at \`drift\` (blocks per second, x and z), so its path to the sky is a slanted line going up and upwind. A drop in the space
 * under a roof (a cave mouth, a doorway, an eave) still counts when that line leaves the open space through the windward side and reaches the sky:
 * every sample on the line must be in the open (above the top block of its column, or in the space under the top run of blocks) and the last one in the sky.
 */
float openAlong(vec3 w, vec2 drift, float fall) {
  vec4 here = columnInfo(w);
  bool sky = w.y >= here.x;
  float speed = length(drift);
  if (speed < ${Te.toFixed(2)}) return sky ? 1.0 : 0.0;
  if (!sky && w.y >= here.z) return 0.0; // inside a solid mass
  vec2 back = -drift / speed;
  float rise = fall / speed; // blocks of height gained per block travelled upwind
  for (int i = 1; i <= ${Me}; i++) {
    float d = float(i) * ${Re.toFixed(2)};
    vec3 p = vec3(w.x + back.x * d, w.y + rise * d, w.z + back.y * d);
    vec4 c = columnInfo(p);
    sky = p.y >= c.x;
    if (!sky && p.y >= c.z) return 0.0;
  }
  return sky ? 1.0 : 0.0;
}`,m=48,y=64,vt=48,R=255,O=(a,t)=>(a%t+t)%t;function Fe(a){const t=a.rain+a.snow,e=Math.max(t,a.sand),s=a.sand>t?1:t>0?.5*a.snow/t:0;return[a.cover,e,s,a.charge].map(o=>Math.round(Math.min(1,Math.max(0,o))*R))}class ke{constructor(t){this.source=t,this.data=new Uint8Array(m*m*4),this.texture=new Yt(this.data,m,m,Kt,se),this.texture.wrapS=this.texture.wrapT=oe,this.texture.minFilter=this.texture.magFilter=ie,this.texture.needsUpdate=!0,this.sites=new Array(m*m).fill(null),this.siteCell=new Int32Array(m*m*2).fill(2147483647),this.cursor=0,this.any=0,this.anyCharge=0}reset(){this.data.fill(0),this.sites.fill(null),this.siteCell.fill(2147483647),this.cursor=0,this.any=0,this.anyCharge=0,this.texture.needsUpdate=!0}siteOfCell(t,e,s){return(this.siteCell[t*2]!==e||this.siteCell[t*2+1]!==s)&&(this.sites[t]=this.source.siteAt((e+.5)*y,(s+.5)*y),this.siteCell[t*2]=e,this.siteCell[t*2+1]=s),this.sites[t]}update(t,e,s,o=vt){const i=Math.floor(t/y)-m/2,r=Math.floor(e/y)-m/2,n=this.source.forced();for(let h=0;h<o;h++){const l=this.cursor;this.cursor=(this.cursor+1)%(m*m);const c=l%m,u=l/m|0,d=i+O(c-i,m),f=r+O(u-r,m),w=this.siteOfCell(l,d,f),A=n?Vt(n,w.cold):this.source.sample((d+.5)*y,(f+.5)*y,s,w);this.data.set(Fe(A),l*4)}if(this.texture.needsUpdate=!0,this.cursor<o){let h=0,l=0;for(let c=0;c<this.data.length;c+=4)h=Math.max(h,this.data[c+1]),l=Math.max(l,this.data[c+3]);this.any=h/R,this.anyCharge=l/R}}sampleAt(t,e){const s=(O(Math.floor(e/y),m)*m+O(Math.floor(t/y),m))*4;return{cover:this.data[s]/R,precip:this.data[s+1]/R,kind:this.data[s+2]/R,charge:this.data[s+3]/R}}fill(t,e,s){for(let o=0;o<m*m/vt;o++)this.update(t,e,s)}dispose(){this.texture.dispose()}}const z=9e3,G=6e3,P=5e3,U=1400,De=[44,30,44],Le=[40,26,40],Ce=[34,16,34],Ie=30,Y={fall:27,length:1.9,lean:16,width:1},K={fall:1.6,length:1.5,lean:19,width:2},Oe=.9,gt=[.72,.8,.92],ze=[.86,.7,.45],Pe=[.97,.99,1],X=[1.3,1.7],$e=1.5,Ne=.9,Be=.1,He=7,We=2,Ge=.3,Ue=3,Ye=.18,Ke=.3,Xe=2.5,wt=4,V=[.35,.7],Ve=.9,C=5,Zt=4,At=`
attribute vec4 seed; attribute vec2 corner;
uniform float uTime, uStrength, uLength, uWidthPx, uResY;
uniform vec3 uCentre, uBox, uVel; uniform vec2 uAspect;
varying float vAlpha;
${ht}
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
  float side = min(min(rel.x, uBox.x - rel.x) / ${C}.0, min(rel.z, uBox.z - rel.z) / ${C}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${Zt}.0;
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
}`,xt=`
uniform vec3 uColor; uniform float uLight, uAlpha;
varying float vAlpha;
void main() {
  float a = floor(vAlpha * ${wt}.0 + 0.5) / ${wt}.0;
  if (a <= 0.01) discard;
  gl_FragColor = vec4(uColor * uLight, a * uAlpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,qe=`
attribute vec4 seed;
uniform float uTime, uStrength, uScale; uniform vec3 uCentre, uBox; uniform vec2 uWind, uRes;
varying float vAlpha, vPlus;
${ht}
void main() {
  float flutter = sin(uTime * ${Xe.toFixed(2)} * (0.6 + seed.y) + seed.x * 40.0);
  float fall = (${X[0].toFixed(2)} + seed.w * ${(X[1]-X[0]).toFixed(2)}) * (1.0 + ${Ye.toFixed(2)} * flutter);
  vec3 p = seed.xyz * uBox;
  p.y -= uTime * fall;
  p.xz += uWind * uTime + vec2(sin(uTime * (0.4 + 0.5 * seed.y) + seed.x * 31.0), cos(uTime * (0.35 + 0.5 * seed.w) + seed.z * 27.0)) * ${Ne.toFixed(2)};
  vec3 low = uCentre - uBox * 0.5;
  vec3 rel = mod(p - low, uBox);
  vec3 world = low + rel;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  float visible = step(fract(seed.x * 53.1 + seed.z * 17.9), uStrength * 1.1);
  float open = openAlong(world, uWind, ${$e.toFixed(2)});
  float side = min(min(rel.x, uBox.x - rel.x) / ${C}.0, min(rel.z, uBox.z - rel.z) / ${C}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${Zt}.0;
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * open * (0.6 + 0.4 * seed.w) * (1.0 - ${Ke.toFixed(2)} * (0.5 + 0.5 * flutter));
  float px = clamp(floor(${Be.toFixed(3)} * (0.6 + 0.8 * seed.w) * uScale / -mv.z), ${We.toFixed(1)}, ${He.toFixed(1)});
  vPlus = step(fract(seed.y * 7.31), ${Ge.toFixed(2)}) * step(${Ue.toFixed(1)}, px);
  gl_PointSize = vPlus > 0.5 ? 3.0 * floor(px / 3.0) : px;
  // the flake steps from pixel to pixel: its centre is snapped to the pixel grid
  vec2 hres = uRes * 0.5, snapped = floor(gl_Position.xy / gl_Position.w * hres + 0.5) / hres;
  gl_Position.xy = snapped * gl_Position.w;
}`,Ze=`
uniform vec3 uColor; uniform float uLight;
varying float vAlpha, vPlus;
void main() {
  if (vAlpha <= 0.01) discard;
  if (vPlus > 0.5) { // a plus: the middle row and the middle column of a 3 x 3 square
    vec2 q = floor(gl_PointCoord * 3.0);
    if (q.x != 1.0 && q.y != 1.0) discard;
  }
  gl_FragColor = vec4(uColor * uLight, vAlpha * 0.9);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,je=`
attribute vec4 seed;
uniform float uTime, uStrength, uScale; uniform vec3 uCentre; uniform float uBoxXZ;
varying float vPhase, vWater, vAlpha;
${ht}
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float period = ${V[0].toFixed(2)} + ${(V[1]-V[0]).toFixed(2)} * seed.w;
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
  float side = min(min(rel.x, uBoxXZ - rel.x), min(rel.y, uBoxXZ - rel.y)) / ${C}.0;
  vAlpha = clamp(side, 0.0, 1.0) * visible * (1.0 - smoothstep(0.55, 1.0, length(w - uCentre) / (uBoxXZ * 0.5)));
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(${Ve.toFixed(2)} * uScale / -mv.z, 3.0, 40.0);
}`,Je=`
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
}`,q=a=>new S(a[0],a[1],a[2]);function yt(a){const t=new Float32Array(a*16),e=new Float32Array(a*8),s=new Uint32Array(a*6);for(let i=0;i<a;i++){const r=[Math.random(),Math.random(),Math.random(),Math.random()];[[0,-1],[0,1],[1,-1],[1,1]].forEach((n,h)=>{t.set(r,(i*4+h)*4),e.set(n,(i*4+h)*2)}),s.set([i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2],i*6)}const o=new lt;return o.setAttribute("position",new _(new Float32Array(a*12),3)),o.setAttribute("seed",new _(t,4)),o.setAttribute("corner",new _(e,2)),o.setIndex(new _(s,1)),o}function St(a){const t=new Float32Array(a*4).map(Math.random),e=new lt;return e.setAttribute("position",new _(new Float32Array(a*3),3)),e.setAttribute("seed",new _(t,4)),e}class Qe{constructor(t,e){const s={value:e},o=(r,n,h)=>new nt({vertexShader:r,fragmentShader:n,transparent:!0,depthWrite:!1,uniforms:{uHeight:s,uTime:{value:0},uCentre:{value:new S},uStrength:{value:0},uLight:{value:1},...h}}),i=(r,n,h)=>({uBox:{value:new S(...r)},uVel:{value:new S(0,-h.fall,0)},uLength:{value:h.length},uWidthPx:{value:h.width},uResY:{value:540},uAspect:{value:new B(1.78,1)},uColor:{value:q(n)},uAlpha:{value:Oe}});this.rain=new N(yt(z),o(At,xt,i(De,gt,Y))),this.sand=new N(yt(P),o(At,xt,{...i(Ce,ze,K),uAlpha:{value:.75}})),this.snow=new ut(St(G),o(qe,Ze,{uBox:{value:new S(...Le)},uWind:{value:new B},uRes:{value:new B(960,540)},uScale:{value:600},uColor:{value:q(Pe)}})),this.splash=new ut(St(U),o(je,Je,{uBoxXZ:{value:Ie},uScale:{value:600},uColor:{value:q(gt)}})),this.parts=[this.rain,this.sand,this.snow,this.splash];for(const[r,n]of[[this.rain,4],[this.sand,4],[this.snow,4],[this.splash,4]])r.frustumCulled=!1,r.visible=!1,r.renderOrder=n,t.add(r);this.rainMax=z,this.sandMax=P}update(t){const e=(n,h,l,c)=>{n.visible=h>.005;const u=n.material.uniforms;return u.uTime.value=t.time,u.uCentre.value.set(t.centre[0],t.centre[1],t.centre[2]),u.uStrength.value=h,u.uLight.value=t.light,n.geometry.index?n.geometry.setDrawRange(0,Math.floor(Math.min(l,c*t.density))*6):n.geometry.setDrawRange(0,Math.floor(Math.min(l,c*t.density))),u},s=e(this.rain,t.rain,z,z/2);s.uVel.value.set(t.wind[0]*Y.lean,-27,t.wind[1]*Y.lean),s.uResY.value=t.resY,s.uAspect.value.set(t.aspect,1);const o=e(this.sand,t.sand,P,P/2);o.uVel.value.set(t.wind[0]*K.lean,-1.6,t.wind[1]*K.lean),o.uResY.value=t.resY,o.uAspect.value.set(t.aspect,1);const i=e(this.snow,t.snow,G,G/2);i.uWind.value.set(t.wind[0]*3,t.wind[1]*3),i.uScale.value=t.resY*.9,i.uRes.value.set(t.resY*t.aspect,t.resY);const r=e(this.splash,t.rain,U,U/2);r.uScale.value=t.resY*.9}dispose(){for(const t of this.parts)t.removeFromParent(),t.geometry.dispose(),t.material.dispose()}}const ts=380,es=22,ss=.45,_t=.01,at=105,os=120,is=38,as=.3,bt=4,Et=5,Mt=[150,480],Rt=9,Tt=70,rs=1400,ns=520,ls=300,hs=2.6,cs=7,us=.73,ds=.075,M=["1.0, 0.18, 0.18","1.0, 0.5, 0.12","1.0, 0.9, 0.2","0.25, 0.85, 0.3","0.2, 0.75, 0.95","0.3, 0.35, 0.95","0.6, 0.25, 0.85"],fs=`
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,ps=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform sampler2D uMap;
uniform vec3 uCam, uFlashDir;
uniform float uMapInv, uTime, uFlash, uPrecipAny, uClouds, uRainbow, uStormDark, uDay, uUnder;
in vec3 vDir;
${ce}
${ue}

float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
float cloudDensity(vec2 cell) { vec2 c = cell * ${ss.toFixed(2)}; return vnoise(c * 0.17) * 0.55 + vnoise(c * 0.43 + 5.0) * 0.3 + hash21(cell) * 0.15; }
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
  if (d.y > 0.02 && uClouds > 0.5) {
    float reach = ${(m*y*.42).toFixed(1)};
    float r = min(${os.toFixed(1)} * horiz / d.y, reach);
    vec4 m = mapAt(uCam.xz + dir * r);
    vec2 p = d.xz / (d.y + 0.12) * 0.9 + vec2(uTime * ${_t}, uTime * ${_t} * 0.4);
    vec2 cell = floor(p * ${es.toFixed(1)});
    float thr = 0.97 - 0.88 * m.r;
    float dens = cloudDensity(cell);
    float here = step(thr, dens);
    float thick = smoothstep(thr, thr + 0.2, dens);
    float shadowed = step(thr, cloudDensity(cell + floor(normalize(uSunDir.xz + 1e-4) * 1.5 + 0.5)));
    vec3 lit = mix(vec3(1.0), uHorizon * 1.4 + 0.1, uDusk * 0.6);
    vec3 shade = mix(lit * vec3(0.72, 0.78, 0.92), uZenith * 2.0, 0.15);
    vec3 c = mix(lit, shade, shadowed * 0.85);
    // rain clouds are dark grey, storm clouds darker still, thick parts darkest
    float dark = clamp(m.g * 0.85 + m.a * 0.5 + uStormDark + ${as.toFixed(2)} * smoothstep(0.55, 1.0, m.r), 0.0, 1.0);
    dark = floor(dark * ${bt.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${bt.toFixed(1)}; // a few grey levels, dithered: pixels, not a smooth gradient
    c = mix(c, vec3(0.34, 0.36, 0.42) * (1.0 - 0.45 * thick), dark);
    // lightning lights the clouds: everywhere a little, strongly toward the strike
    float flash = uFlash * (0.35 + 1.4 * pow(max(dot(d, uFlashDir), 0.0), 5.0));
    cloudCol = c * k + vec3(0.72, 0.8, 1.0) * flash * (0.4 + 0.6 * dens);
    cloudA = here * smoothstep(0.03, 0.2, d.y) * mix(0.96, 0.6, uNight);
  }

  // ---- shafts: rain, snow or dust far away, seen as grey curtains with falling streaks (near to far, each over the farther ones)
  if (uPrecipAny > 0.01 && d.y > -0.2) {
    float tanE = d.y / horiz;
    float az = atan(d.x, -d.z), el = atan(tanE);
    float groundRel = ${is.toFixed(1)} - uCam.y, baseRel = ${at.toFixed(1)} - uCam.y;
    float column = floor(az * ${ns.toFixed(1)});
    float row = floor((el * ${ls.toFixed(1)} + uTime * ${hs.toFixed(1)} * 60.0 * (0.6 + 0.8 * hash21(vec2(column, 1.0)))) / ${cs.toFixed(1)});
    float streak = step(0.58, hash21(vec2(column, row)));
    for (int i = 0; i < ${Rt}; i++) {
      float f = (float(i) + 0.5) / ${Rt}.0;
      float r = ${Tt.toFixed(1)} * pow(${(rs/Tt).toFixed(3)}, f);
      vec4 m = mapAt(uCam.xz + dir * r);
      float torus = 1.0 - smoothstep(0.6, 1.0, r * uMapInv * 2.0);
      float h = tanE * r;
      float inside = smoothstep(groundRel, groundRel + 8.0, h) * (1.0 - smoothstep(baseRel - 30.0, baseRel, h));
      float dust = step(0.75, m.b);
      float far = smoothstep(${Mt[0].toFixed(1)}, ${Mt[1].toFixed(1)}, r); // the particles around the camera draw the near rain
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
    float x = (ang - ${us.toFixed(3)}) / ${ds.toFixed(3)} + 0.5;
    if (x > 0.0 && x < 1.0) {
      int band = int(floor(x * 7.0));
      vec3 bc = band == 0 ? vec3(${M[0]}) : band == 1 ? vec3(${M[1]}) : band == 2 ? vec3(${M[2]}) : band == 3 ? vec3(${M[3]}) : band == 4 ? vec3(${M[4]}) : band == 5 ? vec3(${M[5]}) : vec3(${M[6]});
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
  float aq = floor(a * ${Et.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${Et.toFixed(1)}; // ordered dither: everything is drawn in whole pixels
  if (aq <= 0.0) discard;
  outColor = vec4(premult / a, aq);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class ms{constructor(t,e,s){this.uniforms={...e,uMap:{value:s},uCam:{value:new S},uFlashDir:{value:new S(0,1,0)},uMapInv:{value:1/(m*y)},uFlash:{value:0},uPrecipAny:{value:0},uClouds:{value:1},uRainbow:{value:0},uStormDark:{value:0}},this.material=new nt({glslVersion:re,vertexShader:fs,fragmentShader:ps,side:ae,transparent:!0,depthWrite:!1,depthTest:!0,uniforms:this.uniforms}),this.mesh=new N(new ne(ts,32,16),this.material),this.mesh.frustumCulled=!1,this.mesh.renderOrder=-5,t.add(this.mesh)}update(t){const e=this.uniforms;this.mesh.position.set(t.camera[0],t.camera[1],t.camera[2]),e.uCam.value.set(t.camera[0],t.camera[1],t.camera[2]),e.uFlash.value=t.flash,e.uFlashDir.value.set(t.flashDir[0],t.flashDir[1],t.flashDir[2]),e.uPrecipAny.value=t.precipAny,e.uClouds.value=t.clouds?1:0,e.uRainbow.value=t.rainbow,e.uStormDark.value=t.stormDark}setVisible(t){this.mesh.visible=t}dispose(){this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.material.dispose()}}const vs=6,gs=.2,ws=.62,As=3,Z=[.25,.8],xs=.28,Ft=.5,ys=.35,Ss=.008,_s=.45,bs=.3,Es=.65,Ms=.25,kt=[[0,.07,.8],[.07,.13,.12],[.13,.26,1],[.26,.55,.35]],Rs=.55,Ts=4,Fs=`
attribute float side;
varying float vSide;
void main() { vSide = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,ks=`
uniform float uAlpha;
varying float vSide;
void main() {
  // three hard steps across the ribbon (white core, blue glow, faint halo): pixel style, no smooth falloff
  float edge = abs(vSide);
  float core = step(edge, ${bs.toFixed(2)});
  float glow = step(edge, ${Es.toFixed(2)});
  vec3 c = mix(vec3(0.45, 0.6, 1.0), vec3(1.0), core) * 3.2;
  gl_FragColor = vec4(c, uAlpha * mix(${Ms.toFixed(2)}, mix(0.6, 1.0, core), glow));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;function jt(a,t,e,s=vs){let o=[t,e],i=gs;for(let r=0;r<s;r++){const n=[];for(let h=0;h<o.length-1;h++){const l=o[h],c=o[h+1],u=Math.hypot(c[0]-l[0],c[1]-l[1],c[2]-l[2]),d=[(l[0]+c[0])/2+(a()-.5)*2*i*u,(l[1]+c[1])/2,(l[2]+c[2])/2+(a()-.5)*2*i*u];n.push(l,d)}n.push(o[o.length-1]),o=n,i*=ws}return o}function Ds(a,t,e){const s=[];for(let o=0;o<e;o++){const i=Math.floor((Z[0]+a()*(Z[1]-Z[0]))*(t.length-1)),r=t[i],n=(t[0][1]-t[t.length-1][1])*xs*(.5+a()*.5),h=a()*Math.PI*2,l=[r[0]+Math.cos(h)*n*Ft,r[1]-n,r[2]+Math.sin(h)*n*Ft];s.push(jt(a,r,l,4))}return s}function Ls(a){for(const[t,e,s]of kt)if(a>=t&&a<e)return a>=kt[3][0]?s*(1-(a-t)/(e-t)):s;return 0}function Cs(a,t){const e=a.reduce((n,h)=>n+h.length-1,0),s=new Float32Array(e*12),o=new Float32Array(e*4),i=new Uint32Array(e*6);let r=0;return a.forEach((n,h)=>{for(let l=0;l<n.length-1;l++,r++){const c=n[l],u=n[l+1],d=[u[0]-c[0],u[1]-c[1],u[2]-c[2]],f=[(c[0]+u[0])/2-t[0],(c[1]+u[1])/2-t[1],(c[2]+u[2])/2-t[2]],w=Math.hypot(...f)||1,A=(ys+Ss*w)*(h===0?1:_s)/2;let g=d[1]*f[2]-d[2]*f[1],x=d[2]*f[0]-d[0]*f[2],v=d[0]*f[1]-d[1]*f[0];const T=Math.hypot(g,x,v)||1;g=g/T*A,x=x/T*A,v=v/T*A,s.set([c[0]-g,c[1]-x,c[2]-v,c[0]+g,c[1]+x,c[2]+v,u[0]-g,u[1]-x,u[2]-v,u[0]+g,u[1]+x,u[2]+v],r*12),o.set([-1,1,-1,1],r*4),i.set([r*4,r*4+1,r*4+2,r*4+1,r*4+3,r*4+2],r*6)}}),{position:s,side:o,index:i}}class Is{constructor(t){this.scene=t,this.bolts=[],this.flash=0,this.flashDir=[0,1,0]}strike(t,e,s,o,i=Math.random){const r=[t[0]+(i()-.5)*30,e,t[2]+(i()-.5)*30],n=jt(i,r,t),{position:h,side:l,index:c}=Cs([n,...Ds(i,n,As)],s),u=new lt;u.setAttribute("position",new _(h,3)),u.setAttribute("side",new _(l,1)),u.setIndex(new _(c,1));const d=new nt({vertexShader:Fs,fragmentShader:ks,transparent:!0,depthWrite:!1,blending:he,side:le,uniforms:{uAlpha:{value:1}}}),f=new N(u,d);f.frustumCulled=!1,f.renderOrder=5,this.scene.add(f),this.bolts.length>=Ts&&this.remove(this.bolts[0]);const w=[t[0]-s[0],t[1]-s[1],t[2]-s[2]],A=Math.hypot(...w)||1;this.bolts.push({mesh:f,age:0,strength:o,center:t,dir:w.map(g=>g/A)})}update(t){let e=0;for(const s of[...this.bolts]){if(s.age+=t,s.age>=Rs){this.remove(s);continue}const o=Ls(s.age);s.mesh.material.uniforms.uAlpha.value=o,o*s.strength>e&&(e=o*s.strength,this.flashDir=s.dir)}this.flash=e}remove(t){t.mesh.removeFromParent(),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.bolts=this.bolts.filter(e=>e!==t)}clear(){for(const t of[...this.bolts])this.remove(t);this.flash=0}}const Os=.7,zs=.9,Dt=.38,Ps=.45,j=[.78,.55,.3],$s=.8,Ns=.55,J=[.82,.86,.92],Q=.3,Bs=[.74,.78,.82],Hs=.6,Ws=.55,L={rain:.42,snow:.55,blizzard:.65,sand:.8,fog:.72},Gs=.16,Lt=.22,Us=.25,Ys=.2,Ks=34,Xs=60;function Vs(a,t){const e=E(Math.max(t.cover*Os,t.rain,t.snow*zs),0,1);let s=qt(a,e);const o=(i,r,n)=>{const h=(i.x+i.y+i.z)/3*1.6;return i.clone().lerp(new S(r[0]*h,r[1]*h,r[2]*h),n)};if(t.charge>0&&(s={...s,zenith:s.zenith.clone().multiplyScalar(1-Dt*t.charge),horizon:s.horizon.clone().multiplyScalar(1-Dt*.7*t.charge),lightColor:s.lightColor.clone().multiplyScalar(1-Ps*t.charge),skyAmb:s.skyAmb.clone().multiplyScalar(1-.3*t.charge)}),t.snow>0&&(s={...s,zenith:o(s.zenith,J,Q*t.snow),horizon:o(s.horizon,J,Q*t.snow),skyAmb:o(s.skyAmb,J,Q*t.snow)}),t.sand>0){const i=$s*t.sand;s={...s,zenith:o(s.zenith,j,i),horizon:o(s.horizon,j,i),skyAmb:o(s.skyAmb,j,i),sunColor:s.sunColor.clone().multiplyScalar(1-Ns*t.sand),lightColor:s.lightColor.clone().multiplyScalar(1-.35*t.sand).multiply(new S(1,.86,.62).lerp(new S(1,1,1),1-t.sand))}}return t.fog>0&&(s={...s,horizon:o(s.horizon,Bs,Hs*t.fog),sunColor:s.sunColor.clone().multiplyScalar(1-Ws*t.fog),lightColor:s.lightColor.clone().multiplyScalar(1-.3*t.fog)}),s}function qs(a){const t=a.snow*E((a.wind-.5)*2,0,1),e=1-(1-L.rain*a.rain)*(1-L.snow*a.snow)*(1-L.blizzard*t)*(1-L.sand*a.sand)*(1-L.fog*a.fog);return E(1-e,Gs,1)}function Zs(a){return{mist:E(Lt+Us*a.rain+Ys*a.snow+(1-Lt)*a.fog,0,1),top:Xt(Ks,Xs,a.fog)}}const tt=[7,17],js=.3,Js=1,Qs=.25,to=.5,Jt=80,eo=9,Ct=2,so=16,oo=4,et=[1,.5,.12],F=[16,6],io=1.5,ao=.3,ro=45,no=16,lo=64,st=1,ho=new Set(["gnome","fluffback","sheep","horse","deer","goat","dog","cat"]),co=Uint8Array.from(k,a=>!a.key.includes("~")&&(a.leaf||/(^|_)(log|planks)(_|$)|^thatch|^fluff_|^dry_brush$|^tallgrass$|^fern$|^reed$|^hangvine$|^berry_bush$|^crop_/.test(a.key))?1:0),It=a=>a>0&&co[a]===1,rt=[[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]],uo=(a,t,e,s)=>rt.some(([o,i,r])=>{const n=a.getBlock(t+o,e+i,s+r);return n>0&&k[n].liquid==="water"});class fo{constructor(t){this.g=t,this.map=new Map,this.clock=0,this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}clear(){this.map.clear(),this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}get count(){return this.map.size}ignite(t,e,s){const o=`${t},${e},${s}`,i=this.g.world.getBlock(t,e,s);return this.map.has(o)||!It(i)?!1:(this.map.set(o,{key:o,x:t,y:e,z:s,age:0,seen:this.clock,life:tt[0]+Math.random()*(tt[1]-tt[0])}),this.g.sound("fuse",t+.5,e+.5,s+.5,{volume:.4}),!0)}update(t,e){this.clock+=t,this.cursor>=this.queue.length&&(this.queue=[...this.map.keys()],this.cursor=0);const s=this.g.player.body,o=performance.now();for(;this.cursor<this.queue.length;){const i=this.queue[this.cursor++],r=this.map.get(i);if(r&&Math.hypot(r.x-s.x,r.z-s.z)<=Jt&&(this.step(r,i,this.clock-r.seen,e),r.seen=this.clock,performance.now()-o>Js))break}}step(t,e,s,o){const i=this.g.world,r=i.getBlock(t.x,t.y,t.z);if(!It(r)){this.map.delete(e);return}if(uo(i,t.x,t.y,t.z)){this.putOut(t,e);return}t.age+=s;const n=o(t.x+.5,t.y+1,t.z+.5);if(n>.05&&Math.random()<s*n*to){this.putOut(t,e);return}if(this.emit(t,s),t.age>1.5&&Math.random()<s*js){const[h,l,c]=rt[Math.floor(Math.random()*rt.length)];this.ignite(t.x+h,t.y+l,t.z+c)}t.age>=t.life&&this.burnAway(t,e)}emit(t,e){const s=this.g.particles;for(let o=Math.floor(e*so+Math.random());o>0;o--)s.add([t.x+Math.random(),t.y+.4+Math.random()*.6,t.z+Math.random()],[(Math.random()-.5)*.6,1.1+Math.random(),(Math.random()-.5)*.6],[et[0],et[1]+Math.random()*.4,et[2]],.12+Math.random()*.08,.5+Math.random()*.4,-1.5);for(let o=Math.floor(e*oo+Math.random());o>0;o--)s.add([t.x+Math.random(),t.y+1+Math.random()*.5,t.z+Math.random()],[.2,.9,.1],[.3,.3,.32],.2+Math.random()*.12,1.4+Math.random(),-.4)}burnAway(t,e){this.g.world.setBlock(t.x,t.y,t.z,0,!1),this.g.sim?.notify(t.x,t.y,t.z),this.g.particles.chips(t.x,t.y,t.z,[.12,.1,.1],8,2),this.map.delete(e)}putOut(t,e){this.g.particles.burst([t.x+.5,t.y+.8,t.z+.5],[.75,.78,.8],6,.8,.18,.9,-.5),this.g.sound("steam_hiss",t.x+.5,t.y+.5,t.z+.5,{volume:.35}),this.map.delete(e)}lights(t){if(this.clock>=this.litAt+Qs||this.clock<this.litAt){this.litAt=this.clock;const e=[];for(const s of this.map.values()){const o=(s.x-t[0])**2+(s.z-t[2])**2;e.length===Ct&&o>=e[e.length-1][0]||(e.push([o,s]),e.sort((i,r)=>i[0]-r[0]),e.length>Ct&&e.pop())}this.lit=e.map(([,s])=>s)}return this.lit.filter(e=>this.map.get(e.key)===e).map(e=>[e.x+.5,e.y+.7,e.z+.5,eo*(.8+.2*Math.sin(e.age*17+e.x))])}}class po{constructor(t){this.g=t,this.timer=0,this.doused=new Map}clear(){this.doused.clear(),this.timer=0}update(t,e,s,o){if(this.timer-=t,this.timer>0)return;this.timer=io;const i=this.g,r=i.world,n=i.player.body;if(e>ao){const h=Math.floor(n.x),l=Math.floor(n.y),c=Math.floor(n.z);for(let u=l-F[1];u<=l+F[1];u++)for(let d=c-F[0];d<=c+F[0];d++)for(let f=h-F[0];f<=h+F[0];f++)r.getBlock(f,u,d)!==D.campfire||!o(f+.5,u+1,d+.5)||(r.setBlock(f,u,d,D.basalt_slab,!1),this.doused.set(`${f},${u},${d}`,{x:f,y:u,z:d,since:s}),i.particles.burst([f+.5,u+.6,d+.5],[.8,.82,.85],10,1.1,.2,1.1,-.6),i.sound("steam_hiss",f+.5,u+.5,d+.5,{volume:.6}))}for(const[h,l]of this.doused){const c=r.getBlock(l.x,l.y,l.z);if(c!==D.basalt_slab&&c!==-1){this.doused.delete(h);continue}c===D.basalt_slab&&e<.05&&s-l.since>ro&&(r.setBlock(l.x,l.y,l.z,D.campfire,!1),i.particles.burst([l.x+.5,l.y+.5,l.z+.5],[1,.6,.2],8,1.2,.12,.7,-1),this.doused.delete(h))}}}function mo(a,t,e,s,o=Math.random){const i=(l,c,u)=>{const d=a.getBlock(l,c,u);return d===0||d>0&&!k[d].solid&&k[d].liquid===null},r=(l,c,u)=>{const d=a.getBlock(l,c,u);return d>0&&k[d].solid};let n=null,h=1/0;for(let l=0;l<lo;l++){const c=o()*Math.PI*2,u=2+Math.sqrt(o())*(no-2),d=Math.floor(e.x+Math.cos(c)*u),f=Math.floor(e.z+Math.sin(c)*u),w=t.columnAt(d,f);if(w.top<e.y+3||w.kind===b.WATER||s&&w.kind===b.LEAF)continue;let A=null;for(let v=Math.floor(e.y)+2;v>=Math.floor(e.y)-3;v--)if(r(d,v-1,f)&&i(d,v,f)&&i(d,v+1,f)){A=v;break}if(A===null||w.top<A+3)continue;const g=Math.hypot(d+.5-e.x,f+.5-e.z);if(g>=h)continue;let x=!0;for(let v=1;v*st<g&&x;v++){const T=Math.floor(e.x+(d+.5-e.x)*v*st/g),ct=Math.floor(e.z+(f+.5-e.z)*v*st/g);x=i(T,Math.floor(e.y),ct)&&i(T,Math.floor(e.y)+1,ct)}x&&(n=[d+.5,f+.5],h=g)}return n}function vo(a,t){const e=a.world,s=a.weather.heightmap,o=a.player.body;for(const i of a.mobs.list){if(!ho.has(i.kind)||Math.hypot(i.body.x-o.x,i.body.z-o.z)>Jt)continue;if(!t){i.shelter&&(i.home=i.homeBase,i.shelter=!1);continue}const r=s.columnAt(Math.floor(i.body.x),Math.floor(i.body.z));if(i.body.y+2<r.top&&r.kind!==b.WATER)continue;const n=mo(e,s,i.body,i.kind==="gnome");n&&(i.homeBase??=i.home,i.home=n,i.shelter=!0,i.state="idle",i.timer=0)}}const ot=["cover","rain","snow","sand","fog","charge","wind","windX","windZ"],go=.5,wo=.25,Ao=12,xo=160,yo=20,Ot=.004,So=3,_o=.15,bo=90,Eo=.03,Mo=150,zt=.2,Ro=1,Pt=[3,32],To=.6,Fo=1/15,$t=240,ko=.7,Do=.3,Nt=.08,it=[.4,1.2],Lo=[24,520],Co=700,Io=.22,Oo=.4,zo=[24,160],$=6,Bt=3,Po=.3,$o=1.2,No=48,Bo=220,Ho=220,Wo=2,Go=.3,Uo=.55,Yo=.5,Ko=.5,Xo=150,Vo=-Math.PI/2,qo=.8,Ht=[.9,2.3],Zo=.15,jo=.5,Wt={x:.8,z:.6,strength:.12,gust:0,vector:[.096,.072]},Gt=[.7,2.6],Ut=.25;function Qt(a){return Math.asin(Math.sin(a*Math.PI*2))*180/Math.PI}function Jo(a){const t=Qt(a);return t>=Pt[0]&&t<=Pt[1]}class ni{constructor(t){const e=t.renderer;this.g=t,this.heightmap=new Ee,this.map=new ke({sample:(s,o,i,r)=>this.model.sample(s,o,i,r),siteAt:(s,o)=>this.siteAt(s,o,null),forced:()=>this.forced}),this.precip=new Qe(e.scene,this.heightmap.texture),this.live=de(e),this.dome=new ms(e.scene,e.uniforms,this.map.texture),this.bolts=new Is(e.scene),this.dome.setVisible(!1),this.fires=new fo(t),this.campfires=new po(t),this.windGainBase=1,this.cost=0,this.running=!1,this.reset()}reset(){this.model=ft(0),this.t=0,this.seed=0,this.forced=null,this.clock={t:0,tod:0},this.site={humid:0,cold:0,arid:0,harbour:0,biome:0},this.local=Object.fromEntries(ot.map(t=>[t,0])),this.local.windX=1,this.wind={...Wt,vector:[...Wt.vector]},this.damp=0,this.puddle=0,this.rainbow=0,this.rainbowFor=0,this.peakRain=0,this.siteTimer=0,this.strikeTimer=1,this.shelterTimer=0,this.fires.clear(),this.campfires.clear(),this.bolts.clear(),this.heightmap.detach(),this.map.reset()}get active(){const t=this.g;return this.running&&t.settings.weather!==!1&&!t.ages?.id&&!t.backdrop&&t.deepShare<1}start(t={}){const e=this.g;this.reset(),this.seed=fe(e.seed),this.model=ft(this.seed,(t.fronts??[]).map(o=>({...o}))),this.model.state.calm=t.calm??0,this.t=t.t??pe(me(this.seed,77,0,0))*So*ve,this.forced=t.forced??null,this.heightmap.attach(e.world),this.running=!0,this.refreshClock();const s=e.player.body;this.site=this.siteAt(s.x,s.z,s.y),this.map.fill(s.x,s.z,this.clock),this.snap(),t.go&&this.go(t.go)}stop(){this.running=!1,this.reset(),this.hide()}toJSON(){return{t:Math.round(this.t),forced:this.forced,fronts:this.model.fronts,calm:this.model.state.calm}}siteAt(t,e,s){const o=this.g.world.terrain.profile(Math.floor(t),Math.floor(e));return ge(o,s??o.h??dt+4)}refreshClock(){this.clock.t=this.t,this.clock.tod=this.g.timeOfDay}fieldsAt(t,e,s){if(!this.forced)return this.model.sample(t,e,this.clock,s);const[o,i]=we(this.seed,this.t,t,e);return{...Vt(this.forced,s.cold),windX:o,windZ:i}}snap(){const t=this.g.player.body,e=this.fieldsAt(t.x,t.z,this.site);for(const s of ot)this.local[s]=e[s]}get kind(){return Ae(this.local,this.site.harbour)}set(t){if(t==="auto")this.forced=null;else if(pt.includes(t))this.forced=t;else throw new Error(`weather: unknown kind "${t}" (use ${pt.join(", ")} or auto)`);this.map.reset(),this.map.fill(this.g.player.body.x,this.g.player.body.z,this.clock),this.snap()}addFront({radius:t=320,seconds:e=120,distance:s=700,bearing:o=Math.random()*Math.PI*2,boost:i=.9,charge:r=1}={}){const n=this.g.player.body,h=s/e,l={x:n.x+Math.cos(o)*s,z:n.z+Math.sin(o)*s,vx:-Math.cos(o)*h,vz:-Math.sin(o)*h,radius:t,t0:this.t,boost:i,charge:r};return this.model.fronts.push(l),l}go(t){if(t!=="front"){this.set(t);return}this.set("auto"),this.model.fronts.length=0,this.model.state.calm=Ko,this.addFront({seconds:Xo,bearing:Vo}),this.snap()}forceRainbow(){this.rainbowFor=$t}status(){const t=this.local,e=s=>s.toFixed(2);return`${xe[this.kind]}${this.forced?" (forced)":""}: cover ${e(t.cover)} rain ${e(t.rain)} snow ${e(t.snow)} dust ${e(t.sand)} fog ${e(t.fog)} charge ${e(t.charge)} wind ${e(t.wind)}; ground damp ${e(this.damp)} puddles ${e(this.puddle)}; fires ${this.fires.count}; ${this.cost.toFixed(2)} ms/frame`}hide(){this.precip.update({time:0,centre:[0,0,0],rain:0,snow:0,sand:0,wind:[0,0],light:1,density:1,resY:540,aspect:1}),this.dome.setVisible(!1),this.live.wetness.set(0,0),this.live.rainNow.value=0,this.live.windGain.value=1,this.bolts.clear()}update(t){if(!this.active){this.shown&&(this.hide(),this.shown=!1);return}const e=performance.now(),s=this.g,o=s.player.body,i=this.local;this.shown=!0,this.t+=t,this.refreshClock(),this.siteTimer-=t,this.siteTimer<=0&&(this.site=this.siteAt(o.x,o.z,o.y),this.siteTimer=wo);const r=this.fieldsAt(o.x,o.z,this.site),n=1-Math.exp(-t*go);for(const l of ot)i[l]+=(r[l]-i[l])*n;const h=i.rain+i.snow+i.sand>Ot;this.heightmap.update(o.x,o.z,h?xo:Ao),this.map.update(o.x,o.z,this.clock,yo),this.updateGround(t),this.updateRainbow(t),this.updateLightning(t),this.updateEffects(t),this.cost+=(performance.now()-e-this.cost)*.05}updateGround(t){const e=this.local,s=H(this.g.timeOfDay).day,o=e.rain>Ot,i=(1+Ro*s)*t;this.damp=E(this.damp+(o?e.rain*_o*t:-i/bo)-e.snow*zt*t,0,1),this.puddle=E(this.puddle+(o?e.rain*Eo*t:-i/Mo)-e.snow*zt*t*.5,0,1),this.live.wetness.set(this.damp,this.puddle),this.live.rainNow.value=e.rain}updateRainbow(t){const e=this.local,s=this.g.timeOfDay;this.peakRain=Math.max(this.peakRain,e.rain),this.peakRain>Do&&e.rain<Nt&&(Jo(s)&&Math.random()<To&&(this.rainbowFor=$t),this.peakRain=0),this.rainbowFor=Math.max(0,this.rainbowFor-t);const o=this.rainbowFor>0&&e.cover<ko&&e.rain<Nt&&Qt(s)>0?1:0;this.rainbow=E(this.rainbow+(o>this.rainbow?Fo:-.011111111111111112)*t,0,1)}updateLightning(t){if(this.bolts.update(t),this.strikeTimer-=t,this.strikeTimer>0||(this.strikeTimer=it[0]+Math.random()*(it[1]-it[0]),this.map.anyCharge<.05&&this.local.charge<.05))return;const e=this.g,s=e.player.body,o=Math.random()<Oo,[i,r]=o?zo:Lo,n=Math.random()*Math.PI*2,h=i+Math.sqrt(Math.random())*(r-i),l=s.x+Math.cos(n)*h,c=s.z+Math.sin(n)*h,u=this.map.sampleAt(l,c);Math.random()>u.charge*u.precip*Io*4||u.kind>.25||this.strike(l,c)}strike(t,e){const s=this.g,o=s.player.body;let i=Math.floor(t),r=Math.floor(e),n=this.heightmap.scanAt(i,r).top;for(let c=-$;c<=$;c+=Bt)for(let u=-$;u<=$;u+=Bt){const d=this.heightmap.scanAt(Math.floor(t)+u,Math.floor(e)+c).top;d>n&&(n=d,i=Math.floor(t)+u,r=Math.floor(e)+c)}const h=n>0?n:dt+2,l=Math.hypot(i-o.x,r-o.z);if(!(l>Co)&&(this.bolts.strike([i+.5,h,r+.5],at,s.player.eye,1/(1+(l/Ho)**2)),s.sfxWire.thunder(i+.5,h,r+.5),n>0&&!s.net.running&&Math.random()<Po*(1-this.local.rain*.6))){for(const[c,u,d]of[[0,-1,0],[0,0,0],[1,-1,0],[-1,-1,0],[0,-1,1],[0,-1,-1]])if(this.fires.ignite(i+c,h+u,r+d))break}}updateEffects(t){const e=this.g,s=this.local,o=e.renderer,i=H(e.timeOfDay).day,r=o.gl.getDrawingBufferSize(o.sizeScratch),n=this.wind=Qo(s,this.t),[h,l]=[n.x,n.z];this.precip.update({time:this.t,centre:e.player.eye,rain:s.rain,snow:s.snow,sand:s.sand,wind:n.vector,light:Ut+(1-Ut)*i,density:e.settings.weatherParticles??1,resY:r.y,aspect:r.x/r.y}),this.dome.setVisible(!0),this.dome.update({camera:e.player.eye,flash:this.bolts.flash,flashDir:this.bolts.flashDir,precipAny:Math.max(this.map.any,s.rain,s.snow,s.sand),clouds:e.settings.clouds!==!1,rainbow:this.rainbow,stormDark:s.charge}),o.uniforms.uWindDir.value.set(h,l),this.live.windGain.value=Xt(Gt[0],Gt[1],n.strength);const c=e.soundscape;Math.abs(s.rain-(this.soundSent??-1))>.02&&(c.rain=s.rain,this.soundSent=s.rain),e.sim.growSpeed=1+qo*s.rain,!e.net.running&&(this.fires.update(t,(u,d,f)=>this.heightmap.exposed(u,d,f)?s.rain:0),this.campfires.update(t,s.rain,this.t,(u,d,f)=>this.heightmap.exposed(u,d,f)),this.shelterTimer-=t,this.shelterTimer<=0&&(this.shelterTimer=Wo,vo(e,s.rain>Go||s.snow>Uo||s.sand>Yo)))}renderArgs(t,e){if(!this.active)return{};const s=this.local,o=this.g.landmarkWeather.gloom,i=Zs(s);this.g.renderer.uniforms.uMistLevel.value=i.top;const r=this.bolts.flash;return{sky:Vs(qt(H(t),o),s),fogScale:qs(s)*(1-.45*o),mist:i.mist,brightness:e*(1+$o*r),clouds:!1}}lights(t){if(!this.active)return[];const e=this.fires.lights(t);for(const s of this.bolts.bolts){const o=s.mesh.material.uniforms.uAlpha.value,i=s.center;i&&Math.hypot(i[0]-t[0],i[2]-t[2])<Bo&&o>.05&&e.push([i[0],i[1]+at*.1,i[2],No*o])}return e}dispose(){this.precip.dispose(),this.dome.dispose(),this.bolts.clear(),this.heightmap.dispose(),this.map.dispose()}}function Qo(a,t){const[e,s]=ti(a.windX,a.windZ),o=(Math.sin(t*Ht[0])+Math.sin(t*Ht[1]+1.7))/2,i=E(a.wind*(1+(Zo+jo*a.charge)*o),0,1);return{x:e,z:s,strength:i,gust:o,vector:[e*i,s*i]}}const ti=(a,t)=>{const e=Math.hypot(a,t);return e<1e-6?[1,0]:[a/e,t/e]};export{ni as Weather,Jo as rainbowLight,Qt as sunElevation,Qo as windNow};
