import{B as M,d as c,S as _,V as h,L as F}from"./three-BvPJg7vj.js";import{d6 as C,d7 as f,d8 as E,d9 as g,bi as y,da as k,cH as d,cF as z}from"./main-DWBA-UCb.js";import{ns as O}from"./audio-BALCezCF.js";import"./vendor-DGezWhOh.js";import"./materials-CH_P9swV.js";import"./vary-Dtd1PNn-.js";const T=40,N=70,v=22,R=40,I=.22,G=["Far below, a pick strikes stone. Once.","The lamp at the mine mouth leans toward you.","A cart rolls a little way on its own, then stops.","Someone below is counting. You lose the number."],H=(s,t,o,r)=>s==="house"&&t&&o?k:s==="occupied"&&r?G:null;class ${constructor(t){this.g=t,this.wait=v}update(t){const o=this.g,r=o.world,i=o.player;if(!r||!i)return;const e=i.body,a=C(r.terrain.seed,e.x,e.z);if(!a)return;const[n,A]=f(a,E,0),[b,L]=f(a,g[0],g[1]),m=H(a.kind,y(o.timeOfDay).night>.5,Math.hypot(e.x-n,e.z-A)<T,Math.hypot(e.x-b,e.z-L)<N);m&&(this.wait-=t,!(this.wait>0)&&(this.wait=v+Math.random()*R,o.say(m[Math.floor(Math.random()*m.length)]),o.sound("foe_wail",e.x,e.y+2,e.z,{volume:I})))}}const l=3200,u=34,x=26,P=22,U=8,V=1.3,w=.12,S=.8,W=.45,B=.78,Y=.5,D=.85,p=[.46,.52,.58],X=.4,j=`
${O}
attribute vec4 seed; attribute float tip;
uniform float uTime, uStrength;
uniform vec3 uCentreMod; // the box centre modulo the box size: the streaks wrap in the box, so only this matters for where they are in it
uniform vec3 uCentreHi, uCentreLo; // the box centre as world (hi, lo), shaders/frame.js frameFromSplit
varying float vAlpha;
void main() {
  float fall = ${P.toFixed(1)} + seed.w * ${U.toFixed(1)};
  vec3 box = vec3(${u.toFixed(1)}, ${x.toFixed(1)}, ${u.toFixed(1)});
  vec3 p = seed.xyz * box;
  p.y -= uTime * fall;
  vec3 rel = mod(p - (uCentreMod - box * 0.5), box);
  vec3 world = frameFromSplit(uCentreHi, uCentreLo) - box * 0.5 + rel;
  world += vec3(${w.toFixed(2)}, 1.0, ${w.toFixed(2)}) * tip * ${V.toFixed(2)};
  gl_Position = projectionMatrix * vec4(viewFromFrame(world), 1.0);
  float edge = min(min(rel.x, box.x - rel.x) / 5.0, min(rel.z, box.z - rel.z) / 5.0);
  float vert = min(rel.y, box.y - rel.y) / 4.0;
  vAlpha = clamp(min(edge, vert), 0.0, 1.0) * uStrength * (0.5 + 0.5 * seed.w) * (1.0 - 0.55 * tip);
}`,K=`
varying float vAlpha;
void main() {
  if (vAlpha <= 0.01) discard;
  gl_FragColor = vec4(0.72, 0.8, 0.92, vAlpha * 0.6);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class Z{constructor(t,o){this.geo=new M;const r=new Float32Array(l*2*4),i=new Float32Array(l*2);for(let e=0;e<l;e++){const a=[Math.random(),Math.random(),Math.random(),Math.random()];for(let n=0;n<2;n++)r.set(a,(e*2+n)*4),i[e*2+n]=n}this.geo.setAttribute("position",new c(new Float32Array(l*2*3),3)),this.geo.setAttribute("seed",new c(r,4)),this.geo.setAttribute("tip",new c(i,1)),this.material=new _({vertexShader:j,fragmentShader:K,transparent:!0,depthWrite:!1,uniforms:{uTime:{value:0},uCentreMod:{value:new h},uCentreHi:{value:new h},uCentreLo:{value:new h},uStrength:{value:0},uCamLocal:o.uniforms.uCamLocal,uOrigin:o.uniforms.uOrigin}}),this.lines=new F(this.geo,this.material),this.lines.frustumCulled=!1,this.lines.visible=!1,t.add(this.lines)}set(t,o,r){this.lines.visible=t>.001;const i=this.material.uniforms;i.uStrength.value=t,i.uTime.value=o,i.uCentreMod.value.set(d(r[0],u),d(r[1],x),d(r[2],u));const{hi:e,lo:a}=z(r);i.uCentreHi.value.set(...e),i.uCentreLo.value.set(...a)}dispose(){this.lines.removeFromParent(),this.geo.dispose(),this.material.dispose()}}function q(s,t){if(t<=0)return s;const o=e=>{const a=(e.x+e.y+e.z)/3*1.1;return new h(p[0]*a*1.6,p[1]*a*1.6,p[2]*a*1.6)},r=1-X*t,i=e=>e.clone().lerp(o(e),B*t).multiplyScalar(r);return{...s,zenith:i(s.zenith),horizon:i(s.horizon),sunColor:s.sunColor.clone().multiplyScalar(1-D*t),lightColor:s.lightColor.clone().multiplyScalar(1-Y*t),skyAmb:i(s.skyAmb)}}function J(s,t,o){const r=s.profile(Math.floor(t),Math.floor(o)).lm;return{rain:r?.rain??0,gloom:r?.gloom??0}}class st{constructor(t){this.g=t,this.streaks=new Z(t.renderer.scene,t.renderer),this.haunt=new $(t),this.level=0,this.gloom=0,this.clock=0,this.soundSent=0}update(t){const o=this.g,r=o.world,i=o.player,e=r&&i?J(r.terrain,i.body.x,i.body.z):{rain:0,gloom:0};(o.weather?.active||o.deepShare>=1)&&(e.rain=0),this.level+=(e.rain-this.level)*Math.min(1,t*S),this.gloom+=(e.gloom-this.gloom)*Math.min(1,t*S),this.clock+=t,this.haunt.update(t),this.streaks.set(this.level,this.clock,i?i.eye:[0,0,0]),Math.abs(this.level-this.soundSent)>.02&&(o.soundscape.rain=this.level,this.soundSent=this.level)}skyArgs(t){const o=Math.max(this.level,this.gloom);return o<.01?{}:{sky:q(y(t),o),fogScale:1-W*o}}dispose(){this.streaks.dispose()}}export{u as BOX_XZ,x as BOX_Y,l as DROPS,st as LandmarkWeather,Z as RainStreaks,q as overcastSky,J as weatherAt};
