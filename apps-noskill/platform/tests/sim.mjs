// Headless physics smoke test + naive bot. Usage: node tests/sim.mjs [levelIndex] [seconds]
import { DEMOS } from '../src/lib/demos.js';
import { Game } from '../src/lib/engine.js';
import { TS } from '../src/lib/defs.js';

const which = process.argv[2] ? [Number(process.argv[2])] : DEMOS.map((_, i) => i);
const secs = Number(process.argv[3] || 90);

function bot(g, st) {
  const p = g.p;
  const inp = { left: false, right: true, up: false, down: false, jump: false, run: true };
  const dir = 1;
  const ahead = (dx, dy) => g.solidTile(Math.floor((p.x + p.w / 2 + dx) / TS), Math.floor((p.y + p.h + dy) / TS));
  const groundAhead = (dx) => { for (let k = 0; k < 6; k++) if (ahead(dx, 2 + k * TS)) return true; return false; };
  let jump = false;
  // wall ahead
  if (g.boxSolid(p.x + p.w + 3, p.y + 2, 2, p.h - 4)) jump = true;
  // gap ahead
  if (p.onGround && !groundAhead(10 + Math.abs(p.vx) * 0.06)) jump = true;
  // enemy / hazard ahead
  for (const e of g.ents) {
    if ((e.enemy || e.type === 'saw' || e.type === 'ball') && !e.dead && e.x > p.x && e.x - p.x < 40 + Math.abs(p.vx) * 0.2 && Math.abs(e.y - p.y) < 40) jump = true;
  }
  // spike ahead
  for (let k = 1; k < 3; k++) { const id = g.tileAt(Math.floor((p.x + p.w + k * 8) / TS), Math.floor((p.y + p.h - 4) / TS)); if (id >= 12 && id <= 15) jump = true; }
  if (jump) { if (p.onGround || p.coyote > 0) st.jt = 40; }
  if (st.jt > 0) { inp.jump = true; st.jt--; }
  else if (p.onGround) inp.jump = false;
  // double jump when falling over gap with feather
  if (p.wings && !p.onGround && p.vy > 60 && !p.doubleUsed && !groundAhead(10)) { if (st.dj !== g.tick - 1) inp.jump = false; if (g.tick % 2 === 0) inp.jump = true; }
  // ladder
  if (g.tileAt(Math.floor((p.x + 5) / TS), Math.floor((p.y + 7) / TS)) === 17) inp.up = true;
  if (g.tileAt(Math.floor((p.x + 5 + 10) / TS), Math.floor((p.y + 7) / TS)) === 17) { inp.right = true; inp.up = true; }
  return inp;
}

for (const i of which) {
  const lv = DEMOS[i].build();
  const g = new Game(lv, {});
  g.setView(400, 224);
  const st = { jt: 0 };
  let maxX = 0, won = false, frames = 0, lastProgress = 0, deaths = 0;
  for (; frames < secs * 60; frames++) {
    const inp = bot(g, st);
    g.update(inp);
    for (const ev of g.events) { if (ev.t === 'win') won = true; if (ev.t === 'died') { deaths++; console.log('   died', ev.how, 'at x=', (g.p.x / 16).toFixed(1), 'y=', (g.p.y / 16).toFixed(1), 'frame', frames); } }
    g.events.length = 0;
    if (g.p.x > maxX) { maxX = g.p.x; lastProgress = frames; }
    if (won) break;
    if (frames - lastProgress > 600) break;
  }
  console.log(`${i + 1}. ${DEMOS[i].title}: won=${won} frames=${frames} maxX=${(maxX / TS).toFixed(1)}/${lv.w} deaths=${deaths} score=${g.stats.score} coins=${g.stats.coins} hp=${g.p.hp}`);
}
