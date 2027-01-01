import{G as e,U as t,V as n,Y as r,q as i}from"./game-data-CQtw7vAp.js";import{_ as a,c as o,d as s,h as c,l,o as u,s as d,u as f}from"./game-art-D6d9MVOO.js";var p=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]],m=[[0,-1],[1,0],[0,1],[-1,0]],h={N:1,E:2,S:4,W:8},g={[n.FULL]:h.N|h.E|h.S|h.W,[n.HALF]:h.S,[n.SLOPE_R]:h.E|h.S,[n.SLOPE_L]:h.W|h.S,[n.SLOPE_CR]:h.N|h.E,[n.SLOPE_CL]:h.N|h.W},_=[h.S,0,h.W,0,h.N,0,h.E,0],v={TL:1,TR:2,BL:4,BR:8},y={[n.FULL]:15,[n.HALF]:v.BL|v.BR,[n.SLOPE_R]:v.TR|v.BL|v.BR,[n.SLOPE_L]:v.TL|v.BL|v.BR,[n.SLOPE_CR]:v.TL|v.TR|v.BR,[n.SLOPE_CL]:v.TL|v.TR|v.BL},b=[0,v.BL,0,v.TL,0,v.TR,0,v.BR],x=e.map(e=>e.blend??0),S=e.map(e=>e.kind===`block`),C=class{constructor(e,t){this.gl=e,this.world=t;let{width:n,height:r}=t;this.t1=new Uint8Array(n*r*4),this.t2=new Uint8Array(n*r*4),this.tex1=this.makeTexture(),this.tex2=this.makeTexture(),this.refreshRect(0,0,n-1,r-1),this.uploadAll(),t.dirtyChunks.clear()}makeTexture(){let{gl:e,world:t}=this,n=e.createTexture();return e.bindTexture(e.TEXTURE_2D,n),e.texStorage2D(e.TEXTURE_2D,1,e.RGBA8UI,t.width,t.height),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),n}joins(e,t,n){let r=this.world;if(t<0)return!1;if(e<0||e>=r.width||t>=r.height)return!0;let i=t*r.width+e;return!S[r.tile[i]]||r.tile[i]===0?!1:_[n]?(g[r.shape[i]]&_[n])!==0:(y[r.shape[i]]&b[n])!==0}refreshCell(e,t){let n=this.world,r=t*n.width+e,i=r*4,a=n.tile[r],o=0,s=0,c=0;if(a!==0&&S[a]){for(let n=0;n<8;n++)this.joins(e+p[n][0],t+p[n][1],n)&&(o|=1<<n);if(x[a]>0){let r=0;for(let i=0;i<4;i++){let o=e+m[i][0],s=t+m[i][1];if(o<0||s<0||o>=n.width||s>=n.height)continue;let c=n.tile[s*n.width+o];c!==a&&c!==0&&S[c]&&x[c]>x[a]&&x[c]>x[r]&&(r=c)}if(r){s=r;for(let i=0;i<4;i++){let a=e+m[i][0],o=t+m[i][1];a>=0&&o>=0&&a<n.width&&o<n.height&&n.tile[o*n.width+a]===r&&(c|=1<<i)}}}}let l=0;if(n.wall[r]!==0)for(let r=0;r<4;r++){let i=e+m[r][0],a=t+m[r][1];i>=0&&a>=0&&i<n.width&&a<n.height&&n.wall[a*n.width+i]===0&&(l|=1<<r)}let u=+(t>0&&n.liq[r-n.width]>0&&n.liqType[r-n.width]===n.liqType[r]),d=this.t1,f=this.t2;d[i]=a,d[i+1]=o,d[i+2]=n.wall[r],d[i+3]=n.liq[r],f[i]=s,f[i+1]=c|n.shape[r]<<4|u<<7,f[i+2]=n.frame[r],f[i+3]=n.liqType[r]&3|l<<2}refreshRect(e,t,n,r){let i=this.world;for(let a=Math.max(0,t-1);a<=Math.min(i.height-1,r+1);a++)for(let t=Math.max(0,e-1);t<=Math.min(i.width-1,n+1);t++)this.refreshCell(t,a)}uploadAll(){let{gl:e,world:t}=this;e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.pixelStorei(e.UNPACK_ROW_LENGTH,0);for(let[n,r]of[[this.tex1,this.t1],[this.tex2,this.t2]])e.bindTexture(e.TEXTURE_2D,n),e.texSubImage2D(e.TEXTURE_2D,0,0,0,t.width,t.height,e.RGBA_INTEGER,e.UNSIGNED_BYTE,r)}sync(){let{gl:e,world:t}=this,n=t.dirtyChunks;if(n.size!==0){e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.pixelStorei(e.UNPACK_ROW_LENGTH,t.width);for(let r of n){let n=r%t.chunksX,i=Math.floor(r/t.chunksX),a=n*32,o=i*32,s=Math.min(t.width-1,a+32-1),c=Math.min(t.height-1,o+32-1);this.refreshRect(a,o,s,c);let l=Math.max(0,a-1),u=Math.max(0,o-1),d=Math.min(t.width-1,s+1),f=Math.min(t.height-1,c+1);e.pixelStorei(e.UNPACK_SKIP_PIXELS,l),e.pixelStorei(e.UNPACK_SKIP_ROWS,u);for(let[t,n]of[[this.tex1,this.t1],[this.tex2,this.t2]])e.bindTexture(e.TEXTURE_2D,t),e.texSubImage2D(e.TEXTURE_2D,0,l,u,d-l+1,f-u+1,e.RGBA_INTEGER,e.UNSIGNED_BYTE,n)}n.clear(),e.pixelStorei(e.UNPACK_ROW_LENGTH,0),e.pixelStorei(e.UNPACK_SKIP_PIXELS,0),e.pixelStorei(e.UNPACK_SKIP_ROWS,0)}}},w=2048,T=w/16,E={NONE:0,BLOCK:1,OBJECT:2,PLATFORM:3,STYLED:4},D=256,O=-.45,k=new Set([`soil`,`snow`,`sand`,`cloud`,`mud`]);function A(e,t,n,r,i){let a=i%T*16,o=Math.floor(i/T)*16;for(let i=0;i<16;i++)for(let s=0;s<16;s++){let c=t.get(n+s,r+i),l=((o+i)*w+a+s)*4;e[l]=c[0],e[l+1]=c[1],e[l+2]=c[2],e[l+3]=c[3]}}function j(){if(e.length>D)throw Error(`${e.length} tile types do not fit the 8-bit tile id`);let t=new Uint8Array(w*w*4),n=new Uint8Array(D*3*4),r=new Uint8Array(D*4),a=new Int32Array(e.length),c=0,l=e=>{let t=c;if((c+=e)>T*T)throw Error(`tile atlas is full`);return t};return e.forEach((e,r)=>{if(r===0)return;let i=e.kind===`block`||e.kind===`platform`?4:e.styles?e.styles.length:e.w*e.h*e.states,o=l(i);if(a[r]=o,e.kind===`block`||e.kind===`platform`)for(let n=0;n<4;n++)A(t,d(e,n),0,0,o+n);else if(e.styles){let n=u(e,0);for(let r=0;r<e.styles.length;r++)A(t,n,r*16,0,o+r)}else for(let n=0;n<e.states;n++){let r=u(e,n);for(let i=0;i<e.h;i++)for(let a=0;a<e.w;a++)A(t,r,a*16,i*16,o+n*e.w*e.h+i*e.w+a)}let c=e=>(e*D+r)*4;n.set([o&255,o>>8,e.kind===`block`?E.BLOCK:e.kind===`platform`?E.PLATFORM:e.styles?E.STYLED:E.OBJECT,(e.styles?8:e.w)|(e.styles?1:e.h)<<4],c(0));let p=f(e.fringe??`#000000`);n.set([p[0],p[1],p[2],(e.fringe?e.fringeSides===`all`?2:1:0)|(k.has(e.pat)&&e.kind===`block`?4:0)],c(1));let m=f(s(e.c[1],O));n.set([m[0],m[1],m[2],e.blend??0],c(2))}),i.forEach((e,n)=>{if(n===0)return;let i=l(4);for(let n=0;n<4;n++)A(t,o(e,n),0,0,i+n);r.set([i&255,i>>8,0,0],n*4)}),{pixels:t,info:n,wallInfo:r,cellsUsed:c,base:a}}function M(e,t,n,r){let i=(t,n)=>{let i=e.createShader(t);if(e.shaderSource(i,n),e.compileShader(i),!e.getShaderParameter(i,e.COMPILE_STATUS))throw Error(`${r} shader: ${e.getShaderInfoLog(i)}`);return i},a=e.createProgram();if(e.attachShader(a,i(e.VERTEX_SHADER,t)),e.attachShader(a,i(e.FRAGMENT_SHADER,n)),e.linkProgram(a),!e.getProgramParameter(a,e.LINK_STATUS))throw Error(`${r} program: ${e.getProgramInfoLog(a)}`);return a}function N(e,t){let n={},r=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let i=0;i<r;i++){let{name:r}=e.getActiveUniform(t,i);n[r.replace(/\[0\]$/,``)]=e.getUniformLocation(t,r)}return n}function P(e,{width:t,height:n,internal:r=e.RGBA8,format:i=e.RGBA,type:a=e.UNSIGNED_BYTE,data:o=null,linear:s=!1}){let c=e.createTexture();e.bindTexture(e.TEXTURE_2D,c),e.pixelStorei(e.UNPACK_ALIGNMENT,1),e.texImage2D(e.TEXTURE_2D,0,r,t,n,0,i,a,o);let l=s?e.LINEAR:e.NEAREST;return e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,l),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,l),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),c}function ee(e,t){let n=e.getError();if(n!==e.NO_ERROR)throw Error(`WebGL error 0x${n.toString(16)} at ${t}`)}var F=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,I=`
uniform sampler2D uLight;
uniform vec4 uLightRect;  // x0, y0, w, h in tiles
uniform float uAmbient;
vec4 sampleLight(vec2 worldPx) {
  vec2 lp = (worldPx / 16.0 - uLightRect.xy) / uLightRect.zw;
  return texture(uLight, lp);
}
`,L=`#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uT1;
uniform usampler2D uT2;
uniform usampler2D uInfo;
uniform usampler2D uWallInfo;
uniform sampler2D uAtlas;
uniform vec2 uCam;
uniform float uScale;
uniform vec2 uRes;
uniform ivec2 uWorld;
uniform float uTime;
uniform vec4 uLiquid[4];  // rgb colour, a = opacity, indexed by liquid type
${I}
out vec4 outColor;

const int COLS = ${T};

uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
uint hash2(ivec2 p, uint s) { return hash(uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ (s * 83492791u + 12345u)); }

vec4 atlasAt(int cell, ivec2 p) {
  return texelFetch(uAtlas, ivec2((cell % COLS) * 16 + p.x, (cell / COLS) * 16 + p.y), 0);
}

vec4 over(vec4 dst, vec4 src) {
  float a = src.a + dst.a * (1.0 - src.a);
  if (a <= 0.0) return vec4(0.0);
  return vec4((src.rgb * src.a + dst.rgb * dst.a * (1.0 - src.a)) / a, a);
}

bool shapeInside(int shape, ivec2 p) {
  if (shape == 0) return true;
  if (shape == 1) return p.y >= 8;
  if (shape == 2) return p.y >= 15 - p.x;
  if (shape == 3) return p.y >= p.x;
  if (shape == 4) return p.y <= p.x;
  return p.y <= 15 - p.x;
}

// join bits: 1 N, 2 NE, 4 E, 8 SE, 16 S, 32 SW, 64 W, 128 NW (set = the neighbour continues the block)
bool cutPixel(ivec2 q, int join, bool rag, ivec2 t) {
  bool oN = (join & 1) == 0, oE = (join & 4) == 0, oS = (join & 16) == 0, oW = (join & 64) == 0;
  if (oN && oW && q.x + q.y < 2) return true;
  if (oN && oE && (15 - q.x) + q.y < 2) return true;
  if (oS && oW && q.x + (15 - q.y) < 2) return true;
  if (oS && oE && (15 - q.x) + (15 - q.y) < 2) return true;
  if (!oN && !oE && (join & 2) == 0 && (15 - q.x) + q.y < 2) return true;
  if (!oS && !oE && (join & 8) == 0 && (15 - q.x) + (15 - q.y) < 2) return true;
  if (!oS && !oW && (join & 32) == 0 && q.x + (15 - q.y) < 2) return true;
  if (!oN && !oW && (join & 128) == 0 && q.x + q.y < 2) return true;
  if (rag) {
    ivec2 wp = t * 16 + q;
    bool bite = (hash2(wp, 1u) & 3u) == 0u;
    if (bite && ((oN && q.y == 0) || (oS && q.y == 15) || (oW && q.x == 0) || (oE && q.x == 15))) return true;
  }
  return false;
}

bool filled(ivec2 q, int join, int shape, bool rag, ivec2 t) {
  if (q.x < 0) return (join & 64) != 0;
  if (q.x > 15) return (join & 4) != 0;
  if (q.y < 0) return (join & 1) != 0;
  if (q.y > 15) return (join & 16) != 0;
  if (!shapeInside(shape, q)) return false;
  if (shape == 0) return !cutPixel(q, join, rag, t);
  return true;
}

vec4 wallColor(ivec2 t, ivec2 p, int wall, int wallOpen) {
  uvec4 wi = texelFetch(uWallInfo, ivec2(wall, 0), 0);
  int variant = int(hash2(t, 3u) & 3u);
  vec3 c = atlasAt(int(wi.r) + 256 * int(wi.g) + variant, p).rgb;
  bool edge = ((wallOpen & 1) != 0 && p.y < 1) || ((wallOpen & 2) != 0 && p.x > 14) || ((wallOpen & 4) != 0 && p.y > 14) || ((wallOpen & 8) != 0 && p.x < 1);
  if (edge) c *= 0.62;
  return vec4(c, 1.0);
}

vec4 liquidColor(ivec2 t, ivec2 p, int liq, int liqType, bool liqAbove) {
  float level = liqAbove ? 1.0 : clamp(float(liq) / 255.0, 0.0, 1.0);
  int top = 16 - int(ceil(level * 16.0));
  if (!liqAbove) {
    float wave = sin(uTime * 2.2 + float(t.x * 16 + p.x) * 0.55);
    if (wave > 0.55 && top > 0 && level < 0.97) top -= 1;
  }
  if (p.y < top) return vec4(0.0);
  vec4 base = uLiquid[liqType];
  vec3 c = base.rgb;
  bool surface = p.y == top && !liqAbove;
  uint r = hash2(ivec2(t.x * 16 + p.x, t.y * 16 + p.y), uint(floor(uTime * (liqType == 2 ? 2.0 : 1.2))));
  if (liqType == 2) {  // lava: bright flecks and a hot surface
    if ((r & 15u) == 0u) c = mix(c, vec3(1.0, 0.9, 0.4), 0.8);
    if (surface) c = mix(c, vec3(1.0, 0.85, 0.35), 0.7);
    return vec4(c, base.a);
  }
  if (surface) return vec4(mix(c, vec3(1.0), 0.55), min(1.0, base.a + 0.2));
  if ((r & 63u) == 0u) c = mix(c, vec3(1.0), 0.35);
  float depthShade = liqAbove ? 0.9 : 1.0;
  return vec4(c * depthShade, base.a);
}

vec4 tileColor(ivec2 t, ivec2 p, int id, int join, int blendMat, int bsides, int shape, int frame) {
  uvec4 inf0 = texelFetch(uInfo, ivec2(id, 0), 0);
  int kind = int(inf0.b);
  int base = int(inf0.r) + 256 * int(inf0.g);
  int variant = int(hash2(t, 5u) & 3u);
  if (kind == 2 || kind == 4) {
    int w = int(inf0.a) & 15, h = (int(inf0.a) >> 4) & 15;
    int dx = frame & 7, dy = (frame >> 3) & 7, st = (frame >> 6) & 3;
    int cell = kind == 4 ? base + dx : base + st * w * h + dy * w + dx;
    vec4 c = atlasAt(cell, p);
    return c.a < 0.5 ? vec4(0.0) : vec4(c.rgb, 1.0);
  }
  if (kind == 3) {  // platform: a thin plank across the top
    if (p.y > 3) return vec4(0.0);
    vec4 c = atlasAt(base + variant, ivec2(p.x, p.y));
    if (p.y == 0 || p.y == 3) c.rgb *= 0.72;
    return vec4(c.rgb, 1.0);
  }
  uvec4 inf1 = texelFetch(uInfo, ivec2(id, 1), 0);
  int fmode = int(inf1.a) & 3;
  bool rag = (int(inf1.a) & 4) != 0;
  if (!filled(p, join, shape, rag, t)) return vec4(0.0);
  vec4 col = atlasAt(base + variant, p);
  if (col.a < 0.5) return vec4(0.0);
  if (blendMat != 0 && bsides != 0) {
    int depthN = 1 + int(hash2(ivec2(t.x * 16 + p.x, 0), 11u) % 3u);
    int depthS = 1 + int(hash2(ivec2(t.x * 16 + p.x, 1), 11u) % 3u);
    int depthW = 1 + int(hash2(ivec2(0, t.y * 16 + p.y), 13u) % 3u);
    int depthE = 1 + int(hash2(ivec2(1, t.y * 16 + p.y), 13u) % 3u);
    bool bl = ((bsides & 1) != 0 && p.y < depthN) || ((bsides & 2) != 0 && 15 - p.x < depthE) || ((bsides & 4) != 0 && 15 - p.y < depthS) || ((bsides & 8) != 0 && p.x < depthW);
    if (bl) {
      uvec4 bi = texelFetch(uInfo, ivec2(blendMat, 0), 0);
      vec4 bc = atlasAt(int(bi.r) + 256 * int(bi.g) + variant, p);
      if (bc.a > 0.5) col = bc;
    }
  }
  if (fmode > 0) {
    uvec4 inf1b = inf1;
    vec3 fc = vec3(inf1b.rgb) / 255.0;
    uint r = hash2(ivec2(t.x * 16 + p.x, t.y * 16), 7u);
    int depthTop = 2 + int(r % 2u);
    int depthSide = 1 + int((r >> 3) % 2u);
    bool on = (join & 1) == 0 && p.y < depthTop;
    if (fmode == 2) on = on || ((join & 64) == 0 && p.x < depthSide) || ((join & 4) == 0 && 15 - p.x < depthSide) || ((join & 16) == 0 && 15 - p.y < depthSide);
    if (on) { float k = 0.82 + 0.3 * float((r >> 6) & 7u) / 7.0; col = vec4(fc * k, 1.0); }
  }
  bool edge = !filled(p + ivec2(1, 0), join, shape, rag, t) || !filled(p + ivec2(-1, 0), join, shape, rag, t) || !filled(p + ivec2(0, 1), join, shape, rag, t) || !filled(p + ivec2(0, -1), join, shape, rag, t);
  if (edge) {
    uvec4 inf2 = texelFetch(uInfo, ivec2(id, 2), 0);
    col = vec4(vec3(inf2.rgb) / 255.0, 1.0);
  } else {
    bool hi = !filled(p + ivec2(0, -2), join, shape, rag, t) || !filled(p + ivec2(-2, 0), join, shape, rag, t);
    bool lo = !filled(p + ivec2(0, 2), join, shape, rag, t) || !filled(p + ivec2(2, 0), join, shape, rag, t);
    if (hi) col.rgb = mix(col.rgb, vec3(1.0), 0.13); else if (lo) col.rgb *= 0.86;
  }
  return vec4(col.rgb, 1.0);
}

void main() {
  vec2 wpos = uCam + vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  ivec2 wp = ivec2(floor(wpos));
  ivec2 t = ivec2(floor(wpos / 16.0));
  if (t.x < 0 || t.y < 0 || t.x >= uWorld.x || t.y >= uWorld.y) { outColor = vec4(0.0); return; }
  ivec2 p = wp - t * 16;
  uvec4 a = texelFetch(uT1, t, 0);
  uvec4 b = texelFetch(uT2, t, 0);
  int id = int(a.r), join = int(a.g), wall = int(a.b), liq = int(a.a);
  int blendMat = int(b.r), bsides = int(b.g) & 15, shape = (int(b.g) >> 4) & 7, frame = int(b.b);
  bool liqAbove = (int(b.g) & 128) != 0;
  int liqType = int(b.a) & 3, wallOpen = (int(b.a) >> 2) & 15;

  vec4 col = vec4(0.0);
  if (wall > 0) col = wallColor(t, p, wall, wallOpen);
  if (liq > 0 && liqType > 0) col = over(col, liquidColor(t, p, liq, liqType, liqAbove));
  if (id > 0) col = over(col, tileColor(t, p, id, join, blendMat, bsides, shape, frame));

  vec4 L = sampleLight(wpos);
  vec3 lit = clamp(L.rgb + uAmbient, 0.0, 1.0);
  vec3 rgb = col.rgb * lit * col.a;
  float dark = (1.0 - max(max(lit.r, lit.g), lit.b)) * (1.0 - L.a);
  outColor = vec4(rgb, col.a + (1.0 - col.a) * dark);
}
`,R=`#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUV;
in vec4 aColor;
in vec2 aFx;  // x: white flash 0..1, y: emit (1 = ignores light)
uniform vec2 uCam;
uniform float uScale;
uniform vec2 uRes;
out vec2 vUV;
out vec4 vColor;
out vec2 vFx;
out vec2 vWorld;
void main() {
  vec2 s = (aPos - uCam) * uScale;
  gl_Position = vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, 0.0, 1.0);
  vUV = aUV; vColor = aColor; vFx = aFx; vWorld = aPos;
}`,te=`#version 300 es
precision highp float;
uniform sampler2D uSprites;
uniform float uAdditive;
${I}
in vec2 vUV;
in vec4 vColor;
in vec2 vFx;
in vec2 vWorld;
out vec4 outColor;
void main() {
  vec4 c = texture(uSprites, vUV / ${w}.0);
  if (c.a < 0.02) discard;
  vec3 lit = mix(clamp(sampleLight(vWorld).rgb + uAmbient, 0.0, 1.0), vec3(1.0), vFx.y);
  vec3 rgb = c.rgb * vColor.rgb * lit;
  rgb = mix(rgb, vec3(1.0), vFx.x);
  float a = c.a * vColor.a;
  outColor = vec4(rgb * a, uAdditive > 0.5 ? 0.0 : a);
}`,ne=`#version 300 es
precision highp float;
uniform vec2 uCam;
uniform float uScale;
uniform vec2 uRes;
uniform float uHour;
uniform float uTime;
uniform float uHorizon;      // world px y of the surface line under the camera
uniform vec3 uTop;           // sky colours (already for the hour)
uniform vec3 uBottom;
uniform vec3 uHillA;
uniform vec3 uHillB;
uniform float uRough;        // hill roughness 0 rolling .. 1 jagged
uniform float uNight;        // 0 day .. 1 night
uniform float uStorm;        // 0..1 darkness from weather / events
uniform vec3 uUnder;         // colour below the surface line
out vec4 outColor;

uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
float hash1(vec2 p) { return float(hash(uint(int(p.x) * 73856093) ^ uint(int(p.y) * 19349663)) & 65535u) / 65535.0; }
float hill(float x, float seed, float rough) {
  float h = sin(x * 0.011 + seed) * 22.0 + sin(x * 0.027 + seed * 2.3) * 11.0 + sin(x * 0.061 + seed * 4.1) * 4.0;
  float jag = abs(fract(x * 0.02 + seed) - 0.5) * 60.0;
  return mix(h, jag - 20.0, rough);
}

void main() {
  vec2 sp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = floor(sp / uScale);                     // world-pixel-sized blocks
  float wy = uCam.y + q.y;
  float wx = uCam.x + q.x;
  float skyFade = smoothstep(uHorizon + 90.0, uHorizon + 40.0, wy);   // 1 in the sky, 0 well underground
  float t = clamp((wy - (uHorizon - 600.0)) / 700.0, 0.0, 1.0);
  vec3 sky = mix(uTop, uBottom, t);
  // stars
  float night = uNight;
  vec2 sg = floor(vec2(wx, wy) / 3.0 + vec2(uCam.x * 0.0));
  float sr = hash1(sg);
  if (sr > 0.992 && night > 0.05) { float tw = 0.6 + 0.4 * sin(uTime * 3.0 + sr * 90.0); sky = mix(sky, vec3(1.0), night * tw * (1.0 - t)); }
  // sun and moon travel an arc over the screen by the hour
  float dayT = (uHour - 5.0) / 14.0;
  float nightT = (mod(uHour + 24.0 - 19.0, 24.0)) / 10.0;
  vec2 sunC = vec2(uRes.x / uScale * clamp(dayT, -0.2, 1.2), uRes.y / uScale * (0.65 - 0.5 * sin(clamp(dayT, 0.0, 1.0) * 3.14159)));
  vec2 moonC = vec2(uRes.x / uScale * clamp(nightT, -0.2, 1.2), uRes.y / uScale * (0.65 - 0.5 * sin(clamp(nightT, 0.0, 1.0) * 3.14159)));
  float sd = length(q - sunC), md = length(q - moonC);
  if (dayT > -0.05 && dayT < 1.05 && sd < 11.0) sky = mix(sky, vec3(1.0, 0.95, 0.7), sd < 9.0 ? 1.0 : 0.5);
  if (nightT > -0.05 && nightT < 1.05 && md < 8.0) { sky = mix(sky, vec3(0.88, 0.92, 1.0), md < 7.0 ? 1.0 : 0.5); if (length(q - moonC - vec2(3.0, -2.0)) < 6.0 && md < 7.0) sky = mix(sky, uTop, 0.65); }
  // clouds
  vec2 cq = floor(vec2(wx * 0.5 + uTime * 1.5 + uCam.x * 0.18, wy * 0.5 - uCam.y * 0.1) / 6.0);
  float cr = hash1(floor(cq / vec2(5.0, 2.0)));
  if (cr > 0.7) {
    float inCloud = step(0.35, hash1(cq + 17.0));
    float cy = fract((wy * 0.5 - uCam.y * 0.1) / 6.0 / 2.0);
    if (inCloud > 0.5 && cy > 0.3 && cy < 0.8) sky = mix(sky, mix(vec3(1.0), uTop, 0.3 + 0.5 * night), 0.55 * (1.0 - night * 0.7));
  }
  // parallax hills
  float h1 = uHorizon - 40.0 - hill(wx * 0.5 + uCam.x * 0.25 * 0.0 + uCam.x * 0.5 * 0.0 + uCam.x * 0.35, 1.7, uRough) * 1.4;
  float h2 = uHorizon - 8.0 - hill(wx * 0.8 + uCam.x * 0.0 + uCam.x * 0.35 * 0.0 + 90.0 + uCam.x * 0.15, 5.3, uRough) * 1.0;
  vec3 lightTint = mix(vec3(1.0), vec3(0.2, 0.24, 0.4), night);
  if (wy > h1) sky = mix(uHillB, uBottom, 0.35) * lightTint;
  if (wy > h2) sky = uHillA * lightTint;
  sky *= 1.0 - uStorm * 0.5;
  vec3 col = mix(uUnder, sky, skyFade);
  outColor = vec4(col, 1.0);
}`,z=1,B=10,V=16384,H=class{constructor(e){this.gl=e,this.texture=P(e,{width:w,height:w}),this.entries=new Map,this.painters=new Map,this.shelfX=z,this.shelfY=z,this.shelfH=0,this.addArt(`px`,new l(2,2).fill(`#ffffff`)),this.addArt(`glow`,U(24))}register(e,t){this.painters.set(e,t)}registerAll(e){for(let[t,n]of Object.entries(e))this.painters.set(t,n)}addArt(e,t){if(this.shelfX+t.w+z>2048&&(this.shelfX=z,this.shelfY+=this.shelfH+z,this.shelfH=0),this.shelfY+t.h+z>2048)throw Error(`sprite atlas is full while adding "${e}"`);let n={x:this.shelfX,y:this.shelfY,w:t.w,h:t.h};this.shelfX+=t.w+z,this.shelfH=Math.max(this.shelfH,t.h);let{gl:r}=this;return r.bindTexture(r.TEXTURE_2D,this.texture),r.pixelStorei(r.UNPACK_ALIGNMENT,1),r.texSubImage2D(r.TEXTURE_2D,0,n.x,n.y,t.w,t.h,r.RGBA,r.UNSIGNED_BYTE,t.data),this.entries.set(e,n),n}get(e){let t=this.entries.get(e);if(t)return t;let n=this.painters.get(e);if(!n)throw Error(`no sprite painter for "${e}"`);return this.addArt(e,n())}has(e){return this.entries.has(e)||this.painters.has(e)}};function U(e){let t=new l(e,e),n=e/2;for(let r=0;r<e;r++)for(let i=0;i<e;i++){let e=Math.hypot(i+.5-n,r+.5-n)/n,a=Math.max(0,1-e);t.px(i,r,[255,255,255,Math.round(255*a*a)])}return t}var W=class{constructor(e){this.data=new Float32Array(V*4*B),this.quads=0}},G=class{constructor(e,t){this.gl=e,this.atlas=t,this.normal=new W(e),this.additive=new W(e),this.vbo=e.createBuffer(),this.ibo=e.createBuffer();let n=new Uint32Array(V*6);for(let e=0;e<V;e++)n.set([e*4,e*4+1,e*4+2,e*4,e*4+2,e*4+3],e*6);e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,this.ibo),e.bufferData(e.ELEMENT_ARRAY_BUFFER,n,e.STATIC_DRAW),this.stats={sprites:0}}begin(){this.normal.quads=0,this.additive.quads=0,this.stats.sprites=0}draw(e,t,n,r={}){let i=this.atlas.get(e),[a,o,s,c]=r.region??[0,0,i.w,i.h],l=r.w??s,u=r.h??c,d=r.ox??l/2,f=r.oy??u/2,p=r.sx??1,m=r.sy??1,h=r.add?this.additive:this.normal;if(h.quads>=V)return;let g=r.color,_=g?g[0]:1,v=g?g[1]:1,y=g?g[2]:1,b=g?g[3]??1:1,x=r.flash??0,S=+!!r.emit,C=Math.cos(r.rot??0),w=Math.sin(r.rot??0),T=i.x+a,E=i.y+o,D=T+s,O=E+c,k=h.data,A=h.quads*4*B,j=[[-d,-f,T,E],[l-d,-f,D,E],[l-d,u-f,D,O],[-d,u-f,T,O]];for(let[e,i,a,o]of j){let s=(r.flip?-e:e)*p,c=i*m;k[A++]=t+s*C-c*w,k[A++]=n+s*w+c*C,k[A++]=a,k[A++]=o,k[A++]=_,k[A++]=v,k[A++]=y,k[A++]=b,k[A++]=x,k[A++]=S}h.quads++,this.stats.sprites++}rect(e,t,n,r,i,a={}){this.draw(`px`,e,t,{...a,w:n,h:r,ox:0,oy:0,region:[0,0,2,2],color:i})}glow(e,t,n,r,i={}){this.draw(`glow`,e,t,{w:n*2,h:n*2,color:r,add:!0,emit:!0,...i})}flush(e,t,n){let{gl:r}=this;r.bindBuffer(r.ARRAY_BUFFER,this.vbo),r.bindBuffer(r.ELEMENT_ARRAY_BUFFER,this.ibo),r.enableVertexAttribArray(t.aPos),r.vertexAttribPointer(t.aPos,2,r.FLOAT,!1,40,0),r.enableVertexAttribArray(t.aUV),r.vertexAttribPointer(t.aUV,2,r.FLOAT,!1,40,8),r.enableVertexAttribArray(t.aColor),r.vertexAttribPointer(t.aColor,4,r.FLOAT,!1,40,16),r.enableVertexAttribArray(t.aFx),r.vertexAttribPointer(t.aFx,2,r.FLOAT,!1,40,32);for(let[e,t]of[[this.normal,0],[this.additive,1]])e.quads!==0&&(r.uniform1f(n,t),r.blendFunc(r.ONE,t?r.ONE:r.ONE_MINUS_SRC_ALPHA),r.bufferData(r.ARRAY_BUFFER,e.data.subarray(0,e.quads*4*B),r.STREAM_DRAW),r.drawElements(r.TRIANGLES,e.quads*6,r.UNSIGNED_INT,0))}},K=[[0,[.02,.03,.1],[.07,.09,.22]],[4.5,[.04,.05,.14],[.1,.12,.28]],[5.8,[.33,.33,.62],[1,.62,.42]],[7.5,[.32,.58,.95],[.72,.86,1]],[12,[.24,.54,.95],[.66,.86,1]],[16.5,[.3,.55,.92],[.72,.84,1]],[18.5,[.36,.34,.6],[1,.55,.34]],[20,[.04,.05,.14],[.12,.12,.28]],[24,[.02,.03,.1],[.07,.09,.22]]];function q(e){let t=(e%24+24)%24;for(let e=0;e<K.length-1;e++){let[n,r,i]=K[e],[o,s,l]=K[e+1];if(t>=n&&t<=o){let e=a(n,o,t),u=1-a(4.5,7,t)+a(17.5,20,t);return{top:r.map((t,n)=>c(t,s[n],e)),bottom:i.map((t,n)=>c(t,l[n],e)),night:Math.min(1,Math.max(0,u))}}}return{top:[.3,.55,.9],bottom:[.7,.85,1],night:0}}var J={meadow:{hillA:[.27,.56,.27],hillB:[.38,.62,.48],rough:.1,under:[.035,.03,.04]},shore:{hillA:[.82,.76,.54],hillB:[.52,.72,.82],rough:.04,under:[.035,.03,.04]},dunes:{hillA:[.86,.7,.4],hillB:[.92,.8,.58],rough:0,under:[.05,.04,.03]},frost:{hillA:[.84,.92,.98],hillB:[.62,.76,.9],rough:.85,under:[.03,.05,.08]},bog:{hillA:[.3,.38,.2],hillB:[.42,.5,.36],rough:.25,under:[.04,.045,.03]},sky:{hillA:[.8,.86,.96],hillB:[.7,.8,.95],rough:0,under:[.03,.04,.08]},dirt:{hillA:[.27,.56,.27],hillB:[.38,.62,.48],rough:.1,under:[.045,.032,.025]},caverns:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.03,.03,.045]},glowcap:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.035,.03,.09]},frost_caverns:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.03,.06,.1]},sand_caverns:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.07,.05,.03]},amberhive:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.1,.06,.02]},glimmerdeep:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.025,.025,.05]},cinderdeep:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.12,.03,.015]},vault:{hillA:[.2,.2,.24],hillB:[.2,.2,.24],rough:.1,under:[.02,.03,.06]}},Y=class{constructor(){this.hillA=[...J.meadow.hillA],this.hillB=[...J.meadow.hillB],this.under=[...J.meadow.under],this.rough=J.meadow.rough}approach(e,t){let n=J[e]??J.meadow;for(let e of[`hillA`,`hillB`,`under`])this[e]=this[e].map((r,i)=>c(r,n[e][i],t));this.rough=c(this.rough,n.rough,t)}},X=.92,re=.88,ie=.82,ae=.58,oe=Math.SQRT2,Z=.012,se=2,ce=e.map(e=>e.light??null),le=i.map(e=>e.light??null),ue=t.map(e=>e?e.light:null),de=e.map((e,t)=>r(t,0)),et=1200,Q=[[0,.13,.17,.32],[4.5,.15,.19,.34],[5.5,.85,.55,.4],[7,1,.97,.9],[12,1,1,1],[17,1,.97,.9],[18.5,1,.6,.38],[19.5,.2,.2,.36],[24,.13,.17,.32]];function tt(e){let t=(e%24+24)%24;for(let e=0;e<Q.length-1;e++){let n=Q[e],r=Q[e+1];if(t>=n[0]&&t<=r[0]){let e=a(n[0],r[0],t);return[c(n[1],r[1],e),c(n[2],r[2],e),c(n[3],r[3],e)]}}return[1,1,1]}var nt=class{constructor(){this.width=0,this.height=0,this.x0=0,this.y0=0,this.rgba=new Uint8Array,this.buf=new Float32Array,this.att=new Float32Array}update(e,t,n){let r=Math.max(0,t.x0),i=Math.max(0,t.y0),a=Math.min(e.width-1,t.x1),o=Math.min(e.height-1,t.y1),s=a-r+1,c=o-i+1,l=s*c;l>this.buf.length/3&&(this.buf=new Float32Array(l*3),this.att=new Float32Array(l*2),this.rgba=new Uint8Array(l*4)),this.width=s,this.height=c,this.x0=r,this.y0=i;let u=this.buf,d=this.att,[f,p,m]=n.sky,h=this.rgba;for(let t=0;t<c;t++){let n=i+t;for(let i=0;i<s;i++){let a=r+i,o=n*e.width+a,c=t*s+i,l=e.tile[o],g=0,_=0,v=0,y;y=de[l]?ae:e.liq[o]>0&&e.liqType[o]===1?ie:e.wall[o]===0?X:re;let b=n<e.skyTop[a];b&&(g=f,_=p,v=m);let x=ce[l];x&&(g=Math.max(g,x[0]),_=Math.max(_,x[1]),v=Math.max(v,x[2]));let S=e.wall[o]?le[e.wall[o]]:null;if(S&&(g=Math.max(g,S[0]),_=Math.max(_,S[1]),v=Math.max(v,S[2])),e.liq[o]>0){let t=ue[e.liqType[o]];t&&(g=Math.max(g,t[0]),_=Math.max(_,t[1]),v=Math.max(v,t[2]))}u[c*3]=g,u[c*3+1]=_,u[c*3+2]=v,d[c*2]=y,d[c*2+1]=y**oe,h[c*4+3]=b?255:0}}for(let e of n.lights??[]){let t=Math.floor(e.x)-r,n=Math.floor(e.y)-i;if(t<0||n<0||t>=s||n>=c)continue;let a=n*s+t;u[a*3]=Math.max(u[a*3],e.r),u[a*3+1]=Math.max(u[a*3+1],e.g),u[a*3+2]=Math.max(u[a*3+2],e.b)}for(let e=0;e<se;e++)this.sweep(s,c,1),this.sweep(s,c,-1);let g=n.boost??0;for(let e=0;e<l;e++)h[e*4]=Math.min(255,(u[e*3]+g)*255),h[e*4+1]=Math.min(255,(u[e*3+1]+g)*255),h[e*4+2]=Math.min(255,(u[e*3+2]+g)*255)}sweep(e,t,n){let r=this.buf,i=this.att,a=n>0?0:t-1,o=n>0?t:-1,s=n>0?0:e-1,c=n>0?e:-1;for(let l=a;l!==o;l+=n)for(let a=s;a!==c;a+=n){let o=l*e+a,s=i[o*2],c=i[o*2+1],u=r[o*3],d=r[o*3+1],f=r[o*3+2];for(let i=0;i<4;i++){let o=i===0?a-n:i===1?a:i===2?a-n:a+n,p=i===0?l:l-n;if(o<0||o>=e||p<0||p>=t)continue;let m=(p*e+o)*3,h=i<2?s:c,g=r[m]*h,_=r[m+1]*h,v=r[m+2]*h;g>u&&(u=g),_>d&&(d=_),v>f&&(f=v)}u<Z&&(u=0),d<Z&&(d=0),f<Z&&(f=0),r[o*3]=u,r[o*3+1]=d,r[o*3+2]=f}}at(e,t){let n=e-this.x0,r=t-this.y0;if(n<0||r<0||n>=this.width||r>=this.height)return[0,0,0];let i=(r*this.width+n)*4;return[this.rgba[i]/255,this.rgba[i+1]/255,this.rgba[i+2]/255]}brightness(e,t){let[n,r,i]=this.at(e,t);return Math.max(n,r,i)}},rt=t.map(e=>e?[...e.color,e.alpha]:[0,0,0,0]).flat();function $(e,t){if(!t)return e;let[n,r,i,a]=t;return[e[0]+(n-e[0])*a,e[1]+(r-e[1])*a,e[2]+(i-e[2])*a]}var it=class{constructor(e){this.canvas=e;let t=e.getContext(`webgl2`,{alpha:!1,antialias:!1,powerPreference:`high-performance`,preserveDrawingBuffer:!1});if(!t)throw Error(`This browser has no WebGL2, which Penguin Burrow needs.`);this.gl=t,this.worldProgram=M(t,F,L,`world`),this.skyProgram=M(t,F,ne,`sky`),this.spriteProgram=M(t,R,te,`sprite`),this.worldU=N(t,this.worldProgram),this.skyU=N(t,this.skyProgram),this.spriteU=N(t,this.spriteProgram),this.spriteAttribs={aPos:t.getAttribLocation(this.spriteProgram,`aPos`),aUV:t.getAttribLocation(this.spriteProgram,`aUV`),aColor:t.getAttribLocation(this.spriteProgram,`aColor`),aFx:t.getAttribLocation(this.spriteProgram,`aFx`)},this.vao=t.createVertexArray(),t.bindVertexArray(this.vao);let n=j();this.tileAtlas=P(t,{width:w,height:w,data:n.pixels}),this.infoTexture=P(t,{width:256,height:3,internal:t.RGBA8UI,format:t.RGBA_INTEGER,data:n.info}),this.wallInfoTexture=P(t,{width:256,height:1,internal:t.RGBA8UI,format:t.RGBA_INTEGER,data:n.wallInfo}),this.lightTexture=P(t,{width:1,height:1,linear:!0}),this.sprites=new H(t),this.batch=new G(t,this.sprites),this.light=new nt,this.worldTex=null,this.stats={drawMs:0,lightMs:0,sprites:0},this.width=1,this.height=1,t.disable(t.DEPTH_TEST),t.enable(t.BLEND),ee(t,`renderer init`)}setWorld(e){this.world=e,this.worldTex=new C(this.gl,e)}resize(){let e=window.devicePixelRatio||1,t=Math.max(1,Math.round(this.canvas.clientWidth*e)),n=Math.max(1,Math.round(this.canvas.clientHeight*e));return(this.canvas.width!==t||this.canvas.height!==n)&&(this.canvas.width=t,this.canvas.height=n),this.width=t,this.height=n,e}render(e,t){let{gl:n,world:r}=this,i=this.resize(),a=e.zoom*i,o=Math.round((e.camX-this.width/(2*a))*a)/a,s=Math.round((e.camY-this.height/(2*a))*a)/a,c=performance.now();n.viewport(0,0,this.width,this.height),n.bindVertexArray(this.vao),this.worldTex.sync();let l=Math.floor(o/16)-14,u=Math.floor(s/16)-14,d=Math.ceil((o+this.width/a)/16)+14,f=Math.ceil((s+this.height/a)/16)+14,p=performance.now();this.light.update(r,{x0:l,y0:u,x1:d,y1:f},{sky:$(tt(e.hour),e.skyTint),lights:e.lights,boost:e.ambient??0}),this.stats.lightMs=performance.now()-p,n.activeTexture(n.TEXTURE5),n.bindTexture(n.TEXTURE_2D,this.lightTexture),n.pixelStorei(n.UNPACK_ALIGNMENT,1),n.texImage2D(n.TEXTURE_2D,0,n.RGBA8,this.light.width,this.light.height,0,n.RGBA,n.UNSIGNED_BYTE,this.light.rgba.subarray(0,this.light.width*this.light.height*4));let m=[this.light.x0,this.light.y0,this.light.width,this.light.height],{top:h,bottom:g,night:_}=q(e.hour),v=$(h,e.skyTint),y=$(g,e.skyTint);n.disable(n.BLEND),n.useProgram(this.skyProgram);let b=this.skyU;n.uniform2f(b.uCam,o,s),n.uniform1f(b.uScale,a),n.uniform2f(b.uRes,this.width,this.height),n.uniform1f(b.uHour,e.hour),n.uniform1f(b.uTime,e.time),n.uniform1f(b.uHorizon,e.horizon),n.uniform3fv(b.uTop,v),n.uniform3fv(b.uBottom,y),n.uniform3fv(b.uHillA,e.bg.hillA),n.uniform3fv(b.uHillB,e.bg.hillB),n.uniform1f(b.uRough,e.bg.rough),n.uniform1f(b.uNight,_),n.uniform1f(b.uStorm,e.storm??0),n.uniform3fv(b.uUnder,e.bg.under),n.drawArrays(n.TRIANGLES,0,3),n.enable(n.BLEND),n.blendFunc(n.ONE,n.ONE_MINUS_SRC_ALPHA),n.useProgram(this.worldProgram);let x=this.worldU;this.bindTexture(0,this.worldTex.tex1,x.uT1),this.bindTexture(1,this.worldTex.tex2,x.uT2),this.bindTexture(2,this.infoTexture,x.uInfo),this.bindTexture(3,this.wallInfoTexture,x.uWallInfo),this.bindTexture(4,this.tileAtlas,x.uAtlas),this.bindTexture(5,this.lightTexture,x.uLight),n.uniform2f(x.uCam,o,s),n.uniform1f(x.uScale,a),n.uniform2f(x.uRes,this.width,this.height),n.uniform2i(x.uWorld,r.width,r.height),n.uniform4fv(x.uLightRect,m),n.uniform1f(x.uAmbient,0),n.uniform1f(x.uTime,e.time),n.uniform4fv(x.uLiquid,rt),n.drawArrays(n.TRIANGLES,0,3),this.batch.begin(),t(this.batch),n.useProgram(this.spriteProgram);let S=this.spriteU;return this.bindTexture(4,this.sprites.texture,S.uSprites),this.bindTexture(5,this.lightTexture,S.uLight),n.uniform2f(S.uCam,o,s),n.uniform1f(S.uScale,a),n.uniform2f(S.uRes,this.width,this.height),n.uniform4fv(S.uLightRect,m),n.uniform1f(S.uAmbient,0),this.batch.flush(this.spriteProgram,this.spriteAttribs,S.uAdditive),this.stats.sprites=this.batch.stats.sprites,this.stats.drawMs=performance.now()-c,{camX:o,camY:s,scale:a}}bindTexture(e,t,n){let{gl:r}=this;r.activeTexture(r.TEXTURE0+e),r.bindTexture(r.TEXTURE_2D,t),r.uniform1i(n,e)}finish(){let e=new Uint8Array(4);this.gl.readPixels(0,0,1,1,this.gl.RGBA,this.gl.UNSIGNED_BYTE,e)}};export{et as n,Y as r,it as t};