import{c as A,S as C,F,G as R,h as z,R as N,b as O,N as B,X as I,B as w,ac as W,V as M,p as G,e as U}from"./three-h9ZOXZMv.js";import{N as $,e as V,eP as q,C as f,eQ as P,eR as K,I as H,eS as Y,eT as X,eU as j}from"./index-B6KKwqC-.js";import"./vendor-CJO1he-1.js";const Q=.55,Z=.58,J=.3,D=`
uniform highp sampler2D uLodMask;
uniform vec4 uLodMaskWin; // first column x, z of the window, its width in columns, unused
bool columnLoaded(vec2 xz) {
  ivec2 c = ivec2(floor(xz / ${f.toFixed(1)})) - ivec2(uLodMaskWin.xy);
  int w = int(uLodMaskWin.z);
  if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= w) return false;
  return texelFetch(uLodMask, c, 0).r > 0.5;
}
`,ee=`
in vec4 aColor; in vec4 aSeam;
uniform float uLodDrop, uSeamDepth;
${D}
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
}`,te=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime;
in vec3 vWorld; in float vDist; in vec3 vColor; flat in float vKind; in vec2 vOwner;
${$}
${V}
${q}
${D}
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
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, 5.0), water ? ${Z.toFixed(2)} : ${J.toFixed(2)});
    if (water) col *= ${Q.toFixed(2)};
    col = mix(col, skyGradient(R), fres);
  }
  col = applyFog(gradeColour(col), vWorld, V, vDist, 1.0);
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,se=2,ie=64,oe=8,k=2,g=r=>Math.ceil(r/4)*4;function L(r,e,i){return 2*Math.round(r/(2*e))-i/2}function re(r,e,i,o){const s=[];for(let t=0;;t++){const n=se*2**t,l=s[t-1],a=l?g(l.n/2+2*(oe+k)):4,c=n<=f&&n*2>f,h=Math.max(ie,a,c?g(2*(o/n+k)):0),m=h*n/2>=i+n,d=m?Math.max(a,g(2*(i/n+1))):h;if(s.push({level:t,cell:n,x0:L(r,n,d),z0:L(e,n,d),n:d}),m)return s}}const ne=(r,e)=>!!r&&!!e&&r.cell===e.cell&&r.x0===e.x0&&r.z0===e.z0&&r.n===e.n,S=255;function ae(r,e,i,o,s={cx:0,cz:0,radius:-1}){const t=2*o+1,n=e-o,l=i-o,a=new Uint8Array(t*t);for(const h of r){if(!h.meshes)continue;const m=h.cx-n,d=h.cz-l;m>=0&&d>=0&&m<t&&d<t&&(a[d*t+m]=S)}for(let h=s.cz-s.radius;h<=s.cz+s.radius;h++)for(let m=s.cx-s.radius;m<=s.cx+s.radius;m++){const d=m-n,u=h-l;d>=0&&u>=0&&d<t&&u<t&&(a[u*t+d]=S)}let c=-1;for(let h=0;h<=o&&le(a,t,o,h);h++)c=h;return{x0:n,z0:l,w:t,data:a,solid:c}}const le=(r,e,i,o)=>{for(let s=i-o;s<=i+o;s++)for(let t=i-o;t<=i+o;t++)if(Math.max(Math.abs(t-i),Math.abs(s-i))===o&&!r[s*e+t])return!1;return!0};function ce(r,e,i){let o=0;for(const s of r)s.meshes&&(o=Math.max(o,Math.abs(s.cx-e),Math.abs(s.cz-i)));return o}function he(r,e,i,o){if(o<0)return!1;const s=c=>(c-o)*f,t=c=>(c+o+1)*f,n=r.x0*r.cell,l=r.z0*r.cell,a=r.n*r.cell;return n>=s(e)&&n+a<=t(e)&&l>=s(i)&&l+a<=t(i)}const ue=20;function de(r){const e=r/255;return e<=.04045?e/12.92:((e+.055)/1.055)**2.4}const me=.5,fe=.65,b=256,p=2,ve=0,v=6;function we(r,e,i){const o=e*e,s=i*o*4,t=[0,0,0];let n=0;for(let l=0;l<o;l++){const a=r[s+l*4+3]/255;if(!(a<=0)){for(let c=0;c<3;c++)t[c]+=de(r[s+l*4+c])*a;n+=a}}return n===0?[0,0,0]:t.map(l=>l/n)}function pe(r,e,i,o,s){const t=new Map,n=u=>(t.has(u)||t.set(u,we(r,e,u)),t.get(u)),l=new Float32Array(o*3),a=new Float32Array(o*3);for(let u=0;u<o;u++)l.set(n(i[u*v+p]),u*3),a.set(n(i[u*v+ve]),u*3);const c=new Float32Array(b),h=new Float32Array(b*3);for(const[u,T]of Object.entries(P)){const x=s[`${K(Number(u),0)}_leaves`];x!==void 0&&(c[u]=Math.min(1,T/me),h.set(n(i[x*v+p]).map(_=>_*fe),u*3))}const m=n(i[s.water_8*v+p]),d=n(i[s.ice*v+p]);return{top:l,side:a,water:m,ice:d,forest:c,leaf:h}}const ge=48,E=.5,y=32,xe=.5,Me=2,ke=256,Le=1,Se=4,be=(r,e)=>!!r&&!!e&&r.length===e.length&&r.every((i,o)=>ne(i,e[o])),Ee=(r,e)=>r>0?Math.ceil(r/e)*e:0;class _e{constructor(e){this.game=e,this.renderer=e.renderer,this.world=null,this.distance=0,this.worker=null,this.gen=0,this.nextId=0,this.palette=pe(this.renderer.tileData,j,X,Y,H),this.maskTexture=null,this.maskWin=new A(0,0,0,0),this.maskHalf=0,this.maskData=null,this.material=new C({glslVersion:R,vertexShader:ee,fragmentShader:te,side:F,uniforms:{...this.renderer.uniforms,uLodMask:{value:null},uLodMaskWin:{value:this.maskWin},uLodDrop:{value:E},uSeamDepth:{value:y}}}),this.resetState()}resetState(){this.levels=[],this.count=0,this.requested=null,this.pending=!1,this.shown=!1,this.solid=-1,this.last={updateMs:0,build:null,fullBuild:null}}start(e){this.stop(),this.world=e,typeof e.terrain.lodSample=="function"&&(this.gen++,this.worker=new Worker(new URL(""+new URL("worker-Bkfg-5bh.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=i=>this.onWorker(i.data),this.worker.onerror=i=>{throw new Error(`far terrain worker failed: ${i.message}`)},this.worker.postMessage({type:"init",gen:this.gen,seed:e.seed,palette:this.palette}))}setDistance(e){if(!(e>=0))throw new Error(`far terrain: bad distance ${e}`);this.distance=e,e===0&&this.clearMeshes()}get enabled(){return!!this.worker&&this.distance>0}update(e){const i=performance.now(),[o,s,t]=e,n=this.world.terrain.lodSample(Math.floor(o),Math.floor(t)).h,l=this.world.viewDistance??this.game.settings.viewDistance,a=this.distance+Ee(s-n,ke),c=this.enabled&&s>=n-ge&&a>l*f;if(this.reach=a,this.setShown(c),this.renderer.setFarView(c?a:0),!c){this.last.updateMs=performance.now()-i;return}this.material.defines!==this.renderer.opaqueMaterial.defines&&(this.material.defines=this.renderer.opaqueMaterial.defines,this.material.needsUpdate=!0);const h=Math.floor(o/f),m=Math.floor(t/f);this.updateMask(h,m);const d=re(o,t,a,(l+Me)*f);!this.pending&&!be(d,this.requested)&&(this.pending=!0,this.requested=d,this.worker.postMessage({type:"build",gen:this.gen,id:this.nextId++,layout:d}),this.sentAt=performance.now());for(const u of this.levels)u&&(u.mesh.visible=!he(u.spec,h,m,this.solid));this.last.updateMs=performance.now()-i}setShown(e){if(e!==this.shown){this.shown=e;for(const i of this.levels)i&&(i.mesh.visible=e)}}updateMask(e,i){const o=this.world.columns.values(),{cx:s,cz:t}=this.world.center,n={cx:s,cz:t,radius:(this.world.viewDistance??this.game.settings.viewDistance)-Le},l=Math.max(this.maskHalf,ce(this.world.columns.values(),e,i)+1,Math.max(Math.abs(s-e),Math.abs(t-i))+n.radius),a=ae(o,e,i,l,n);if(this.solid=a.solid,l!==this.maskHalf){const c=this.renderer.gl.capabilities.maxTextureSize;if(a.w>c)throw new Error(`Far view: the loaded square is ${a.w} columns wide, more than this GPU's largest texture (${c}); lower the view distance or turn far view off`);this.maskTexture?.dispose(),this.maskHalf=l,this.maskTexture=new z(a.data,a.w,a.w,N,O),this.maskTexture.magFilter=this.maskTexture.minFilter=B,this.maskTexture.needsUpdate=!0,this.material.uniforms.uLodMask.value=this.maskTexture}else(a.x0!==this.maskWin.x||a.z0!==this.maskWin.y||!a.data.every((c,h)=>c===this.maskData[h]))&&(this.maskTexture.image.data.set(a.data),this.maskTexture.needsUpdate=!0);this.maskData=a.data,this.maskWin.set(a.x0,a.z0,a.w,0)}onWorker(e){if(e.gen!==this.gen)return;if(e.type==="error")throw new Error(`far terrain worker: ${e.message}`);if(e.type!=="built")throw new Error(`far terrain: unknown worker message ${e.type}`);if(this.pending=!1,!this.enabled)return;const i=performance.now()-this.sentAt;for(const t of e.levels)this.setLevel(t);for(let t=e.count;t<this.levels.length;t++)this.dropLevel(t);this.levels.length=e.count,this.count=e.count;const o=t=>e.levels.reduce((n,l)=>n+l[t],0),s={id:e.id,levels:e.levels.length,samples:o("samples"),sampleMs:o("sampleMs"),meshMs:o("meshMs"),waitMs:i,perLevel:e.levels.map(t=>({level:t.level,cell:t.cell,n:t.n,samples:t.samples,sampleMs:t.sampleMs,meshMs:t.meshMs}))};this.last.build=s,e.levels.length===e.count&&s.samples===e.levels.reduce((t,n)=>t+n.n*n.n,0)&&(this.last.fullBuild=s)}setLevel(e){this.dropLevel(e.level);const i=new I;i.setAttribute("position",new w(e.pos,3)),i.setAttribute("aColor",new w(e.col,4,!0)),i.setAttribute("aSeam",new w(e.seam,4,!1)),i.setIndex(new w(e.idx,1));const o=e.n*e.cell;i.boundingBox=new W(new M(0,e.minY-E-y,0),new M(o,e.maxY,o)),i.boundingSphere=i.boundingBox.getBoundingSphere(new G);const s=new U(i,this.material);s.position.set(e.x0*e.cell,0,e.z0*e.cell),s.updateMatrix(),s.matrixAutoUpdate=!1,s.renderOrder=xe,s.visible=this.shown,this.renderer.scene.add(s);const t=e.pos.length/3;this.levels[e.level]={mesh:s,spec:{cell:e.cell,x0:e.x0,z0:e.z0,n:e.n},cells:e.cells,quads:e.quads,vertices:t,bytes:t*ue+e.idx.length*Se}}dropLevel(e){const i=this.levels[e];i&&(this.renderer.scene.remove(i.mesh),i.mesh.geometry.dispose(),this.levels[e]=null)}clearMeshes(){for(let e=0;e<this.levels.length;e++)this.dropLevel(e);this.levels=[],this.count=0,this.requested=null,this.worker?.postMessage({type:"forget",gen:this.gen}),this.setShown(!1)}stop(){this.clearMeshes(),this.worker?.terminate(),this.worker=null,this.gen++,this.maskTexture?.dispose(),this.maskTexture=null,this.maskHalf=0,this.maskData=null,this.material.uniforms.uLodMask.value=null,this.world=null,this.resetState()}stats(){const e=this.levels.filter(Boolean),i=e.filter(s=>s.mesh.visible),o=this.maskTexture?this.maskTexture.image.width*this.maskTexture.image.height:0;return{enabled:this.enabled,shown:this.shown,distance:this.distance,reach:this.reach??this.distance,levels:e.length,drawCalls:i.length,cells:e.reduce((s,t)=>s+t.cells,0),triangles:e.reduce((s,t)=>s+t.quads*2,0),drawnTriangles:i.reduce((s,t)=>s+t.quads*2,0),vertices:e.reduce((s,t)=>s+t.vertices,0),bufferBytes:e.reduce((s,t)=>s+t.bytes,0),maskBytes:o,solidColumns:this.solid,pending:this.pending,updateMs:this.last.updateMs,build:this.last.build,fullBuild:this.last.fullBuild}}}export{_e as FarTerrain,Ee as altitudeReach,be as sameLayout};
