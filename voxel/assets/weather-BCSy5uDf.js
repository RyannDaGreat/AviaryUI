import{p as Pt,o as kt,H as Q,S as Ct,a as Dt,q as bt,r as x,I as E,t as Nt,v as j,f as b,w as Bt,W as Wt,x as $t,y as Ht,z as Gt,A as st,D as Ut,E as Xt,G as Yt,J as Kt,K as Vt,L as it,N as qt,O as Zt,Q as jt,T as ot,U as Jt,s as P,V as nt}from"./index-DF3ZikA7.js";import{j as z,l as g,k as L,V as _,Y as Qt,S as Tt,y as tt,J as te,ae as ee}from"./three-vUNvNKld.js";import{overcastSky as Lt}from"./weather-DyN56Jd4.js";import"./vendor-BJHCmeF9.js";const O=9e3,S=6e3,I=5e3,k=1400,se=[44,30,44],ie=[40,26,40],oe=[34,16,34],ne=30,C={fall:27,length:1.9,lean:16,width:1},D={fall:1.6,length:1.5,lean:19,width:2},ae=.9,at=[.72,.8,.92],re=[.86,.7,.45],le=[.97,.99,1],N=[1.3,1.7],he=1.5,ce=.9,de=.1,ue=7,fe=2,pe=.3,me=3,ve=.18,ge=.3,rt=2.5,lt=4,B=[.35,.7],Ae=.9,T=5,Ot=4,ht=`
attribute vec4 seed; attribute vec2 corner;
uniform float uTime, uStrength, uLength, uWidthPx, uResY;
uniform vec3 uCentre, uBox, uVel; uniform vec2 uAspect;
varying float vAlpha;
${Q}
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
  float side = min(min(rel.x, uBox.x - rel.x) / ${T}.0, min(rel.z, uBox.z - rel.z) / ${T}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${Ot}.0;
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
}`,ct=`
uniform vec3 uColor; uniform float uLight, uAlpha;
varying float vAlpha;
void main() {
  float a = floor(vAlpha * ${lt}.0 + 0.5) / ${lt}.0;
  if (a <= 0.01) discard;
  gl_FragColor = vec4(uColor * uLight, a * uAlpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,we=`
attribute vec4 seed;
uniform float uTime, uPrevTime, uStrength, uScale; uniform vec3 uCentre, uBox; uniform vec2 uWind, uWindOff, uPrevWindOff;
varying float vAlpha, vPlus;
${Q}
${Dt}
/**
 * Where a flake is at time t before it is wrapped into the box: its seed spot, the fall, the distance the wind has carried the snow (windOff,
 * summed on the CPU so a change of wind does not move every flake at once) and a sway. The fall speed swings by FLUTTER_FALL around its mean:
 * the height is the integral of that speed (so the flake never jumps, however long the clock has run).
 */
