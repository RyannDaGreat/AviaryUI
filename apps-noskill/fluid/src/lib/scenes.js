// Built-in demo scenes. Coordinates are uv (x right, y up); radii are in "screen heights".
import { hexToLinear } from './params.js';
import { rainbowHex } from './fluid.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function put(sim, tool, x, y, o = {}) {
  const c = o.color ? (typeof o.color === 'string' ? hexToLinear(o.color) : o.color) : undefined;
  sim.applyTool(tool, [x, y], [o.x2 == null ? x : o.x2, o.y2 == null ? y : o.y2], { dt: 1 / 60, ...o, color: c });
}
function heat(sim, x, y, r, v, hard = 1, x2, y2) {
  sim.splatInto(sim.glow, { uP0: [x, y], uP1: [x2 ?? x, y2 ?? y], uRadius: r, uHard: hard, uAdd: [0, 0, 0, v] });
}

// ------- the penguin logo drawn procedurally (used by the smoke-logo demo and the app header) -------
export function drawLogo(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const u = h * 0.30;
  const cx = w / 2, cy = h * 0.40;
  const ell = (x, y, rx, ry, rot, fill) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.restore();
  };
  // flippers, feet
  ell(cx - 0.66 * u, cy + 0.2 * u, 0.15 * u, 0.58 * u, 0.28, '#8a8a8a');
  ell(cx + 0.66 * u, cy + 0.2 * u, 0.15 * u, 0.58 * u, -0.28, '#8a8a8a');
  ell(cx - 0.28 * u, cy + 1.02 * u, 0.26 * u, 0.1 * u, 0, '#c8c8c8');
  ell(cx + 0.28 * u, cy + 1.02 * u, 0.26 * u, 0.1 * u, 0, '#c8c8c8');
  // body + belly + head
  ell(cx, cy + 0.18 * u, 0.62 * u, 0.88 * u, 0, '#909090');
  ell(cx, cy + 0.32 * u, 0.42 * u, 0.66 * u, 0, '#ffffff');
  ell(cx, cy - 0.58 * u, 0.42 * u, 0.4 * u, 0, '#909090');
  ell(cx - 0.17 * u, cy - 0.52 * u, 0.2 * u, 0.22 * u, 0, '#ffffff');
  ell(cx + 0.17 * u, cy - 0.52 * u, 0.2 * u, 0.22 * u, 0, '#ffffff');
  ell(cx - 0.13 * u, cy - 0.58 * u, 0.055 * u, 0.065 * u, 0, '#000');
  ell(cx + 0.13 * u, cy - 0.58 * u, 0.055 * u, 0.065 * u, 0, '#000');
  g.beginPath();
  g.moveTo(cx - 0.12 * u, cy - 0.44 * u); g.lineTo(cx + 0.12 * u, cy - 0.44 * u); g.lineTo(cx, cy - 0.28 * u); g.closePath();
  g.fillStyle = '#d0d0d0'; g.fill();
  // wordmark
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fs = Math.min(h * 0.14, w * 0.075);
  g.font = `800 ${fs}px system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  if ('letterSpacing' in g) g.letterSpacing = `${fs * 0.12}px`;
  g.fillText('PENGUIN FLUID', cx, h * 0.865);
  return cv;
}

const wrap = (sim, st) => st;

export const SCENES = [
  {
    id: 'lava',
    name: 'Lava Lamp',
    blurb: 'Wax blobs heated from below rise, cool and sink in a slow convection dance.',
    card: 'radial-gradient(circle at 50% 80%, #ff9a3c 0, #ff2f6e 22%, #5a1466 55%, #12081f 100%)',
    params: {
      sim: { viscosity: 0.85, velDiss: 3.0, vorticity: 0, buoyancy: 0.34, cooling: 0.04, smokeYield: 0, smokeDiss: 0, glowDiss: 0, inkDiss: 0, heater: 2.2, cooler: 1.4, band: 0.2, phase: 4, gravity: 0, smokeLift: 0, sharp: true, pressureIters: 24 },
      look: { bg0: '#4a0a2e', bg1: '#1b0c45', bloom: 0.7, bloomThreshold: 0.8, tempStyle: 1, waxA: '#e0206a', waxB: '#ff5a1f', bgGlow: 0.35, wall: '#0e0912', spec: 1.0, exposure: 1.05, lightAngle: 140, vignette: 1.0 },
    },
    emitters: [],
    setup(sim, st) {
      sim.setWalls(0);
      const a = sim.aspect;
      const cx = 0.5;
      sim.applyTool('smoke', [cx - 0.12, 0.12], [cx + 0.12, 0.12], { radius: 0.05, flow: 3.2, hard: 0.9 });
      heat(sim, cx, 0.12, 0.16, 1.0, 1, cx - 0.12, 0.12);
      const blobs = [[0.46, 0.34, 0.05], [0.54, 0.52, 0.06], [0.48, 0.7, 0.045], [0.53, 0.82, 0.04], [0.44, 0.22, 0.04]];
      blobs.forEach(([x, y, r], i) => {
        sim.applyTool('smoke', [x, y], [x, y], { radius: r, flow: 3.2, hard: 0.9 });
        heat(sim, x, y, r * 1.4, 0.3 + 0.2 * i * 0.5, 0.2);
      });
      st.next = 4;
    },
    update(sim, t, dt, st) {
      // a hot bump on the wax pool every few seconds seeds a new rising blob
      if (t > st.next) {
        st.next = t + rnd(5, 8);
        const x = 0.5 + rnd(-0.07, 0.07);
        sim.applyTool('smoke', [x, 0.17], [x, 0.17], { radius: 0.035, flow: 2.2, hard: 0.9 });
        heat(sim, x, 0.17, 0.06, 1.0, 0.5);
      }
    },
    warm: 30,
  },
  {
    id: 'ink',
    name: 'Ink in Water',
    blurb: 'Drops of pigment bloom into feathered plumes — watch colours mix subtractively.',
    card: 'radial-gradient(circle at 30% 40%, #14206b 0, rgba(20,32,107,0) 28%), radial-gradient(circle at 65% 55%, #c4163a 0, rgba(196,22,58,0) 30%), radial-gradient(circle at 55% 30%, #0a8a8a 0, rgba(10,138,138,0) 26%), #e6f1f6',
    params: {
      sim: { viscosity: 0.02, velDiss: 0.18, vorticity: 16, inkDiss: 0.004, gravity: 0.2, gravityAngle: 270, inkWeight: 1.2, cooling: 0, buoyancy: 0, smokeLift: 0 },
      look: { bg0: '#dbe9ef', bg1: '#f1f7f9', opaque: 0, inkDensity: 1.1, exposure: 1.18, bloom: 0.12, bloomThreshold: 1.0, spec: 0.5, shadow: 0, vignette: 0.5, lightAngle: 120, wall: '#9aa7b3', bump: 10 },
    },
    emitters: [],
    setup(sim, st) {
      st.next = 3.0;
      const D = [['#16226e', 0.30, 0.62], ['#c4163a', 0.57, 0.72], ['#0b8f94', 0.72, 0.50], ['#2a1a5e', 0.42, 0.40]];
      for (const [c, x, y] of D) {
        put(sim, 'ink', x, y, { radius: 0.045, flow: 3.2, hard: 0.3, color: c, noise: 0.5 });
        put(sim, 'force', x, y, { radius: 0.06, vel: [rnd(-0.05, 0.05), -0.1], flow: 3 });
      }
    },
    update(sim, t, dt, st) {
      if (t > st.next) {
        st.next = t + rnd(2.2, 3.6);
        const c = pick(['#16226e', '#c4163a', '#0b8f94', '#e08a1e', '#6b1fa0', '#0b1c2a']);
        const x = rnd(0.18, 0.82), y = rnd(0.55, 0.85);
        put(sim, 'ink', x, y, { radius: rnd(0.03, 0.05), flow: 3.2, hard: 0.3, color: c, noise: 0.5 });
        put(sim, 'force', x, y, { radius: 0.06, vel: [rnd(-0.1, 0.1), -0.2], flow: 5 });
      }
    },
    warm: 40,
  },
  {
    id: 'galaxy',
    name: 'Galaxy Swirl',
    blurb: 'A spiral of luminous dust turning in the dark; paint more stars into the vortex.',
    card: 'radial-gradient(ellipse at 50% 50%, #ffd28a 0, #8f5bff 14%, #2740c8 32%, rgba(8,10,40,0) 60%), #02030a',
    params: {
      sim: { viscosity: 0, velDiss: 0.02, vorticity: 0, glowDiss: 0.1, inkDiss: 0.06, cooling: 0, buoyancy: 0, gravity: 0, smokeDiss: 0.3, pressureIters: 22 },
      look: { bg0: '#010208', bg1: '#04061a', bloom: 1.0, bloomThreshold: 0.75, glow: 1.0, exposure: 1.0, vignette: 1.1, opaque: 0.9, lightAngle: 60 },
    },
    emitters: [],
    setup(sim) { sim.initGalaxy(3.7); },
    update(sim, t, dt, st) {
      sim.galaxyStep(dt, t, 3.7);
      const a = t * 0.75;
      const R = 0.27;
      const x = 0.5 + (R * Math.cos(a)) / sim.aspect, y = 0.5 + R * Math.sin(a);
      put(sim, 'glow', x, y, { radius: 0.012, flow: 0.3, color: rainbowHex(t * 0.04 + 0.55), hard: 0, dt });
    },
    warm: 0,
  },
  {
    id: 'campfire',
    name: 'Campfire',
    blurb: 'Logs, flames, drifting smoke and rising sparks under a night sky.',
    card: 'radial-gradient(ellipse at 50% 85%, #fff2a0 0, #ff8a1c 14%, #c6270a 32%, rgba(40,10,10,0) 60%), linear-gradient(#05070f, #12182b)',
    params: {
      sim: { viscosity: 0, velDiss: 0.35, vorticity: 38, buoyancy: 2.6, cooling: 1.0, smokeYield: 0.28, smokeDiss: 0.4, smokeLift: 1.2, glowDiss: 0.2, gravity: 0, pressureIters: 20, open: true },
      look: { bg0: '#0d111e', bg1: '#02030a', fire: 1.1, bloom: 1.0, bloomThreshold: 0.6, smokeColor: '#c9c2bb', smokeDensity: 1.5, shadow: 0.9, wall: '#2c1d15', bgGlow: 0.5, lightAngle: 90, exposure: 1.1, vignette: 1.0 },
    },
    emitters: [
      { tool: 'fire', x: 0.5, y: 0.2, r: 0.05, amount: 1.4, noise: 0.75, jitter: 0.012, push: [0, 0.22] },
      { tool: 'fire', x: 0.465, y: 0.17, r: 0.032, amount: 1.1, noise: 0.8, jitter: 0.01, push: [0, 0.18] },
      { tool: 'fire', x: 0.535, y: 0.17, r: 0.032, amount: 1.1, noise: 0.8, jitter: 0.01, push: [0.0, 0.18] },
    ],
    setup(sim, st) { sim.setWalls(1); st.next = 0; },
    update(sim, t, dt, st) {
      if (t > st.next) {
        st.next = t + rnd(0.05, 0.22);
        const x = 0.5 + rnd(-0.04, 0.04);
        put(sim, 'fire', x, 0.25, { radius: 0.006, flow: 2.6, noise: 0, hard: 0.6, push: [rnd(-0.2, 0.2), 0.5], dt });
      }
      const w = Math.sin(t * 0.37) * 0.5 + Math.sin(t * 0.91) * 0.25;
      put(sim, 'force', 0.5, 0.55, { radius: 0.25, vel: [w * 0.012, 0], flow: 1, dt });
    },
    warm: 80,
  },
  {
    id: 'logo',
    name: 'Logo → Smoke',
    blurb: 'A smoke-built penguin crest is torn apart by a sweeping gust.',
    card: 'radial-gradient(ellipse at 50% 38%, #fff 0, #b8c3d6 12%, rgba(120,140,170,0) 38%), linear-gradient(#0a0d16, #141c2c)',
    params: {
      sim: { viscosity: 0, velDiss: 0.9, vorticity: 10, buoyancy: 0, smokeLift: 0, cooling: 0, smokeDiss: 0.05, inkDiss: 0.05, glowDiss: 0.3, gravity: 0, pressureIters: 20, open: true },
      look: { bg0: '#0a0e18', bg1: '#1d2840', smokeColor: '#f6f1ea', smokeDensity: 2.4, shadow: 1.0, bloom: 0.5, bloomThreshold: 0.8, lightAngle: 145, fire: 1, exposure: 1.3, vignette: 0.9, spec: 0.5 },
    },
    emitters: [],
    setup(sim, st) {
      const cv = drawLogo(1600, Math.round(1600 / sim.aspect));
      sim.importImage(cv, { mode: 2, fit: 'stretch', amount: 1.7, replace: true });
      st.fired = false;
    },
    update(sim, t, dt, st) {
      const S = sim.params.sim;
      const T0 = 2.0, dur = 15;
      if (t < T0) { S.smokeLift = 0; return; }
      S.smokeLift = Math.min(0.45, (t - T0) * 0.08);
      const k = (t - T0) / dur;
      const x = -0.15 + k * 1.4;
      put(sim, 'force', x, 0.2, { radius: 0.09, x2: x, y2: 0.8, vel: [0.025, 0.004], flow: 0.8, dt, hard: 0 });
      st.sw = (st.sw || 0) - dt;
      if (st.sw <= 0) {
        st.sw = 0.07;
        put(sim, 'swirl', x + rnd(-0.12, 0.04), rnd(0.15, 0.85), { radius: rnd(0.04, 0.08), swirl: (Math.random() < 0.5 ? -1 : 1) * rnd(0.12, 0.35), flow: 1, dt });
      }
      if (t > T0 + dur + 14) return 'restart';
    },
    warm: 0,
  },
  {
    id: 'mix',
    name: 'Primary Mix',
    blurb: 'Cyan, magenta and yellow pigment stirred by two paddles: subtractive colour mixing.',
    card: 'radial-gradient(circle at 36% 40%, #00aeef 0, rgba(0,174,239,0) 30%), radial-gradient(circle at 64% 40%, #ec008c 0, rgba(236,0,140,0) 30%), radial-gradient(circle at 50% 64%, #ffe600 0, rgba(255,230,0,0) 30%), #f6f2ea',
    params: {
      sim: { viscosity: 0.01, velDiss: 0.04, vorticity: 18, inkDiss: 0.03, gravity: 0, cooling: 0, buoyancy: 0, smokeLift: 0, pressureIters: 20 },
      look: { bg0: '#f2eee4', bg1: '#fbf8f1', opaque: 0.0, inkDensity: 1.0, exposure: 1.2, bloom: 0.08, bloomThreshold: 1.0, shadow: 0, spec: 0.7, vignette: 0.4, bump: 12 },
    },
    emitters: [],
    setup(sim, st) {
      put(sim, 'ink', 0.38, 0.42, { radius: 0.12, flow: 5, hard: 0.7, color: '#00aeef' });
      put(sim, 'ink', 0.62, 0.42, { radius: 0.12, flow: 5, hard: 0.7, color: '#ec008c' });
      put(sim, 'ink', 0.5, 0.64, { radius: 0.12, flow: 5, hard: 0.7, color: '#fff200' });
      st.prev = null; st.prev2 = null; st.next = 12;
    },
    update(sim, t, dt, st) {
      const a = sim.aspect;
      const stir = (key, cx, cy, R, w, ph, r) => {
        const ang = t * w + ph;
        const p = [cx + (R * Math.cos(ang)) / a, cy + R * Math.sin(ang)];
        const q = st[key];
        if (q) {
          const v = [((p[0] - q[0]) * a) / dt, (p[1] - q[1]) / dt];
          put(sim, 'stir', p[0], p[1], { radius: r, x2: q[0], y2: q[1], vel: v, flow: 2.4, dt });
        }
        st[key] = p;
      };
      stir('prev', 0.5, 0.5, 0.2, 1.1, 0, 0.1);
      stir('prev2', 0.5, 0.5, 0.33, -0.7, 2, 0.075);
      if (t > st.next) {
        st.next = t + 9;
        put(sim, 'ink', rnd(0.2, 0.8), rnd(0.3, 0.8), { radius: 0.07, flow: 5, hard: 0.7, color: pick(['#00aeef', '#ec008c', '#fff200']) });
      }
    },
    warm: 0,
  },
  {
    id: 'vortex',
    name: 'Vortex Dance',
    blurb: 'Neon puffs launch from three nozzles and collide in a ballet of vortex rings.',
    card: 'radial-gradient(circle at 28% 40%, #12e3ff 0, rgba(18,227,255,0) 24%), radial-gradient(circle at 72% 40%, #ff2fb0 0, rgba(255,47,176,0) 24%), radial-gradient(circle at 50% 70%, #ffc23a 0, rgba(255,194,58,0) 22%), #05060f',
    params: {
      sim: { viscosity: 0, velDiss: 0.03, vorticity: 12, glowDiss: 0.35, inkDiss: 0.1, cooling: 0, buoyancy: 0, gravity: 0, pressureIters: 22 },
      look: { bg0: '#03040c', bg1: '#0a0f24', bloom: 1.2, bloomThreshold: 0.5, glow: 1.2, exposure: 1.05, vignette: 1.0 },
    },
    emitters: [
      { tool: 'force', x: 0.14, y: 0.4, r: 0.05, fx: 0.16, fy: 0.05, amount: 1, period: 4.2, duty: 0.1, offset: 0 },
      { tool: 'glow', x: 0.14, y: 0.4, r: 0.03, amount: 0.55, color: '#12e3ff', period: 4.2, duty: 0.1, offset: 0 },
      { tool: 'force', x: 0.86, y: 0.4, r: 0.05, fx: -0.16, fy: 0.05, amount: 1, period: 4.2, duty: 0.1, offset: 0 },
      { tool: 'glow', x: 0.86, y: 0.4, r: 0.03, amount: 0.55, color: '#ff2fb0', period: 4.2, duty: 0.1, offset: 0 },
      { tool: 'force', x: 0.5, y: 0.08, r: 0.05, fx: 0, fy: 0.16, amount: 1, period: 4.2, duty: 0.1, offset: 2.1 },
      { tool: 'glow', x: 0.5, y: 0.08, r: 0.03, amount: 0.55, color: '#ffc23a', period: 4.2, duty: 0.1, offset: 2.1 },
    ],
    setup() {},
    warm: 0,
  },
  {
    id: 'tunnel',
    name: 'Wind Tunnel',
    blurb: 'Open boundaries and solid obstacles: neon streamlines shed vortex streets.',
    card: 'linear-gradient(115deg, rgba(0,229,255,.9) 0, rgba(0,229,255,0) 20%), linear-gradient(100deg, rgba(255,60,190,.8) 5%, rgba(255,60,190,0) 30%), radial-gradient(circle at 40% 50%, #55627a 0, #55627a 9%, rgba(0,0,0,0) 10%), #060a14',
    params: {
      sim: { open: true, viscosity: 0, velDiss: 0.01, vorticity: 12, glowDiss: 0.28, inkDiss: 0.1, cooling: 0, buoyancy: 0, gravity: 0, pressureIters: 28 },
      look: { bg0: '#04070f', bg1: '#0a1224', bloom: 0.9, bloomThreshold: 0.6, glow: 1.0, wall: '#5a6a82', vignette: 0.9, lightAngle: 100 },
    },
    emitters: [],
    setup(sim, st) {
      sim.setWalls(2);
      for (let i = 0; i < 90; i++) sim.applyTool('inflow', [0.02, 0], [0.02, 1], { radius: 0.05, vel: [0.55, 0], flow: 4, dt: 1 / 60 });
    },
    update(sim, t, dt) {
      sim.applyTool('inflow', [0.0, 0], [0.0, 1], { radius: 0.05, vel: [0.55, 0], flow: 1.5, dt });
      const n = 12;
      for (let i = 0; i < n; i++) {
        const y = 0.06 + (0.88 * i) / (n - 1);
        const hue = (i / n + t * 0.02) % 1;
        put(sim, 'glow', 0.03, y, { x2: 0.046, radius: 0.0085, flow: 0.75, hard: 0.5, color: rainbowHex(hue), dt });
      }
    },
    warm: 80,
  },
  {
    id: 'blank',
    name: 'Blank Canvas',
    blurb: 'Empty deep-sea tank. Pick a brush and paint with fluid.',
    card: 'linear-gradient(#10224a, #04070f)',
    params: {
      sim: { viscosity: 0.01, vorticity: 28 },
      look: {},
    },
    emitters: [],
    setup() {},
    warm: 0,
  },
];

export const sceneById = (id) => SCENES.find((s) => s.id === id);
