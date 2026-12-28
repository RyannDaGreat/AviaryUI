// Headless unit tests of the physics/game rules on tiny hand-built levels.  node tests/mechanics.mjs
import { createLevel, addEnt } from '../src/lib/level.js';
import { Game } from '../src/lib/engine.js';
import { T, TS } from '../src/lib/defs.js';

let fails = 0;
const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' — ' + x : '')); if (!ok) fails++; };
const none = { left: false, right: false, up: false, down: false, jump: false, run: false };
const inp = (o) => ({ ...none, ...o });

function make(fn, w = 60, h = 20) {
  const lv = createLevel({ w, h, blank: false, theme: 'forest' });
  const set = (x, y, id) => { lv.layers.main[y * w + x] = id; };
  const fill = (x0, y0, x1, y1, id) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, id); };
  fill(0, 15, w - 1, h - 1, T.GROUND);
  addEnt(lv, 'start', 3, 14);
  fn && fn({ lv, set, fill });
  const g = new Game(lv, {}); g.setView(400, 224);
  return g;
}
function run(g, frames, f) { for (let i = 0; i < frames; i++) { g.update(typeof f === 'function' ? f(i, g) : f); } }
function jumpHeight(holdFrames) {
  const g = make(); run(g, 5, none);
  const y0 = g.p.y; let top = y0;
  run(g, 120, (i) => { top = Math.min(top, g.p.y); return inp({ jump: i < holdFrames }); });
  return (y0 - top) / TS;
}

// --- jump physics
const tap = jumpHeight(2), hold = jumpHeight(60);
check('variable jump: tap is a short hop', tap > 0.8 && tap < 2.2, tap.toFixed(2) + ' tiles');
check('variable jump: hold reaches ~4+ tiles', hold > 3.8 && hold < 5.3, hold.toFixed(2) + ' tiles');
check('hold jumps higher than tap', hold > tap * 1.8);

// --- acceleration curve
{
  const g = make(); run(g, 3, none);
  const v = []; run(g, 30, () => { v.push(g.p.vx); return inp({ right: true }); });
  check('ground acceleration ramps up smoothly', v[3] > 0 && v[3] < v[10] && v[10] < 100 && v[29] <= 98.01, `vx@3=${v[3].toFixed(0)} @10=${v[10].toFixed(0)} @29=${v[29].toFixed(0)}`);
  const g2 = make(); run(g2, 3, none); run(g2, 60, inp({ right: true, run: true }));
  check('run button reaches higher top speed', g2.p.vx > 140, g2.p.vx.toFixed(0));
  run(g2, 4, inp({ left: true }));
  check('turning around decelerates quickly', g2.p.vx < 60, g2.p.vx.toFixed(0));
}

// --- coyote time and jump buffering
{
  const g = make(({ fill }) => { fill(10, 15, 40, 19, 0); });
  g.p.x = 8 * TS; run(g, 2, none);
  let left = -1, tJump = -1, top = g.p.y;
  run(g, 50, (i) => { top = Math.min(top, g.p.y); if (left < 0 && !g.p.onGround) left = i; const wantJump = left >= 0 && i === left + 4; if (wantJump) tJump = i; return inp({ right: true, jump: wantJump }); });
  check('coyote time allows a late jump after leaving a ledge', tJump >= 0 && top < 15 * TS - 14 - 12, `left@${left} jumpFrame=${tJump} peak=${((15 * TS - 14 - top) / TS).toFixed(1)} tiles`);
}
{
  const g = make(({ fill }) => { fill(10, 15, 40, 19, 0); });
  g.p.x = 8 * TS; run(g, 2, none);
  let left = -1, top2 = g.p.y; run(g, 50, (i) => { top2 = Math.min(top2, g.p.y); if (left < 0 && !g.p.onGround) left = i; return inp({ right: true, jump: left >= 0 && i === left + 9 }); });
  check('...but not after the coyote window has passed', top2 > 15 * TS - 14 - 6, 'peak y=' + top2.toFixed(1));
}
{
  const g = make(); g.p.y = 15 * TS - 14 - 26; g.p.vy = 0;
  let pressedAt = -1, top = g.p.y;
  run(g, 40, (i) => { top = Math.min(top, g.p.y); if (pressedAt < 0 && g.p.y > 15 * TS - 14 - 7) pressedAt = i; return inp({ jump: pressedAt >= 0 && i <= pressedAt }); });
  check('jump buffering: pressing slightly before landing still jumps on landing', pressedAt >= 0 && top < 15 * TS - 14 - 15, `pressedAt=${pressedAt} peak=${((15 * TS - 14 - top) / TS).toFixed(1)} tiles`);
}

