import{A as $,G as B,r as P,Z as I,U,N as W,S as G,e as b,V as y,K as q,x as K,B as H,d as g,z as Y,Q as j,c as X}from"./three-BvPJg7vj.js";import{ns as N,nt as J,nu as Q,nv as Z,aH as d,aa as ee,wY as te,nA as se,ng as ie}from"./audio-BALCezCF.js";import{s0 as ae,mr as oe,nx as re,s1 as ne}from"./main-DWBA-UCb.js";import"./vendor-DGezWhOh.js";import"./materials-CH_P9swV.js";import"./vary-Dtd1PNn-.js";const le=.55,he=.58,ce=.3,ue=.8,de=800,fe=2400,me=.01,ve=.0015,pe=.06,we=48,ge=160,V=`
uniform highp sampler2D uLodMask;
uniform vec4 uLodMaskWin; // first column x, z of the window, its width in columns, unused
uniform ivec2 uOriginCol; // the level's first cell: whole columns, and the rest in blocks (0 .. ${d})
uniform vec2 uOriginRem;
float maskAt(vec2 local) {
  ivec2 c = uOriginCol + ivec2(floor((uOriginRem + local) / ${d.toFixed(1)})) - ivec2(uLodMaskWin.xy);
  int w = int(uLodMaskWin.z);
  if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= w) return 0.0;
  return texelFetch(uLodMask, c, 0).r;
}
`,xe=`
${N}
in float aAlt; in vec4 aColor; in vec4 aAltColor; in vec4 aSeam;
uniform float uSeamDepth;
uniform vec2 uMorph; // blend into the parent from uMorph.x (none) to uMorph.y (all), Chebyshev blocks from the camera
uniform vec3 uCamLevel; // the camera in level-local blocks (not the frame's uCamLocal, shaders/frame.js)
uniform float uCell; // the level's cell width in blocks
${V}
/**
 * Whether this vertex's face lies wholly under columns that show their chunk (mask fully on): a top whose cell is inside one such
 * column, or a wall with such a column on both sides. Only cells no wider than a column fit in one. A face's four vertices are
 * consecutive (mesh.js: tops corner by corner from (x0, z0) to (x0, z1), (x1, z1), (x1, z0); walls foot a, top a, top b, foot b),
 * so each finds its face's middle from gl_VertexID.
 */
bool hiddenFace(vec2 local, bool wall) {
  if (uCell > ${d.toFixed(1)}) return false;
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
  vec2 off = abs(p.xz - uCamLevel.xz);
  float t = clamp((max(off.x, off.y) - uMorph.x) / (uMorph.y - uMorph.x), 0.0, 1.0);
  p.y = mix(p.y, aAlt, t);
  // the lower edge of a wall drops when the column across it shows a chunk (probe a quarter block across, nudged away from the corner)
  if (bottom && maskAt(p.xz + (aSeam.xy + aSeam.zw) * 0.25) > 0.0) p.y -= uSeamDepth;
  if (bottom) p.y -= ${me.toFixed(3)} + ${ve.toFixed(4)} * length(p - uCamLevel);
  vColor = mix(aColor.rgb, aAltColor.rgb, t);
  vShade = aAltColor.a;
  vSide = aSeam.xy;
  // the face's normal in the world: a second world (the view from space) may turn the whole far land (FarTerrain.group)
  vNormal = normalize(mat3(modelMatrix) * (aSeam.x != 0.0 || aSeam.y != 0.0 ? vec3(aSeam.x, 0.0, aSeam.y) : vec3(0.0, 1.0, 0.0)));
  vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vLocal = p.xz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vWorld = frameFromView(mv.xyz); // the frame position (world minus the render origin, shaders/frame.js): a level sits far out, its model matrix is a huge float
  vDist = length(mv.xyz); vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,Me=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
${N}
uniform float uTime;
uniform float uFarPlane; // the camera's far plane (blocks); huge until the first update, so nothing fades
uniform float uVanish; // a climbing ship: the share of the far land dithered away so the drawn world under it shows through (space/sky.js landVanish)
in vec3 vWorld; in float vDist; in float vDepth; in vec3 vColor; in float vShade; in vec2 vLocal;
flat in float vKind; flat in vec2 vSide; flat in vec3 vNormal; flat in vec3 vUp;
${J}
${Q}
${Z}
${V}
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
  if (bayer4(gl_FragCoord.xy) < smoothstep(${ue.toFixed(2)}, 1.0, vDepth / uFarPlane)) discard;
  vec3 V = (uCamLocal - vWorld) / max(vDist, 0.0001);
  // A wall whose top morphed below its foot (its cell and the one across blend past each other) is turned inside out: it then faces
  // the other way and lies in the plane of the wall the cell across draws there, fighting it in stripes, lit from the wrong side.
  // Seen from behind its own normal it is such a wall: the other wall shows instead.
  if (wall && dot(V, vNormal) < 0.0) discard;
  vec3 N = wall ? normalize(mix(vNormal, vUp, smoothstep(${de.toFixed(1)}, ${fe.toFixed(1)}, vDist))) : vNormal;
  vec3 albedo = srgbToLinear(vColor);
  bool water = vKind > 0.5 && vKind < 1.5, ice = vKind > 1.5;
  if (!water) {
    albedo = albedoCeiling(albedo);
    float near = wall ? 0.0 : 1.0 - smoothstep(${we.toFixed(1)}, ${ge.toFixed(1)}, vDist); // tops only: on tall walls a speckle per block reads as rows of windows
    if (near > 0.0) {
      ivec3 b = ivec3(uOriginCol * ${d} + ivec2(floor(uOriginRem + vLocal)), 0);
      albedo *= 1.0 + (blockHash(b) * 2.0 - 1.0) * ${pe.toFixed(2)} * near;
    }
  }
  // open sky everywhere: the chunk shader's light with sky light 1, no block light, no shadow; the cell's shade stands for its crowns' shadows
  vec3 hemi = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 light = ambientFloor(hemi + uLightColor * clamp(dot(N, uLightDir), 0.0, 1.0)) * uBrightness;
  vec3 col = albedo * light * vShade;
  if ((water || ice) && !wall) {
    float cosT = clamp(V.y, 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, 5.0), water ? ${he.toFixed(2)} : ${ce.toFixed(2)});
    if (water) col *= ${le.toFixed(2)};
    col = mix(col, skyGradient(R), fres);
  }
  col = applyFog(gradeColour(col), vWorld, V, vDist, 1.0);
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,ke=2,Se=64,Le=8,_=1.5,A=3,be=3,ye=5,Ee=2,F=2,Ce=[1e30,2e30],E=s=>Math.ceil(s/4)*4;function _e(s,e,t){return 2*Math.round(s/(2*e))-t/2}function R(s,e,t,i){return i!==void 0&&Math.abs((i+t/2)*e-s)<=_*e?i:_e(s,e,t)}function Ae(s,e,t){const i=Ee*d,r=t+be*d,a=Math.max(0,t-ye*d),o=Math.round(s/i)*i,n=Math.round(e/i)*i;return[o-r,n-r,o+r,n+r,o-a,n-a,o+a,n+a]}function Fe(s,e){const t=(n,l)=>Math.max(0,Math.floor(n/s.cell)-l),i=(n,l)=>Math.min(s.n,Math.ceil(n/s.cell)-l),r=(n,l)=>Math.max(0,Math.ceil(n/s.cell)-l),a=(n,l)=>Math.min(s.n,Math.floor(n/s.cell)-l),o=[t(e[0],s.x0),t(e[1],s.z0),i(e[2],s.x0),i(e[3],s.z0),r(e[4],s.x0),r(e[5],s.z0),a(e[6],s.x0),a(e[7],s.z0)];return o[0]<o[2]&&o[1]<o[3]?o:null}function Re(s,e,t,i,r=null){const a=[],o=Ae(s,e,i);for(let n=0;;n++){const l=ke*2**n,h=a[n-1],c=h?E(h.n/2+2*(Le+A)):4,u=l<=d&&l*2>d,m=Math.max(Se,c,u?E(2*(i/l+A)):0),v=m*l/2>=t+l,p=v?Math.max(c,E(2*(t/l+1))):m,f=r?.[n]?.cell===l&&r[n].n===p?r[n]:null,w={level:n,cell:l,x0:R(s,l,p,f?.x0),z0:R(e,l,p,f?.z0),n:p};w.seam=Fe(w,o);const k=(p/2-_-F)*l,L=h?(h.n/2+_+F)*h.cell:k/2;if(w.morph=v?Ce:[L,k],a.push(w),v)return a}}const Oe=(s,e,t)=>{const i=s.x0*s.cell,r=s.z0*s.cell,a=s.n*s.cell;return Math.min(e-i,i+a-e,t-r,r+a-t)},Te=(s,e)=>!!s&&!!e&&s.cell===e.cell&&s.x0===e.x0&&s.z0===e.z0&&s.n===e.n&&String(s.seam)===String(e.seam),O=(s,e)=>!!s&&!!e&&s.length===e.length&&s.every((t,i)=>Te(t,e[i])),x=255;function ze(s,e=()=>!0){if(!s.meshes)return!1;for(const t of s.dirty)if(t>=0&&e(t))return!1;for(const t of s.jobOf.keys())if(t>=0)return!1;return!0}const De=(s,e,t)=>Math.max(1,Math.min(x,Math.round(x*(e-s)/t)));function Ne(s,e,t,i){const r=2*i+1,a=e-i,o=t-i,n=new Uint8Array(r*r);for(const{cx:h,cz:c,v:u}of s){const m=h-a,v=c-o;m>=0&&v>=0&&m<r&&v<r&&(n[v*r+m]=u)}let l=-1;for(let h=0;h<=i&&Ve(n,r,i,h);h++)l=h;return{x0:a,z0:o,w:r,data:n,solid:l}}const Ve=(s,e,t,i)=>{for(let r=t-i;r<=t+i;r++)for(let a=t-i;a<=t+i;a++)if(Math.max(Math.abs(a-t),Math.abs(r-t))===i&&s[r*e+a]!==x)return!1;return!0};function $e(s,e,t,i){if(i<0)return!1;const r=h=>(h-i)*d,a=h=>(h+i+1)*d,o=s.x0*s.cell,n=s.z0*s.cell,l=s.n*s.cell;return o>=r(e)&&o+l<=a(e)&&n>=r(t)&&n+l<=a(t)}const C=2,Be=0,S=6;function Pe(s,e,t){const i=e*e,r=t*i*4,a=[0,0,0];let o=0;for(let n=0;n<i;n++){const l=s[r+n*4+3]/255;if(!(l<=0)){for(let h=0;h<3;h++)a[h]+=ae(s[r+n*4+h])*l;o+=l}}return o===0?[0,0,0]:a.map(n=>n/o)}function Ie(s,e,t,i,r){const a=new Map,o=u=>(a.has(u)||a.set(u,Pe(s,e,u)),a.get(u)),n=new Float32Array(i*3),l=new Float32Array(i*3);for(let u=0;u<i;u++)n.set(o(t[u*S+C]),u*3),l.set(o(t[u*S+Be]),u*3);const h=o(t[r.water_8*S+C]),c=o(t[r.ice*S+C]);return{top:n,side:l,water:h,ice:c}}const Ue=48,T=32,We=.5,Ge=1/64,z=2,qe=64,Ke=d,M=1,He=400,D=s=>JSON.stringify((s??[]).find(e=>e.kind==="cube_chart")??""),Ye=4,je=s=>Math.max(0,s);function Xe(s,e,t){return e!==void 0&&s<=e&&s>e-1.5*t?e:Math.ceil(s/t)*t}class it{constructor(e,{ownsFog:t=!0}={}){this.game=e,this.renderer=e.renderer,this.ownsFog=t,this.world=null,this.distance=0,this.extraReach=0,this.worker=null,this.gen=0,this.nextId=0,this.palette=Ie(this.renderer.tileData,ie,se,te,ee),this.maskTexture=null,this.maskWin=new $(0,0,0,0),this.maskHalf=0,this.maskData=null,this.shared={uLodMask:{value:null},uLodMaskWin:{value:this.maskWin},uSeamDepth:{value:T},uVanish:{value:0},uFarPlane:{value:1e9}},this.group=new B,this.group.matrixAutoUpdate=!1,this.group.visible=!1,this.renderer.scene.add(this.group),this.builtListeners=[],this.resetState()}resetState(){this.levels=[],this.count=0,this.requested=null,this.built=null,this.pending=!1,this.shown=!1,this.solid=-1,this.since=new WeakMap,this.reach=0,this.stepReach=void 0,this.last={updateMs:0,build:null,fullBuild:null}}start(e){this.stop(),this.world=e,!(typeof e.terrain.lodSample!="function"&&typeof e.terrain.lodPoint!="function")&&(this.gen++,this.worker=new Worker(new URL(""+new URL("worker-cfC5xxuU.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=t=>this.onWorker(t.data),oe(this.worker,"far terrain worker"),this.extrasSeen=e.extras,this.worker.postMessage({type:"init",gen:this.gen,seed:e.seed,era:e.era,palette:this.palette,extras:e.extras??[]}))}setDistance(e){if(!(e>=0))throw new Error(`far terrain: bad distance ${e}`);this.distance=e,e===0&&this.clearMeshes()}setExtraReach(e){if(!(e>=0))throw new Error(`far terrain: bad extra reach ${e}`);this.extraReach=e}onBuilt(e){this.builtListeners.push(e)}get enabled(){return!!this.worker&&this.distance>0}get ready(){return!this.pending&&!!this.built&&O(this.built,this.requested)}update(e){const t=performance.now();if(!this.worker){this.setShown(!1),this.ownsFog&&this.renderer.setFarView(0),this.last.updateMs=performance.now()-t;return}const[i,r,a]=e,o=this.world.terrain;if(typeof o.setExtras=="function"&&this.world.extras!==this.extrasSeen){const f=D(this.world.extras)!==D(this.extrasSeen),w=this.world;if(this.extrasSeen=w.extras,f){this.start(w);return}}const n=o.lodSample?o.lodSample(Math.floor(i),Math.floor(a)).h:o.lodPoint(Math.floor(i),Math.floor(a),this.palette).ground,l=this.world.viewDistance??this.game.settings.viewDistance,h=this.distance+this.extraReach+je(r-n),c=this.enabled&&re(i,a)<0&&r>=n-Ue&&h>l*d;if(this.reach=h,this.shared.uFarPlane.value=this.renderer.camera.far,this.setShown(c),this.ownsFog&&this.renderer.setFarView(c?this.drawnReach(i,a,h):0),!c){this.last.updateMs=performance.now()-t;return}if(this.renderer.opaqueMaterial.defines!==this.defines){this.defines=this.renderer.opaqueMaterial.defines;for(const f of this.levels)f&&(f.mesh.material.defines=this.defines,f.mesh.material.needsUpdate=!0)}const u=Math.floor(i/d),m=Math.floor(a/d);this.updateMask(u,m);const v=h*(this.ownsFog?this.renderer.fogCut??1:1)+Ke;this.stepReach=Xe(Math.min(h,v),this.stepReach,qe);const p=Re(i,a,this.stepReach,(l+z)*d,this.requested);!this.pending&&!O(p,this.requested)&&(this.pending=!0,this.requested=p,this.worker.postMessage({type:"build",gen:this.gen,id:this.nextId++,layout:p}),this.sentAt=performance.now());for(const f of this.levels){if(!f)continue;const w=f.mesh.material.uniforms,k=f.spec.x0*f.spec.cell,L=f.spec.z0*f.spec.cell;w.uCamLevel.value.set(i-k,r,a-L),f.mesh.visible=!$e(f.spec,u,m,this.solid)}this.last.updateMs=performance.now()-t}drawnReach(e,t,i){const r=this.built?.at(-1);return r?Math.min(i,Oe(r,e,t)/(this.ownsFog?this.renderer.fogCut??1:1)):0}setShown(e){e!==this.shown&&(this.shown=e,this.group.visible=e)}updateMask(e,t){const i=performance.now(),r=this.levels.some(Boolean),a=[];let o=0;const n=(this.world.viewDistance??this.game.settings.viewDistance)+z;for(const c of this.world.columns.values()){if(Math.max(Math.abs(c.cx-e),Math.abs(c.cz-t))>n)continue;let u=this.since.get(c);u===void 0&&ze(c,m=>this.world.loadedAround(c,m*d-d,m*d+2*d-1))&&(u=r?i:-1/0,this.since.set(c,u)),u!==void 0&&(a.push({cx:c.cx,cz:c.cz,v:De(u,i,He)}),o=Math.max(o,Math.abs(c.cx-e),Math.abs(c.cz-t)))}for(let c=-M;c<=M;c++)for(let u=-M;u<=M;u++)a.push({cx:e+u,cz:t+c,v:x});const l=Math.max(this.maskHalf,o+1,M+1),h=Ne(a,e,t,l);if(this.solid=h.solid,this.maskCount={on:a.filter(c=>c.v===x).length,fading:a.filter(c=>c.v<x).length,loaded:this.world.columns.size},l!==this.maskHalf){const c=this.renderer.gl.capabilities.maxTextureSize;if(h.w>c)throw new Error(`Far view: the loaded square is ${h.w} columns wide, more than this GPU's largest texture (${c}); lower the view distance or turn far view off`);this.maskTexture?.dispose(),this.maskHalf=l,this.maskTexture=new P(h.data,h.w,h.w,I,U),this.maskTexture.magFilter=this.maskTexture.minFilter=W,this.maskTexture.needsUpdate=!0,this.shared.uLodMask.value=this.maskTexture}else(h.x0!==this.maskWin.x||h.z0!==this.maskWin.y||!h.data.every((c,u)=>c===this.maskData[u]))&&(this.maskTexture.image.data.set(h.data),this.maskTexture.needsUpdate=!0);this.maskData=h.data,this.maskWin.set(h.x0,h.z0,h.w,0)}onWorker(e){if(e.gen!==this.gen)return;if(e.type==="error")throw new Error(`far terrain worker: ${e.message}`);if(e.type!=="built")throw new Error(`far terrain: unknown worker message ${e.type}`);if(this.pending=!1,!this.enabled)return;const t=performance.now()-this.sentAt;for(const o of e.levels)this.setLevel(o);for(let o=e.count;o<this.levels.length;o++)this.dropLevel(o);this.levels.length=e.count,this.count=e.count;for(let o=0;o<e.count;o++){const n=this.levels[o],l=this.requested[o];n&&l&&n.mesh.material.uniforms.uMorph.value.set(l.morph[0],l.morph[1])}this.built=this.requested;const i=o=>e.levels.reduce((n,l)=>n+l[o],0),r={id:e.id,levels:e.levels.length,samples:i("samples"),sampleMs:i("sampleMs"),meshMs:i("meshMs"),waitMs:t,perLevel:e.levels.map(o=>({level:o.level,cell:o.cell,n:o.n,samples:o.samples,sampleMs:o.sampleMs,meshMs:o.meshMs}))};this.last.build=r,e.levels.length===e.count&&r.samples===e.levels.reduce((o,n)=>o+n.n*n.n,0)&&(this.last.fullBuild=r);const a=this.stats();for(const o of this.builtListeners)o(a)}levelMaterial(){const e=new G({glslVersion:K,vertexShader:xe,fragmentShader:Me,side:q,uniforms:{...this.renderer.uniforms,...this.shared,uOriginCol:{value:new b},uOriginRem:{value:new b},uCamLevel:{value:new y},uMorph:{value:new b},uCell:{value:0}}});return e.defines=this.renderer.opaqueMaterial.defines,e}setLevel(e){const t=this.levels[e.level],i=new H;i.setAttribute("position",new g(e.pos,3)),i.setAttribute("aAlt",new g(e.alt,1)),i.setAttribute("aColor",new g(e.col,4,!0)),i.setAttribute("aAltColor",new g(e.pcol,4,!0)),i.setAttribute("aSeam",new g(e.seam,4,!1)),i.setIndex(new g(e.idx,1));const r=e.n*e.cell;i.boundingBox=new Y(new y(0,e.minY-T,0),new y(r,e.maxY,r)),i.boundingSphere=i.boundingBox.getBoundingSphere(new j);const a=t?t.mesh:new X(i,this.levelMaterial());t&&(t.mesh.geometry.dispose(),a.geometry=i);const o=e.x0*e.cell,n=e.z0*e.cell,l=a.material.uniforms;l.uOriginCol.value.set(Math.floor(o/d),Math.floor(n/d)),l.uOriginRem.value.set(o-Math.floor(o/d)*d,n-Math.floor(n/d)*d),l.uMorph.value.set(e.morph[0],e.morph[1]),l.uCell.value=e.cell,a.position.set(o,0,n),a.updateMatrix(),a.matrixAutoUpdate=!1,a.renderOrder=We+e.level*Ge,t||this.group.add(a);const h=e.pos.length/3;this.levels[e.level]={mesh:a,spec:{cell:e.cell,x0:e.x0,z0:e.z0,n:e.n},cells:e.cells,quads:e.quads,vertices:h,bytes:h*ne+e.idx.length*Ye}}dropLevel(e){const t=this.levels[e];t&&(this.group.remove(t.mesh),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.levels[e]=null)}clearMeshes(){for(let e=0;e<this.levels.length;e++)this.dropLevel(e);this.levels=[],this.count=0,this.requested=null,this.built=null,this.worker?.postMessage({type:"forget",gen:this.gen}),this.setShown(!1)}stop(){this.clearMeshes(),this.worker?.terminate(),this.worker=null,this.gen++,this.maskTexture?.dispose(),this.maskTexture=null,this.maskHalf=0,this.maskData=null,this.shared.uLodMask.value=null,this.world=null,this.resetState()}stats(){const e=this.levels.filter(Boolean),t=e.filter(r=>r.mesh.visible),i=this.maskTexture?this.maskTexture.image.width*this.maskTexture.image.height:0;return{enabled:this.enabled,shown:this.shown,distance:this.distance,reach:this.reach,layoutReach:this.stepReach??0,levels:e.length,drawCalls:this.shown?t.length:0,cells:e.reduce((r,a)=>r+a.cells,0),triangles:e.reduce((r,a)=>r+a.quads*2,0),drawnTriangles:t.reduce((r,a)=>r+a.quads*2,0),vertices:e.reduce((r,a)=>r+a.vertices,0),bufferBytes:e.reduce((r,a)=>r+a.bytes,0),maskBytes:i,solidColumns:this.solid,mask:this.maskCount??null,pending:this.pending,ready:this.ready,updateMs:this.last.updateMs,build:this.last.build,fullBuild:this.last.fullBuild}}}export{it as FarTerrain,je as altitudeReach,Xe as layoutReach};
