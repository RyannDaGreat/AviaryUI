// Built-in demo graphs. Rows use the same text syntax users type.
const sl = (min, max, step = 0, extra = {}) => ({ slider: { min, max, step, speed: 0.12, mode: 'loop', playing: false, ...extra } });
const cube = (a, b = a, c = a) => ({ x: [-a, a], y: [-b, b], z: [-c, c] });

export const DEMOS = [
  {
    id: 'saddle',
    name: 'Saddle & contours',
    blurb: 'A hyperbolic paraboloid with height contours on the surface and projected onto the floor. Drag the curvature slider.',
    tags: ['explicit', 'contours', 'slider'],
    doc: {
      bounds: cube(4),
      rows: [
        { text: '# Saddle: z = a(x² − y²)/4 — try the slider, then press T to trace the surface' },
        { text: 'a = 1', ...sl(-2, 2, 0.05, { playing: false }) },
        { text: 'z = a*(x^2 - y^2)/4', cmode: 'height', cmap: 'coolwarm', contours: 12, contourProj: true, res: 2, color: '#62b4ff' },
        { text: '(2cos(t), 2sin(t), a*cos(2t))', color: '#ffd166', width: 5, projZ: true },
        { text: '(0, 0, 0)', color: '#ffffff', size: 6, label: true },
      ],
    },
  },
  {
    id: 'torus-knot',
    name: 'Torus knot',
    blurb: 'A (p, q) torus knot swept into a tube with parallel-transport frames, coloured along its length, with a shadow on the floor.',
    tags: ['tube', 'parametric', 'sliders'],
    doc: {
      bounds: cube(3.6, 3.6, 2.4), equal: true,
      rows: [
        { text: '# Torus knot — change p and q (integers) to get other knots' },
        { text: 'p = 2', ...sl(1, 5, 1, { speed: 0.1 }) },
        { text: 'q = 3', ...sl(1, 7, 1) },
        { text: 'thick = 0.32', ...sl(0.05, 0.8, 0.01) },
        {
          text: 'tube(((2 + cos(q*t/p))*cos(t), (2 + cos(q*t/p))*sin(t), sin(q*t/p)), thick); t in [0, 2*pi*p]',
          cmode: 'custom', cexpr: 'u', cmap: 'turbo', res: 2, projZ: true,
        },
      ],
    },
  },
  {
    id: 'gyroid',
    name: 'Gyroid (implicit)',
    blurb: 'The triply periodic gyroid, meshed with marching cubes in a background worker. The level c morphs it; a clipping box cuts it open.',
    tags: ['implicit', 'marching cubes', 'clip'],
    doc: {
      bounds: cube(6.3),
      clip: { on: true, min: [-6.3, -6.3, -6.3], max: [6.3, 1.2, 6.3] },
      rows: [
        { text: '# Gyroid: sin x cos y + sin y cos z + sin z cos x = c' },
        { text: 'c = 0', ...sl(-1.2, 1.2, 0.01, { mode: 'bounce', speed: 0.05, playing: true }) },
        { text: 'sin(x)*cos(y) + sin(y)*cos(z) + sin(z)*cos(x) = c', cmode: 'height', cmap: 'ice', res: 1, color: '#4fb3d9' },
      ],
    },
  },
  {
    id: 'lorenz',
    name: 'Lorenz attractor',
    blurb: 'A trajectory integrated with RK4 from dx/dt = F(x, y, z), coloured by time. Change σ, R, β and watch the butterfly change.',
    tags: ['trajectory', 'ode', 'points'],
    doc: {
      bounds: { x: [-26, 26], y: [-30, 30], z: [0, 55] },
      rows: [
        { text: '# Lorenz system:  x′ = σ(y − x),  y′ = x(R − z) − y,  z′ = xy − βz' },
        { text: 'sigma = 10', ...sl(0, 30, 0.1) },
        { text: 'R = 28', ...sl(0, 60, 0.1) },
        { text: 'beta = 8/3', ...sl(0, 8, 0.01) },
        { text: 'ode((sigma*(y - x), x*(R - z) - y, x*y - beta*z), (1, 1, 1), 40, 16000)', cmode: 'custom', cexpr: 't', cmap: 'turbo', width: 2.2, projZ: true, res: 1 },
        { text: 'points((sqrt(beta*(R - 1)), sqrt(beta*(R - 1)), R - 1), (-sqrt(beta*(R - 1)), -sqrt(beta*(R - 1)), R - 1), (0, 0, 0))', color: '#ffffff', size: 4 },
      ],
    },
  },
  {
    id: 'waves',
    name: 'Wave interference',
    blurb: 'Two point sources radiating circular waves. The phase slider is animated; contours are projected onto the floor.',
    tags: ['explicit', 'animation', 'colour map'],
    doc: {
      bounds: { x: [-9, 9], y: [-9, 9], z: [-2.4, 2.4] },
      rows: [
        { text: '# Two sources at (±d, 0): z = sum of travelling waves, fading with distance' },
        { text: 'ph = 0', ...sl(0, 6.2832, 0.01, { speed: 0.2, playing: true }) },
        { text: 'k = 2.2', ...sl(0.5, 5, 0.01) },
        { text: 'd = 2.5', ...sl(0, 6, 0.05) },
        {
          text: 'z = (sin(k*sqrt((x - d)^2 + y^2) - ph) + sin(k*sqrt((x + d)^2 + y^2) - ph))/(1 + 0.12*sqrt(x^2 + y^2))',
          cmode: 'height', cmap: 'plasma', contours: 10, contourProj: true, res: 2, color: '#a78bfa',
        },
      ],
    },
  },
  {
    id: 'klein',
    name: 'Klein bottle',
    blurb: 'The figure-eight immersion of the Klein bottle, with a user-defined helper function w(u, v). Press C to cut it open with the clipping box.',
    tags: ['parametric', 'functions', 'clip'],
    doc: {
      bounds: cube(4, 4, 3), equal: true,
      clip: { on: false, min: [-4, -4, -3], max: [4, 0.2, 3] },
      camera: { pos: [-13, -20, 12], target: [0, 0, 0] },
      rows: [
        { text: '# Klein bottle (figure-8) — press C to cut it open with the clipping box' },
        { text: 'a = 2', ...sl(1.2, 3, 0.01) },
        { text: 'w(u, v) = a + cos(u/2)*sin(v) - sin(u/2)*sin(2*v)' },
        {
          text: '(w(u, v)*cos(u), w(u, v)*sin(u), sin(u/2)*sin(v) + cos(u/2)*sin(2*v))',
          style: 'mesh', cmode: 'custom', cexpr: 'v', cmap: 'plasma', res: 2, color: '#f472b6',
        },
      ],
    },
  },
  {
    id: 'orbitals',
    name: 'Orbital lobes (spherical)',
    blurb: 'Spherical coordinates: rho = |Y(theta, phi)|, a blend of two orbital shapes coloured by sign. Slide or animate m to morph.',
    tags: ['spherical', 'functions', 'animation'],
    doc: {
      bounds: cube(2.7), equal: true,
      rows: [
        { text: '# rho = f(theta, phi) draws a surface in spherical coordinates' },
        { text: 'm = 0', ...sl(0, 1, 0.005, { mode: 'bounce', speed: 0.07, playing: true }) },
        { text: 'Y(theta, phi) = (1 - m)*(3*cos(phi)^2 - 1) + m*2.5*sin(phi)^2*cos(2*theta)' },
        { text: 'rho = abs(Y(theta, phi))', cmode: 'custom', cexpr: 'Y(u, v)', cmin: -2.2, cmax: 2.2, cmap: 'coolwarm', res: 2, color: '#62b4ff' },
      ],
    },
  },
  {
    id: 'vortex',
    name: 'Vortex field',
    blurb: 'A vector field coloured by magnitude, with trajectories that follow it. The field is F = (−y, x, 0.6 cos r).',
    tags: ['vector field', 'trajectory'],
    doc: {
      bounds: cube(4),
      rows: [
        { text: '# Arrows are drawn on a 3D grid; lines are integrated trajectories' },
        { text: 'field(-y, x, 0.6*cos(sqrt(x^2 + y^2)))', cmap: 'plasma', cmode: 'height', density: 8, vscale: 1, color: '#fbbf24' },
        { text: 'ode((-y, x, 0.6*cos(sqrt(x^2 + y^2))), (2.5, 0, -3.4), 18, 4000)', color: '#ffffff', width: 4 },
        { text: 'ode((-y, x, 0.6*cos(sqrt(x^2 + y^2))), (1, 0, 3.4), 18, 4000)', color: '#5eead4', width: 4 },
        { text: 'ode((-y, x, 0.6*cos(sqrt(x^2 + y^2))), (3.4, 0, 0), 18, 4000)', color: '#ff7b6b', width: 4 },
      ],
    },
  },
  {
    id: 'seashell',
    name: 'Seashell',
    blurb: 'A logarithmic-spiral shell surface from three parametric equations in u and v.',
    tags: ['parametric'],
    doc: {
      bounds: { x: [-4, 4], y: [-4, 4], z: [-7.6, 1.6] }, equal: true,
      camera: { pos: [17, 12, 6], target: [0, 0, 0] },
      rows: [
        { text: '# Seashell: e^(v/6π) grows the spiral; u wraps around the opening' },
        {
          text: '(2*(1 - exp(v/(6*pi)))*cos(v)*cos(u/2)^2, 2*(exp(v/(6*pi)) - 1)*sin(v)*cos(u/2)^2, 1 - exp(v/(3*pi)) - sin(u) + exp(v/(6*pi))*sin(u)); v in [-2*pi, 6*pi]',
          cmode: 'custom', cexpr: 'v', cmap: 'sunset', res: 2, color: '#fb923c',
        },
      ],
    },
  },
  {
    id: 'coords',
    name: 'Polar, cylindrical & spherical',
    blurb: 'All three coordinate systems at once: a polar rose, a cylindrical vase, a translucent sphere and a spiral drawn with sph().',
    tags: ['polar', 'cylindrical', 'spherical'],
    doc: {
      bounds: cube(3.2), equal: true,
      rows: [
        { text: '# polar curve r = f(θ) lives in the xy-plane' },
        { text: 'r = 2.6*cos(3*theta)', color: '#fbbf24', width: 4 },
        { text: '# cylindrical surface r = f(θ, z)' },
        { text: 'r = 1.2 + 0.45*sin(1.5*z) + 0.12*cos(8*theta); z in [-2, 2]', cmode: 'height', cmap: 'sunset', res: 2, color: '#fb923c' },
        { text: '# spherical surface rho = f(θ, φ)' },
        { text: 'rho = 3', opacity: 0.2, color: '#4cc9f0', res: 1 },
        { text: '# sph(rho, theta, phi) as a parametric curve' },
        { text: 'sph(3, 24*t, pi*t); t in [0, 1]', color: '#ff7b6b', width: 4 },
      ],
    },
  },
  {
    id: 'heart',
    name: 'Beating heart (implicit)',
    blurb: 'An implicit algebraic surface meshed live in a worker while the beat slider animates it.',
    tags: ['implicit', 'functions', 'animation'],
    doc: {
      bounds: cube(1.6), equal: true,
      camera: { pos: [7, -17, 7], target: [0, 0, 0.2] },
      rows: [
        { text: '# (x² + 9/4 y² + z² − 1)³ = (x² + 9/80 y²) z³' },
        { text: 'b = 1', ...sl(0.75, 1.25, 0.005, { mode: 'bounce', speed: 0.55, playing: true }) },
        { text: 'h(x, y, z) = (x^2 + 9/4*y^2 + z^2 - 1)^3 - x^2*z^3 - 9/80*y^2*z^3' },
        { text: 'h(x/b, y/b, z/b) = 0', color: '#ff4d6d', res: 1 },
      ],
    },
  },
  {
    id: 'terrain',
    name: 'Noise terrain',
    blurb: 'A landscape from layered value noise, coloured by elevation with nice-number contour lines and a floor projection.',
    tags: ['explicit', 'contours', 'noise'],
    doc: {
      bounds: { x: [-8, 8], y: [-8, 8], z: [-4, 4] }, equal: true,
      rows: [
        { text: '# noise(x, y) is smooth value noise in [−1, 1]' },
        { text: 'amp = 2', ...sl(0, 4, 0.05) },
        {
          text: 'z = amp*noise(x/3, y/3) + 0.6*noise(x/1.3 + 5, y/1.3) + 0.2*noise(x*2.1, y*2.1 + 9)',
          cmode: 'height', cmap: 'terrain', contours: 14, contourProj: true, res: 2, color: '#6bb36b',
        },
      ],
    },
  },
];

