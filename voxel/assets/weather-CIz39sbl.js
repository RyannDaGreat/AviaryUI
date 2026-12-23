import{h as Ut,k as Kt,a8 as Qt,N as te,b as ee,J as se,a as oe,e as O,B as S,d as P,V as _,a9 as ie,S as nt,r as lt,x as ae,G as re,y as ne,aa as le,a7 as he}from"./three-DIEJbLZZ.js";import{C as z,f as D,i as ce,j as de,p as ue,k as fe,S as pe,a as me,N as ve,l as ge,m as Yt,n as E,I as L,o as we,q as Ae,r as xe,t as ye,v as Se,w as dt,s as H}from"./index-BMbiY0WF.js";import{f as Xt,c as ut,D as _e,s as be,w as Ee,k as Me,K as ft,a as Re}from"./model-BErVCaz2.js";import{overcastSky as Vt}from"./weather-Cs4ICT08.js";import"./vendor-R-ObxCGt.js";import"./runtime-GS1AFLSG.js";const p=64,G=4,Te=160,ke=1<<20,b={SOLID:0,LEAF:.5,WATER:1};function Fe(){return Uint8Array.from(D,a=>a.leaf?2:a.liquid!==null?3:a.solid||a.opaque?1:0)}const De=[0,b.SOLID,b.LEAF,b.WATER];function pt(a,t,e,s){for(let o=a.top;o>=0;o--){const i=s[a.get(t,o,e)];if(!i)continue;let r=o;if(i===3)r=0;else for(let h=null;r>0;){const n=a.secs?.[(r-1>>4)-ce];if(n&&(n===h||de(n)&&s[n[0]]&&s[n[0]]!==3)){h=n,r=Math.max(0,r-1&-16);continue}const l=s[a.get(t,r-1,e)];if(!l||l===3)break;r--}return[i===3?o+.9:o+1,De[i],r]}return[0,b.SOLID,0]}class Le{constructor(){this.stop=Fe(),this.data=new Float32Array(p*p*G),this.texture=new Ut(this.data,p,p,Kt,Qt),this.texture.minFilter=this.texture.magFilter=te,this.texture.needsUpdate=!0,this.world=null,this.cursor=0,this.keys=new Map,this.base=[0,0]}attach(t){this.world=t,this.cursor=0,this.keys=new Map,this.data.fill(0),t.on("block",(e,s,o)=>this.keys.set(e*ke+o,[e,o]))}detach(){this.world=null,this.keys.clear()}refresh(t,e){const s=this.world.column(t>>4,e>>4),o=((e&p-1)*p+(t&p-1))*G;if(!s||!s.ready){this.data[o]=0,this.data[o+1]=b.SOLID,this.data[o+2]=0;return}const[i,r,h]=pt(s,t&z-1,e&z-1,this.stop);this.data[o]=i,this.data[o+1]=r,this.data[o+2]=h}update(t,e,s=Te){if(!this.world)return;const o=p/2,i=Math.floor(t)-o,r=Math.floor(e)-o;this.base=[i,r];for(const[h,n]of this.keys.values())Math.abs(h-t)<o&&Math.abs(n-e)<o&&this.refresh(h,n);this.keys.clear();for(let h=0;h<s;h++){const n=this.cursor;this.cursor=(this.cursor+1)%(p*p);const l=n%p,c=n/p|0;this.refresh(i+((l-i)%p+p)%p,r+((c-r)%p+p)%p)}this.texture.needsUpdate=!0}columnAt(t,e){const[s,o]=this.base;if(t>=s&&t<s+p&&e>=o&&e<o+p){const i=((e&p-1)*p+(t&p-1))*G;return{top:this.data[i],kind:this.data[i+1],under:this.data[i+2]}}return this.scanAt(t,e)}scanAt(t,e){const s=this.world?.column(t>>4,e>>4);if(!s||!s.ready)return{top:0,kind:b.SOLID,under:0};const[o,i,r]=pt(s,t&z-1,e&z-1,this.stop);return{top:o,kind:i,under:r}}exposed(t,e,s){return e>=this.columnAt(Math.floor(t),Math.floor(s)).top-.01}dispose(){this.texture.dispose()}}const Ce=8,Oe=1.1,Ie=.05,ht=`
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
  if (speed < ${Ie.toFixed(2)}) return sky ? 1.0 : 0.0;
  if (!sky && w.y >= here.z) return 0.0; // inside a solid mass
  vec2 back = -drift / speed;
  float rise = fall / speed; // blocks of height gained per block travelled upwind
  for (int i = 1; i <= ${Ce}; i++) {
    float d = float(i) * ${Oe.toFixed(2)};
    vec3 p = vec3(w.x + back.x * d, w.y + rise * d, w.z + back.y * d);
    vec4 c = columnInfo(p);
    sky = p.y >= c.x;
    if (!sky && p.y >= c.z) return 0.0;
  }
  return sky ? 1.0 : 0.0;
}`,m=48,y=64,mt=48,R=255,$=(a,t)=>(a%t+t)%t;function Pe(a){const t=a.rain+a.snow,e=Math.max(t,a.sand),s=a.sand>t?1:t>0?.5*a.snow/t:0;return[a.cover,e,s,a.charge].map(o=>Math.round(Math.min(1,Math.max(0,o))*R))}class ze{constructor(t){this.source=t,this.data=new Uint8Array(m*m*4),this.texture=new Ut(this.data,m,m,Kt,ee),this.texture.wrapS=this.texture.wrapT=se,this.texture.minFilter=this.texture.magFilter=oe,this.texture.needsUpdate=!0,this.sites=new Array(m*m).fill(null),this.siteCell=new Int32Array(m*m*2).fill(2147483647),this.cursor=0,this.any=0,this.anyCharge=0}reset(){this.data.fill(0),this.sites.fill(null),this.siteCell.fill(2147483647),this.cursor=0,this.any=0,this.anyCharge=0,this.texture.needsUpdate=!0}siteOfCell(t,e,s){return(this.siteCell[t*2]!==e||this.siteCell[t*2+1]!==s)&&(this.sites[t]=this.source.siteAt((e+.5)*y,(s+.5)*y),this.siteCell[t*2]=e,this.siteCell[t*2+1]=s),this.sites[t]}update(t,e,s,o=mt){const i=Math.floor(t/y)-m/2,r=Math.floor(e/y)-m/2,h=this.source.forced();for(let n=0;n<o;n++){const l=this.cursor;this.cursor=(this.cursor+1)%(m*m);const c=l%m,d=l/m|0,u=i+$(c-i,m),f=r+$(d-r,m),w=this.siteOfCell(l,u,f),A=h?Xt(h,w.cold):this.source.sample((u+.5)*y,(f+.5)*y,s,w);this.data.set(Pe(A),l*4)}if(this.texture.needsUpdate=!0,this.cursor<o){let n=0,l=0;for(let c=0;c<this.data.length;c+=4)n=Math.max(n,this.data[c+1]),l=Math.max(l,this.data[c+3]);this.any=n/R,this.anyCharge=l/R}}sampleAt(t,e){const s=($(Math.floor(e/y),m)*m+$(Math.floor(t/y),m))*4;return{cover:this.data[s]/R,precip:this.data[s+1]/R,kind:this.data[s+2]/R,charge:this.data[s+3]/R}}fill(t,e,s){for(let o=0;o<m*m/mt;o++)this.update(t,e,s)}dispose(){this.texture.dispose()}}const N=9e3,k=6e3,W=5e3,U=1400,$e=[44,30,44],Ne=[40,26,40],We=[34,16,34],Be=30,K={fall:27,length:1.9,lean:16,width:1},Y={fall:1.6,length:1.5,lean:19,width:2},He=.9,vt=[.72,.8,.92],Ge=[.86,.7,.45],Ue=[.97,.99,1],X=[1.3,1.7],Ke=1.5,Ye=.9,Xe=.1,Ve=7,qe=2,Ze=.3,je=3,Je=.18,Qe=.3,gt=2.5,wt=4,V=[.35,.7],ts=.9,I=5,qt=4,At=`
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
  float side = min(min(rel.x, uBox.x - rel.x) / ${I}.0, min(rel.z, uBox.z - rel.z) / ${I}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${qt}.0;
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
}`,es=`
attribute vec4 seed;
uniform float uTime, uPrevTime, uStrength, uScale; uniform vec3 uCentre, uBox; uniform vec2 uWind, uWindOff, uPrevWindOff;
varying float vAlpha, vPlus;
${ht}
${me}
/**
 * Where a flake is at time t before it is wrapped into the box: its seed spot, the fall, the distance the wind has carried the snow (windOff,
 * summed on the CPU so a change of wind does not move every flake at once) and a sway. The fall speed swings by FLUTTER_FALL around its mean:
 * the height is the integral of that speed (so the flake never jumps, however long the clock has run).
 */
vec3 flakeAt(float t, vec2 windOff) {
  float rate = ${gt.toFixed(2)} * (0.6 + seed.y);
  float fall = ${X[0].toFixed(2)} + seed.w * ${(X[1]-X[0]).toFixed(2)};
  vec3 p = seed.xyz * uBox;
  p.y -= fall * (t + ${Je.toFixed(2)} * sin(t * rate + seed.x * 40.0) / rate);
  p.xz += windOff + vec2(sin(t * (0.4 + 0.5 * seed.y) + seed.x * 31.0), cos(t * (0.35 + 0.5 * seed.w) + seed.z * 27.0)) * ${Ye.toFixed(2)};
  return p;
}
void main() {
  float flutter = sin(uTime * ${gt.toFixed(2)} * (0.6 + seed.y) + seed.x * 40.0);
  vec3 p = flakeAt(uTime, uWindOff);
  vec3 low = uCentre - uBox * 0.5;
  vec3 rel = mod(p - low, uBox);
  vec3 world = low + rel;
  vec3 prevWorld = world - (p - flakeAt(uPrevTime, uPrevWindOff)); // the flake's own motion since the last frame, unaffected by the box wrap
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float visible = step(fract(seed.x * 53.1 + seed.z * 17.9), uStrength * 1.1);
  float open = openAlong(world, uWind, ${Ke.toFixed(2)});
  float side = min(min(rel.x, uBox.x - rel.x) / ${I}.0, min(rel.z, uBox.z - rel.z) / ${I}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${qt}.0;
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * open * (0.6 + 0.4 * seed.w) * (1.0 - ${Qe.toFixed(2)} * (0.5 + 0.5 * flutter));
  float px = clamp(floor(${Xe.toFixed(3)} * (0.6 + 0.8 * seed.w) * uScale / -mv.z), ${qe.toFixed(1)}, ${Ve.toFixed(1)});
  vPlus = step(fract(seed.y * 7.31), ${Ze.toFixed(2)}) * step(${je.toFixed(1)}, px);
  // the flake steps from pixel to pixel: its centre is snapped to the pixel grid
  gl_Position = streakCorner(world, prevWorld, vPlus > 0.5 ? 3.0 * floor(px / 3.0) : px, position.xy, 1.0);
}`,ss=`
uniform vec3 uColor; uniform float uLight;
varying float vAlpha, vPlus;
${pe}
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
}`,os=`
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
  float side = min(min(rel.x, uBoxXZ - rel.x), min(rel.y, uBoxXZ - rel.y)) / ${I}.0;
  vAlpha = clamp(side, 0.0, 1.0) * visible * (1.0 - smoothstep(0.55, 1.0, length(w - uCentre) / (uBoxXZ * 0.5)));
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(${ts.toFixed(2)} * uScale / -mv.z, 3.0, 40.0);
}`,is=`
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
}`,q=a=>new _(a[0],a[1],a[2]);function yt(a){const t=new Float32Array(a*16),e=new Float32Array(a*8),s=new Uint32Array(a*6);for(let i=0;i<a;i++){const r=[Math.random(),Math.random(),Math.random(),Math.random()];[[0,-1],[0,1],[1,-1],[1,1]].forEach((h,n)=>{t.set(r,(i*4+n)*4),e.set(h,(i*4+n)*2)}),s.set([i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2],i*6)}const o=new lt;return o.setAttribute("position",new S(new Float32Array(a*12),3)),o.setAttribute("seed",new S(t,4)),o.setAttribute("corner",new S(e,2)),o.setIndex(new S(s,1)),o}function as(a){const t=new Float32Array(a*4).map(Math.random),e=new lt;return e.setAttribute("position",new S(new Float32Array(a*3),3)),e.setAttribute("seed",new S(t,4)),e}class rs{constructor(t,e,s){const o={value:e},i=(n,l,c)=>new nt({vertexShader:n,fragmentShader:l,transparent:!0,depthWrite:!1,uniforms:{uHeight:o,uTime:{value:0},uCentre:{value:new _},uStrength:{value:0},uLight:{value:1},...c}}),r=(n,l,c)=>({uBox:{value:new _(...n)},uVel:{value:new _(0,-c.fall,0)},uLength:{value:c.length},uWidthPx:{value:c.width},uResY:{value:540},uAspect:{value:new P(1.78,1)},uColor:{value:q(l)},uAlpha:{value:He}});this.rain=new O(yt(N),i(At,xt,r($e,vt,K))),this.sand=new O(yt(W),i(At,xt,{...r(We,Ge,Y),uAlpha:{value:.75}}));const h=ue(k);h.setAttribute("seed",new S(fe(new Float32Array(k*4).map(Math.random),4,new Float32Array(k*16),0,k),4)),this.snow=new O(h,i(es,ss,{uBox:{value:new _(...Ne)},uWind:{value:new P},uScale:{value:600},uColor:{value:q(Ue)},uPrevTime:{value:0},uWindOff:{value:new P},uPrevWindOff:{value:new P},...s.uniforms})),this.snowTime=null,s.onEnd(()=>{const n=this.snow.material.uniforms;n.uPrevTime.value=n.uTime.value,n.uPrevWindOff.value.copy(n.uWindOff.value)}),this.splash=new ie(as(U),i(os,is,{uBoxXZ:{value:Be},uScale:{value:600},uColor:{value:q(vt)}})),this.parts=[this.rain,this.sand,this.snow,this.splash];for(const[n,l]of[[this.rain,4],[this.sand,4],[this.snow,4],[this.splash,4]])n.frustumCulled=!1,n.visible=!1,n.renderOrder=l,t.add(n);this.rainMax=N,this.sandMax=W}update(t){const e=(n,l,c,d)=>{n.visible=l>.005;const u=n.material.uniforms;u.uTime.value=t.time,u.uCentre.value.set(t.centre[0],t.centre[1],t.centre[2]),u.uStrength.value=l,u.uLight.value=t.light;const f=Math.floor(Math.min(c,d*t.density));return n.geometry.index?n.geometry.setDrawRange(0,f*6):n.geometry.setDrawRange(0,f),u},s=e(this.rain,t.rain,N,N/2);s.uVel.value.set(t.wind[0]*K.lean,-27,t.wind[1]*K.lean),s.uResY.value=t.resY,s.uAspect.value.set(t.aspect,1);const o=e(this.sand,t.sand,W,W/2);o.uVel.value.set(t.wind[0]*Y.lean,-1.6,t.wind[1]*Y.lean),o.uResY.value=t.resY,o.uAspect.value.set(t.aspect,1);const i=e(this.snow,t.snow,k,k/2);i.uWind.value.set(t.wind[0]*3,t.wind[1]*3),i.uScale.value=t.resY*.9;const r=this.snowTime===null?0:Math.max(0,t.time-this.snowTime);i.uWindOff.value.addScaledVector(i.uWind.value,r),this.snowTime=t.time;const h=e(this.splash,t.rain,U,U/2);h.uScale.value=t.resY*.9}dispose(){for(const t of this.parts)t.removeFromParent(),t.geometry.dispose(),t.material.dispose()}}const ns=380,ls=22,hs=.45,St=.01,at=105,cs=120,ds=38,us=.3,_t=4,bt=5,Et=[150,480],Mt=9,Rt=70,fs=1400,ps=520,ms=300,vs=2.6,gs=7,ws=.73,As=.075,M=["1.0, 0.18, 0.18","1.0, 0.5, 0.12","1.0, 0.9, 0.2","0.25, 0.85, 0.3","0.2, 0.75, 0.95","0.3, 0.35, 0.95","0.6, 0.25, 0.85"],xs=`
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,ys=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform sampler2D uMap;
uniform vec3 uCam, uFlashDir;
uniform float uMapInv, uTime, uFlash, uPrecipAny, uClouds, uRainbow, uStormDark, uDay, uUnder;
in vec3 vDir;
${ve}
${ge}

float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
float cloudDensity(vec2 cell) { vec2 c = cell * ${hs.toFixed(2)}; return vnoise(c * 0.17) * 0.55 + vnoise(c * 0.43 + 5.0) * 0.3 + hash21(cell) * 0.15; }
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
    float r = min(${cs.toFixed(1)} * horiz / d.y, reach);
    vec4 m = mapAt(uCam.xz + dir * r);
    vec2 p = d.xz / (d.y + 0.12) * 0.9 + vec2(uTime * ${St}, uTime * ${St} * 0.4);
    vec2 cell = floor(p * ${ls.toFixed(1)});
    float thr = 0.97 - 0.88 * m.r;
    float dens = cloudDensity(cell);
    float here = step(thr, dens);
    float thick = smoothstep(thr, thr + 0.2, dens);
    float shadowed = step(thr, cloudDensity(cell + floor(normalize(uSunDir.xz + 1e-4) * 1.5 + 0.5)));
    vec3 lit = mix(vec3(1.0), uHorizon * 1.4 + 0.1, uDusk * 0.6);
    vec3 shade = mix(lit * vec3(0.72, 0.78, 0.92), uZenith * 2.0, 0.15);
    vec3 c = mix(lit, shade, shadowed * 0.85);
    // rain clouds are dark grey, storm clouds darker still, thick parts darkest
    float dark = clamp(m.g * 0.85 + m.a * 0.5 + uStormDark + ${us.toFixed(2)} * smoothstep(0.55, 1.0, m.r), 0.0, 1.0);
    dark = floor(dark * ${_t.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${_t.toFixed(1)}; // a few grey levels, dithered: pixels, not a smooth gradient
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
    float groundRel = ${ds.toFixed(1)} - uCam.y, baseRel = ${at.toFixed(1)} - uCam.y;
    float column = floor(az * ${ps.toFixed(1)});
    float row = floor((el * ${ms.toFixed(1)} + uTime * ${vs.toFixed(1)} * 60.0 * (0.6 + 0.8 * hash21(vec2(column, 1.0)))) / ${gs.toFixed(1)});
    float streak = step(0.58, hash21(vec2(column, row)));
    for (int i = 0; i < ${Mt}; i++) {
      float f = (float(i) + 0.5) / ${Mt}.0;
      float r = ${Rt.toFixed(1)} * pow(${(fs/Rt).toFixed(3)}, f);
      vec4 m = mapAt(uCam.xz + dir * r);
      float torus = 1.0 - smoothstep(0.6, 1.0, r * uMapInv * 2.0);
      float h = tanE * r;
      float inside = smoothstep(groundRel, groundRel + 8.0, h) * (1.0 - smoothstep(baseRel - 30.0, baseRel, h));
      float dust = step(0.75, m.b);
      float far = smoothstep(${Et[0].toFixed(1)}, ${Et[1].toFixed(1)}, r); // the particles around the camera draw the near rain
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
    float x = (ang - ${ws.toFixed(3)}) / ${As.toFixed(3)} + 0.5;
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
  float aq = floor(a * ${bt.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${bt.toFixed(1)}; // ordered dither: everything is drawn in whole pixels
  if (aq <= 0.0) discard;
  outColor = vec4(premult / a, aq);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class Ss{constructor(t,e,s){this.uniforms={...e,uMap:{value:s},uCam:{value:new _},uFlashDir:{value:new _(0,1,0)},uMapInv:{value:1/(m*y)},uFlash:{value:0},uPrecipAny:{value:0},uClouds:{value:1},uRainbow:{value:0},uStormDark:{value:0}},this.material=new nt({glslVersion:re,vertexShader:xs,fragmentShader:ys,side:ae,transparent:!0,depthWrite:!1,depthTest:!0,uniforms:this.uniforms}),this.mesh=new O(new ne(ns,32,16),this.material),this.mesh.frustumCulled=!1,this.mesh.renderOrder=-5,t.add(this.mesh)}update(t){const e=this.uniforms;this.mesh.position.set(t.camera[0],t.camera[1],t.camera[2]),e.uCam.value.set(t.camera[0],t.camera[1],t.camera[2]),e.uFlash.value=t.flash,e.uFlashDir.value.set(t.flashDir[0],t.flashDir[1],t.flashDir[2]),e.uPrecipAny.value=t.precipAny,e.uClouds.value=t.clouds?1:0,e.uRainbow.value=t.rainbow,e.uStormDark.value=t.stormDark}setVisible(t){this.mesh.visible=t}dispose(){this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.material.dispose()}}const _s=6,bs=.2,Es=.62,Ms=3,Z=[.25,.8],Rs=.28,Tt=.5,Ts=.35,ks=.008,Fs=.45,Ds=.3,Ls=.65,Cs=.25,kt=[[0,.07,.8],[.07,.13,.12],[.13,.26,1],[.26,.55,.35]],Os=.55,Is=4,Ps=`
