import{c as _,S as A,F as C,G as F,h as R,R as O,b as N,N as z,X as B,B as p,ac as I,V as L,p as W,e as G}from"./three-h9ZOXZMv.js";import{N as U,e as $,e1 as V,C as f,e2 as q,e3 as K,I as P,e4 as H,e5 as Y,e6 as X}from"./index-BhhlQNuR.js";import"./vendor-CJO1he-1.js";const j=.55,J=.58,Z=.3,E=`
uniform highp sampler2D uLodMask;
uniform vec4 uLodMaskWin; // first column x, z of the window, its width in columns, unused
bool columnLoaded(vec2 xz) {
  ivec2 c = ivec2(floor(xz / ${f.toFixed(1)})) - ivec2(uLodMaskWin.xy);
  int w = int(uLodMaskWin.z);
  if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= w) return false;
  return texelFetch(uLodMask, c, 0).r > 0.5;
}
`,Q=`
in vec4 aColor; in vec4 aSeam;
uniform float uLodDrop, uSeamDepth;
${E}
out vec3 vWorld; out float vDist; out vec3 vColor; flat out float vKind; out vec2 vOwner;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y -= uLodDrop;
  float code = floor(aColor.a * 255.0 + 0.5);
  bool bottom = code >= 4.0;
  vKind = mod(code, 4.0);
  // the lower edge of a wall drops when the column across it is loaded (probe a quarter block across, nudged away from the corner)
  if (bottom && columnLoaded(wp.xz + (aSeam.xy + aSeam.zw) * 0.25)) wp.y -= uSeamDepth;
  vOwner = wp.xz - aSeam.xy * 0.25; // a wall belongs to the cell behind it
  vColor = aColor.rgb;
  vWorld = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,ee=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime;
in vec3 vWorld; in float vDist; in vec3 vColor; flat in float vKind; in vec2 vOwner;
${U}
${$}
${V}
${E}
vec3 srgbToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  if (columnLoaded(vOwner)) discard; // the real chunk is drawn here
  vec3 V = (cameraPosition - vWorld) / max(vDist, 0.0001);
  vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 albedo = srgbToLinear(vColor);
  bool water = vKind > 0.5 && vKind < 1.5, ice = vKind > 1.5;
  if (!water) albedo = albedoCeiling(albedo);
  // open sky everywhere: the chunk shader's light with sky light 1, no occlusion, no block light, no shadow
  vec3 hemi = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 light = ambientFloor(hemi + uLightColor * clamp(dot(N, uLightDir), 0.0, 1.0)) * uBrightness;
  vec3 col = albedo * light;
  if ((water || ice) && N.y > 0.7) {
    float cosT = clamp(V.y, 0.0, 1.0);
    vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, 5.0), water ? ${J.toFixed(2)} : ${Z.toFixed(2)});
    if (water) col *= ${j.toFixed(2)};
    col = mix(col, skyGradient(R), fres);
  }
  col = applyFog(gradeColour(col), vWorld, V, vDist, 1.0);
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,te=2,se=64,ie=8,M=2,g=n=>Math.ceil(n/4)*4;function k(n,e,i){return 2*Math.round(n/(2*e))-i/2}function oe(n,e,i,o){const s=[];for(let t=0;;t++){const r=te*2**t,a=s[t-1],h=a?g(a.n/2+2*(ie+M)):4,c=r<=f&&r*2>f,l=Math.max(se,h,c?g(2*(o/r+M)):0),m=l*r/2>=i+r,d=m?Math.max(h,g(2*(i/r+1))):l;if(s.push({level:t,cell:r,x0:k(n,r,d),z0:k(e,r,d),n:d}),m)return s}}const ne=(n,e)=>!!n&&!!e&&n.cell===e.cell&&n.x0===e.x0&&n.z0===e.z0&&n.n===e.n;function re(n,e,i,o){const s=2*o+1,t=e-o,r=i-o,a=new Uint8Array(s*s),h=new Int32Array(o+1);for(const l of n){if(!l.meshes)continue;const m=l.cx-t,d=l.cz-r;m<0||d<0||m>=s||d>=s||(a[d*s+m]=1,h[Math.max(Math.abs(l.cx-e),Math.abs(l.cz-i))]++)}let c=-1;for(let l=0;l<=o&&h[l]===(l===0?1:8*l);l++)c=l;return{x0:t,z0:r,w:s,data:a,solid:c}}function ae(n,e,i){let o=0;for(const s of n)s.meshes&&(o=Math.max(o,Math.abs(s.cx-e),Math.abs(s.cz-i)));return o}function le(n,e,i,o){if(o<0)return!1;const s=c=>(c-o)*f,t=c=>(c+o+1)*f,r=n.x0*n.cell,a=n.z0*n.cell,h=n.n*n.cell;return r>=s(e)&&r+h<=t(e)&&a>=s(i)&&a+h<=t(i)}const he=20;function ce(n){const e=n/255;return e<=.04045?e/12.92:((e+.055)/1.055)**2.4}const ue=.5,de=.65,S=256,w=2,me=0,v=6;function fe(n,e,i){const o=e*e,s=i*o*4,t=[0,0,0];let r=0;for(let a=0;a<o;a++){const h=n[s+a*4+3]/255;if(!(h<=0)){for(let c=0;c<3;c++)t[c]+=ce(n[s+a*4+c])*h;r+=h}}return r===0?[0,0,0]:t.map(a=>a/r)}function ve(n,e,i,o,s){const t=new Map,r=u=>(t.has(u)||t.set(u,fe(n,e,u)),t.get(u)),a=new Float32Array(o*3),h=new Float32Array(o*3);for(let u=0;u<o;u++)a.set(r(i[u*v+w]),u*3),h.set(r(i[u*v+me]),u*3);const c=new Float32Array(S),l=new Float32Array(S*3);for(const[u,T]of Object.entries(q)){const x=s[`${K(Number(u),0)}_leaves`];x!==void 0&&(c[u]=Math.min(1,T/ue),l.set(r(i[x*v+w]).map(D=>D*de),u*3))}const m=r(i[s.water_8*v+w]),d=r(i[s.ice*v+w]);return{top:a,side:h,water:m,ice:d,forest:c,leaf:l}}const pe=48,b=.5,y=32,we=.5,ge=2,xe=256,Le=4,Me=(n,e)=>!!n&&!!e&&n.length===e.length&&n.every((i,o)=>ne(i,e[o])),ke=(n,e)=>n>0?Math.ceil(n/e)*e:0;class Ee{constructor(e){this.game=e,this.renderer=e.renderer,this.world=null,this.distance=0,this.worker=null,this.gen=0,this.nextId=0,this.palette=ve(this.renderer.tileData,X,Y,H,P),this.maskTexture=null,this.maskWin=new _(0,0,0,0),this.maskHalf=0,this.maskData=null,this.material=new A({glslVersion:F,vertexShader:Q,fragmentShader:ee,side:C,uniforms:{...this.renderer.uniforms,uLodMask:{value:null},uLodMaskWin:{value:this.maskWin},uLodDrop:{value:b},uSeamDepth:{value:y}}}),this.resetState()}resetState(){this.levels=[],this.count=0,this.requested=null,this.pending=!1,this.shown=!1,this.solid=-1,this.last={updateMs:0,build:null,fullBuild:null}}start(e){this.stop(),this.world=e,typeof e.terrain.lodSample=="function"&&(this.gen++,this.worker=new Worker(new URL(""+new URL("worker-fazJ-axR.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=i=>this.onWorker(i.data),this.worker.onerror=i=>{throw new Error(`far terrain worker failed: ${i.message}`)},this.worker.postMessage({type:"init",gen:this.gen,seed:e.seed,palette:this.palette}))}setDistance(e){if(!(e>=0))throw new Error(`far terrain: bad distance ${e}`);this.distance=e,e===0&&this.clearMeshes()}get enabled(){return!!this.worker&&this.distance>0}update(e){const i=performance.now(),[o,s,t]=e,r=this.world.terrain.lodSample(Math.floor(o),Math.floor(t)).h,a=this.enabled&&s>=r-pe,h=this.distance+ke(s-r,xe);if(this.reach=h,this.setShown(a),this.renderer.setFarView(a?h:0),!a){this.last.updateMs=performance.now()-i;return}this.material.defines!==this.renderer.opaqueMaterial.defines&&(this.material.defines=this.renderer.opaqueMaterial.defines,this.material.needsUpdate=!0);const c=Math.floor(o/f),l=Math.floor(t/f);this.updateMask(c,l);const m=this.world.viewDistance??this.game.settings.viewDistance,d=oe(o,t,h,(m+ge)*f);!this.pending&&!Me(d,this.requested)&&(this.pending=!0,this.requested=d,this.worker.postMessage({type:"build",gen:this.gen,id:this.nextId++,layout:d}),this.sentAt=performance.now());for(const u of this.levels)u&&(u.mesh.visible=!le(u.spec,c,l,this.solid));this.last.updateMs=performance.now()-i}setShown(e){if(e!==this.shown){this.shown=e;for(const i of this.levels)i&&(i.mesh.visible=e)}}updateMask(e,i){const o=this.world.columns.values(),s=Math.max(this.maskHalf,ae(this.world.columns.values(),e,i)+1),t=re(o,e,i,s);this.solid=t.solid,s!==this.maskHalf?(this.maskTexture?.dispose(),this.maskHalf=s,this.maskTexture=new R(t.data,t.w,t.w,O,N),this.maskTexture.magFilter=this.maskTexture.minFilter=z,this.maskTexture.needsUpdate=!0,this.material.uniforms.uLodMask.value=this.maskTexture):(t.x0!==this.maskWin.x||t.z0!==this.maskWin.y||!t.data.every((r,a)=>r===this.maskData[a]))&&(this.maskTexture.image.data.set(t.data),this.maskTexture.needsUpdate=!0),this.maskData=t.data,this.maskWin.set(t.x0,t.z0,t.w,0)}onWorker(e){if(e.gen!==this.gen)return;if(e.type==="error")throw new Error(`far terrain worker: ${e.message}`);if(e.type!=="built")throw new Error(`far terrain: unknown worker message ${e.type}`);if(this.pending=!1,!this.enabled)return;const i=performance.now()-this.sentAt;for(const t of e.levels)this.setLevel(t);for(let t=e.count;t<this.levels.length;t++)this.dropLevel(t);this.levels.length=e.count,this.count=e.count;const o=t=>e.levels.reduce((r,a)=>r+a[t],0),s={id:e.id,levels:e.levels.length,samples:o("samples"),sampleMs:o("sampleMs"),meshMs:o("meshMs"),waitMs:i,perLevel:e.levels.map(t=>({level:t.level,cell:t.cell,n:t.n,samples:t.samples,sampleMs:t.sampleMs,meshMs:t.meshMs}))};this.last.build=s,e.levels.length===e.count&&s.samples===e.levels.reduce((t,r)=>t+r.n*r.n,0)&&(this.last.fullBuild=s)}setLevel(e){this.dropLevel(e.level);const i=new B;i.setAttribute("position",new p(e.pos,3)),i.setAttribute("aColor",new p(e.col,4,!0)),i.setAttribute("aSeam",new p(e.seam,4,!1)),i.setIndex(new p(e.idx,1));const o=e.n*e.cell;i.boundingBox=new I(new L(0,e.minY-b-y,0),new L(o,e.maxY,o)),i.boundingSphere=i.boundingBox.getBoundingSphere(new W);const s=new G(i,this.material);s.position.set(e.x0*e.cell,0,e.z0*e.cell),s.updateMatrix(),s.matrixAutoUpdate=!1,s.renderOrder=we,s.visible=this.shown,this.renderer.scene.add(s);const t=e.pos.length/3;this.levels[e.level]={mesh:s,spec:{cell:e.cell,x0:e.x0,z0:e.z0,n:e.n},cells:e.cells,quads:e.quads,vertices:t,bytes:t*he+e.idx.length*Le}}dropLevel(e){const i=this.levels[e];i&&(this.renderer.scene.remove(i.mesh),i.mesh.geometry.dispose(),this.levels[e]=null)}clearMeshes(){for(let e=0;e<this.levels.length;e++)this.dropLevel(e);this.levels=[],this.count=0,this.requested=null,this.worker?.postMessage({type:"forget",gen:this.gen}),this.setShown(!1)}stop(){this.clearMeshes(),this.worker?.terminate(),this.worker=null,this.gen++,this.maskTexture?.dispose(),this.maskTexture=null,this.maskHalf=0,this.maskData=null,this.material.uniforms.uLodMask.value=null,this.world=null,this.resetState()}stats(){const e=this.levels.filter(Boolean),i=e.filter(s=>s.mesh.visible),o=this.maskTexture?this.maskTexture.image.width*this.maskTexture.image.height:0;return{enabled:this.enabled,shown:this.shown,distance:this.distance,reach:this.reach??this.distance,levels:e.length,drawCalls:i.length,cells:e.reduce((s,t)=>s+t.cells,0),triangles:e.reduce((s,t)=>s+t.quads*2,0),drawnTriangles:i.reduce((s,t)=>s+t.quads*2,0),vertices:e.reduce((s,t)=>s+t.vertices,0),bufferBytes:e.reduce((s,t)=>s+t.bytes,0),maskBytes:o,solidColumns:this.solid,pending:this.pending,updateMs:this.last.updateMs,build:this.last.build,fullBuild:this.last.fullBuild}}}export{Ee as FarTerrain,ke as altitudeReach,Me as sameLayout};
