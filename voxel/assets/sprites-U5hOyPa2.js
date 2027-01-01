import{S,c as x}from"./three-BvPJg7vj.js";import{cu as L,cv as E,cw as _,cx as C,cy as M,cz as P}from"./main-DWBA-UCb.js";import{ns as z}from"./audio-BALCezCF.js";const F={PIXEL:0,PUFF:1,BUBBLE:2},y=6e3,q=1.5,R=.12,b=.4,w=4.5,A=8,I=`
attribute vec3 ipos, iprev; attribute float size; attribute vec4 pcolor; attribute float shape; // ipos, iprev: frame positions (shaders/frame.js)
varying vec4 vColor; varying float vShape; varying float vFog;
uniform float uScale, uUnder, uFogDensity, uFogNear, uFogFar;
${z}
${C}
${M}
void main() {
  vColor = pcolor; vShape = shape;
  float d = -viewFromFrame(ipos).z;
  vFog = uUnder > 0.5 ? exp(-d * uFogDensity) : 1.0 - smoothstep(uFogNear, uFogFar, d);
  gl_Position = streakCornerFrame(ipos, iprev, max(size * uScale / max(d, 0.05), ${q.toFixed(1)}), position.xy, 0.0);
}`,T=`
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
    a = floor(a * soft * soft * ${A.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${A.toFixed(1)};
  }
  if (a <= 0.01) discard;
  gl_FragColor = vec4(pow(vColor.rgb, vec3(2.2)), min(a, 1.0));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;class ${constructor(t,h){this.onPop=h,this.renderer=t,this.n=0;const i=y;this.pos=new Float32Array(i*3),this.prev=new Float32Array(i*3),this.vel=new Float32Array(i*3),this.col=new Float32Array(i*4),this.size=new Float32Array(i),this.shape=new Float32Array(i),this.life=new Float32Array(i),this.maxLife=new Float32Array(i),this.alpha=new Float32Array(i),this.grav=new Float32Array(i),this.drag=new Float32Array(i),this.grow=new Float32Array(i),this.wind=new Float32Array(i),this.sway=new Float32Array(i),this.phase=new Float32Array(i),this.ceil=new Float32Array(i),this.react=new Float32Array(i),this.floor=new Float32Array(i),this.land=new Array(i).fill(null),this.geo=L(i),this.attrs=E(this.geo,{ipos:[this.pos,3],iprev:[this.prev,3],pcolor:[this.col,4],size:[this.size,1],shape:[this.shape,1]});const a=t.uniforms;this.material=new S({vertexShader:I,fragmentShader:T,transparent:!0,depthWrite:!1,uniforms:{uScale:{value:600},uUnder:a.uUnder,uFogDensity:a.uFogDensity,uFogNear:a.uFogNear,uFogFar:a.uFogFar,uCamLocal:a.uCamLocal,uOrigin:a.uOrigin,...t.motion.uniforms}}),t.motion.onEnd(()=>this.prev.set(this.pos.subarray(0,this.n*3))),this.points=new x(this.geo,this.material),this.points.frustumCulled=!1,this.points.renderOrder=4,t.scene.add(this.points),this.points.position.set(...t.origin),t.originListeners.push((p,n)=>{for(let r=0;r<this.n;r++)for(const s of[0,2])this.pos[r*3+s]-=p[s],this.prev[r*3+s]-=p[s];this.points.position.set(...n)})}setScale(t){this.material.uniforms.uScale.value=t*.9}add({p:t,v:h=[0,0,0],rgb:i,alpha:a=1,size:p,life:n,shape:r=F.PIXEL,grav:s=0,drag:e=0,grow:c=0,wind:f=0,sway:v=0,react:g=0,ceil:u=1/0,floor:l=-1/0,land:m=null}){if(this.n>=y)return;const o=this.n++,d=this.renderer.origin;this.pos[o*3]=t[0]-d[0],this.pos[o*3+1]=t[1],this.pos[o*3+2]=t[2]-d[2],this.prev[o*3]=this.pos[o*3],this.prev[o*3+1]=t[1],this.prev[o*3+2]=this.pos[o*3+2],this.vel[o*3]=h[0],this.vel[o*3+1]=h[1],this.vel[o*3+2]=h[2],this.col[o*4]=i[0],this.col[o*4+1]=i[1],this.col[o*4+2]=i[2],this.col[o*4+3]=0,this.size[o]=p,this.shape[o]=r,this.life[o]=n,this.maxLife[o]=n,this.alpha[o]=a,this.grav[o]=s,this.drag[o]=e,this.grow[o]=c,this.wind[o]=f,this.sway[o]=v,this.phase[o]=Math.random()*Math.PI*2,this.ceil[o]=u,this.floor[o]=l,this.land[o]=m,this.react[o]=g}update(t,h,i=null){const a=[0,0,0],p=!!i?.active||!!i?.blasts.length,[n,,r]=this.renderer.origin;let s=0;for(;s<this.n;){this.life[s]-=t;const e=s*3;if(this.life[s]<=0){this.finish(s);continue}const c=Math.max(0,1-this.drag[s]*t),f=Math.min(1,this.wind[s]*t);if(this.vel[e]=this.vel[e]*c+(h[0]-this.vel[e])*f,this.vel[e+1]=(this.vel[e+1]-this.grav[s]*t)*c,this.vel[e+2]=this.vel[e+2]*c+(h[1]-this.vel[e+2])*f,p&&this.react[s]>0&&i.covers(this.pos[e]+n,this.pos[e+1],this.pos[e+2]+r)){i.pushAt(this.pos[e]+n,this.pos[e+1],this.pos[e+2]+r,a);const l=this.react[s]*t;this.vel[e]+=a[0]*l,this.vel[e+1]+=a[1]*l,this.vel[e+2]+=a[2]*l}const v=this.maxLife[s]-this.life[s],g=this.sway[s];if(this.pos[e]+=(this.vel[e]+g*Math.cos(v*w+this.phase[s]))*t,this.pos[e+1]+=this.vel[e+1]*t,this.pos[e+2]+=(this.vel[e+2]+g*Math.sin(v*w*.8+this.phase[s]))*t,this.size[s]+=this.grow[s]*t,this.pos[e+1]>=this.ceil[s]){this.life[s]=0,this.finish(s);continue}if(this.land[s]){if(this.pos[e+1]<=this.floor[s]){const l=this.land[s],m=this.pos[e]+n,o=this.floor[s],d=this.pos[e+2]+r;this.removeAt(s),l(m,o,d);continue}this.col[s*4+3]=this.alpha[s],s++;continue}const u=this.life[s]/this.maxLife[s];this.col[s*4+3]=this.alpha[s]*Math.min(1,(1-u)/R)*Math.min(1,u/b),s++}P(this.geo,this.attrs,this.n)}finish(t){this.shape[t]===F.BUBBLE&&this.onPop(this.pos[t*3]+this.renderer.origin[0],this.pos[t*3+1],this.pos[t*3+2]+this.renderer.origin[2],this.size[t]),this.removeAt(t)}removeAt(t){const h=--this.n;if(t===h){this.land[t]=null;return}for(const[i,a]of[[this.pos,3],[this.prev,3],[this.vel,3],[this.col,4]])i.copyWithin(t*a,h*a,h*a+a);for(const i of[this.size,this.shape,this.life,this.maxLife,this.alpha,this.grav,this.drag,this.grow,this.wind,this.sway,this.phase,this.ceil,this.floor,this.react])i[t]=i[h];this.land[t]=this.land[h],this.land[h]=null}clear(){this.n=0,this.land.fill(null),this.geo.setDrawRange(0,0)}dispose(){this.points.removeFromParent(),this.geo.dispose(),this.material.dispose()}}export{F as S,$ as a};