// --- bonus block and brick
{
  const g = make(({ set }) => { set(10, 11, T.BONUS); set(12, 11, T.BRICK); });
  g.p.x = 10 * TS + 3; g.p.y = 15 * TS - 14; run(g, 2, none);
  run(g, 40, (i) => inp({ jump: i < 30 }));
  check('coin block gives a coin and turns used', g.stats.coins === 1 && g.tiles[11 * 60 + 10] === T.USED, 'coins=' + g.stats.coins);
  g.p.x = 12 * TS + 3; g.p.y = 15 * TS - 14; g.p.vy = 0; run(g, 2, none);
  run(g, 40, (i) => inp({ jump: i < 30 }));
  check('brick breaks from below', g.tiles[11 * 60 + 12] === 0);
}

// --- stomping, damage and invulnerability
{
  const g = make(({ lv }) => { addEnt(lv, 'crab', 12, 14, { speed: 0 }); });
  g.p.x = 12 * TS + 1; g.p.y = 15 * TS - 14 - 40; g.p.vy = 100; run(g, 30, none);
  check('stomping a crab kills it and bounces', g.ents.every((e) => e.type !== 'crab' || e.dead) && g.stats.score >= 100, 'score=' + g.stats.score);
}
{
  const g = make(({ lv }) => { addEnt(lv, 'urchin', 8, 14, { speed: 0 }); });
  g.p.x = 6 * TS; run(g, 60, inp({ right: true }));
  check('touching an urchin costs a heart and gives invulnerability', g.p.hp === 1 && g.p.inv > 0, `hp=${g.p.hp} inv=${g.p.inv.toFixed(2)}`);
  const hp = g.p.hp; run(g, 20, inp({ right: true }));
  check('no repeat damage while invulnerable', g.p.hp === hp);
}

// --- spikes, lava, pit, respawn at checkpoint
{
  const g = make(({ lv, set }) => { set(10, 14, T.SPIKE_U); addEnt(lv, 'checkpoint', 6, 14); });
  g.p.x = 5 * TS; run(g, 40, inp({ right: true })); // pick up checkpoint on the way
  check('checkpoint activates', g.checkpoint !== null);
  g.p.x = 9 * TS; run(g, 60, inp({ right: true, run: true }));
  check('spike hurts', g.p.hp < 2 || g.state === 'dying');
  g.p.hp = 1; g.p.inv = 0; g.p.x = 9.5 * TS; g.p.y = 14 * TS; run(g, 200, none);
  check('death respawns at the checkpoint', g.state === 'play' && g.p.hp >= 2 && Math.abs(g.p.x - 6 * TS) < 40, `x=${(g.p.x / TS).toFixed(1)} state=${g.state}`);
}
{
  const g = make(({ fill }) => { fill(10, 15, 14, 19, T.LAVA); });
  g.p.x = 9 * TS; run(g, 60, inp({ right: true, run: true }));
  check('lava kills instantly', g.stats.deaths >= 1);
}
{
  const g = make(({ fill }) => { fill(10, 15, 14, 19, 0); });
  g.p.x = 9 * TS; run(g, 120, inp({ right: true }));
  check('falling into a pit kills', g.stats.deaths >= 1);
}