export const TEMPLATES = [
  { label: 'Surface  z = f(x, y)', text: 'z = sin(x)*cos(y)', over: { cmode: 'height', cmap: 'viridis' } },
  { label: 'Parametric surface', text: '((2 + cos(v))*cos(u), (2 + cos(v))*sin(u), sin(v))', over: { cmode: 'height', cmap: 'plasma' } },
  { label: 'Parametric curve', text: '(cos(t), sin(t), t/4); t in [0, 8*pi]', over: { width: 4 } },
  { label: 'Implicit surface', text: 'x^2 + y^2 + z^2 = 9', over: { color: '#62b4ff' } },
  { label: 'Vector field', text: 'field(y, -x, z/4)', over: { cmode: 'height', cmap: 'plasma' } },
  { label: 'Trajectory (ODE)', text: 'ode((-y, x, 0.2), (2, 0, -3), 20)', over: { width: 4 } },
  { label: 'Tube around a curve', text: 'tube((2cos(t), 2sin(t), sin(3t)), 0.25); t in [0, 2*pi]', over: { cmode: 'height', cmap: 'turbo' } },
  { label: 'Polar curve  r = f(θ)', text: 'r = 3*sin(5*theta)', over: { width: 4 } },
  { label: 'Cylindrical  r = f(θ, z)', text: 'r = 2 + 0.5*sin(z + 3*theta); z in [-3, 3]', over: { cmode: 'height', cmap: 'sunset' } },
  { label: 'Spherical  rho = f(θ, φ)', text: 'rho = 2 + sin(3*theta)*sin(2*phi)', over: { cmode: 'height', cmap: 'coolwarm' } },
  { label: 'Point', text: '(1, 2, 3)', over: { label: true, size: 6 } },
  { label: 'Polyline', text: 'line((0, 0, 0), (2, 1, 1), (3, -2, 2), (-1, -2, 3))', over: { width: 4 } },
  { label: 'Arrow', text: 'arrow((0, 0, 0), (3, 3, 3))', over: { width: 4 } },
  { label: 'Slider', text: 'a = 1', over: { slider: { min: -5, max: 5, step: 0, speed: 0.12, mode: 'loop', playing: false } } },
  { label: 'Function definition', text: 'f(x, y) = x*y/4', over: {} },
  { label: 'Note', text: '# A note', over: {} },
];
