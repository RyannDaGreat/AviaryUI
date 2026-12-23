import{c as D,l as N,h as B,R as I,b as $,N as P,S as q,d as L,V as y,F as W,G,X as U,B as w,ac as V,p as K,e as H}from"./three-h9ZOXZMv.js";import{N as Y,e as X,eQ as j,C as u,I as Q,eR as J,eS as Z,eT as ee}from"./index-B4BNY83e.js";import"./vendor-R-ObxCGt.js";const te=.55,se=.58,ie=.3,oe=.01,ae=.0015,re=.06,ne=48,le=160,F=`
uniform highp sampler2D uLodMask;
uniform vec4 uLodMaskWin; // first column x, z of the window, its width in columns, unused
uniform ivec2 uOriginCol; // the level's first cell: whole columns, and the rest in blocks (0 .. ${u})
uniform vec2 uOriginRem;
float maskAt(vec2 local) {
  ivec2 c = uOriginCol + ivec2(floor((uOriginRem + local) / ${u.toFixed(1)})) - ivec2(uLodMaskWin.xy);
  int w = int(uLodMaskWin.z);
  if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= w) return 0.0;
  return texelFetch(uLodMask, c, 0).r;
}
`,he=`
in float aAlt; in vec4 aColor; in vec4 aAltColor; in vec4 aSeam;
uniform float uSeamDepth;
uniform vec2 uMorph; // blend into the parent from uMorph.x (none) to uMorph.y (all), Chebyshev blocks from the camera
uniform vec3 uCamLocal; // the camera in level-local blocks
${F}
out vec3 vWorld; out float vDist; out vec3 vColor; out float vShade; out vec2 vLocal; out float vY;
flat out float vKind; flat out vec2 vSide; flat out vec3 vNormal;
void main() {
  vec3 p = position;
  float code = floor(aColor.a * 255.0 + 0.5);
  bool bottom = code >= 4.0;
  vKind = mod(code, 4.0);
  vec2 off = abs(p.xz - uCamLocal.xz);
  float t = clamp((max(off.x, off.y) - uMorph.x) / (uMorph.y - uMorph.x), 0.0, 1.0);
  p.y = mix(p.y, aAlt, t);
  // the lower edge of a wall drops when the column across it shows a chunk (probe a quarter block across, nudged away from the corner)
  if (bottom && maskAt(p.xz + (aSeam.xy + aSeam.zw) * 0.25) > 0.0) p.y -= uSeamDepth;
  if (bottom) p.y -= ${oe.toFixed(3)} + ${ae.toFixed(4)} * length(p - uCamLocal);
  vColor = mix(aColor.rgb, aAltColor.rgb, t);
  vShade = aAltColor.a;
  vSide = aSeam.xy;
  // the face's normal in the world: a second world (the view from space) may turn the whole far land (FarTerrain.group)
  vNormal = normalize(mat3(modelMatrix) * (aSeam.x != 0.0 || aSeam.y != 0.0 ? vec3(aSeam.x, 0.0, aSeam.y) : vec3(0.0, 1.0, 0.0)));
  vLocal = p.xz; vY = p.y;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,ce=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime;
in vec3 vWorld; in float vDist; in vec3 vColor; in float vShade; in vec2 vLocal; in float vY;
flat in float vKind; flat in vec2 vSide; flat in vec3 vNormal;
${Y}
${X}
${j}
${F}
vec3 srgbToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
/** Threshold of a fixed 4 x 4 ordered dither at this pixel, in (0, 1). */
float bayer4(vec2 frag) {
  ivec2 q = ivec2(mod(frag, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}
/** Integer hash of a block, 0..1 (exact far from the origin, unlike sin hashes). */
float blockHash(ivec3 b) {
  uvec3 u = uvec3(b) * uvec3(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
  uint h = u.x ^ u.y ^ u.z;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
  return float(h & 0xffffu) / 65535.0;
}
void main() {
  bool wall = vSide.x != 0.0 || vSide.y != 0.0;
  // the real chunk is drawn here; a wall survives where it faces a column without one (it closes the step from that side)
  float owner = maskAt(vLocal - vSide * 0.25);
  if (owner > 0.0) {
    float hide = wall ? min(owner, maskAt(vLocal + vSide * 0.25)) : owner;
    if (hide > 0.0 && bayer4(gl_FragCoord.xy) < hide) discard;
  }
  vec3 V = (cameraPosition - vWorld) / max(vDist, 0.0001);
  vec3 N = vNormal;
  vec3 albedo = srgbToLinear(vColor);
  bool water = vKind > 0.5 && vKind < 1.5, ice = vKind > 1.5;
  if (!water) {
    albedo = albedoCeiling(albedo);
    float near = 1.0 - smoothstep(${ne.toFixed(1)}, ${le.toFixed(1)}, vDist);
    if (near > 0.0) {
      vec2 inside = vLocal - vSide * 0.5;
      ivec3 b = ivec3(uOriginCol * ${u} + ivec2(floor(uOriginRem + inside)), wall ? int(floor(vY)) : 0);
      albedo *= 1.0 + (blockHash(b) * 2.0 - 1.0) * ${re.toFixed(2)} * near;
    }
  }
  // open sky everywhere: the chunk shader's light with sky light 1, no block light, no shadow; the cell's shade stands for its crowns' shadows
  vec3 hemi = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 light = ambientFloor(hemi + uLightColor * clamp(dot(N, uLightDir), 0.0, 1.0)) * uBrightness;
  vec3 col = albedo * light * vShade;
  if ((water || ice) && !wall) {
    float cosT = clamp(V.y, 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, 5.0), water ? ${se.toFixed(2)} : ${ie.toFixed(2)});
    if (water) col *= ${te.toFixed(2)};
    col = mix(col, skyGradient(R), fres);
  }
  col = applyFog(gradeColour(col), vWorld, V, vDist, 1.0);
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,ue=2,de=64,fe=8,C=1.5,A=3,me=3,ve=5,pe=2,_=2,we=[1e30,2e30],b=s=>Math.ceil(s/4)*4;function ge(s,e,t){return 2*Math.round(s/(2*e))-t/2}function R(s,e,t,i){return i!==void 0&&Math.abs((i+t/2)*e-s)<=C*e?i:ge(s,e,t)}function xe(s,e,t){const i=pe*u,n=t+me*u,a=Math.max(0,t-ve*u),o=Math.round(s/i)*i,l=Math.round(e/i)*i;return[o-n,l-n,o+n,l+n,o-a,l-a,o+a,l+a]}function Me(s,e){const t=(l,r)=>Math.max(0,Math.floor(l/s.cell)-r),i=(l,r)=>Math.min(s.n,Math.ceil(l/s.cell)-r),n=(l,r)=>Math.max(0,Math.ceil(l/s.cell)-r),a=(l,r)=>Math.min(s.n,Math.floor(l/s.cell)-r),o=[t(e[0],s.x0),t(e[1],s.z0),i(e[2],s.x0),i(e[3],s.z0),n(e[4],s.x0),n(e[5],s.z0),a(e[6],s.x0),a(e[7],s.z0)];return o[0]<o[2]&&o[1]<o[3]?o:null}function Se(s,e,t,i,n=null){const a=[],o=xe(s,e,i);for(let l=0;;l++){const r=ue*2**l,h=a[l-1],c=h?b(h.n/2+2*(fe+A)):4,d=r<=u&&r*2>u,v=Math.max(de,c,d?b(2*(i/r+A)):0),m=v*r/2>=t+r,f=m?Math.max(c,b(2*(t/r+1))):v,M=n?.[l]?.cell===r&&n[l].n===f?n[l]:null,p={level:l,cell:r,x0:R(s,r,f,M?.x0),z0:R(e,r,f,M?.z0),n:f};p.seam=Me(p,o);const S=(f/2-C-_)*r,z=h?(h.n/2+C+_)*h.cell:S/2;if(p.morph=m?we:[z,S],a.push(p),m)return a}}const ke=(s,e)=>!!s&&!!e&&s.cell===e.cell&&s.x0===e.x0&&s.z0===e.z0&&s.n===e.n&&String(s.seam)===String(e.seam),T=(s,e)=>!!s&&!!e&&s.length===e.length&&s.every((t,i)=>ke(t,e[i])),g=255;function Le(s){if(!s.meshes)return!1;for(const e of s.dirty)if(e>=0)return!1;for(const e of s.jobOf.keys())if(e>=0)return!1;return!0}const ye=(s,e,t)=>Math.max(1,Math.min(g,Math.round(g*(e-s)/t)));function be(s,e,t,i){const n=2*i+1,a=e-i,o=t-i,l=new Uint8Array(n*n);for(const{cx:h,cz:c,v:d}of s){const v=h-a,m=c-o;v>=0&&m>=0&&v<n&&m<n&&(l[m*n+v]=d)}let r=-1;for(let h=0;h<=i&&Ee(l,n,i,h);h++)r=h;return{x0:a,z0:o,w:n,data:l,solid:r}}const Ee=(s,e,t,i)=>{for(let n=t-i;n<=t+i;n++)for(let a=t-i;a<=t+i;a++)if(Math.max(Math.abs(a-t),Math.abs(n-t))===i&&s[n*e+a]!==g)return!1;return!0};function Ce(s,e,t,i){if(i<0)return!1;const n=h=>(h-i)*u,a=h=>(h+i+1)*u,o=s.x0*s.cell,l=s.z0*s.cell,r=s.n*s.cell;return o>=n(e)&&o+r<=a(e)&&l>=n(t)&&l+r<=a(t)}const Ae=28;function _e(s){const e=s/255;return e<=.04045?e/12.92:((e+.055)/1.055)**2.4}const E=2,Re=0,k=6;function Te(s,e,t){const i=e*e,n=t*i*4,a=[0,0,0];let o=0;for(let l=0;l<i;l++){const r=s[n+l*4+3]/255;if(!(r<=0)){for(let h=0;h<3;h++)a[h]+=_e(s[n+l*4+h])*r;o+=r}}return o===0?[0,0,0]:a.map(l=>l/o)}function Oe(s,e,t,i,n){const a=new Map,o=d=>(a.has(d)||a.set(d,Te(s,e,d)),a.get(d)),l=new Float32Array(i*3),r=new Float32Array(i*3);for(let d=0;d<i;d++)l.set(o(t[d*k+E]),d*3),r.set(o(t[d*k+Re]),d*3);const h=o(t[n.water_8*k+E]),c=o(t[n.ice*k+E]);return{top:l,side:r,water:h,ice:c}}const Fe=48,O=32,ze=.5,De=2,Ne=64,x=1,Be=400,Ie=4,$e=s=>Math.max(0,s);function Pe(s,e,t){return e!==void 0&&s<=e&&s>e-1.5*t?e:Math.ceil(s/t)*t}class Ue{constructor(e,{ownsFog:t=!0}={}){this.game=e,this.renderer=e.renderer,this.ownsFog=t,this.world=null,this.distance=0,this.extraReach=0,this.worker=null,this.gen=0,this.nextId=0,this.palette=Oe(this.renderer.tileData,ee,Z,J,Q),this.maskTexture=null,this.maskWin=new D(0,0,0,0),this.maskHalf=0,this.maskData=null,this.shared={uLodMask:{value:null},uLodMaskWin:{value:this.maskWin},uSeamDepth:{value:O}},this.group=new N,this.group.matrixAutoUpdate=!1,this.renderer.scene.add(this.group),this.builtListeners=[],this.resetState()}resetState(){this.levels=[],this.count=0,this.requested=null,this.built=null,this.pending=!1,this.shown=!1,this.solid=-1,this.since=new WeakMap,this.reach=0,this.stepReach=void 0,this.last={updateMs:0,build:null,fullBuild:null}}start(e){this.stop(),this.world=e,!(typeof e.terrain.lodSample!="function"&&typeof e.terrain.lodPoint!="function")&&(this.gen++,this.worker=new Worker(new URL(""+new URL("worker-BuvsoAeu.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=t=>this.onWorker(t.data),this.worker.onerror=t=>{throw new Error(`far terrain worker failed: ${t.message}`)},this.worker.postMessage({type:"init",gen:this.gen,seed:e.seed,palette:this.palette}))}setDistance(e){if(!(e>=0))throw new Error(`far terrain: bad distance ${e}`);this.distance=e,e===0&&this.clearMeshes()}setExtraReach(e){if(!(e>=0))throw new Error(`far terrain: bad extra reach ${e}`);this.extraReach=e}onBuilt(e){this.builtListeners.push(e)}get enabled(){return!!this.worker&&this.distance>0}get ready(){return!this.pending&&!!this.built&&T(this.built,this.requested)}update(e){const t=performance.now(),[i,n,a]=e,o=this.world.terrain,l=o.lodSample?o.lodSample(Math.floor(i),Math.floor(a)).h:o.lodPoint(Math.floor(i),Math.floor(a),this.palette).ground,r=this.world.viewDistance??this.game.settings.viewDistance,h=this.distance+this.extraReach+$e(n-l),c=this.enabled&&n>=l-Fe&&h>r*u;if(this.reach=h,this.setShown(c),this.ownsFog&&this.renderer.setFarView(c?h:0),!c){this.last.updateMs=performance.now()-t;return}if(this.renderer.opaqueMaterial.defines!==this.defines){this.defines=this.renderer.opaqueMaterial.defines;for(const f of this.levels)f&&(f.mesh.material.defines=this.defines,f.mesh.material.needsUpdate=!0)}const d=Math.floor(i/u),v=Math.floor(a/u);this.updateMask(d,v),this.stepReach=Pe(h,this.stepReach,Ne);const m=Se(i,a,this.stepReach,(r+De)*u,this.requested);!this.pending&&!T(m,this.requested)&&(this.pending=!0,this.requested=m,this.worker.postMessage({type:"build",gen:this.gen,id:this.nextId++,layout:m}),this.sentAt=performance.now());for(const f of this.levels){if(!f)continue;const M=f.mesh.material.uniforms,p=f.spec.x0*f.spec.cell,S=f.spec.z0*f.spec.cell;M.uCamLocal.value.set(i-p,n,a-S),f.mesh.visible=!Ce(f.spec,d,v,this.solid)}this.last.updateMs=performance.now()-t}setShown(e){e!==this.shown&&(this.shown=e,this.group.visible=e)}updateMask(e,t){const i=performance.now(),n=this.levels.some(Boolean),a=[];let o=0;for(const h of this.world.columns.values()){let c=this.since.get(h);c===void 0&&Le(h)&&(c=n?i:-1/0,this.since.set(h,c)),c!==void 0&&(a.push({cx:h.cx,cz:h.cz,v:ye(c,i,Be)}),o=Math.max(o,Math.abs(h.cx-e),Math.abs(h.cz-t)))}for(let h=-x;h<=x;h++)for(let c=-x;c<=x;c++)a.push({cx:e+c,cz:t+h,v:g});const l=Math.max(this.maskHalf,o+1,x+1),r=be(a,e,t,l);if(this.solid=r.solid,this.maskCount={on:a.filter(h=>h.v===g).length,fading:a.filter(h=>h.v<g).length,loaded:this.world.columns.size},l!==this.maskHalf){const h=this.renderer.gl.capabilities.maxTextureSize;if(r.w>h)throw new Error(`Far view: the loaded square is ${r.w} columns wide, more than this GPU's largest texture (${h}); lower the view distance or turn far view off`);this.maskTexture?.dispose(),this.maskHalf=l,this.maskTexture=new B(r.data,r.w,r.w,I,$),this.maskTexture.magFilter=this.maskTexture.minFilter=P,this.maskTexture.needsUpdate=!0,this.shared.uLodMask.value=this.maskTexture}else(r.x0!==this.maskWin.x||r.z0!==this.maskWin.y||!r.data.every((h,c)=>h===this.maskData[c]))&&(this.maskTexture.image.data.set(r.data),this.maskTexture.needsUpdate=!0);this.maskData=r.data,this.maskWin.set(r.x0,r.z0,r.w,0)}onWorker(e){if(e.gen!==this.gen)return;if(e.type==="error")throw new Error(`far terrain worker: ${e.message}`);if(e.type!=="built")throw new Error(`far terrain: unknown worker message ${e.type}`);if(this.pending=!1,!this.enabled)return;const t=performance.now()-this.sentAt;for(const o of e.levels)this.setLevel(o);for(let o=e.count;o<this.levels.length;o++)this.dropLevel(o);this.levels.length=e.count,this.count=e.count;for(let o=0;o<e.count;o++){const l=this.levels[o],r=this.requested[o];l&&r&&l.mesh.material.uniforms.uMorph.value.set(r.morph[0],r.morph[1])}this.built=this.requested;const i=o=>e.levels.reduce((l,r)=>l+r[o],0),n={id:e.id,levels:e.levels.length,samples:i("samples"),sampleMs:i("sampleMs"),meshMs:i("meshMs"),waitMs:t,perLevel:e.levels.map(o=>({level:o.level,cell:o.cell,n:o.n,samples:o.samples,sampleMs:o.sampleMs,meshMs:o.meshMs}))};this.last.build=n,e.levels.length===e.count&&n.samples===e.levels.reduce((o,l)=>o+l.n*l.n,0)&&(this.last.fullBuild=n);const a=this.stats();for(const o of this.builtListeners)o(a)}levelMaterial(){const e=new q({glslVersion:G,vertexShader:he,fragmentShader:ce,side:W,uniforms:{...this.renderer.uniforms,...this.shared,uOriginCol:{value:new L},uOriginRem:{value:new L},uCamLocal:{value:new y},uMorph:{value:new L}}});return e.defines=this.renderer.opaqueMaterial.defines,e}setLevel(e){const t=this.levels[e.level],i=new U;i.setAttribute("position",new w(e.pos,3)),i.setAttribute("aAlt",new w(e.alt,1)),i.setAttribute("aColor",new w(e.col,4,!0)),i.setAttribute("aAltColor",new w(e.pcol,4,!0)),i.setAttribute("aSeam",new w(e.seam,4,!1)),i.setIndex(new w(e.idx,1));const n=e.n*e.cell;i.boundingBox=new V(new y(0,e.minY-O,0),new y(n,e.maxY,n)),i.boundingSphere=i.boundingBox.getBoundingSphere(new K);const a=t?t.mesh:new H(i,this.levelMaterial());t&&(t.mesh.geometry.dispose(),a.geometry=i);const o=e.x0*e.cell,l=e.z0*e.cell,r=a.material.uniforms;r.uOriginCol.value.set(Math.floor(o/u),Math.floor(l/u)),r.uOriginRem.value.set(o-Math.floor(o/u)*u,l-Math.floor(l/u)*u),r.uMorph.value.set(e.morph[0],e.morph[1]),a.position.set(o,0,l),a.updateMatrix(),a.matrixAutoUpdate=!1,a.renderOrder=ze,t||this.group.add(a);const h=e.pos.length/3;this.levels[e.level]={mesh:a,spec:{cell:e.cell,x0:e.x0,z0:e.z0,n:e.n},cells:e.cells,quads:e.quads,vertices:h,bytes:h*Ae+e.idx.length*Ie}}dropLevel(e){const t=this.levels[e];t&&(this.group.remove(t.mesh),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.levels[e]=null)}clearMeshes(){for(let e=0;e<this.levels.length;e++)this.dropLevel(e);this.levels=[],this.count=0,this.requested=null,this.built=null,this.worker?.postMessage({type:"forget",gen:this.gen}),this.setShown(!1)}stop(){this.clearMeshes(),this.worker?.terminate(),this.worker=null,this.gen++,this.maskTexture?.dispose(),this.maskTexture=null,this.maskHalf=0,this.maskData=null,this.shared.uLodMask.value=null,this.world=null,this.resetState()}stats(){const e=this.levels.filter(Boolean),t=e.filter(n=>n.mesh.visible),i=this.maskTexture?this.maskTexture.image.width*this.maskTexture.image.height:0;return{enabled:this.enabled,shown:this.shown,distance:this.distance,reach:this.reach,layoutReach:this.stepReach??0,levels:e.length,drawCalls:this.shown?t.length:0,cells:e.reduce((n,a)=>n+a.cells,0),triangles:e.reduce((n,a)=>n+a.quads*2,0),drawnTriangles:t.reduce((n,a)=>n+a.quads*2,0),vertices:e.reduce((n,a)=>n+a.vertices,0),bufferBytes:e.reduce((n,a)=>n+a.bytes,0),maskBytes:i,solidColumns:this.solid,mask:this.maskCount??null,pending:this.pending,ready:this.ready,updateMs:this.last.updateMs,build:this.last.build,fullBuild:this.last.fullBuild}}}export{Ue as FarTerrain,$e as altitudeReach,Pe as layoutReach};
