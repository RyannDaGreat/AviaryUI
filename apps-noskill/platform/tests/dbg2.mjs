import { DEMOS } from '../src/lib/demos.js';
import { Game } from '../src/lib/engine.js';
import { TS } from '../src/lib/defs.js';
const g = new Game(DEMOS[0].build(), {}); g.setView(400,224);
const st={jt:0};
for (let f=0; f<310; f++){
  const p=g.p; const inp={left:false,right:true,up:false,down:false,jump:false,run:true};
  const ahead=(dx,dy)=>g.solidTile(Math.floor((p.x+p.w/2+dx)/TS),Math.floor((p.y+p.h+dy)/TS));
  const ga=(dx)=>{for(let k=0;k<6;k++) if(ahead(dx,2+k*TS)) return true; return false;};
  let jump=false;
  if (p.onGround && !ga(10+Math.abs(p.vx)*0.06)) jump=true;
  if (jump && (p.onGround||p.coyote>0)) st.jt=40;
  if (st.jt>0){inp.jump=true;st.jt--;}
  g.update(inp);
  if (f>=250 && f<300 && f%3===0) console.log(f,(p.x/16).toFixed(2),(p.y/16).toFixed(2),p.vx.toFixed(0),p.vy.toFixed(0),p.onGround,st.jt);
}
