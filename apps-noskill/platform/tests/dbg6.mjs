import { DEMOS } from '../src/lib/demos.js';
import { Game } from '../src/lib/engine.js';
const g = new Game(DEMOS[1].build(), {}); g.setView(400,224);
g.p.x = 119*16; g.p.y = 17*16-14+2; g.p.keys.push('gold');
for (let f=0; f<300; f++){ g.update({left:false,right:true,up:false,down:false,jump:false,run:false}); if (f%15===0) console.log(f,(g.p.x/16).toFixed(2),(g.p.y/16).toFixed(2),g.p.onGround,g.state,g.p.keys.join(','), g.ents.filter(e=>e.type==='door').map(e=>e.open.toFixed(2)+(e.solid?'S':'-')).join(',')); }
