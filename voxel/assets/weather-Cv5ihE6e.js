import{w as b,B as h,h as M,V as v,a3 as _}from"./three-CIn0ez7G.js";import{aK as L,aL as c,aM as E,aN as m,af as w,aO as F}from"./main-CXdLXRdT.js";import"./audio-B5qHAFLD.js";import"./vendor-BWmY_m8M.js";import"./materials-CH_P9swV.js";import"./vary-Dtd1PNn-.js";const k=40,z=70,d=22,N=40,T=.22,O=["Far below, a pick strikes stone. Once.","The lamp at the mine mouth leans toward you.","A cart rolls a little way on its own, then stops.","Someone below is counting. You lose the number."],C=(r,t,e,i)=>r==="house"&&t&&e?F:r==="occupied"&&i?O:null;class I{constructor(t){this.g=t,this.wait=d}update(t){const e=this.g,i=e.world,o=e.player;if(!i||!o)return;const s=o.body,a=L(i.terrain.seed,s.x,s.z);if(!a)return;const[y,A]=c(a,E,0),[x,S]=c(a,m[0],m[1]),l=C(a.kind,w(e.timeOfDay).night>.5,Math.hypot(s.x-y,s.z-A)<k,Math.hypot(s.x-x,s.z-S)<z);l&&(this.wait-=t,!(this.wait>0)&&(this.wait=d+Math.random()*N,e.say(l[Math.floor(Math.random()*l.length)]),e.sound("foe_wail",s.x,s.y+2,s.z,{volume:T})))}}const n=3200,p=34,R=26,G=22,U=8,$=1.3,f=.12,g=.8,P=.45,V=.78,W=.5,B=.85,u=[.46,.52,.58],H=`
attribute vec4 seed; attribute float tip;
uniform float uTime; uniform vec3 uCentre; uniform float uStrength;
varying float vAlpha;
void main() {
  float fall = ${G.toFixed(1)} + seed.w * ${U.toFixed(1)};
  vec3 box = vec3(${p.toFixed(1)}, ${R.toFixed(1)}, ${p.toFixed(1)});
  vec3 p = seed.xyz * box;
  p.y -= uTime * fall;
  vec3 rel = mod(p - (uCentre - box * 0.5), box);
  vec3 world = uCentre - box * 0.5 + rel;
  world += vec3(${f.toFixed(2)}, 1.0, ${f.toFixed(2)}) * tip * ${$.toFixed(2)};
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  float edge = min(min(rel.x, box.x - rel.x) / 5.0, min(rel.z, box.z - rel.z) / 5.0);
  float vert = min(rel.y, box.y - rel.y) / 4.0;
  vAlpha = clamp(min(edge, vert), 0.0, 1.0) * uStrength * (0.5 + 0.5 * seed.w) * (1.0 - 0.55 * tip);
}`,Y=`
varying float vAlpha;
void main() {
  if (vAlpha <= 0.01) discard;
  gl_FragColor = vec4(0.72, 0.8, 0.92, vAlpha * 0.6);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class X{constructor(t){this.geo=new b;const e=new Float32Array(n*2*4),i=new Float32Array(n*2);for(let o=0;o<n;o++){const s=[Math.random(),Math.random(),Math.random(),Math.random()];for(let a=0;a<2;a++)e.set(s,(o*2+a)*4),i[o*2+a]=a}this.geo.setAttribute("position",new h(new Float32Array(n*2*3),3)),this.geo.setAttribute("seed",new h(e,4)),this.geo.setAttribute("tip",new h(i,1)),this.material=new M({vertexShader:H,fragmentShader:Y,transparent:!0,depthWrite:!1,uniforms:{uTime:{value:0},uCentre:{value:new v},uStrength:{value:0}}}),this.lines=new _(this.geo,this.material),this.lines.frustumCulled=!1,this.lines.visible=!1,t.add(this.lines)}set(t,e,i){this.lines.visible=t>.001;const o=this.material.uniforms;o.uStrength.value=t,o.uTime.value=e,o.uCentre.value.set(i[0],i[1],i[2])}dispose(){this.lines.removeFromParent(),this.geo.dispose(),this.material.dispose()}}function D(r,t){if(t<=0)return r;const e=o=>{const s=(o.x+o.y+o.z)/3*1.1;return new v(u[0]*s*1.6,u[1]*s*1.6,u[2]*s*1.6)},i=o=>o.clone().lerp(e(o),V*t);return{...r,zenith:i(r.zenith),horizon:i(r.horizon),sunColor:r.sunColor.clone().multiplyScalar(1-B*t),lightColor:r.lightColor.clone().multiplyScalar(1-W*t),skyAmb:i(r.skyAmb)}}function K(r,t,e){const i=r.profile(Math.floor(t),Math.floor(e)).lm;return{rain:i?.rain??0,gloom:i?.gloom??0}}class et{constructor(t){this.g=t,this.streaks=new X(t.renderer.scene),this.haunt=new I(t),this.level=0,this.gloom=0,this.clock=0,this.soundSent=0}update(t){const e=this.g,i=e.world,o=e.player,s=i&&o?K(i.terrain,o.body.x,o.body.z):{rain:0,gloom:0};(e.weather?.active||e.deepShare>=1)&&(s.rain=0),this.level+=(s.rain-this.level)*Math.min(1,t*g),this.gloom+=(s.gloom-this.gloom)*Math.min(1,t*g),this.clock+=t,this.haunt.update(t),this.streaks.set(this.level,this.clock,o?o.eye:[0,0,0]),Math.abs(this.level-this.soundSent)>.02&&(e.soundscape.rain=this.level,this.soundSent=this.level)}skyArgs(t){const e=Math.max(this.level,this.gloom);return e<.01?{}:{sky:D(w(t),e),fogScale:1-P*e}}dispose(){this.streaks.dispose()}}export{p as BOX_XZ,R as BOX_Y,n as DROPS,et as LandmarkWeather,X as RainStreaks,D as overcastSky,K as weatherAt};