vec3 flakeAt(float t, vec2 windOff) {
  float rate = ${rt.toFixed(2)} * (0.6 + seed.y);
  float fall = ${N[0].toFixed(2)} + seed.w * ${(N[1]-N[0]).toFixed(2)};
  vec3 p = seed.xyz * uBox;
  p.y -= fall * (t + ${ve.toFixed(2)} * sin(t * rate + seed.x * 40.0) / rate);
  p.xz += windOff + vec2(sin(t * (0.4 + 0.5 * seed.y) + seed.x * 31.0), cos(t * (0.35 + 0.5 * seed.w) + seed.z * 27.0)) * ${ce.toFixed(2)};
  return p;
}
void main() {
  float flutter = sin(uTime * ${rt.toFixed(2)} * (0.6 + seed.y) + seed.x * 40.0);
  vec3 p = flakeAt(uTime, uWindOff);
  vec3 low = uCentre - uBox * 0.5;
  vec3 rel = mod(p - low, uBox);
  vec3 world = low + rel;
  vec3 prevWorld = world - (p - flakeAt(uPrevTime, uPrevWindOff)); // the flake's own motion since the last frame, unaffected by the box wrap
  vec4 mv = viewMatrix * vec4(world, 1.0);
  float visible = step(fract(seed.x * 53.1 + seed.z * 17.9), uStrength * 1.1);
  float open = openAlong(world, uWind, ${he.toFixed(2)});
  float side = min(min(rel.x, uBox.x - rel.x) / ${T}.0, min(rel.z, uBox.z - rel.z) / ${T}.0);
  float vert = min(rel.y, uBox.y - rel.y) / ${Ot}.0;
  vAlpha = clamp(min(side, vert), 0.0, 1.0) * visible * open * (0.6 + 0.4 * seed.w) * (1.0 - ${ge.toFixed(2)} * (0.5 + 0.5 * flutter));
  float px = clamp(floor(${de.toFixed(3)} * (0.6 + 0.8 * seed.w) * uScale / -mv.z), ${fe.toFixed(1)}, ${ue.toFixed(1)});
  vPlus = step(fract(seed.y * 7.31), ${pe.toFixed(2)}) * step(${me.toFixed(1)}, px);
  // the flake steps from pixel to pixel: its centre is snapped to the pixel grid
  gl_Position = streakCorner(world, prevWorld, vPlus > 0.5 ? 3.0 * floor(px / 3.0) : px, position.xy, 1.0);
}`,_e=`
uniform vec3 uColor; uniform float uLight;
varying float vAlpha, vPlus;
${Ct}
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
}`,xe=`
attribute vec4 seed;
uniform float uTime, uStrength, uScale; uniform vec3 uCentre; uniform float uBoxXZ;
varying float vPhase, vWater, vAlpha;
${Q}
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float period = ${B[0].toFixed(2)} + ${(B[1]-B[0]).toFixed(2)} * seed.w;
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
  float side = min(min(rel.x, uBoxXZ - rel.x), min(rel.y, uBoxXZ - rel.y)) / ${T}.0;
  vAlpha = clamp(side, 0.0, 1.0) * visible * (1.0 - smoothstep(0.55, 1.0, length(w - uCentre) / (uBoxXZ * 0.5)));
  vec4 mv = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(${Ae.toFixed(2)} * uScale / -mv.z, 3.0, 40.0);
}`,ye=`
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
}`,W=n=>new _(n[0],n[1],n[2]);function dt(n){const t=new Float32Array(n*16),e=new Float32Array(n*8),s=new Uint32Array(n*6);for(let i=0;i<n;i++){const a=[Math.random(),Math.random(),Math.random(),Math.random()];[[0,-1],[0,1],[1,-1],[1,1]].forEach((h,r)=>{t.set(a,(i*4+r)*4),e.set(h,(i*4+r)*2)}),s.set([i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2],i*6)}const o=new tt;return o.setAttribute("position",new g(new Float32Array(n*12),3)),o.setAttribute("seed",new g(t,4)),o.setAttribute("corner",new g(e,2)),o.setIndex(new g(s,1)),o}function Se(n){const t=new Float32Array(n*4).map(Math.random),e=new tt;return e.setAttribute("position",new g(new Float32Array(n*3),3)),e.setAttribute("seed",new g(t,4)),e}class Me{constructor(t,e,s){const o={value:e},i=(r,l,c)=>new Tt({vertexShader:r,fragmentShader:l,transparent:!0,depthWrite:!1,uniforms:{uHeight:o,uTime:{value:0},uCentre:{value:new _},uStrength:{value:0},uLight:{value:1},...c}}),a=(r,l,c)=>({uBox:{value:new _(...r)},uVel:{value:new _(0,-c.fall,0)},uLength:{value:c.length},uWidthPx:{value:c.width},uResY:{value:540},uAspect:{value:new L(1.78,1)},uColor:{value:W(l)},uAlpha:{value:ae}});this.rain=new z(dt(O),i(ht,ct,a(se,at,C))),this.sand=new z(dt(I),i(ht,ct,{...a(oe,re,D),uAlpha:{value:.75}}));const h=Pt(S);h.setAttribute("seed",new g(kt(new Float32Array(S*4).map(Math.random),4,new Float32Array(S*16),0,S),4)),this.snow=new z(h,i(we,_e,{uBox:{value:new _(...ie)},uWind:{value:new L},uScale:{value:600},uColor:{value:W(le)},uPrevTime:{value:0},uWindOff:{value:new L},uPrevWindOff:{value:new L},...s.uniforms})),this.snowTime=null,s.onEnd(()=>{const r=this.snow.material.uniforms;r.uPrevTime.value=r.uTime.value,r.uPrevWindOff.value.copy(r.uWindOff.value)}),this.splash=new Qt(Se(k),i(xe,ye,{uBoxXZ:{value:ne},uScale:{value:600},uColor:{value:W(at)}})),this.parts=[this.rain,this.sand,this.snow,this.splash];for(const[r,l]of[[this.rain,4],[this.sand,4],[this.snow,4],[this.splash,4]])r.frustumCulled=!1,r.visible=!1,r.renderOrder=l,t.add(r);this.rainMax=O,this.sandMax=I}update(t){const e=(r,l,c,d)=>{r.visible=l>.005;const u=r.material.uniforms;u.uTime.value=t.time,u.uCentre.value.set(t.centre[0],t.centre[1],t.centre[2]),u.uStrength.value=l,u.uLight.value=t.light;const f=Math.floor(Math.min(c,d*t.density));return r.geometry.index?r.geometry.setDrawRange(0,f*6):r.geometry.setDrawRange(0,f),u},s=e(this.rain,t.rain,O,O/2);s.uVel.value.set(t.wind[0]*C.lean,-27,t.wind[1]*C.lean),s.uResY.value=t.resY,s.uAspect.value.set(t.aspect,1);const o=e(this.sand,t.sand,I,I/2);o.uVel.value.set(t.wind[0]*D.lean,-1.6,t.wind[1]*D.lean),o.uResY.value=t.resY,o.uAspect.value.set(t.aspect,1);const i=e(this.snow,t.snow,S,S/2);i.uWind.value.set(t.wind[0]*3,t.wind[1]*3),i.uScale.value=t.resY*.9;const a=this.snowTime===null?0:Math.max(0,t.time-this.snowTime);i.uWindOff.value.addScaledVector(i.uWind.value,a),this.snowTime=t.time;const h=e(this.splash,t.rain,k,k/2);h.uScale.value=t.resY*.9}dispose(){for(const t of this.parts)t.removeFromParent(),t.geometry.dispose(),t.material.dispose()}}const Ee=6,Re=.2,be=.62,Te=3,$=[.25,.8],Le=.28,ut=.5,Oe=.35,Ie=.008,Fe=.45,ze=.3,Pe=.65,ke=.25,ft=[[0,.07,.8],[.07,.13,.12],[.13,.26,1],[.26,.55,.35]],Ce=.55,De=4,Ne=`
attribute float side;
varying float vSide;
void main() { vSide = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,Be=`
uniform float uAlpha;
varying float vSide;
void main() {
  // three hard steps across the ribbon (white core, blue glow, faint halo): pixel style, no smooth falloff
  float edge = abs(vSide);
  float core = step(edge, ${ze.toFixed(2)});
  float glow = step(edge, ${Pe.toFixed(2)});
  vec3 c = mix(vec3(0.45, 0.6, 1.0), vec3(1.0), core) * 3.2;
  gl_FragColor = vec4(c, uAlpha * mix(${ke.toFixed(2)}, mix(0.6, 1.0, core), glow));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;function It(n,t,e,s=Ee){let o=[t,e],i=Re;for(let a=0;a<s;a++){const h=[];for(let r=0;r<o.length-1;r++){const l=o[r],c=o[r+1],d=Math.hypot(c[0]-l[0],c[1]-l[1],c[2]-l[2]),u=[(l[0]+c[0])/2+(n()-.5)*2*i*d,(l[1]+c[1])/2,(l[2]+c[2])/2+(n()-.5)*2*i*d];h.push(l,u)}h.push(o[o.length-1]),o=h,i*=be}return o}function We(n,t,e){const s=[];for(let o=0;o<e;o++){const i=Math.floor(($[0]+n()*($[1]-$[0]))*(t.length-1)),a=t[i],h=(t[0][1]-t[t.length-1][1])*Le*(.5+n()*.5),r=n()*Math.PI*2,l=[a[0]+Math.cos(r)*h*ut,a[1]-h,a[2]+Math.sin(r)*h*ut];s.push(It(n,a,l,4))}return s}function $e(n){for(const[t,e,s]of ft)if(n>=t&&n<e)return n>=ft[3][0]?s*(1-(n-t)/(e-t)):s;return 0}function He(n,t){const e=n.reduce((h,r)=>h+r.length-1,0),s=new Float32Array(e*12),o=new Float32Array(e*4),i=new Uint32Array(e*6);let a=0;return n.forEach((h,r)=>{for(let l=0;l<h.length-1;l++,a++){const c=h[l],d=h[l+1],u=[d[0]-c[0],d[1]-c[1],d[2]-c[2]],f=[(c[0]+d[0])/2-t[0],(c[1]+d[1])/2-t[1],(c[2]+d[2])/2-t[2]],A=Math.hypot(...f)||1,w=(Oe+Ie*A)*(r===0?1:Fe)/2;let m=u[1]*f[2]-u[2]*f[1],v=u[2]*f[0]-u[0]*f[2],p=u[0]*f[1]-u[1]*f[0];const y=Math.hypot(m,v,p)||1;m=m/y*w,v=v/y*w,p=p/y*w,s.set([c[0]-m,c[1]-v,c[2]-p,c[0]+m,c[1]+v,c[2]+p,d[0]-m,d[1]-v,d[2]-p,d[0]+m,d[1]+v,d[2]+p],a*12),o.set([-1,1,-1,1],a*4),i.set([a*4,a*4+1,a*4+2,a*4+1,a*4+3,a*4+2],a*6)}}),{position:s,side:o,index:i}}class Ge{constructor(t){this.scene=t,this.bolts=[],this.flash=0,this.flashDir=[0,1,0]}strike(t,e,s,o,i=Math.random){const a=[t[0]+(i()-.5)*30,e,t[2]+(i()-.5)*30],h=It(i,a,t),{position:r,side:l,index:c}=He([h,...We(i,h,Te)],s),d=new tt;d.setAttribute("position",new g(r,3)),d.setAttribute("side",new g(l,1)),d.setIndex(new g(c,1));const u=new Tt({vertexShader:Ne,fragmentShader:Be,transparent:!0,depthWrite:!1,blending:ee,side:te,uniforms:{uAlpha:{value:1}}}),f=new z(d,u);f.frustumCulled=!1,f.renderOrder=5,this.scene.add(f),this.bolts.length>=De&&this.remove(this.bolts[0]);const A=[t[0]-s[0],t[1]-s[1],t[2]-s[2]],w=Math.hypot(...A)||1;this.bolts.push({mesh:f,age:0,strength:o,center:t,dir:A.map(m=>m/w)})}update(t){let e=0;for(const s of[...this.bolts]){if(s.age+=t,s.age>=Ce){this.remove(s);continue}const o=$e(s.age);s.mesh.material.uniforms.uAlpha.value=o,o*s.strength>e&&(e=o*s.strength,this.flashDir=s.dir)}this.flash=e}remove(t){t.mesh.removeFromParent(),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.bolts=this.bolts.filter(e=>e!==t)}clear(){for(const t of[...this.bolts])this.remove(t);this.flash=0}}const Ue=.7,Xe=.9,pt=.38,Ye=.45,H=[.78,.55,.3],Ke=.8,Ve=.55,G=[.82,.86,.92],U=.3,qe=[.74,.78,.82],Ze=.6,je=.55,R={rain:.42,snow:.55,blizzard:.65,sand:.8,fog:.72},Je=.16,mt=.22,Qe=.25,ts=.2,es=34,ss=60;function is(n,t){const e=x(Math.max(t.cover*Ue,t.rain,t.snow*Xe),0,1);let s=Lt(n,e);const o=(i,a,h)=>{const r=(i.x+i.y+i.z)/3*1.6;return i.clone().lerp(new _(a[0]*r,a[1]*r,a[2]*r),h)};if(t.charge>0&&(s={...s,zenith:s.zenith.clone().multiplyScalar(1-pt*t.charge),horizon:s.horizon.clone().multiplyScalar(1-pt*.7*t.charge),lightColor:s.lightColor.clone().multiplyScalar(1-Ye*t.charge),skyAmb:s.skyAmb.clone().multiplyScalar(1-.3*t.charge)}),t.snow>0&&(s={...s,zenith:o(s.zenith,G,U*t.snow),horizon:o(s.horizon,G,U*t.snow),skyAmb:o(s.skyAmb,G,U*t.snow)}),t.sand>0){const i=Ke*t.sand;s={...s,zenith:o(s.zenith,H,i),horizon:o(s.horizon,H,i),skyAmb:o(s.skyAmb,H,i),sunColor:s.sunColor.clone().multiplyScalar(1-Ve*t.sand),lightColor:s.lightColor.clone().multiplyScalar(1-.35*t.sand).multiply(new _(1,.86,.62).lerp(new _(1,1,1),1-t.sand))}}return t.fog>0&&(s={...s,horizon:o(s.horizon,qe,Ze*t.fog),sunColor:s.sunColor.clone().multiplyScalar(1-je*t.fog),lightColor:s.lightColor.clone().multiplyScalar(1-.3*t.fog)}),s}function os(n){const t=n.snow*x((n.wind-.5)*2,0,1),e=1-(1-R.rain*n.rain)*(1-R.snow*n.snow)*(1-R.blizzard*t)*(1-R.sand*n.sand)*(1-R.fog*n.fog);return x(1-e,Je,1)}function ns(n){return{mist:x(mt+Qe*n.rain+ts*n.snow+(1-mt)*n.fog,0,1),top:bt(es,ss,n.fog)}}const X=[7,17],as=.3,rs=1,ls=.25,hs=.5,Ft=80,cs=9,vt=2,ds=.3,us=24,fs=.5,ps=16,ms=4,Y=[1,.5,.12],M=[16,6],vs=1.5,gs=.3,As=45,ws=16,_s=64,K=1,xs=Uint8Array.from(b,n=>!n.key.includes("~")&&(n.leaf||/(^|_)(log|planks)(_|$)|^thatch|^fluff_|^dry_brush$|^tallgrass$|^fern$|^reed$|^hangvine$|^berry_bush$|^crop_/.test(n.key))?1:0),gt=n=>n>0&&xs[n]===1,J=[[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]],ys=(n,t,e,s)=>J.some(([o,i,a])=>{const h=n.getBlock(t+o,e+i,s+a);return h>0&&b[h].liquid==="water"});class Ss{constructor(t){this.g=t,this.map=new Map,this.clock=0,this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}clear(){this.map.clear(),this.queue=[],this.cursor=0,this.lit=[],this.litAt=-1/0}get count(){return this.map.size}ignite(t,e,s){const o=`${t},${e},${s}`,i=this.g.world.getBlock(t,e,s);return this.map.has(o)||!gt(i)?!1:(this.map.set(o,{key:o,x:t,y:e,z:s,age:0,seen:this.clock,life:X[0]+Math.random()*(X[1]-X[0])}),this.g.sound("fire_ignite",t+.5,e+.5,s+.5,{volume:.5}),!0)}update(t,e){this.clock+=t,this.cursor>=this.queue.length&&(this.queue=[...this.map.keys()],this.cursor=0);const s=this.g.player.body,o=performance.now();for(;this.cursor<this.queue.length;){const i=this.queue[this.cursor++],a=this.map.get(i);if(a&&Math.hypot(a.x-s.x,a.z-s.z)<=Ft&&(this.step(a,i,this.clock-a.seen,e),a.seen=this.clock,performance.now()-o>rs))break}}step(t,e,s,o){const i=this.g.world,a=i.getBlock(t.x,t.y,t.z);if(!gt(a)){this.map.delete(e);return}if(ys(i,t.x,t.y,t.z)){this.putOut(t,e);return}t.age+=s;const h=o(t.x+.5,t.y+1,t.z+.5);if(h>.05&&Math.random()<s*h*hs){this.putOut(t,e);return}if(this.emit(t,s),Math.random()<s*ds&&Math.hypot(t.x-this.g.player.body.x,t.z-this.g.player.body.z)<us&&this.g.sound("fire_crackle",t.x+.5,t.y+.5,t.z+.5,{volume:fs}),t.age>1.5&&Math.random()<s*as){const[r,l,c]=J[Math.floor(Math.random()*J.length)];this.ignite(t.x+r,t.y+l,t.z+c)}t.age>=t.life&&this.burnAway(t,e)}emit(t,e){const s=this.g.particles;for(let o=Math.floor(e*ps+Math.random());o>0;o--)s.add([t.x+Math.random(),t.y+.4+Math.random()*.6,t.z+Math.random()],[(Math.random()-.5)*.6,1.1+Math.random(),(Math.random()-.5)*.6],[Y[0],Y[1]+Math.random()*.4,Y[2]],.12+Math.random()*.08,.5+Math.random()*.4,-1.5);for(let o=Math.floor(e*ms+Math.random());o>0;o--)s.add([t.x+Math.random(),t.y+1+Math.random()*.5,t.z+Math.random()],[.2,.9,.1],[.3,.3,.32],.2+Math.random()*.12,1.4+Math.random(),-.4)}burnAway(t,e){this.g.world.setBlock(t.x,t.y,t.z,0,!1),this.g.sim?.notify(t.x,t.y,t.z),this.g.particles.chips(t.x,t.y,t.z,[.12,.1,.1],8,2),this.map.delete(e)}putOut(t,e){this.g.particles.burst([t.x+.5,t.y+.8,t.z+.5],[.75,.78,.8],6,.8,.18,.9,-.5),this.g.sound("steam_hiss",t.x+.5,t.y+.5,t.z+.5,{volume:.35}),this.g.sound("fire_extinguish",t.x+.5,t.y+.5,t.z+.5,{volume:.5}),this.map.delete(e)}lights(t){if(this.clock>=this.litAt+ls||this.clock<this.litAt){this.litAt=this.clock;const e=[];for(const s of this.map.values()){const o=(s.x-t[0])**2+(s.z-t[2])**2;e.length===vt&&o>=e[e.length-1][0]||(e.push([o,s]),e.sort((i,a)=>i[0]-a[0]),e.length>vt&&e.pop())}this.lit=e.map(([,s])=>s)}return this.lit.filter(e=>this.map.get(e.key)===e).map(e=>[e.x+.5,e.y+.7,e.z+.5,cs*(.8+.2*Math.sin(e.age*17+e.x))])}}class Ms{constructor(t){this.g=t,this.timer=0,this.doused=new Map}clear(){this.doused.clear(),this.timer=0}update(t,e,s,o){if(this.timer-=t,this.timer>0)return;this.timer=vs;const i=this.g,a=i.world,h=i.player.body;if(e>gs){const r=Math.floor(h.x),l=Math.floor(h.y),c=Math.floor(h.z);for(let d=l-M[1];d<=l+M[1];d++)for(let u=c-M[0];u<=c+M[0];u++)for(let f=r-M[0];f<=r+M[0];f++)a.getBlock(f,d,u)!==E.campfire||!o(f+.5,d+1,u+.5)||(a.setBlock(f,d,u,E.basalt_slab,!1),this.doused.set(`${f},${d},${u}`,{x:f,y:d,z:u,since:s}),i.particles.burst([f+.5,d+.6,u+.5],[.8,.82,.85],10,1.1,.2,1.1,-.6),i.sound("steam_hiss",f+.5,d+.5,u+.5,{volume:.6}))}for(const[r,l]of this.doused){const c=a.getBlock(l.x,l.y,l.z);if(c!==E.basalt_slab&&c!==-1){this.doused.delete(r);continue}c===E.basalt_slab&&e<.05&&s-l.since>As&&(a.setBlock(l.x,l.y,l.z,E.campfire,!1),i.particles.burst([l.x+.5,l.y+.5,l.z+.5],[1,.6,.2],8,1.2,.12,.7,-1),this.doused.delete(r))}}}function Es(n,t,e,s,o=Math.random){const i=(l,c,d)=>{const u=n.getBlock(l,c,d);return u===0||u>0&&!b[u].solid&&b[u].liquid===null},a=(l,c,d)=>{const u=n.getBlock(l,c,d);return u>0&&b[u].solid};let h=null,r=1/0;for(let l=0;l<_s;l++){const c=o()*Math.PI*2,d=2+Math.sqrt(o())*(ws-2),u=Math.floor(e.x+Math.cos(c)*d),f=Math.floor(e.z+Math.sin(c)*d),A=t.columnAt(u,f);if(A.top<e.y+3||A.kind===j.WATER||s&&A.kind===j.LEAF)continue;let w=null;for(let p=Math.floor(e.y)+2;p>=Math.floor(e.y)-3;p--)if(a(u,p-1,f)&&i(u,p,f)&&i(u,p+1,f)){w=p;break}if(w===null||A.top<w+3)continue;const m=Math.hypot(u+.5-e.x,f+.5-e.z);if(m>=r)continue;let v=!0;for(let p=1;p*K<m&&v;p++){const y=Math.floor(e.x+(u+.5-e.x)*p*K/m),et=Math.floor(e.z+(f+.5-e.z)*p*K/m);v=i(y,Math.floor(e.y),et)&&i(y,Math.floor(e.y)+1,et)}v&&(h=[u+.5,f+.5],r=m)}return h}function Rs(n,t){const e=n.world,s=n.weather.heightmap,o=n.player.body;for(const i of n.mobs.list){const a=Nt(i).shelter;if(!a||Math.hypot(i.body.x-o.x,i.body.z-o.z)>Ft)continue;if(!t){i.spots.shelter=null;continue}const h=s.columnAt(Math.floor(i.body.x),Math.floor(i.body.z));if(i.body.y+2<h.top&&h.kind!==j.WATER)continue;const r=Es(e,s,i.body,a==="roof");r&&(i.spots.shelter=r,i.state="idle",i.timer=0)}}const V=["cover","rain","snow","sand","fog","charge","wind","windX","windZ"],bs=.5,Ts=.25,Ls=12,Os=160,Is=20,At=.004,Fs=3,zs=.15,Ps=90,ks=.03,Cs=150,wt=.2,Ds=1,_t=[3,32],Ns=.6,Bs=1/15,xt=240,Ws=.7,$s=.3,yt=.08,q=[.4,1.2],Hs=[24,520],Gs=700,Us=.22,Xs=.4,Ys=[24,160],F=6,St=3,Ks=.3,Vs=1.2,qs=48,Zs=220,js=220,Js=2,Qs=.3,ti=.55,ei=.5,si=.5,ii=150,oi=-Math.PI/2,ni=.8,Mt=[.9,2.3],ai=.15,ri=.5,Z={x:.8,z:.6,strength:.12,gust:0,vector:[.096,.072]},Et=[.7,2.6],Rt=.25;function zt(n){return Math.asin(Math.sin(n*Math.PI*2))*180/Math.PI}function li(n){const t=zt(n);return t>=_t[0]&&t<=_t[1]}class mi{constructor(t){const e=t.renderer;this.g=t,this.heightmap=new Bt,this.map=new Wt({sample:(s,o,i,a)=>this.model.sample(s,o,i,a),siteAt:(s,o)=>this.siteAt(s,o,null),forced:()=>this.forced}),this.precip=new Me(e.scene,this.heightmap.texture,e.motion),this.live=$t(e),this.field=new Ht(e),this.dome=new Gt(e.scene,e.uniforms,this.map.texture),this.bolts=new Ge(e.scene),this.dome.setVisible(!1),this.fires=new Ss(t),this.campfires=new Ms(t),this.windGainBase=1,this.cost=0,this.running=!1,this.reset()}reset(){this.model=st(0),this.t=0,this.seed=0,this.forced=null,this.clock={t:0,tod:0},this.site={humid:0,cold:0,arid:0,harbour:0,biome:0},this.local=Object.fromEntries(V.map(t=>[t,0])),this.local.windX=1,this.wind={...Z,vector:[...Z.vector]},this.damp=0,this.puddle=0,this.rainbow=0,this.rainbowFor=0,this.peakRain=0,this.siteTimer=0,this.strikeTimer=1,this.shelterTimer=0,this.wet=!1,this.fires.clear(),this.campfires.clear(),this.bolts.clear(),this.heightmap.detach(),this.map.reset()}get active(){const t=this.g;return this.running&&t.settings.weather!==!1&&!t.ages?.id&&!t.backdrop&&t.deepShare<1}start(t={}){const e=this.g;this.reset(),this.seed=Ut(e.seed),this.model=st(this.seed,(t.fronts??[]).map(o=>({...o}))),this.model.state.calm=t.calm??0,this.t=t.t??Xt(Yt(this.seed,77,0,0))*Fs*Kt,this.forced=t.forced??null,this.heightmap.attach(e.world),this.running=!0,this.refreshClock();const s=e.player.body;this.site=this.siteAt(s.x,s.z,s.y),this.map.fill(s.x,s.z,this.clock),this.snap(),t.go&&this.go(t.go)}stop(){this.running=!1,this.reset(),this.hide()}toJSON(){return{t:Math.round(this.t),forced:this.forced,fronts:this.model.fronts,calm:this.model.state.calm}}siteAt(t,e,s){const o=this.g.world.terrain.profile(Math.floor(t),Math.floor(e));return Vt(o,s??o.h??it+4)}refreshClock(){this.clock.t=this.t,this.clock.tod=this.g.timeOfDay}fieldsAt(t,e,s){if(!this.forced)return this.model.sample(t,e,this.clock,s);const[o,i]=qt(this.seed,this.t,t,e);return{...Zt(this.forced,s.cold),windX:o,windZ:i}}snap(){const t=this.g.player.body,e=this.fieldsAt(t.x,t.z,this.site);for(const s of V)this.local[s]=e[s]}get kind(){return jt(this.local,this.site.harbour)}set(t){if(t==="auto")this.forced=null;else if(ot.includes(t))this.forced=t;else throw new Error(`weather: unknown kind "${t}" (use ${ot.join(", ")} or auto)`);this.map.reset(),this.map.fill(this.g.player.body.x,this.g.player.body.z,this.clock),this.snap()}addFront({radius:t=320,seconds:e=120,distance:s=700,bearing:o=Math.random()*Math.PI*2,boost:i=.9,charge:a=1}={}){const h=this.g.player.body,r=s/e,l={x:h.x+Math.cos(o)*s,z:h.z+Math.sin(o)*s,vx:-Math.cos(o)*r,vz:-Math.sin(o)*r,radius:t,t0:this.t,boost:i,charge:a};return this.model.fronts.push(l),l}go(t){if(t!=="front"){this.set(t);return}this.set("auto"),this.model.fronts.length=0,this.model.state.calm=si,this.addFront({seconds:ii,bearing:oi}),this.snap()}forceRainbow(){this.rainbowFor=xt}status(){const t=this.local,e=s=>s.toFixed(2);return`${Jt[this.kind]}${this.forced?" (forced)":""}: cover ${e(t.cover)} rain ${e(t.rain)} snow ${e(t.snow)} dust ${e(t.sand)} fog ${e(t.fog)} charge ${e(t.charge)} wind ${e(t.wind)}; ground damp ${e(this.damp)} puddles ${e(this.puddle)}; fires ${this.fires.count}; ${this.cost.toFixed(2)} ms/frame`}hide(){this.precip.update({time:0,centre:[0,0,0],rain:0,snow:0,sand:0,wind:[0,0],light:1,density:1,resY:540,aspect:1}),this.dome.setVisible(!1),this.live.wetness.set(0,0),this.live.rainNow.value=0,this.live.windGain.value=1,this.bolts.clear()}update(t){if(!this.active){this.shown&&(this.hide(),this.shown=!1),this.field.set(Z);return}const e=performance.now(),s=this.g,o=s.player.body,i=this.local;this.shown=!0,this.t+=t,this.refreshClock(),this.siteTimer-=t,this.siteTimer<=0&&(this.site=this.siteAt(o.x,o.z,o.y),this.siteTimer=Ts);const a=this.fieldsAt(o.x,o.z,this.site),h=1-Math.exp(-t*bs);for(const l of V)i[l]+=(a[l]-i[l])*h;const r=i.rain+i.snow+i.sand>At;this.heightmap.update(o.x,o.z,r?Os:Ls),this.map.update(o.x,o.z,this.clock,Is),this.updateGround(t),this.updateRainbow(t),this.updateLightning(t),this.updateEffects(t),this.cost+=(performance.now()-e-this.cost)*.05}updateGround(t){const e=this.local,s=P(this.g.timeOfDay).day,o=e.rain>At,i=(1+Ds*s)*t;this.damp=x(this.damp+(o?e.rain*zs*t:-i/Ps)-e.snow*wt*t,0,1),this.puddle=x(this.puddle+(o?e.rain*ks*t:-i/Cs)-e.snow*wt*t*.5,0,1),this.live.wetness.set(this.damp,this.puddle),this.live.rainNow.value=e.rain}updateRainbow(t){const e=this.local,s=this.g.timeOfDay;this.peakRain=Math.max(this.peakRain,e.rain),this.peakRain>$s&&e.rain<yt&&(li(s)&&Math.random()<Ns&&(this.rainbowFor=xt),this.peakRain=0),this.rainbowFor=Math.max(0,this.rainbowFor-t);const o=this.rainbowFor>0&&e.cover<Ws&&e.rain<yt&&zt(s)>0?1:0;this.rainbow=x(this.rainbow+(o>this.rainbow?Bs:-.011111111111111112)*t,0,1)}updateLightning(t){if(this.bolts.update(t),this.strikeTimer-=t,this.strikeTimer>0||(this.strikeTimer=q[0]+Math.random()*(q[1]-q[0]),this.map.anyCharge<.05&&this.local.charge<.05))return;const e=this.g,s=e.player.body,o=Math.random()<Xs,[i,a]=o?Ys:Hs,h=Math.random()*Math.PI*2,r=i+Math.sqrt(Math.random())*(a-i),l=s.x+Math.cos(h)*r,c=s.z+Math.sin(h)*r,d=this.map.sampleAt(l,c);Math.random()>d.charge*d.precip*Us*4||d.kind>.25||this.strike(l,c)}strike(t,e){const s=this.g,o=s.player.body;let i=Math.floor(t),a=Math.floor(e),h=this.heightmap.scanAt(i,a).top;for(let c=-F;c<=F;c+=St)for(let d=-F;d<=F;d+=St){const u=this.heightmap.scanAt(Math.floor(t)+d,Math.floor(e)+c).top;u>h&&(h=u,i=Math.floor(t)+d,a=Math.floor(e)+c)}const r=h>0?h:it+2,l=Math.hypot(i-o.x,a-o.z);if(!(l>Gs)&&(this.bolts.strike([i+.5,r,a+.5],nt,s.player.eye,1/(1+(l/js)**2)),s.sfxWire.thunder(i+.5,r,a+.5),h>0&&!s.net.running&&Math.random()<Ks*(1-this.local.rain*.6))){for(const[c,d,u]of[[0,-1,0],[0,0,0],[1,-1,0],[-1,-1,0],[0,-1,1],[0,-1,-1]])if(this.fires.ignite(i+c,r+d,a+u))break}}updateEffects(t){const e=this.g,s=this.local,o=e.renderer,i=P(e.timeOfDay).day,a=o.gl.getDrawingBufferSize(o.sizeScratch),h=this.wind=hi(e.windTurn?{...s,windX:-s.windX,windZ:-s.windZ}:s,this.t),[r,l]=[h.x,h.z];this.precip.update({time:this.t,centre:e.player.eye,rain:s.rain,snow:s.snow,sand:s.sand,wind:h.vector,light:Rt+(1-Rt)*i,density:e.settings.weatherParticles??1,resY:a.y,aspect:a.x/a.y}),this.dome.setVisible(!0),this.dome.update({camera:e.player.eye,flash:this.bolts.flash,precipAny:Math.max(this.map.any,s.rain,s.snow,s.sand),rainbow:this.rainbow}),o.uniforms.uWindDir.value.set(r,l),this.field.set(h),this.live.windGain.value=bt(Et[0],Et[1],h.strength);const c=e.soundscape;Math.abs(s.rain-(this.soundSent??-1))>.02&&(c.rain=s.rain,this.soundSent=s.rain),e.sim.growSpeed=1+ni*s.rain,!e.net.running&&(this.fires.update(t,(d,u,f)=>this.heightmap.exposed(d,u,f)?s.rain:0),this.campfires.update(t,s.rain,this.t,(d,u,f)=>this.heightmap.exposed(d,u,f)),this.shelterTimer-=t,this.shelterTimer<=0&&(this.shelterTimer=Js,this.wet=s.rain>Qs||s.snow>ti||s.sand>ei,Rs(e,this.wet)))}renderArgs(t,e){if(!this.active)return{};const s=this.local,o=this.g.landmarkWeather.gloom,i=ns(s);this.g.renderer.uniforms.uMistLevel.value=i.top;const a=this.bolts.flash;return{sky:is(Lt(P(t),o),s),fogScale:os(s)*(1-.45*o),mist:i.mist,brightness:e*(1+Vs*a)}}lights(t){if(!this.active)return[];const e=this.fires.lights(t);for(const s of this.bolts.bolts){const o=s.mesh.material.uniforms.uAlpha.value,i=s.center;i&&Math.hypot(i[0]-t[0],i[2]-t[2])<Zs&&o>.05&&e.push([i[0],i[1]+nt*.1,i[2],qs*o])}return e}dispose(){this.precip.dispose(),this.dome.dispose(),this.bolts.clear(),this.heightmap.dispose(),this.map.dispose()}}function hi(n,t){const[e,s]=ci(n.windX,n.windZ),o=(Math.sin(t*Mt[0])+Math.sin(t*Mt[1]+1.7))/2,i=x(n.wind*(1+(ai+ri*n.charge)*o),0,1);return{x:e,z:s,strength:i,gust:o,vector:[e*i,s*i]}}const ci=(n,t)=>{const e=Math.hypot(n,t);return e<1e-6?[1,0]:[n/e,t/e]};export{mi as Weather,li as rainbowLight,zt as sunElevation,hi as windNow};
