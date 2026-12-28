import { DEMOS } from '../src/lib/demos.js';
import { Game } from '../src/lib/engine.js';
const g = new Game(DEMOS[1].build(), {}); g.setView(400,224);
const mk=(o)=>({left:false,right:false,up:false,down:false,jump:false,run:false,...o});
g.p.x = 98*16; g.p.y = 7*16-14+2; g.p.vy=0;
let log=[];
for (let f=0; f<900; f++){
  const pl=g.platforms[0];
  const rel = (g.p.x - pl.x);
  // walk right until on platform, then ride, jump when platform right edge near island
  let inp = mk({});
  if (f<40) inp = mk({right:true});
  else if (g.p.platform===pl && pl.x > (107*16 - 40)) inp = mk({right:true, jump: true});
  else if (g.p.platform===pl) inp = mk({});
  else if (g.p.x > 106*16) inp = mk({right:true});
  g.update(inp);
  if (f%30===0) log.push(`${f} px=${(g.p.x/16).toFixed(2)} py=${(g.p.y/16).toFixed(2)} plat=${(pl.x/16).toFixed(2)} onP=${g.p.platform===pl} og=${g.p.onGround} hp=${g.p.hp} state=${g.state}`);
}
console.log(log.join('\n'));
