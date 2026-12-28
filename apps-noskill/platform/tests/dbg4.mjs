import { createLevel, addEnt } from '../src/lib/level.js';
import { Game } from '../src/lib/engine.js';
import { T } from '../src/lib/defs.js';
const lv = createLevel({ w: 60, h: 20, blank: false });
for (let y = 15; y < 20; y++) for (let x = 0; x < 60; x++) lv.layers.main[y * 60 + x] = T.GROUND;
addEnt(lv, 'start', 3, 14); addEnt(lv, 'platform', 10, 13, { width: 3, axis: 'h', range: 6, speed: 40 });
const g = new Game(lv, {}); g.setView(400, 224);
const none = { left: false, right: false, up: false, down: false, jump: false, run: false };
g.p.x = 10.5 * 16; g.p.y = 13 * 16 + 4 - 14; g.p.vy = 0;
for (let i = 0; i < 30; i++) { g.update(none); if (i % 5 === 0) console.log(i, g.p.x.toFixed(2), g.p.y.toFixed(2), g.p.onGround, g.p.platform && g.p.platform.x.toFixed(2), g.platforms[0].pdx.toFixed(3)); }
