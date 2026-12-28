// Headless cart tester.  usage:
//   node tools/run.mjs <demoId> [frames=600] [--shots 30,120,300] [--out dir] [--keys random|none|hold:4]
// Runs the demo in the VM with simulated input, reports errors / timing, and writes PNG screenshots (x4).
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Machine } from '../src/lib/machine.js';
import { Synth } from '../src/lib/synth.js';
import { PALETTE_RGB } from '../src/lib/spec.js';

function crc(buf) { let c, crc = ~0; for (const b of buf) { c = (crc ^ b) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
export function pngFromFb(idx, scale = 4) {
  const w = 128 * scale, h = 128 * scale;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const c = PALETTE_RGB[idx[((y / scale) | 0) * 128 + ((x / scale) | 0)]]; const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const args = process.argv.slice(2);
const id = args[0];
const frames = parseInt(args[1] || '600', 10);
const opt = (name, d) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : d; };
const shots = (opt('--shots', '') || '').split(',').filter(Boolean).map(Number);
const out = opt('--out', 'scratch/shots');
const keys = opt('--keys', 'random');
mkdirSync(out, { recursive: true });

const { DEMOS } = await import('../src/demos/index.js');
const demo = DEMOS.find((d) => d.id === id);
if (!demo) { console.log('unknown demo', id, 'available:', DEMOS.map((d) => d.id).join(', ')); process.exit(1); }
const cart = demo.build();
const logs = [];
const synth = new Synth(22050);
synth.setCart(cart);
const m = new Machine(cart, { synth, onLog: (l, t) => logs.push(t) });
if (!m.start()) { console.log('START ERROR', m.error); process.exit(2); }
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let held = 0; let worst = 0, total = 0;
const L = new Float32Array(22050 / 60), R = new Float32Array(22050 / 60);
let maxAmp = 0, nan = false;
for (let f = 0; f < frames; f++) {
  if (keys === 'random') { if (f % 20 === 0) held = Math.floor(rnd() * 128); if (f % 7 === 0 && rnd() < 0.5) held ^= 16; }
  else if (keys.startsWith('hold:')) held = 1 << parseInt(keys.slice(5), 10);
  else held = 0;
  m.setButtons(0, held);
  const t = performance.now();
  const ok = m.runFrame();
  const dt = performance.now() - t; total += dt; worst = Math.max(worst, dt);
  synth.render(L, R, L.length);
  for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]); if (Number.isNaN(a)) nan = true; if (a > maxAmp) maxAmp = a; }
  if (shots.includes(f)) writeFileSync(`${out}/${id}-${f}.png`, pngFromFb(m.snapshot()));
  if (!ok) { console.log('RUNTIME ERROR at frame', f, JSON.stringify(m.error)); break; }
}
console.log(`${id}: frames=${m.frames} avg=${(total / m.frames).toFixed(2)}ms worst=${worst.toFixed(1)}ms audioMax=${maxAmp.toFixed(2)} nan=${nan} logs=${logs.length}`);
if (logs.length) console.log('log sample:', logs.slice(0, 5).join(' | '));
