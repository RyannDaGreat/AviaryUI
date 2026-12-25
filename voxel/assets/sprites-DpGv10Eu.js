import{h as w,M as A}from"./three-CIn0ez7G.js";import{aa as x,ab as S,ac as E,ad as _,ae as b}from"./main-CXdLXRdT.js";const u={PIXEL:0,PUFF:1,BUBBLE:2},g=6e3,L=1.5,M=.12,P=.4,d=4.5,F=8,q=`
attribute vec3 ipos, iprev; attribute float size; attribute vec4 pcolor; attribute float shape;
varying vec4 vColor; varying float vShape; varying float vFog;
uniform float uScale, uUnder, uFogDensity, uFogNear, uFogFar;
${_}
void main() {
  vColor = pcolor; vShape = shape;
  float d = -(viewMatrix * vec4(ipos, 1.0)).z;
  vFog = uUnder > 0.5 ? exp(-d * uFogDensity) : 1.0 - smoothstep(uFogNear, uFogFar, d);
  gl_Position = streakCorner(ipos, iprev, max(size * uScale / max(d, 0.05), ${L.toFixed(1)}), position.xy, 0.0);
}`,C=`
varying vec4 vColor; varying float vShape; varying float vFog;
${E}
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
    a = floor(a * soft * soft * ${F.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${F.toFixed(1)};
  }
  if (a <= 0.01) discard;
  gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)), min(a, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class U{constructor(s,o){this.onPop=o,this.n=0;const t=g;this.pos=new Float32Array(t*3),this.prev=new Float32Array(t*3),this.vel=new Float32Array(t*3),this.col=new Float32Array(t*4),this.size=new Float32Array(t),this.shape=new Float32Array(t),this.life=new Float32Array(t),this.maxLife=new Float32Array(t),this.alpha=new Float32Array(t),this.grav=new Float32Array(t),this.drag=new Float32Array(t),this.grow=new Float32Array(t),this.wind=new Float32Array(t),this.sway=new Float32Array(t),this.phase=new Float32Array(t),this.ceil=new Float32Array(t),this.floor=new Float32Array(t),this.land=new Array(t).fill(null),this.geo=x(t),this.attrs=S(this.geo,{ipos:[this.pos,3],iprev:[this.prev,3],pcolor:[this.col,4],size:[this.size,1],shape:[this.shape,1]});const i=s.uniforms;this.material=new w({vertexShader:q,fragmentShader:C,transparent:!0,depthWrite:!1,uniforms:{uScale:{value:600},uUnder:i.uUnder,uFogDensity:i.uFogDensity,uFogNear:i.uFogNear,uFogFar:i.uFogFar,...s.motion.uniforms}}),s.motion.onEnd(()=>this.prev.set(this.pos.subarray(0,this.n*3))),this.points=new A(this.geo,this.material),this.points.frustumCulled=!1,this.points.renderOrder=4,s.scene.add(this.points)}setScale(s){this.material.uniforms.uScale.value=s*.9}add({p:s,v:o=[0,0,0],rgb:t,alpha:i=1,size:e,life:h,shape:r=u.PIXEL,grav:l=0,drag:n=0,grow:p=0,wind:f=0,sway:c=0,ceil:v=1/0,floor:m=-1/0,land:y=null}){if(this.n>=g)return;const a=this.n++;this.pos[a*3]=s[0],this.pos[a*3+1]=s[1],this.pos[a*3+2]=s[2],this.prev[a*3]=s[0],this.prev[a*3+1]=s[1],this.prev[a*3+2]=s[2],this.vel[a*3]=o[0],this.vel[a*3+1]=o[1],this.vel[a*3+2]=o[2],this.col[a*4]=t[0],this.col[a*4+1]=t[1],this.col[a*4+2]=t[2],this.col[a*4+3]=0,this.size[a]=e,this.shape[a]=r,this.life[a]=h,this.maxLife[a]=h,this.alpha[a]=i,this.grav[a]=l,this.drag[a]=n,this.grow[a]=p,this.wind[a]=f,this.sway[a]=c,this.phase[a]=Math.random()*Math.PI*2,this.ceil[a]=v,this.floor[a]=m,this.land[a]=y}update(s,o){let t=0;for(;t<this.n;){this.life[t]-=s;const i=t*3;if(this.life[t]<=0){this.finish(t);continue}const e=Math.max(0,1-this.drag[t]*s),h=Math.min(1,this.wind[t]*s);this.vel[i]=this.vel[i]*e+(o[0]-this.vel[i])*h,this.vel[i+1]=(this.vel[i+1]-this.grav[t]*s)*e,this.vel[i+2]=this.vel[i+2]*e+(o[1]-this.vel[i+2])*h;const r=this.maxLife[t]-this.life[t],l=this.sway[t];if(this.pos[i]+=(this.vel[i]+l*Math.cos(r*d+this.phase[t]))*s,this.pos[i+1]+=this.vel[i+1]*s,this.pos[i+2]+=(this.vel[i+2]+l*Math.sin(r*d*.8+this.phase[t]))*s,this.size[t]+=this.grow[t]*s,this.pos[i+1]>=this.ceil[t]){this.life[t]=0,this.finish(t);continue}if(this.land[t]){if(this.pos[i+1]<=this.floor[t]){const p=this.land[t],f=this.pos[i],c=this.floor[t],v=this.pos[i+2];this.removeAt(t),p(f,c,v);continue}this.col[t*4+3]=this.alpha[t],t++;continue}const n=this.life[t]/this.maxLife[t];this.col[t*4+3]=this.alpha[t]*Math.min(1,(1-n)/M)*Math.min(1,n/P),t++}b(this.geo,this.attrs,this.n)}finish(s){this.shape[s]===u.BUBBLE&&this.onPop(this.pos[s*3],this.pos[s*3+1],this.pos[s*3+2],this.size[s]),this.removeAt(s)}removeAt(s){const o=--this.n;if(s===o){this.land[s]=null;return}for(const[t,i]of[[this.pos,3],[this.prev,3],[this.vel,3],[this.col,4]])t.copyWithin(s*i,o*i,o*i+i);for(const t of[this.size,this.shape,this.life,this.maxLife,this.alpha,this.grav,this.drag,this.grow,this.wind,this.sway,this.phase,this.ceil,this.floor])t[s]=t[o];this.land[s]=this.land[o],this.land[o]=null}clear(){this.n=0,this.land.fill(null),this.geo.setDrawRange(0,0)}dispose(){this.points.removeFromParent(),this.geo.dispose(),this.material.dispose()}}export{u as S,U as a};