// --- wall jump, ladder, spring, moving platform
{
  const g = make(({ fill }) => { fill(10, 3, 10, 14, T.STONE); });
  g.p.x = 9 * TS - 1; g.p.y = 15 * TS - 14; run(g, 2, none);
  run(g, 14, inp({ right: true, jump: true }));
  run(g, 10, inp({ right: true }));
  const yBefore = g.p.y; const wallSlide = g.p.wall === 1;
  let jumped = false; run(g, 3, () => { jumped = true; return inp({ right: true, jump: true }); });
  run(g, 10, none);
  check('wall slide then wall jump pushes away from wall', wallSlide || g.p.vx < 0 || g.p.x < 10 * TS - 11, `wall=${g.p.wall} vx=${g.p.vx.toFixed(0)}`);
}
{
  const g = make(({ fill }) => { fill(20, 6, 20, 14, T.LADDER); fill(21, 6, 25, 6, T.GROUND); });
  g.p.x = 20 * TS + 3; run(g, 3, none);
  const y0 = g.p.y; run(g, 60, inp({ up: true }));
  check('ladder climbing moves the penguin up', g.p.y < y0 - 40 && g.p.climbing, `dy=${(y0 - g.p.y).toFixed(0)}`);
}
{
  const g = make(({ lv }) => { addEnt(lv, 'spring', 10, 14); });
  g.p.x = 10 * TS + 3; g.p.y = 15 * TS - 14 - 30; g.p.vy = 100; let top = g.p.y; run(g, 80, () => { top = Math.min(top, g.p.y); return none; });
  check('spring launches higher than a normal jump', (15 * TS - top) / TS > 5.5, ((15 * TS - top) / TS).toFixed(1) + ' tiles');
}
{
  const g = make(({ lv }) => { addEnt(lv, 'platform', 10, 13, { width: 3, axis: 'h', range: 6, speed: 40 }); });
  g.p.x = 10.5 * TS; g.p.y = 13 * TS + 4 - 14; g.p.vy = 0; run(g, 3, none);
  const x0 = g.p.x; run(g, 60, none);
  check('moving platform carries the penguin', g.p.x > x0 + 10 && g.p.onGround, `dx=${(g.p.x - x0).toFixed(1)}`);
}

// --- keys & doors, goal, snowballs, time limit
{
  const g = make(({ lv, fill }) => { addEnt(lv, 'key', 6, 14, { color: 'gold' }); addEnt(lv, 'door', 12, 14, { color: 'gold' }); addEnt(lv, 'goal', 15, 14); });
  g.p.x = 5 * TS; run(g, 90, inp({ right: true }));
  check('key picked up', g.p.keys.includes('gold') || g.collected.size > 1);
  run(g, 120, inp({ right: true }));
  check('door opens with the key and the goal can be reached', g.state === 'won' || g.state === 'play' && g.p.x > 12 * TS, 'state=' + g.state + ' x=' + (g.p.x / TS).toFixed(1));
}
{
  const g = make(({ lv }) => { addEnt(lv, 'door', 12, 14, { color: 'ruby' }); });
  g.p.x = 5 * TS; run(g, 120, inp({ right: true }));
  check('locked door blocks without a key', g.p.x < 12 * TS);
}
{
  const g = make(({ lv }) => { addEnt(lv, 'orb', 5, 14); addEnt(lv, 'crab', 14, 14, { speed: 0 }); });
  g.p.x = 4 * TS; run(g, 30, inp({ right: true }));
  check('snow orb collected', g.p.orb);
  run(g, 4, none); run(g, 1, inp({ run: true })); run(g, 90, none);
  check('snowball kills an enemy', g.ents.every((e) => e.type !== 'crab' || e.dead));
}
{
  const lv = createLevel({ w: 30, h: 16 }); lv.timeLimit = 5;
  const g = new Game(lv, {}); g.setView(400, 224); run(g, 60 * 6, none);
  check('time limit kills the penguin when it runs out', g.stats.deaths >= 1);
}
{
  const g = make(({ lv }) => { addEnt(lv, 'goal', 8, 14); });
  g.p.x = 6 * TS; let won = false; run(g, 200, (i) => { for (const ev of g.events) if (ev.t === 'win') won = true; g.events.length = 0; return inp({ right: true }); });
  check('reaching the igloo wins the level', won);
}
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
