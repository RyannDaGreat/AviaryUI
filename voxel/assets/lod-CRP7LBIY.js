import{c as D,l as N,h as B,R as I,b as P,N as $,S as q,d as L,V as b,F as V,G as W,r as G,B as w,o as U,q as K,e as H}from"./three-DIEJbLZZ.js";import{N as Y,l as X,hf as j,C as c,I as J,hg as Q,bV as Z,hh as ee}from"./index-BMbiY0WF.js";import"./vendor-R-ObxCGt.js";const te=.55,se=.58,ie=.3,oe=.01,re=.0015,ae=.06,ne=48,le=160,F=`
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
`,he=`
in float aAlt; in vec4 aColor; in vec4 aAltColor; in vec4 aSeam;
uniform float uSeamDepth;
uniform vec2 uMorph; // blend into the parent from uMorph.x (none) to uMorph.y (all), Chebyshev blocks from the camera
uniform vec3 uCamLocal; // the camera in level-local blocks
${F}
out vec3 vWorld; out float vDist; out vec3 vColor; out float vShade; out vec2 vLocal;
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
  if (bottom) p.y -= ${oe.toFixed(3)} + ${re.toFixed(4)} * length(p - uCamLocal);
  vColor = mix(aColor.rgb, aAltColor.rgb, t);
  vShade = aAltColor.a;
  vSide = aSeam.xy;
  // the face's normal in the world: a second world (the view from space) may turn the whole far land (FarTerrain.group)
  vNormal = normalize(mat3(modelMatrix) * (aSeam.x != 0.0 || aSeam.y != 0.0 ? vec3(aSeam.x, 0.0, aSeam.y) : vec3(0.0, 1.0, 0.0)));
  vLocal = p.xz;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,ce=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform float uTime;
in vec3 vWorld; in float vDist; in vec3 vColor; in float vShade; in vec2 vLocal;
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
  // A wall whose top morphed below its foot (its cell and the one across blend past each other) is turned inside out: it then faces
  // the other way and lies in the plane of the wall the cell across draws there, fighting it in stripes, lit from the wrong side.
  // Seen from behind its own normal it is such a wall: the other wall shows instead.
  if (wall && dot(V, vNormal) < 0.0) discard;
  vec3 N = vNormal;
  vec3 albedo = srgbToLinear(vColor);
  bool water = vKind > 0.5 && vKind < 1.5, ice = vKind > 1.5;
  if (!water) {
    albedo = albedoCeiling(albedo);
    float near = wall ? 0.0 : 1.0 - smoothstep(${ne.toFixed(1)}, ${le.toFixed(1)}, vDist); // tops only: on tall walls a speckle per block reads as rows of windows
    if (near > 0.0) {
      ivec3 b = ivec3(uOriginCol * ${c} + ivec2(floor(uOriginRem + vLocal)), 0);
      albedo *= 1.0 + (blockHash(b) * 2.0 - 1.0) * ${ae.toFixed(2)} * near;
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
}`,ue=2,de=64,fe=8,C=1.5,_=3,me=3,pe=5,ve=2,A=2,we=[1e30,2e30],y=s=>Math.ceil(s/4)*4;function ge(s,e,t){return 2*Math.round(s/(2*e))-t/2}function R(s,e,t,i){return i!==void 0&&Math.abs((i+t/2)*e-s)<=C*e?i:ge(s,e,t)}function xe(s,e,t){const i=ve*c,n=t+me*c,r=Math.max(0,t-pe*c),o=Math.round(s/i)*i,l=Math.round(e/i)*i;return[o-n,l-n,o+n,l+n,o-r,l-r,o+r,l+r]}function Me(s,e){const t=(l,a)=>Math.max(0,Math.floor(l/s.cell)-a),i=(l,a)=>Math.min(s.n,Math.ceil(l/s.cell)-a),n=(l,a)=>Math.max(0,Math.ceil(l/s.cell)-a),r=(l,a)=>Math.min(s.n,Math.floor(l/s.cell)-a),o=[t(e[0],s.x0),t(e[1],s.z0),i(e[2],s.x0),i(e[3],s.z0),n(e[4],s.x0),n(e[5],s.z0),r(e[6],s.x0),r(e[7],s.z0)];return o[0]<o[2]&&o[1]<o[3]?o:null}function ke(s,e,t,i,n=null){const r=[],o=xe(s,e,i);for(let l=0;;l++){const a=ue*2**l,h=r[l-1],u=h?y(h.n/2+2*(fe+_)):4,d=a<=c&&a*2>c,p=Math.max(de,u,d?y(2*(i/a+_)):0),m=p*a/2>=t+a,f=m?Math.max(u,y(2*(t/a+1))):p,M=n?.[l]?.cell===a&&n[l].n===f?n[l]:null,v={level:l,cell:a,x0:R(s,a,f,M?.x0),z0:R(e,a,f,M?.z0),n:f};v.seam=Me(v,o);const k=(f/2-C-A)*a,z=h?(h.n/2+C+A)*h.cell:k/2;if(v.morph=m?we:[z,k],r.push(v),m)return r}}const Se=(s,e)=>!!s&&!!e&&s.cell===e.cell&&s.x0===e.x0&&s.z0===e.z0&&s.n===e.n&&String(s.seam)===String(e.seam),T=(s,e)=>!!s&&!!e&&s.length===e.length&&s.every((t,i)=>Se(t,e[i])),g=255;function Le(s,e=()=>!0){if(!s.meshes)return!1;for(const t of s.dirty)if(t>=0&&e(t))return!1;for(const t of s.jobOf.keys())if(t>=0)return!1;return!0}const be=(s,e,t)=>Math.max(1,Math.min(g,Math.round(g*(e-s)/t)));function ye(s,e,t,i){const n=2*i+1,r=e-i,o=t-i,l=new Uint8Array(n*n);for(const{cx:h,cz:u,v:d}of s){const p=h-r,m=u-o;p>=0&&m>=0&&p<n&&m<n&&(l[m*n+p]=d)}let a=-1;for(let h=0;h<=i&&Ee(l,n,i,h);h++)a=h;return{x0:r,z0:o,w:n,data:l,solid:a}}const Ee=(s,e,t,i)=>{for(let n=t-i;n<=t+i;n++)for(let r=t-i;r<=t+i;r++)if(Math.max(Math.abs(r-t),Math.abs(n-t))===i&&s[n*e+r]!==g)return!1;return!0};function Ce(s,e,t,i){if(i<0)return!1;const n=h=>(h-i)*c,r=h=>(h+i+1)*c,o=s.x0*s.cell,l=s.z0*s.cell,a=s.n*s.cell;return o>=n(e)&&o+a<=r(e)&&l>=n(t)&&l+a<=r(t)}const _e=28;function Ae(s){const e=s/255;return e<=.04045?e/12.92:((e+.055)/1.055)**2.4}const E=2,Re=0,S=6;function Te(s,e,t){const i=e*e,n=t*i*4,r=[0,0,0];let o=0;for(let l=0;l<i;l++){const a=s[n+l*4+3]/255;if(!(a<=0)){for(let h=0;h<3;h++)r[h]+=Ae(s[n+l*4+h])*a;o+=a}}return o===0?[0,0,0]:r.map(l=>l/o)}function Oe(s,e,t,i,n){const r=new Map,o=d=>(r.has(d)||r.set(d,Te(s,e,d)),r.get(d)),l=new Float32Array(i*3),a=new Float32Array(i*3);for(let d=0;d<i;d++)l.set(o(t[d*S+E]),d*3),a.set(o(t[d*S+Re]),d*3);const h=o(t[n.water_8*S+E]),u=o(t[n.ice*S+E]);return{top:l,side:a,water:h,ice:u}}const Fe=48,O=32,ze=.5,De=1/64,Ne=2,Be=64,x=1,Ie=400,Pe=4,$e=s=>Math.max(0,s);function qe(s,e,t){return e!==void 0&&s<=e&&s>e-1.5*t?e:Math.ceil(s/t)*t}class Ue{constructor(e,{ownsFog:t=!0}={}){this.game=e,this.renderer=e.renderer,this.ownsFog=t,this.world=null,this.distance=0,this.extraReach=0,this.worker=null,this.gen=0,this.nextId=0,this.palette=Oe(this.renderer.tileData,ee,Z,Q,J),this.maskTexture=null,this.maskWin=new D(0,0,0,0),this.maskHalf=0,this.maskData=null,this.shared={uLodMask:{value:null},uLodMaskWin:{value:this.maskWin},uSeamDepth:{value:O}},this.group=new N,this.group.matrixAutoUpdate=!1,this.group.visible=!1,this.renderer.scene.add(this.group),this.builtListeners=[],this.resetState()}resetState(){this.levels=[],this.count=0,this.requested=null,this.built=null,this.pending=!1,this.shown=!1,this.solid=-1,this.since=new WeakMap,this.reach=0,this.stepReach=void 0,this.last={updateMs:0,build:null,fullBuild:null}}start(e){this.stop(),this.world=e,!(typeof e.terrain.lodSample!="function"&&typeof e.terrain.lodPoint!="function")&&(this.gen++,this.worker=new Worker(new URL(""+new URL("worker-BNm7HhCD.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=t=>this.onWorker(t.data),this.worker.onerror=t=>{throw new Error(`far terrain worker failed: ${t.message}`)},this.worker.postMessage({type:"init",gen:this.gen,seed:e.seed,palette:this.palette}))}setDistance(e){if(!(e>=0))throw new Error(`far terrain: bad distance ${e}`);this.distance=e,e===0&&this.clearMeshes()}setExtraReach(e){if(!(e>=0))throw new Error(`far terrain: bad extra reach ${e}`);this.extraReach=e}onBuilt(e){this.builtListeners.push(e)}get enabled(){return!!this.worker&&this.distance>0}get ready(){return!this.pending&&!!this.built&&T(this.built,this.requested)}update(e){const t=performance.now();if(!this.worker){this.setShown(!1),this.ownsFog&&this.renderer.setFarView(0),this.last.updateMs=performance.now()-t;return}const[i,n,r]=e,o=this.world.terrain,l=o.lodSample?o.lodSample(Math.floor(i),Math.floor(r)).h:o.lodPoint(Math.floor(i),Math.floor(r),this.palette).ground,a=this.world.viewDistance??this.game.settings.viewDistance,h=this.distance+this.extraReach+$e(n-l),u=this.enabled&&n>=l-Fe&&h>a*c;if(this.reach=h,this.setShown(u),this.ownsFog&&this.renderer.setFarView(u?h:0),!u){this.last.updateMs=performance.now()-t;return}if(this.renderer.opaqueMaterial.defines!==this.defines){this.defines=this.renderer.opaqueMaterial.defines;for(const f of this.levels)f&&(f.mesh.material.defines=this.defines,f.mesh.material.needsUpdate=!0)}const d=Math.floor(i/c),p=Math.floor(r/c);this.updateMask(d,p),this.stepReach=qe(h,this.stepReach,Be);const m=ke(i,r,this.stepReach,(a+Ne)*c,this.requested);!this.pending&&!T(m,this.requested)&&(this.pending=!0,this.requested=m,this.worker.postMessage({type:"build",gen:this.gen,id:this.nextId++,layout:m}),this.sentAt=performance.now());for(const f of this.levels){if(!f)continue;const M=f.mesh.material.uniforms,v=f.spec.x0*f.spec.cell,k=f.spec.z0*f.spec.cell;M.uCamLocal.value.set(i-v,n,r-k),f.mesh.visible=!Ce(f.spec,d,p,this.solid)}this.last.updateMs=performance.now()-t}setShown(e){e!==this.shown&&(this.shown=e,this.group.visible=e)}updateMask(e,t){const i=performance.now(),n=this.levels.some(Boolean),r=[];let o=0;for(const h of this.world.columns.values()){let u=this.since.get(h);u===void 0&&Le(h,d=>this.world.loadedAround(h,d*c-c,d*c+2*c-1))&&(u=n?i:-1/0,this.since.set(h,u)),u!==void 0&&(r.push({cx:h.cx,cz:h.cz,v:be(u,i,Ie)}),o=Math.max(o,Math.abs(h.cx-e),Math.abs(h.cz-t)))}for(let h=-x;h<=x;h++)for(let u=-x;u<=x;u++)r.push({cx:e+u,cz:t+h,v:g});const l=Math.max(this.maskHalf,o+1,x+1),a=ye(r,e,t,l);if(this.solid=a.solid,this.maskCount={on:r.filter(h=>h.v===g).length,fading:r.filter(h=>h.v<g).length,loaded:this.world.columns.size},l!==this.maskHalf){const h=this.renderer.gl.capabilities.maxTextureSize;if(a.w>h)throw new Error(`Far view: the loaded square is ${a.w} columns wide, more than this GPU's largest texture (${h}); lower the view distance or turn far view off`);this.maskTexture?.dispose(),this.maskHalf=l,this.maskTexture=new B(a.data,a.w,a.w,I,P),this.maskTexture.magFilter=this.maskTexture.minFilter=$,this.maskTexture.needsUpdate=!0,this.shared.uLodMask.value=this.maskTexture}else(a.x0!==this.maskWin.x||a.z0!==this.maskWin.y||!a.data.every((h,u)=>h===this.maskData[u]))&&(this.maskTexture.image.data.set(a.data),this.maskTexture.needsUpdate=!0);this.maskData=a.data,this.maskWin.set(a.x0,a.z0,a.w,0)}onWorker(e){if(e.gen!==this.gen)return;if(e.type==="error")throw new Error(`far terrain worker: ${e.message}`);if(e.type!=="built")throw new Error(`far terrain: unknown worker message ${e.type}`);if(this.pending=!1,!this.enabled)return;const t=performance.now()-this.sentAt;for(const o of e.levels)this.setLevel(o);for(let o=e.count;o<this.levels.length;o++)this.dropLevel(o);this.levels.length=e.count,this.count=e.count;for(let o=0;o<e.count;o++){const l=this.levels[o],a=this.requested[o];l&&a&&l.mesh.material.uniforms.uMorph.value.set(a.morph[0],a.morph[1])}this.built=this.requested;const i=o=>e.levels.reduce((l,a)=>l+a[o],0),n={id:e.id,levels:e.levels.length,samples:i("samples"),sampleMs:i("sampleMs"),meshMs:i("meshMs"),waitMs:t,perLevel:e.levels.map(o=>({level:o.level,cell:o.cell,n:o.n,samples:o.samples,sampleMs:o.sampleMs,meshMs:o.meshMs}))};this.last.build=n,e.levels.length===e.count&&n.samples===e.levels.reduce((o,l)=>o+l.n*l.n,0)&&(this.last.fullBuild=n);const r=this.stats();for(const o of this.builtListeners)o(r)}levelMaterial(){const e=new q({glslVersion:W,vertexShader:he,fragmentShader:ce,side:V,uniforms:{...this.renderer.uniforms,...this.shared,uOriginCol:{value:new L},uOriginRem:{value:new L},uCamLocal:{value:new b},uMorph:{value:new L}}});return e.defines=this.renderer.opaqueMaterial.defines,e}setLevel(e){const t=this.levels[e.level],i=new G;i.setAttribute("position",new w(e.pos,3)),i.setAttribute("aAlt",new w(e.alt,1)),i.setAttribute("aColor",new w(e.col,4,!0)),i.setAttribute("aAltColor",new w(e.pcol,4,!0)),i.setAttribute("aSeam",new w(e.seam,4,!1)),i.setIndex(new w(e.idx,1));const n=e.n*e.cell;i.boundingBox=new U(new b(0,e.minY-O,0),new b(n,e.maxY,n)),i.boundingSphere=i.boundingBox.getBoundingSphere(new K);const r=t?t.mesh:new H(i,this.levelMaterial());t&&(t.mesh.geometry.dispose(),r.geometry=i);const o=e.x0*e.cell,l=e.z0*e.cell,a=r.material.uniforms;a.uOriginCol.value.set(Math.floor(o/c),Math.floor(l/c)),a.uOriginRem.value.set(o-Math.floor(o/c)*c,l-Math.floor(l/c)*c),a.uMorph.value.set(e.morph[0],e.morph[1]),r.position.set(o,0,l),r.updateMatrix(),r.matrixAutoUpdate=!1,r.renderOrder=ze+e.level*De,t||this.group.add(r);const h=e.pos.length/3;this.levels[e.level]={mesh:r,spec:{cell:e.cell,x0:e.x0,z0:e.z0,n:e.n},cells:e.cells,quads:e.quads,vertices:h,bytes:h*_e+e.idx.length*Pe}}dropLevel(e){const t=this.levels[e];t&&(this.group.remove(t.mesh),t.mesh.geometry.dispose(),t.mesh.material.dispose(),this.levels[e]=null)}clearMeshes(){for(let e=0;e<this.levels.length;e++)this.dropLevel(e);this.levels=[],this.count=0,this.requested=null,this.built=null,this.worker?.postMessage({type:"forget",gen:this.gen}),this.setShown(!1)}stop(){this.clearMeshes(),this.worker?.terminate(),this.worker=null,this.gen++,this.maskTexture?.dispose(),this.maskTexture=null,this.maskHalf=0,this.maskData=null,this.shared.uLodMask.value=null,this.world=null,this.resetState()}stats(){const e=this.levels.filter(Boolean),t=e.filter(n=>n.mesh.visible),i=this.maskTexture?this.maskTexture.image.width*this.maskTexture.image.height:0;return{enabled:this.enabled,shown:this.shown,distance:this.distance,reach:this.reach,layoutReach:this.stepReach??0,levels:e.length,drawCalls:this.shown?t.length:0,cells:e.reduce((n,r)=>n+r.cells,0),triangles:e.reduce((n,r)=>n+r.quads*2,0),drawnTriangles:t.reduce((n,r)=>n+r.quads*2,0),vertices:e.reduce((n,r)=>n+r.vertices,0),bufferBytes:e.reduce((n,r)=>n+r.bytes,0),maskBytes:i,solidColumns:this.solid,mask:this.maskCount??null,pending:this.pending,ready:this.ready,updateMs:this.last.updateMs,build:this.last.build,fullBuild:this.last.fullBuild}}}export{Ue as FarTerrain,$e as altitudeReach,qe as layoutReach};