attribute float side;
varying float vSide;
void main() { vSide = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,zs=`
uniform float uAlpha;
varying float vSide;
void main() {
  // three hard steps across the ribbon (white core, blue glow, faint halo): pixel style, no smooth falloff
  float edge = abs(vSide);
  float core = step(edge, ${Ds.toFixed(2)});
  float glow = step(edge, ${Ls.toFixed(2)});
  vec3 c = mix(vec3(0.45, 0.6, 1.0), vec3(1.0), core) * 3.2;
  gl_FragColor = vec4(c, uAlpha * mix(${Cs.toFixed(2)}, mix(0.6, 1.0, core), glow));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;function Zt(a,t,e,s=_s){let o=[t,e],i=bs;for(let r=0;r<s;r++){const h=[];for(let n=0;n<o.length-1;n++){const l=o[n],c=o[n+1],d=Math.hypot(c[0]-l[0],c[1]-l[1],c[2]-l[2]),u=[(l[0]+c[0])/2+(a()-.5)*2*i*d,(l[1]+c[1])/2,(l[2]+c[2])/2+(a()-.5)*2*i*d];h.push(l,u)}h.push(o[o.length-1]),o=h,i*=Es}return o}function $s(a,t,e){const s=[];for(let o=0;o<e;o++){const i=Math.floor((Z[0]+a()*(Z[1]-Z[0]))*(t.length-1)),r=t[i],h=(t[0][1]-t[t.length-1][1])*Rs*(.5+a()*.5),n=a()*Math.PI*2,l=[r[0]+Math.cos(n)*h*Tt,r[1]-h,r[2]+Math.sin(n)*h*Tt];s.push(Zt(a,r,l,4))}return s}function Ns(a){for(const[t,e,s]of kt)if(a>=t&&a<e)return a>=kt[3][0]?s*(1-(a-t)/(e-t)):s;return 0}function Ws(a,t){const e=a.reduce((h,n)=>h+n.length-1,0),s=new Float32Array(e*12),o=new Float32Array(e*4),i=new Uint32Array(e*6);let r=0;return a.forEach((h,n)=>{for(let l=0;l<h.length-1;l++,r++){const c=h[l],d=h[l+1],u=[d[0]-c[0],d[1]-c[1],d[2]-c[2]],f=[(c[0]+d[0])/2-t[0],(c[1]+d[1])/2-t[1],(c[2]+d[2])/2-t[2]],w=Math.hypot(...f)||1,A=(Ts+ks*w)*(n===0?1:Fs)/2;let g=u[1]*f[2]-u[2]*f[1],x=u[2]*f[0]-u[0]*f[2],v=u[0]*f[1]-u[1]*f[0];const T=Math.hypot(g,x,v)||1;g=g/T*A,x=x/T*A,v=v/T*A,s.set([c[0]-g,c[1]-x,c[2]-v,c[0]+g,c[1]+x,c[2]+v,d[0]-g,d[1]-x,d[2]-v,d[0]+g,d[1]+x,d[2]+v],r*12),o.set([-1,1,-1,1],r*4),i.set([r*4,r*4+1,r*4+2,r*4+1,r*4+3,r*4+2],r*6)}}),{position:s,side:o,index:i}}class Bs{constructor(t){this.scene=t,this.bolts=[],this.flash=0,this.flashDir=[0,1,0]}strike(t,e,s,o,i=Math.random){const r=[t[0]+(i()-.5)*30,e,t[2]+(i()-.5)*30],h=Zt(i,r,t),{position:n,side:l,index:c}=Ws([h,...$s(i,h,Ms)],s),d=new lt;d.setAttribute("position",new S(n,3)),d.setAttribute("side",new S(l,1)),d.setIndex(new S(c,1));const u=new nt({vertexShader:Ps,fragmentShader:zs,transparent:!0,depthWrite:!1,blending:he,side:le,uniforms:{uAlpha:{value:1}}}),f=new O(d,u);f.frustumCulled=!1,f.renderOrder=5,this.scene.add(f),this.bolts.length>=Is&&this.remove(this.bolts[0]);const w=[t[0]-s[0],t[1]-s[1],t[2]-s[2]],A=Math.hypot(...w)||1;this.bolts.push({mesh:f,age:0,strength:o,center:t,dir:w.map(g=>g/A)})}update(t){let e=0;for(const s of[...this.bolts]){if(s.age+=t,s.age>=Os){this.remove(s);continue}const o=Ns(s.age);s.mesh.material.uniforms.uAlpha.value=o,o*s.strength>e&&(e=o*s.strength,this.flashDir=s.dir)}this.flash=e}remove(t){t.mesh.removeFromParent(),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.bolts=this.bolts.filter(e=>e!==t)}clear(){for(const t of[...this.bolts])this.remove(t);this.flash=0}}const Hs=.7,Gs=.9,Ft=.38,Us=.45,j=[.78,.55,.3],Ks=.8,Ys=.55,J=[.82,.86,.92],Q=.3,Xs=[.74,.78,.82],Vs=.6,qs=.55,C={rain:.42,snow:.55,blizzard:.65,sand:.8,fog:.72},Zs=.16,Dt=.22,js=.25,Js=.2,Qs=34,to=60;function eo(a,t){const e=E(Math.max(t.cover*Hs,t.rain,t.snow*Gs),0,1);let s=Vt(a,e);const o=(i,r,h)=>{const n=(i.x+i.y+i.z)/3*1.6;return i.clone().lerp(new _(r[0]*n,r[1]*n,r[2]*n),h)};if(t.charge>0&&(s={...s,zenith:s.zenith.clone().multiplyScalar(1-Ft*t.charge),horizon:s.horizon.clone().multiplyScalar(1-Ft*.7*t.charge),lightColor:s.lightColor.clone().multiplyScalar(1-Us*t.charge),skyAmb:s.skyAmb.clone().multiplyScalar(1-.3*t.charge)}),t.snow>0&&(s={...s,zenith:o(s.zenith,J,Q*t.snow),horizon:o(s.horizon,J,Q*t.snow),skyAmb:o(s.skyAmb,J,Q*t.snow)}),t.sand>0){const i=Ks*t.sand;s={...s,zenith:o(s.zenith,j,i),horizon:o(s.horizon,j,i),skyAmb:o(s.skyAmb,j,i),sunColor:s.sunColor.clone().multiplyScalar(1-Ys*t.sand),lightColor:s.lightColor.clone().multiplyScalar(1-.35*t.sand).multiply(new _(1,.86,.62).lerp(new _(1,1,1),1-t.sand))}}return t.fog>0&&(s={...s,horizon:o(s.horizon,Xs,Vs*t.fog),sunColor:s.sunColor.clone().multiplyScalar(1-qs*t.fog),lightColor:s.lightColor.clone().multiplyScalar(1-.3*t.fog)}),s}function so(a){const t=a.snow*E((a.wind-.5)*2,0,1),e=1-(1-C.rain*a.rain)*(1-C.snow*a.snow)*(1-C.blizzard*t)*(1-C.sand*a.sand)*(1-C.fog*a.fog);return E(1-e,Zs,1)}function oo(a){return{mist:E(Dt+js*a.rain+Js*a.snow+(1-Dt)*a.fog,0,1),top:Yt(Qs,to,a.fog)}}const tt=[7,17],io=.3,ao=1,ro=.25,no=.5,jt=80,lo=9,Lt=2,ho=16,co=4,et=[1,.5,.12],F=[16,6],uo=1.5,fo=.3,po=45,mo=16,vo=64,st=1,go=Uint8Array.from(D,a=>!a.key.includes("~")&&(a.leaf||/(^|_)(log|planks)(_|$)|^thatch|^fluff_|^dry_brush$|^tallgrass$|^fern$|^reed$|^hangvine$|^berry_bush$|^crop_/.test(a.key))?1:0),Ct=a=>a>0&&go[a]===1,rt=[[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]],wo=(a,t,e,s)=>rt.some(([o,i,r])=>{const h=a.getBlock(t+o,e+i,s+r);return h>0&&D[h].liquid==="water"});class Ao{constructor(t){this.g=t,this.map=new Map,this.clock=0,this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}clear(){this.map.clear(),this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}get count(){return this.map.size}ignite(t,e,s){const o=`${t},${e},${s}`,i=this.g.world.getBlock(t,e,s);return this.map.has(o)||!Ct(i)?!1:(this.map.set(o,{key:o,x:t,y:e,z:s,age:0,seen:this.clock,life:tt[0]+Math.random()*(tt[1]-tt[0])}),this.g.sound("fuse",t+.5,e+.5,s+.5,{volume:.4}),!0)}update(t,e){this.clock+=t,this.cursor>=this.queue.length&&(this.queue=[...this.map.keys()],this.cursor=0);const s=this.g.player.body,o=performance.now();for(;this.cursor<this.queue.length;){const i=this.queue[this.cursor++],r=this.map.get(i);if(r&&Math.hypot(r.x-s.x,r.z-s.z)<=jt&&(this.step(r,i,this.clock-r.seen,e),r.seen=this.clock,performance.now()-o>ao))break}}step(t,e,s,o){const i=this.g.world,r=i.getBlock(t.x,t.y,t.z);if(!Ct(r)){this.map.delete(e);return}if(wo(i,t.x,t.y,t.z)){this.putOut(t,e);return}t.age+=s;const h=o(t.x+.5,t.y+1,t.z+.5);if(h>.05&&Math.random()<s*h*no){this.putOut(t,e);return}if(this.emit(t,s),t.age>1.5&&Math.random()<s*io){const[n,l,c]=rt[Math.floor(Math.random()*rt.length)];this.ignite(t.x+n,t.y+l,t.z+c)}t.age>=t.life&&this.burnAway(t,e)}emit(t,e){const s=this.g.particles;for(let o=Math.floor(e*ho+Math.random());o>0;o--)s.add([t.x+Math.random(),t.y+.4+Math.random()*.6,t.z+Math.random()],[(Math.random()-.5)*.6,1.1+Math.random(),(Math.random()-.5)*.6],[et[0],et[1]+Math.random()*.4,et[2]],.12+Math.random()*.08,.5+Math.random()*.4,-1.5);for(let o=Math.floor(e*co+Math.random());o>0;o--)s.add([t.x+Math.random(),t.y+1+Math.random()*.5,t.z+Math.random()],[.2,.9,.1],[.3,.3,.32],.2+Math.random()*.12,1.4+Math.random(),-.4)}burnAway(t,e){this.g.world.setBlock(t.x,t.y,t.z,0,!1),this.g.sim?.notify(t.x,t.y,t.z),this.g.particles.chips(t.x,t.y,t.z,[.12,.1,.1],8,2),this.map.delete(e)}putOut(t,e){this.g.particles.burst([t.x+.5,t.y+.8,t.z+.5],[.75,.78,.8],6,.8,.18,.9,-.5),this.g.sound("steam_hiss",t.x+.5,t.y+.5,t.z+.5,{volume:.35}),this.map.delete(e)}lights(t){if(this.clock>=this.litAt+ro||this.clock<this.litAt){this.litAt=this.clock;const e=[];for(const s of this.map.values()){const o=(s.x-t[0])**2+(s.z-t[2])**2;e.length===Lt&&o>=e[e.length-1][0]||(e.push([o,s]),e.sort((i,r)=>i[0]-r[0]),e.length>Lt&&e.pop())}this.lit=e.map(([,s])=>s)}return this.lit.filter(e=>this.map.get(e.key)===e).map(e=>[e.x+.5,e.y+.7,e.z+.5,lo*(.8+.2*Math.sin(e.age*17+e.x))])}}class xo{constructor(t){this.g=t,this.timer=0,this.doused=new Map}clear(){this.doused.clear(),this.timer=0}update(t,e,s,o){if(this.timer-=t,this.timer>0)return;this.timer=uo;const i=this.g,r=i.world,h=i.player.body;if(e>fo){const n=Math.floor(h.x),l=Math.floor(h.y),c=Math.floor(h.z);for(let d=l-F[1];d<=l+F[1];d++)for(let u=c-F[0];u<=c+F[0];u++)for(let f=n-F[0];f<=n+F[0];f++)r.getBlock(f,d,u)!==L.campfire||!o(f+.5,d+1,u+.5)||(r.setBlock(f,d,u,L.basalt_slab,!1),this.doused.set(`${f},${d},${u}`,{x:f,y:d,z:u,since:s}),i.particles.burst([f+.5,d+.6,u+.5],[.8,.82,.85],10,1.1,.2,1.1,-.6),i.sound("steam_hiss",f+.5,d+.5,u+.5,{volume:.6}))}for(const[n,l]of this.doused){const c=r.getBlock(l.x,l.y,l.z);if(c!==L.basalt_slab&&c!==-1){this.doused.delete(n);continue}c===L.basalt_slab&&e<.05&&s-l.since>po&&(r.setBlock(l.x,l.y,l.z,L.campfire,!1),i.particles.burst([l.x+.5,l.y+.5,l.z+.5],[1,.6,.2],8,1.2,.12,.7,-1),this.doused.delete(n))}}}function yo(a,t,e,s,o=Math.random){const i=(l,c,d)=>{const u=a.getBlock(l,c,d);return u===0||u>0&&!D[u].solid&&D[u].liquid===null},r=(l,c,d)=>{const u=a.getBlock(l,c,d);return u>0&&D[u].solid};let h=null,n=1/0;for(let l=0;l<vo;l++){const c=o()*Math.PI*2,d=2+Math.sqrt(o())*(mo-2),u=Math.floor(e.x+Math.cos(c)*d),f=Math.floor(e.z+Math.sin(c)*d),w=t.columnAt(u,f);if(w.top<e.y+3||w.kind===b.WATER||s&&w.kind===b.LEAF)continue;let A=null;for(let v=Math.floor(e.y)+2;v>=Math.floor(e.y)-3;v--)if(r(u,v-1,f)&&i(u,v,f)&&i(u,v+1,f)){A=v;break}if(A===null||w.top<A+3)continue;const g=Math.hypot(u+.5-e.x,f+.5-e.z);if(g>=n)continue;let x=!0;for(let v=1;v*st<g&&x;v++){const T=Math.floor(e.x+(u+.5-e.x)*v*st/g),ct=Math.floor(e.z+(f+.5-e.z)*v*st/g);x=i(T,Math.floor(e.y),ct)&&i(T,Math.floor(e.y)+1,ct)}x&&(h=[u+.5,f+.5],n=g)}return h}function So(a,t){const e=a.world,s=a.weather.heightmap,o=a.player.body;for(const i of a.mobs.list){const r=we(i).shelter;if(!r||Math.hypot(i.body.x-o.x,i.body.z-o.z)>jt)continue;if(!t){i.spots.shelter=null;continue}const h=s.columnAt(Math.floor(i.body.x),Math.floor(i.body.z));if(i.body.y+2<h.top&&h.kind!==b.WATER)continue;const n=yo(e,s,i.body,r==="roof");n&&(i.spots.shelter=n,i.state="idle",i.timer=0)}}const ot=["cover","rain","snow","sand","fog","charge","wind","windX","windZ"],_o=.5,bo=.25,Eo=12,Mo=160,Ro=20,Ot=.004,To=3,ko=.15,Fo=90,Do=.03,Lo=150,It=.2,Co=1,Pt=[3,32],Oo=.6,Io=1/15,zt=240,Po=.7,zo=.3,$t=.08,it=[.4,1.2],$o=[24,520],No=700,Wo=.22,Bo=.4,Ho=[24,160],B=6,Nt=3,Go=.3,Uo=1.2,Ko=48,Yo=220,Xo=220,Vo=2,qo=.3,Zo=.55,jo=.5,Jo=.5,Qo=150,ti=-Math.PI/2,ei=.8,Wt=[.9,2.3],si=.15,oi=.5,Bt={x:.8,z:.6,strength:.12,gust:0,vector:[.096,.072]},Ht=[.7,2.6],Gt=.25;function Jt(a){return Math.asin(Math.sin(a*Math.PI*2))*180/Math.PI}function ii(a){const t=Jt(a);return t>=Pt[0]&&t<=Pt[1]}class fi{constructor(t){const e=t.renderer;this.g=t,this.heightmap=new Le,this.map=new ze({sample:(s,o,i,r)=>this.model.sample(s,o,i,r),siteAt:(s,o)=>this.siteAt(s,o,null),forced:()=>this.forced}),this.precip=new rs(e.scene,this.heightmap.texture,e.motion),this.live=Ae(e),this.dome=new Ss(e.scene,e.uniforms,this.map.texture),this.bolts=new Bs(e.scene),this.dome.setVisible(!1),this.fires=new Ao(t),this.campfires=new xo(t),this.windGainBase=1,this.cost=0,this.running=!1,this.reset()}reset(){this.model=ut(0),this.t=0,this.seed=0,this.forced=null,this.clock={t:0,tod:0},this.site={humid:0,cold:0,arid:0,harbour:0,biome:0},this.local=Object.fromEntries(ot.map(t=>[t,0])),this.local.windX=1,this.wind={...Bt,vector:[...Bt.vector]},this.damp=0,this.puddle=0,this.rainbow=0,this.rainbowFor=0,this.peakRain=0,this.siteTimer=0,this.strikeTimer=1,this.shelterTimer=0,this.fires.clear(),this.campfires.clear(),this.bolts.clear(),this.heightmap.detach(),this.map.reset()}get active(){const t=this.g;return this.running&&t.settings.weather!==!1&&!t.ages?.id&&!t.backdrop&&t.deepShare<1}start(t={}){const e=this.g;this.reset(),this.seed=xe(e.seed),this.model=ut(this.seed,(t.fronts??[]).map(o=>({...o}))),this.model.state.calm=t.calm??0,this.t=t.t??ye(Se(this.seed,77,0,0))*To*_e,this.forced=t.forced??null,this.heightmap.attach(e.world),this.running=!0,this.refreshClock();const s=e.player.body;this.site=this.siteAt(s.x,s.z,s.y),this.map.fill(s.x,s.z,this.clock),this.snap(),t.go&&this.go(t.go)}stop(){this.running=!1,this.reset(),this.hide()}toJSON(){return{t:Math.round(this.t),forced:this.forced,fronts:this.model.fronts,calm:this.model.state.calm}}siteAt(t,e,s){const o=this.g.world.terrain.profile(Math.floor(t),Math.floor(e));return be(o,s??o.h??dt+4)}refreshClock(){this.clock.t=this.t,this.clock.tod=this.g.timeOfDay}fieldsAt(t,e,s){if(!this.forced)return this.model.sample(t,e,this.clock,s);const[o,i]=Ee(this.seed,this.t,t,e);return{...Xt(this.forced,s.cold),windX:o,windZ:i}}snap(){const t=this.g.player.body,e=this.fieldsAt(t.x,t.z,this.site);for(const s of ot)this.local[s]=e[s]}get kind(){return Me(this.local,this.site.harbour)}set(t){if(t==="auto")this.forced=null;else if(ft.includes(t))this.forced=t;else throw new Error(`weather: unknown kind "${t}" (use ${ft.join(", ")} or auto)`);this.map.reset(),this.map.fill(this.g.player.body.x,this.g.player.body.z,this.clock),this.snap()}addFront({radius:t=320,seconds:e=120,distance:s=700,bearing:o=Math.random()*Math.PI*2,boost:i=.9,charge:r=1}={}){const h=this.g.player.body,n=s/e,l={x:h.x+Math.cos(o)*s,z:h.z+Math.sin(o)*s,vx:-Math.cos(o)*n,vz:-Math.sin(o)*n,radius:t,t0:this.t,boost:i,charge:r};return this.model.fronts.push(l),l}go(t){if(t!=="front"){this.set(t);return}this.set("auto"),this.model.fronts.length=0,this.model.state.calm=Jo,this.addFront({seconds:Qo,bearing:ti}),this.snap()}forceRainbow(){this.rainbowFor=zt}status(){const t=this.local,e=s=>s.toFixed(2);return`${Re[this.kind]}${this.forced?" (forced)":""}: cover ${e(t.cover)} rain ${e(t.rain)} snow ${e(t.snow)} dust ${e(t.sand)} fog ${e(t.fog)} charge ${e(t.charge)} wind ${e(t.wind)}; ground damp ${e(this.damp)} puddles ${e(this.puddle)}; fires ${this.fires.count}; ${this.cost.toFixed(2)} ms/frame`}hide(){this.precip.update({time:0,centre:[0,0,0],rain:0,snow:0,sand:0,wind:[0,0],light:1,density:1,resY:540,aspect:1}),this.dome.setVisible(!1),this.live.wetness.set(0,0),this.live.rainNow.value=0,this.live.windGain.value=1,this.bolts.clear()}update(t){if(!this.active){this.shown&&(this.hide(),this.shown=!1);return}const e=performance.now(),s=this.g,o=s.player.body,i=this.local;this.shown=!0,this.t+=t,this.refreshClock(),this.siteTimer-=t,this.siteTimer<=0&&(this.site=this.siteAt(o.x,o.z,o.y),this.siteTimer=bo);const r=this.fieldsAt(o.x,o.z,this.site),h=1-Math.exp(-t*_o);for(const l of ot)i[l]+=(r[l]-i[l])*h;const n=i.rain+i.snow+i.sand>Ot;this.heightmap.update(o.x,o.z,n?Mo:Eo),this.map.update(o.x,o.z,this.clock,Ro),this.updateGround(t),this.updateRainbow(t),this.updateLightning(t),this.updateEffects(t),this.cost+=(performance.now()-e-this.cost)*.05}updateGround(t){const e=this.local,s=H(this.g.timeOfDay).day,o=e.rain>Ot,i=(1+Co*s)*t;this.damp=E(this.damp+(o?e.rain*ko*t:-i/Fo)-e.snow*It*t,0,1),this.puddle=E(this.puddle+(o?e.rain*Do*t:-i/Lo)-e.snow*It*t*.5,0,1),this.live.wetness.set(this.damp,this.puddle),this.live.rainNow.value=e.rain}updateRainbow(t){const e=this.local,s=this.g.timeOfDay;this.peakRain=Math.max(this.peakRain,e.rain),this.peakRain>zo&&e.rain<$t&&(ii(s)&&Math.random()<Oo&&(this.rainbowFor=zt),this.peakRain=0),this.rainbowFor=Math.max(0,this.rainbowFor-t);const o=this.rainbowFor>0&&e.cover<Po&&e.rain<$t&&Jt(s)>0?1:0;this.rainbow=E(this.rainbow+(o>this.rainbow?Io:-.011111111111111112)*t,0,1)}updateLightning(t){if(this.bolts.update(t),this.strikeTimer-=t,this.strikeTimer>0||(this.strikeTimer=it[0]+Math.random()*(it[1]-it[0]),this.map.anyCharge<.05&&this.local.charge<.05))return;const e=this.g,s=e.player.body,o=Math.random()<Bo,[i,r]=o?Ho:$o,h=Math.random()*Math.PI*2,n=i+Math.sqrt(Math.random())*(r-i),l=s.x+Math.cos(h)*n,c=s.z+Math.sin(h)*n,d=this.map.sampleAt(l,c);Math.random()>d.charge*d.precip*Wo*4||d.kind>.25||this.strike(l,c)}strike(t,e){const s=this.g,o=s.player.body;let i=Math.floor(t),r=Math.floor(e),h=this.heightmap.scanAt(i,r).top;for(let c=-B;c<=B;c+=Nt)for(let d=-B;d<=B;d+=Nt){const u=this.heightmap.scanAt(Math.floor(t)+d,Math.floor(e)+c).top;u>h&&(h=u,i=Math.floor(t)+d,r=Math.floor(e)+c)}const n=h>0?h:dt+2,l=Math.hypot(i-o.x,r-o.z);if(!(l>No)&&(this.bolts.strike([i+.5,n,r+.5],at,s.player.eye,1/(1+(l/Xo)**2)),s.sfxWire.thunder(i+.5,n,r+.5),h>0&&!s.net.running&&Math.random()<Go*(1-this.local.rain*.6))){for(const[c,d,u]of[[0,-1,0],[0,0,0],[1,-1,0],[-1,-1,0],[0,-1,1],[0,-1,-1]])if(this.fires.ignite(i+c,n+d,r+u))break}}updateEffects(t){const e=this.g,s=this.local,o=e.renderer,i=H(e.timeOfDay).day,r=o.gl.getDrawingBufferSize(o.sizeScratch),h=this.wind=ai(e.windTurn?{...s,windX:-s.windX,windZ:-s.windZ}:s,this.t),[n,l]=[h.x,h.z];this.precip.update({time:this.t,centre:e.player.eye,rain:s.rain,snow:s.snow,sand:s.sand,wind:h.vector,light:Gt+(1-Gt)*i,density:e.settings.weatherParticles??1,resY:r.y,aspect:r.x/r.y}),this.dome.setVisible(!0),this.dome.update({camera:e.player.eye,flash:this.bolts.flash,flashDir:this.bolts.flashDir,precipAny:Math.max(this.map.any,s.rain,s.snow,s.sand),clouds:e.settings.clouds!==!1,rainbow:this.rainbow,stormDark:s.charge}),o.uniforms.uWindDir.value.set(n,l),this.live.windGain.value=Yt(Ht[0],Ht[1],h.strength);const c=e.soundscape;Math.abs(s.rain-(this.soundSent??-1))>.02&&(c.rain=s.rain,this.soundSent=s.rain),e.sim.growSpeed=1+ei*s.rain,!e.net.running&&(this.fires.update(t,(d,u,f)=>this.heightmap.exposed(d,u,f)?s.rain:0),this.campfires.update(t,s.rain,this.t,(d,u,f)=>this.heightmap.exposed(d,u,f)),this.shelterTimer-=t,this.shelterTimer<=0&&(this.shelterTimer=Vo,So(e,s.rain>qo||s.snow>Zo||s.sand>jo)))}renderArgs(t,e){if(!this.active)return{};const s=this.local,o=this.g.landmarkWeather.gloom,i=oo(s);this.g.renderer.uniforms.uMistLevel.value=i.top;const r=this.bolts.flash;return{sky:eo(Vt(H(t),o),s),fogScale:so(s)*(1-.45*o),mist:i.mist,brightness:e*(1+Uo*r),clouds:!1}}lights(t){if(!this.active)return[];const e=this.fires.lights(t);for(const s of this.bolts.bolts){const o=s.mesh.material.uniforms.uAlpha.value,i=s.center;i&&Math.hypot(i[0]-t[0],i[2]-t[2])<Yo&&o>.05&&e.push([i[0],i[1]+at*.1,i[2],Ko*o])}return e}dispose(){this.precip.dispose(),this.dome.dispose(),this.bolts.clear(),this.heightmap.dispose(),this.map.dispose()}}function ai(a,t){const[e,s]=ri(a.windX,a.windZ),o=(Math.sin(t*Wt[0])+Math.sin(t*Wt[1]+1.7))/2,i=E(a.wind*(1+(si+oi*a.charge)*o),0,1);return{x:e,z:s,strength:i,gust:o,vector:[e*i,s*i]}}const ri=(a,t)=>{const e=Math.hypot(a,t);return e<1e-6?[1,0]:[a/e,t/e]};export{fi as Weather,ii as rainbowLight,Jt as sunElevation,ai as windNow};
