/*
 * Aurora Flow — a particle flow field drawn on <canvas>.
 *
 * Every particle samples a smooth value-noise field to pick its heading.
 * Instead of clearing the canvas each frame we paint a translucent
 * dark rectangle, which leaves glowing trails behind the particles.
 * Try the sliders, then edit the code: change `fieldAngle()` for a new look!
 */

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const params = { count: 1500, speed: 1.2, turb: 1, hue: 150, fade: 0.06 };
let particles = [];
let paused = false;
let seed = 7;
let time = 0;
const mouse = { x: -9999, y: -9999 };

// ---------- tiny seeded value noise ----------
function hash(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fieldAngle(x, y) {
  const scale = 0.0028 * params.turb;
  const n = noise(x * scale, y * scale + time * 0.05) + 0.5 * noise(x * scale * 2.3 + 40, y * scale * 2.3 - time * 0.08);
  return n * Math.PI * 3.2;
}

// ---------- particles ----------
function spawn(p = {}) {
  p.x = Math.random() * canvas.width;
  p.y = Math.random() * canvas.height;
  p.life = 80 + Math.random() * 220;
  p.shade = Math.random();
  return p;
}
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.fillStyle = '#040b1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
function syncCount() {
  while (particles.length < params.count) particles.push(spawn());
  particles.length = params.count;
}

function step() {
  if (!paused) {
    time += 0.016 * params.speed;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(4, 11, 26, ${params.fade})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    const dpr = canvas.width / window.innerWidth;
    for (const p of particles) {
      let a = fieldAngle(p.x / dpr, p.y / dpr);
      // gentle push away from the mouse
      const dx = p.x / dpr - mouse.x;
      const dy = p.y / dpr - mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 14000) a = Math.atan2(dy, dx) + (1 - d2 / 14000) * 0.6;
      const v = params.speed * (0.8 + p.shade * 0.9) * dpr;
      const nx = p.x + Math.cos(a) * v;
      const ny = p.y + Math.sin(a) * v;
      const hue = params.hue + p.shade * 70 - 20 + Math.sin(time + p.x * 0.002) * 20;
      ctx.strokeStyle = `hsla(${hue}, 90%, ${55 + p.shade * 20}%, 0.55)`;
      ctx.lineWidth = dpr * (0.6 + p.shade * 0.8);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      p.x = nx;
      p.y = ny;
      if (--p.life < 0 || nx < 0 || ny < 0 || nx > canvas.width || ny > canvas.height) spawn(p);
    }
  }
  requestAnimationFrame(step);
}

// ---------- controls ----------
function bind(id, key, fmt = (v) => v) {
  const el = $(id);
  const out = $('o-' + (id === 'turb' ? 'turb' : id));
  const apply = () => {
    params[key] = parseFloat(el.value);
    out.textContent = fmt(params[key]);
    if (key === 'count') syncCount();
  };
  el.addEventListener('input', apply);
  apply();
}
bind('count', 'count');
bind('speed', 'speed', (v) => v.toFixed(1));
bind('turb', 'turb', (v) => v.toFixed(1));
bind('hue', 'hue');
bind('fade', 'fade', (v) => v.toFixed(2));

$('pause').addEventListener('click', (e) => {
  paused = !paused;
  e.target.textContent = paused ? 'Resume' : 'Pause';
});
$('clear').addEventListener('click', resize);
$('reseed').addEventListener('click', () => {
  seed = Math.floor(Math.random() * 100000);
  resize();
  console.log('New noise field, seed', seed);
});
window.addEventListener('resize', resize);
window.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});

setInterval(() => {
  $('stats').textContent = `${particles.length} particles · t=${time.toFixed(1)}s · seed ${seed}`;
}, 500);

resize();
syncCount();
step();
console.log('Aurora Flow running with', particles.length, 'particles');
