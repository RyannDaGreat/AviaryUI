import{p as S,s as y,a4 as g,v as T,w as N,B as b,b as A,r as E,a as L,W as P,N as F,av as k}from"./three-csx4t3ZE.js";import{lM as B,lN as v,lO as C,lP as f}from"./main-BaF7WfTx.js";import"./audio-_gKD7Yyw.js";import"./vendor-rS0oV05s.js";import"./materials-CH_P9swV.js";import"./vary-Dtd1PNn-.js";const G=`
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,z=`
precision highp float;
layout(location = 0) out highp vec4 outColor;
uniform highp sampler2D uRays;
uniform float uStepLength, uEntryPhase;
${B}
void main() {
  ivec2 at = ivec2(int(gl_FragCoord.x), 0);
  vec4 a = texelFetch(uRays, at, 0), b = texelFetch(uRays, at + ivec2(0, 1), 0), c = texelFetch(uRays, at + ivec2(0, 2), 0);
  vec3 eye = a.xyz, phase = b.xyz, rd = c.xyz; float tNear = a.w, tFar = b.w, n;
  float here = density(eye, cellField(eye.xz), n);
  float dt = max(uStepLength, (tFar - tNear) / ${v.toFixed(1)});
  float s0 = mix(dot(phase, rd), -tNear, uEntryPhase), k0 = floor((s0 + tNear) / dt); // uEntryPhase 1: the samples counted from where the ray enters (the first version)
  float tau = 0.0; int taken = 0;
  for (int i = 0; i <= ${v}; i++) {
    float t, len = interval(float(i), s0, dt, k0, tNear, tFar, t);
    if (len <= 0.0) break;
    taken++;
    vec3 q = eye + rd * t;
    tau += density(q, cellField(q.xz), n) * len * ${C};
  }
  outColor = vec4(here, tau, float(taken), 1.0);
}`;function W(s,r,i,{stepLength:x=r.uniforms.uStepLength.value,entryPhase:w=!1}={}){const d=e=>(e%f+f)%f,t=i.length,o=new Float32Array(t*3*4);i.forEach((e,a)=>{o.set([d(e.origin[0]),e.origin[1],d(e.origin[2]),e.t0],a*4),o.set([...e.origin,e.t1],(t+a)*4),o.set([...e.dir,0],(2*t+a)*4)});const l=new S(o,t,3,y,g);l.needsUpdate=!0;const h=new T({glslVersion:N,vertexShader:G,fragmentShader:z,depthTest:!1,depthWrite:!1,uniforms:{uCells:r.uniforms.uCells,uNoise:r.uniforms.uNoise,uBaseY:r.uniforms.uBaseY,uRays:{value:l},uStepLength:{value:x},uEntryPhase:{value:w?1:0}}}),p=new b().setAttribute("position",new A(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)),c=new E,m=new L(p,h),u=new P(t,1,{type:g,format:y,depthBuffer:!1,minFilter:F,magFilter:F});m.frustumCulled=!1,c.add(m);const R=s.getRenderTarget();s.setRenderTarget(u),s.render(c,new k),s.setRenderTarget(R);const n=new Float32Array(t*4);return s.readRenderTargetPixels(u,0,0,t,1,n),l.dispose(),h.dispose(),p.dispose(),u.dispose(),i.map((e,a)=>({density:n[a*4],tau:n[a*4+1],taken:n[a*4+2]}))}export{W as probeRays};
