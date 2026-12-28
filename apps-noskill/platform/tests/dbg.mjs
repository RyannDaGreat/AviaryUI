import { DEMOS } from '../src/lib/demos.js';
import { Game } from '../src/lib/engine.js';
const g = new Game(DEMOS[0].build(), {}); g.setView(400,224);
const log=[];
for (let f=0; f<700; f++){
  const p=g.p;
  const inp={left:false,right:true,up:false,down:false,jump:false,run:true};
  // jump at fixed x
  if (f>=0) { const tx=p.x/16; if (tx>29.2 && tx<31) inp.jump=true; }
  g.update(inp);
  if (f%10===0) log.push(`${f} x=${(p.x/16).toFixed(2)} y=${(p.y/16).toFixed(2)} vx=${p.vx.toFixed(0)} vy=${p.vy.toFixed(0)} g=${p.onGround} hp=${p.hp} st=${g.state}`);
  for (const ev of g.events) log.push('EV '+JSON.stringify(ev)+' at '+f);
  g.events.length=0;
}
console.log(log.slice(0,80).join('\n'));
