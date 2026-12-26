import{v as A,a as x}from"./three-Cn300vrs.js";import{aF as S,aG as E,aH as _,aI as L,aJ as P}from"./main-mFjHKrc6.js";const F={PIXEL:0,PUFF:1,BUBBLE:2},m=6e3,M=1.5,q=.12,C=.4,y=4.5,w=8,b=`
attribute vec3 ipos, iprev; attribute float size; attribute vec4 pcolor; attribute float shape;
varying vec4 vColor; varying float vShape; varying float vFog;
uniform float uScale, uUnder, uFogDensity, uFogNear, uFogFar;
${L}
void main() {
  vColor = pcolor; vShape = shape;
  float d = -(viewMatrix * vec4(ipos, 1.0)).z;
  vFog = uUnder > 0.5 ? exp(-d * uFogDensity) : 1.0 - smoothstep(uFogNear, uFogFar, d);
  gl_Position = streakCorner(ipos, iprev, max(size * uScale / max(d, 0.05), ${M.toFixed(1)}), position.xy, 0.0);
}`,z=`
varying vec4 vColor; varying float vShape; varying float vFog;
${_}
float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}
void main() {
  vec2 pc = streakCoord(); // the spot on the sprite's square (what gl_PointCoord was for the old points), along its sweep
  if (pc.x < 0.0 || pc.y < 0.0 || pc.x > 1.0 || pc.y > 1.0) discard;
  float a = vColor.a * vFog * vStreakShare;
  if (vShape > 1.5) {
    // bubble: a ring on a 7 x 7 pixel grid, a bright highlight at the upper left, a faint fill
    vec2 q = (floor(pc * 7.0) + 0.5) / 7.0 - 0.5;
    float d = length(q) * 2.0;
    float ring = smoothstep(0.55, 0.75, d) * (1.0 - smoothstep(0.9, 1.05, d));
    float shine = 1.0 - step(0.13, length(q - vec2(-0.2, -0.2)));
    a *= max(max(ring, shine * 1.3), 0.12 * (1.0 - step(1.0, d)));
  } else if (vShape > 0.5) {
    // puff: a soft square of 5 x 5 pixels, cut into a few alpha steps with the ordered dither (no round shapes: everything is square)
    vec2 sq = (floor(pc * 5.0) + 0.5) / 5.0 - 0.5;
    float soft = 1.0 - smoothstep(0.0, 1.0, max(abs(sq.x), abs(sq.y)) * 2.0);
    a = floor(a * soft * soft * ${w.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${w.toFixed(1)};
  }
  if (a <= 0.01) discard;
  gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)), min(a, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class B{constructor(t,h){this.onPop=h,this.n=0;const i=m;this.pos=new Float32Array(i*3),this.prev=new Float32Array(i*3),this.vel=new Float32Array(i*3),this.col=new Float32Array(i*4),this.size=new Float32Array(i),this.shape=new Float32Array(i),this.life=new Float32Array(i),this.maxLife=new Float32Array(i),this.alpha=new Float32Array(i),this.grav=new Float32Array(i),this.drag=new Float32Array(i),this.grow=new Float32Array(i),this.wind=new Float32Array(i),this.sway=new Float32Array(i),this.phase=new Float32Array(i),this.ceil=new Float32Array(i),this.react=new Float32Array(i),this.floor=new Float32Array(i),this.land=new Array(i).fill(null),this.geo=S(i),this.attrs=E(this.geo,{ipos:[this.pos,3],iprev:[this.prev,3],pcolor:[this.col,4],size:[this.size,1],shape:[this.shape,1]});const e=t.uniforms;this.material=new A({vertexShader:b,fragmentShader:z,transparent:!0,depthWrite:!1,uniforms:{uScale:{value:600},uUnder:e.uUnder,uFogDensity:e.uFogDensity,uFogNear:e.uFogNear,uFogFar:e.uFogFar,...t.motion.uniforms}}),t.motion.onEnd(()=>this.prev.set(this.pos.subarray(0,this.n*3))),this.points=new x(this.geo,this.material),this.points.frustumCulled=!1,this.points.renderOrder=4,t.scene.add(this.points)}setScale(t){this.material.uniforms.uScale.value=t*.9}add({p:t,v:h=[0,0,0],rgb:i,alpha:e=1,size:v,life:s,shape:a=F.PIXEL,grav:l=0,drag:n=0,grow:p=0,wind:c=0,sway:f=0,react:r=0,ceil:g=1/0,floor:u=-1/0,land:d=null}){if(this.n>=m)return;const o=this.n++;this.pos[o*3]=t[0],this.pos[o*3+1]=t[1],this.pos[o*3+2]=t[2],this.prev[o*3]=t[0],this.prev[o*3+1]=t[1],this.prev[o*3+2]=t[2],this.vel[o*3]=h[0],this.vel[o*3+1]=h[1],this.vel[o*3+2]=h[2],this.col[o*4]=i[0],this.col[o*4+1]=i[1],this.col[o*4+2]=i[2],this.col[o*4+3]=0,this.size[o]=v,this.shape[o]=a,this.life[o]=s,this.maxLife[o]=s,this.alpha[o]=e,this.grav[o]=l,this.drag[o]=n,this.grow[o]=p,this.wind[o]=c,this.sway[o]=f,this.phase[o]=Math.random()*Math.PI*2,this.ceil[o]=g,this.floor[o]=u,this.land[o]=d,this.react[o]=r}update(t,h,i=null){const e=[0,0,0],v=!!i?.active||!!i?.blasts.length;let s=0;for(;s<this.n;){this.life[s]-=t;const a=s*3;if(this.life[s]<=0){this.finish(s);continue}const l=Math.max(0,1-this.drag[s]*t),n=Math.min(1,this.wind[s]*t);if(this.vel[a]=this.vel[a]*l+(h[0]-this.vel[a])*n,this.vel[a+1]=(this.vel[a+1]-this.grav[s]*t)*l,this.vel[a+2]=this.vel[a+2]*l+(h[1]-this.vel[a+2])*n,v&&this.react[s]>0&&i.covers(this.pos[a],this.pos[a+1],this.pos[a+2])){i.pushAt(this.pos[a],this.pos[a+1],this.pos[a+2],e);const r=this.react[s]*t;this.vel[a]+=e[0]*r,this.vel[a+1]+=e[1]*r,this.vel[a+2]+=e[2]*r}const p=this.maxLife[s]-this.life[s],c=this.sway[s];if(this.pos[a]+=(this.vel[a]+c*Math.cos(p*y+this.phase[s]))*t,this.pos[a+1]+=this.vel[a+1]*t,this.pos[a+2]+=(this.vel[a+2]+c*Math.sin(p*y*.8+this.phase[s]))*t,this.size[s]+=this.grow[s]*t,this.pos[a+1]>=this.ceil[s]){this.life[s]=0,this.finish(s);continue}if(this.land[s]){if(this.pos[a+1]<=this.floor[s]){const r=this.land[s],g=this.pos[a],u=this.floor[s],d=this.pos[a+2];this.removeAt(s),r(g,u,d);continue}this.col[s*4+3]=this.alpha[s],s++;continue}const f=this.life[s]/this.maxLife[s];this.col[s*4+3]=this.alpha[s]*Math.min(1,(1-f)/q)*Math.min(1,f/C),s++}P(this.geo,this.attrs,this.n)}finish(t){this.shape[t]===F.BUBBLE&&this.onPop(this.pos[t*3],this.pos[t*3+1],this.pos[t*3+2],this.size[t]),this.removeAt(t)}removeAt(t){const h=--this.n;if(t===h){this.land[t]=null;return}for(const[i,e]of[[this.pos,3],[this.prev,3],[this.vel,3],[this.col,4]])i.copyWithin(t*e,h*e,h*e+e);for(const i of[this.size,this.shape,this.life,this.maxLife,this.alpha,this.grav,this.drag,this.grow,this.wind,this.sway,this.phase,this.ceil,this.floor,this.react])i[t]=i[h];this.land[t]=this.land[h],this.land[h]=null}clear(){this.n=0,this.land.fill(null),this.geo.setDrawRange(0,0)}dispose(){this.points.removeFromParent(),this.geo.dispose(),this.material.dispose()}}export{F as S,B as a};
