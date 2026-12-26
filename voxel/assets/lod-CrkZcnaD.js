import{z as N,G as B,p as P,Y as V,U as $,N as I,v as U,d as L,V as b,J as W,w as G,B as q,b as g,y as K,K as H,a as j}from"./three-Cn300vrs.js";import{lU as Y,lV as X,lW as J,av as c,$ as Q,tr as Z,l$ as ee,lI as te}from"./audio-xkTxkm4c.js";import{ki as se,fj as oe,kj as ie}from"./main-mFjHKrc6.js";import"./vendor-rS0oV05s.js";import"./materials-CH_P9swV.js";import"./vary-Dtd1PNn-.js";const ae=.55,re=.58,ne=.3,le=.8,he=800,ce=2400,ue=.01,de=.0015,fe=.06,me=48,pe=160,D=`
uniform highp sampler2D uLodMask;
uniform vec4 uLodMaskWin; // first column x, z of the window, its width in columns, unused
uniform ivec2 uOriginCol; // the level's first cell: whole columns, and the rest in blocks (0 .. ${c})
uniform vec2 uOriginRem;
float maskAt(vec2 local) {
  ivec2 c = uOriginCol + ivec2(floor((uOriginRem + local) / ${c.toFixed(1)})) - ivec2(uLodMaskWin.xy);
  int w = int(uLodMaskWin.z);
  if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= w) return 0.0;
  return texelFetch(uLodMask, c, 0).r;
}
`,ve=`
in float aAlt; in vec4 aColor; in vec4 aAltColor; in vec4 aSeam;
uniform float uSeamDepth;
uniform vec2 uMorph; // blend into the parent from uMorph.x (none) to uMorph.y (all), Chebyshev blocks from the camera
uniform vec3 uCamLocal; // the camera in level-local blocks
uniform float uCell; // the level's cell width in blocks
${D}
/**
 * Whether this vertex's face lies wholly under columns that show their chunk (mask fully on): a top whose cell is inside one such
 * column, or a wall with such a column on both sides. Only cells no wider than a column fit in one. A face's four vertices are
 * consecutive (mesh.js: tops corner by corner from (x0, z0) to (x0, z1), (x1, z1), (x1, z0); walls foot a, top a, top b, foot b),
 * so each finds its face's middle from gl_VertexID.
 */
bool hiddenFace(vec2 local, bool wall) {
  if (uCell > ${c.toFixed(1)}) return false;
  if (wall) {
    vec2 mid = local + aSeam.zw * (0.5 * uCell);
    return min(maskAt(mid - aSeam.xy * 0.25), maskAt(mid + aSeam.xy * 0.25)) >= 1.0;
  }
  int corner = gl_VertexID % 4;
  vec2 from = vec2(corner >= 2 ? 1.0 : 0.0, corner == 1 || corner == 2 ? 1.0 : 0.0);
  return maskAt(local + (vec2(0.5) - from) * uCell) >= 1.0;
}
out vec3 vWorld; out float vDist; out float vDepth; out vec3 vColor; out float vShade; out vec2 vLocal;
flat out float vKind; flat out vec2 vSide; flat out vec3 vNormal; flat out vec3 vUp;
void main() {
  vec3 p = position;
  // a face under the chunks makes no fragments at all: every vertex of it goes to the same point outside the view
  if (hiddenFace(p.xz, aSeam.x != 0.0 || aSeam.y != 0.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float code = floor(aColor.a * 255.0 + 0.5);
  bool bottom = code >= 4.0;
  vKind = mod(code, 4.0);
  vec2 off = abs(p.xz - uCamLocal.xz);
  float t = clamp((max(off.x, off.y) - uMorph.x) / (uMorph.y - uMorph.x), 0.0, 1.0);
  p.y = mix(p.y, aAlt, t);
  // the lower edge of a wall drops when the column across it shows a chunk (probe a quarter block across, nudged away from the corner)
  if (bottom && maskAt(p.xz + (aSeam.xy + aSeam.zw) * 0.25) > 0.0) p.y -= uSeamDepth;
  if (bottom) p.y -= ${ue.toFixed(3)} + ${de.toFixed(4)} * length(p - uCamLocal);
  vColor = mix(aColor.rgb, aAltColor.rgb, t);
  vShade = aAltColor.a;
  vSide = aSeam.xy;
  // the face's normal in the world: a second world (the view from space) may turn the whole far land (FarTerrain.group)
  vNormal = normalize(mat3(modelMatrix) * (aSeam.x != 0.0 || aSeam.y != 0.0 ? vec3(aSeam.x, 0.0, aSeam.y) : vec3(0.0, 1.0, 0.0)));
  vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vLocal = p.xz;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz); vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,we=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime;
uniform float uFarPlane; // the camera's far plane (blocks); huge until the first update, so nothing fades
uniform float uVanish; // a climbing ship: the share of the far land dithered away so the drawn world under it shows through (space/sky.js landVanish)
in vec3 vWorld; in float vDist; in float vDepth; in vec3 vColor; in float vShade; in vec2 vLocal;
flat in float vKind; flat in vec2 vSide; flat in vec3 vNormal; flat in vec3 vUp;
${Y}
${X}
${J}
${D}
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
  if (uVanish > 0.0 && bayer4(gl_FragCoord.xy) < uVanish) discard;
  if (bayer4(gl_FragCoord.xy) < smoothstep(${le.toFixed(2)}, 1.0, vDepth / uFarPlane)) discard;
  vec3 V = (cameraPosition - vWorld) / max(vDist, 0.0001);
  // A wall whose top morphed below its foot (its cell and the one across blend past each other) is turned inside out: it then faces
  // the other way and lies in the plane of the wall the cell across draws there, fighting it in stripes, lit from the wrong side.
  // Seen from behind its own normal it is such a wall: the other wall shows instead.
  if (wall && dot(V, vNormal) < 0.0) discard;
  vec3 N = wall ? normalize(mix(vNormal, vUp, smoothstep(${he.toFixed(1)}, ${ce.toFixed(1)}, vDist))) : vNormal;
  vec3 albedo = srgbToLinear(vColor);
  bool water = vKind > 0.5 && vKind < 1.5, ice = vKind > 1.5;
  if (!water) {
    albedo = albedoCeiling(albedo);
    float near = wall ? 0.0 : 1.0 - smoothstep(${me.toFixed(1)}, ${pe.toFixed(1)}, vDist); // tops only: on tall walls a speckle per block reads as rows of windows
    if (near > 0.0) {
      ivec3 b = ivec3(uOriginCol * ${c} + ivec2(floor(uOriginRem + vLocal)), 0);
      albedo *= 1.0 + (blockHash(b) * 2.0 - 1.0) * ${fe.toFixed(2)} * near;
    }
  }
  // open sky everywhere: the chunk shader's light with sky light 1, no block light, no shadow; the cell's shade stands for its crowns' shadows
  vec3 hemi = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 light = ambientFloor(hemi + uLightColor * clamp(dot(N, uLightDir), 0.0, 1.0)) * uBrightness;
  vec3 col = albedo * light * vShade;
  if ((water || ice) && !wall) {
    float cosT = clamp(V.y, 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, 5.0), water ? ${re.toFixed(2)} : ${ne.toFixed(2)});
    if (water) col *= ${ae.toFixed(2)};
    col = mix(col, skyGradient(R), fres);
  }
  col = applyFog(gradeColour(col), vWorld, V, vDist, 1.0);
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,ge=2,xe=64,Me=8,C=1.5,A=3,ke=3,Se=5,ye=2,F=2,Le=[1e30,2e30],E=s=>Math.ceil(s/4)*4;function be(s,e,t){return 2*Math.round(s/(2*e))-t/2}function R(s,e,t,o){return o!==void 0&&Math.abs((o+t/2)*e-s)<=C*e?o:be(s,e,t)}function Ee(s,e,t){const o=ye*c,n=t+ke*c,a=Math.max(0,t-Se*c),i=Math.round(s/o)*o,l=Math.round(e/o)*o;return[i-n,l-n,i+n,l+n,i-a,l-a,i+a,l+a]}function _e(s,e){const t=(l,r)=>Math.max(0,Math.floor(l/s.cell)-r),o=(l,r)=>Math.min(s.n,Math.ceil(l/s.cell)-r),n=(l,r)=>Math.max(0,Math.ceil(l/s.cell)-r),a=(l,r)=>Math.min(s.n,Math.floor(l/s.cell)-r),i=[t(e[0],s.x0),t(e[1],s.z0),o(e[2],s.x0),o(e[3],s.z0),n(e[4],s.x0),n(e[5],s.z0),a(e[6],s.x0),a(e[7],s.z0)];return i[0]<i[2]&&i[1]<i[3]?i:null}function Ce(s,e,t,o,n=null){const a=[],i=Ee(s,e,o);for(let l=0;;l++){const r=ge*2**l,h=a[l-1],u=h?E(h.n/2+2*(Me+A)):4,d=r<=c&&r*2>c,m=Math.max(xe,u,d?E(2*(o/r+A)):0),p=m*r/2>=t+r,v=p?Math.max(u,E(2*(t/r+1))):m,f=n?.[l]?.cell===r&&n[l].n===v?n[l]:null,w={level:l,cell:r,x0:R(s,r,v,f?.x0),z0:R(e,r,v,f?.z0),n:v};w.seam=_e(w,i);const k=(v/2-C-F)*r,y=h?(h.n/2+C+F)*h.cell:k/2;if(w.morph=p?Le:[y,k],a.push(w),p)return a}}const Ae=(s,e)=>!!s&&!!e&&s.cell===e.cell&&s.x0===e.x0&&s.z0===e.z0&&s.n===e.n&&String(s.seam)===String(e.seam),O=(s,e)=>!!s&&!!e&&s.length===e.length&&s.every((t,o)=>Ae(t,e[o])),x=255;function Fe(s,e=()=>!0){if(!s.meshes)return!1;for(const t of s.dirty)if(t>=0&&e(t))return!1;for(const t of s.jobOf.keys())if(t>=0)return!1;return!0}const Re=(s,e,t)=>Math.max(1,Math.min(x,Math.round(x*(e-s)/t)));function Oe(s,e,t,o){const n=2*o+1,a=e-o,i=t-o,l=new Uint8Array(n*n);for(const{cx:h,cz:u,v:d}of s){const m=h-a,p=u-i;m>=0&&p>=0&&m<n&&p<n&&(l[p*n+m]=d)}let r=-1;for(let h=0;h<=o&&Te(l,n,o,h);h++)r=h;return{x0:a,z0:i,w:n,data:l,solid:r}}const Te=(s,e,t,o)=>{for(let n=t-o;n<=t+o;n++)for(let a=t-o;a<=t+o;a++)if(Math.max(Math.abs(a-t),Math.abs(n-t))===o&&s[n*e+a]!==x)return!1;return!0};function ze(s,e,t,o){if(o<0)return!1;const n=h=>(h-o)*c,a=h=>(h+o+1)*c,i=s.x0*s.cell,l=s.z0*s.cell,r=s.n*s.cell;return i>=n(e)&&i+r<=a(e)&&l>=n(t)&&l+r<=a(t)}const _=2,De=0,S=6;function Ne(s,e,t){const o=e*e,n=t*o*4,a=[0,0,0];let i=0;for(let l=0;l<o;l++){const r=s[n+l*4+3]/255;if(!(r<=0)){for(let h=0;h<3;h++)a[h]+=se(s[n+l*4+h])*r;i+=r}}return i===0?[0,0,0]:a.map(l=>l/i)}function Be(s,e,t,o,n){const a=new Map,i=d=>(a.has(d)||a.set(d,Ne(s,e,d)),a.get(d)),l=new Float32Array(o*3),r=new Float32Array(o*3);for(let d=0;d<o;d++)l.set(i(t[d*S+_]),d*3),r.set(i(t[d*S+De]),d*3);const h=i(t[n.water_8*S+_]),u=i(t[n.ice*S+_]);return{top:l,side:r,water:h,ice:u}}const Pe=48,T=32,Ve=.5,$e=1/64,Ie=2,Ue=64,We=c,M=1,Ge=400,z=s=>JSON.stringify((s??[]).find(e=>e.kind==="cube_chart")??""),qe=4,Ke=s=>Math.max(0,s);function He(s,e,t){return e!==void 0&&s<=e&&s>e-1.5*t?e:Math.ceil(s/t)*t}class et{constructor(e,{ownsFog:t=!0}={}){this.game=e,this.renderer=e.renderer,this.ownsFog=t,this.world=null,this.distance=0,this.extraReach=0,this.worker=null,this.gen=0,this.nextId=0,this.palette=Be(this.renderer.tileData,te,ee,Z,Q),this.maskTexture=null,this.maskWin=new N(0,0,0,0),this.maskHalf=0,this.maskData=null,this.shared={uLodMask:{value:null},uLodMaskWin:{value:this.maskWin},uSeamDepth:{value:T},uVanish:{value:0},uFarPlane:{value:1e9}},this.group=new B,this.group.matrixAutoUpdate=!1,this.group.visible=!1,this.renderer.scene.add(this.group),this.builtListeners=[],this.resetState()}resetState(){this.levels=[],this.count=0,this.requested=null,this.built=null,this.pending=!1,this.shown=!1,this.solid=-1,this.since=new WeakMap,this.reach=0,this.stepReach=void 0,this.last={updateMs:0,build:null,fullBuild:null}}start(e){this.stop(),this.world=e,!(typeof e.terrain.lodSample!="function"&&typeof e.terrain.lodPoint!="function")&&(this.gen++,this.worker=new Worker(new URL(""+new URL("worker-C9BmjQat.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=t=>this.onWorker(t.data),oe(this.worker,"far terrain worker"),this.extrasSeen=e.extras,this.worker.postMessage({type:"init",gen:this.gen,seed:e.seed,era:e.era,palette:this.palette,extras:e.extras??[]}))}setDistance(e){if(!(e>=0))throw new Error(`far terrain: bad distance ${e}`);this.distance=e,e===0&&this.clearMeshes()}setExtraReach(e){if(!(e>=0))throw new Error(`far terrain: bad extra reach ${e}`);this.extraReach=e}onBuilt(e){this.builtListeners.push(e)}get enabled(){return!!this.worker&&this.distance>0}get ready(){return!this.pending&&!!this.built&&O(this.built,this.requested)}update(e){const t=performance.now();if(!this.worker){this.setShown(!1),this.ownsFog&&this.renderer.setFarView(0),this.last.updateMs=performance.now()-t;return}const[o,n,a]=e,i=this.world.terrain;if(typeof i.setExtras=="function"&&this.world.extras!==this.extrasSeen){const f=z(this.world.extras)!==z(this.extrasSeen),w=this.world;if(this.extrasSeen=w.extras,f){this.start(w);return}}const l=i.lodSample?i.lodSample(Math.floor(o),Math.floor(a)).h:i.lodPoint(Math.floor(o),Math.floor(a),this.palette).ground,r=this.world.viewDistance??this.game.settings.viewDistance,h=this.distance+this.extraReach+Ke(n-l),u=this.enabled&&n>=l-Pe&&h>r*c;if(this.reach=h,this.shared.uFarPlane.value=this.renderer.camera.far,this.setShown(u),this.ownsFog&&this.renderer.setFarView(u?h:0),!u){this.last.updateMs=performance.now()-t;return}if(this.renderer.opaqueMaterial.defines!==this.defines){this.defines=this.renderer.opaqueMaterial.defines;for(const f of this.levels)f&&(f.mesh.material.defines=this.defines,f.mesh.material.needsUpdate=!0)}const d=Math.floor(o/c),m=Math.floor(a/c);this.updateMask(d,m);const p=h*(this.ownsFog?this.renderer.fogCut??1:1)+We;this.stepReach=He(Math.min(h,p),this.stepReach,Ue);const v=Ce(o,a,this.stepReach,(r+Ie)*c,this.requested);!this.pending&&!O(v,this.requested)&&(this.pending=!0,this.requested=v,this.worker.postMessage({type:"build",gen:this.gen,id:this.nextId++,layout:v}),this.sentAt=performance.now());for(const f of this.levels){if(!f)continue;const w=f.mesh.material.uniforms,k=f.spec.x0*f.spec.cell,y=f.spec.z0*f.spec.cell;w.uCamLocal.value.set(o-k,n,a-y),f.mesh.visible=!ze(f.spec,d,m,this.solid)}this.last.updateMs=performance.now()-t}setShown(e){e!==this.shown&&(this.shown=e,this.group.visible=e)}updateMask(e,t){const o=performance.now(),n=this.levels.some(Boolean),a=[];let i=0;for(const h of this.world.columns.values()){let u=this.since.get(h);u===void 0&&Fe(h,d=>this.world.loadedAround(h,d*c-c,d*c+2*c-1))&&(u=n?o:-1/0,this.since.set(h,u)),u!==void 0&&(a.push({cx:h.cx,cz:h.cz,v:Re(u,o,Ge)}),i=Math.max(i,Math.abs(h.cx-e),Math.abs(h.cz-t)))}for(let h=-M;h<=M;h++)for(let u=-M;u<=M;u++)a.push({cx:e+u,cz:t+h,v:x});const l=Math.max(this.maskHalf,i+1,M+1),r=Oe(a,e,t,l);if(this.solid=r.solid,this.maskCount={on:a.filter(h=>h.v===x).length,fading:a.filter(h=>h.v<x).length,loaded:this.world.columns.size},l!==this.maskHalf){const h=this.renderer.gl.capabilities.maxTextureSize;if(r.w>h)throw new Error(`Far view: the loaded square is ${r.w} columns wide, more than this GPU's largest texture (${h}); lower the view distance or turn far view off`);this.maskTexture?.dispose(),this.maskHalf=l,this.maskTexture=new P(r.data,r.w,r.w,V,$),this.maskTexture.magFilter=this.maskTexture.minFilter=I,this.maskTexture.needsUpdate=!0,this.shared.uLodMask.value=this.maskTexture}else(r.x0!==this.maskWin.x||r.z0!==this.maskWin.y||!r.data.every((h,u)=>h===this.maskData[u]))&&(this.maskTexture.image.data.set(r.data),this.maskTexture.needsUpdate=!0);this.maskData=r.data,this.maskWin.set(r.x0,r.z0,r.w,0)}onWorker(e){if(e.gen!==this.gen)return;if(e.type==="error")throw new Error(`far terrain worker: ${e.message}`);if(e.type!=="built")throw new Error(`far terrain: unknown worker message ${e.type}`);if(this.pending=!1,!this.enabled)return;const t=performance.now()-this.sentAt;for(const i of e.levels)this.setLevel(i);for(let i=e.count;i<this.levels.length;i++)this.dropLevel(i);this.levels.length=e.count,this.count=e.count;for(let i=0;i<e.count;i++){const l=this.levels[i],r=this.requested[i];l&&r&&l.mesh.material.uniforms.uMorph.value.set(r.morph[0],r.morph[1])}this.built=this.requested;const o=i=>e.levels.reduce((l,r)=>l+r[i],0),n={id:e.id,levels:e.levels.length,samples:o("samples"),sampleMs:o("sampleMs"),meshMs:o("meshMs"),waitMs:t,perLevel:e.levels.map(i=>({level:i.level,cell:i.cell,n:i.n,samples:i.samples,sampleMs:i.sampleMs,meshMs:i.meshMs}))};this.last.build=n,e.levels.length===e.count&&n.samples===e.levels.reduce((i,l)=>i+l.n*l.n,0)&&(this.last.fullBuild=n);const a=this.stats();for(const i of this.builtListeners)i(a)}levelMaterial(){const e=new U({glslVersion:G,vertexShader:ve,fragmentShader:we,side:W,uniforms:{...this.renderer.uniforms,...this.shared,uOriginCol:{value:new L},uOriginRem:{value:new L},uCamLocal:{value:new b},uMorph:{value:new L},uCell:{value:0}}});return e.defines=this.renderer.opaqueMaterial.defines,e}setLevel(e){const t=this.levels[e.level],o=new q;o.setAttribute("position",new g(e.pos,3)),o.setAttribute("aAlt",new g(e.alt,1)),o.setAttribute("aColor",new g(e.col,4,!0)),o.setAttribute("aAltColor",new g(e.pcol,4,!0)),o.setAttribute("aSeam",new g(e.seam,4,!1)),o.setIndex(new g(e.idx,1));const n=e.n*e.cell;o.boundingBox=new K(new b(0,e.minY-T,0),new b(n,e.maxY,n)),o.boundingSphere=o.boundingBox.getBoundingSphere(new H);const a=t?t.mesh:new j(o,this.levelMaterial());t&&(t.mesh.geometry.dispose(),a.geometry=o);const i=e.x0*e.cell,l=e.z0*e.cell,r=a.material.uniforms;r.uOriginCol.value.set(Math.floor(i/c),Math.floor(l/c)),r.uOriginRem.value.set(i-Math.floor(i/c)*c,l-Math.floor(l/c)*c),r.uMorph.value.set(e.morph[0],e.morph[1]),r.uCell.value=e.cell,a.position.set(i,0,l),a.updateMatrix(),a.matrixAutoUpdate=!1,a.renderOrder=Ve+e.level*$e,t||this.group.add(a);const h=e.pos.length/3;this.levels[e.level]={mesh:a,spec:{cell:e.cell,x0:e.x0,z0:e.z0,n:e.n},cells:e.cells,quads:e.quads,vertices:h,bytes:h*ie+e.idx.length*qe}}dropLevel(e){const t=this.levels[e];t&&(this.group.remove(t.mesh),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.levels[e]=null)}clearMeshes(){for(let e=0;e<this.levels.length;e++)this.dropLevel(e);this.levels=[],this.count=0,this.requested=null,this.built=null,this.worker?.postMessage({type:"forget",gen:this.gen}),this.setShown(!1)}stop(){this.clearMeshes(),this.worker?.terminate(),this.worker=null,this.gen++,this.maskTexture?.dispose(),this.maskTexture=null,this.maskHalf=0,this.maskData=null,this.shared.uLodMask.value=null,this.world=null,this.resetState()}stats(){const e=this.levels.filter(Boolean),t=e.filter(n=>n.mesh.visible),o=this.maskTexture?this.maskTexture.image.width*this.maskTexture.image.height:0;return{enabled:this.enabled,shown:this.shown,distance:this.distance,reach:this.reach,layoutReach:this.stepReach??0,levels:e.length,drawCalls:this.shown?t.length:0,cells:e.reduce((n,a)=>n+a.cells,0),triangles:e.reduce((n,a)=>n+a.quads*2,0),drawnTriangles:t.reduce((n,a)=>n+a.quads*2,0),vertices:e.reduce((n,a)=>n+a.vertices,0),bufferBytes:e.reduce((n,a)=>n+a.bytes,0),maskBytes:o,solidColumns:this.solid,mask:this.maskCount??null,pending:this.pending,ready:this.ready,updateMs:this.last.updateMs,build:this.last.build,fullBuild:this.last.fullBuild}}}export{et as FarTerrain,Ke as altitudeReach,He as layoutReach};
