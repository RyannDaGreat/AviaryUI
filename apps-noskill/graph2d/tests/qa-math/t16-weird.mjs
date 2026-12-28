import { run, TB, E } from './h.mjs';
const docs = {
  tableSelf: [TB([['x_1', ['1', 'x_1[1]+1', '3']], ['y_1', ['x_1', '2', '3']]]), 'sum(x_1)'],
  tableCross: [TB([['x_1', ['y_1[1]', '2']], ['y_1', ['x_1[1]', '2']]]), 'sum(x_1)'],
  listSelf: ['L=[L,1]', 'length(L)'],
  fnArgSelf: ['f(x)=f(x+1)', 'f(1)'],
  regSelf: [TB([['x_1', ['1', '2', '3']], ['y_1', ['m', '2', '3']]]), 'y_1~m x_1'],
  regCycle: ['y_1=[1,2,3]', 'x_1=[1,2,3]', 'y_1~m x_1+b', 'm+1'],
  regOnly: ['L~m'],
  hugeTable: [TB([['x_1', Array.from({ length: 3000 }, (_, i) => String(i))], ['y_1', Array.from({ length: 3000 }, (_, i) => String(2 * i + 1))]]), 'y_1~m x_1+b'],
  hugeTableNonlin: [TB([['x_1', Array.from({ length: 3000 }, (_, i) => String(i / 100))], ['y_1', Array.from({ length: 3000 }, (_, i) => String(Math.exp(i / 1000)))]]), 'y_1~a e^(b x_1)'],
  sliderChain: ['a=1', 'b=a+1', 'c=b+1', 'd=c+1', 'y=a+b+c+d+x'],
  longChain: Array.from({ length: 300 }, (_, i) => (i ? `v${'abcdefghij'[i % 10]}${i}=1` : 'vz=1')),
  deepParen: ['y=' + '('.repeat(5000) + 'x' + ')'.repeat(5000)],
  deepParen2: ['y=' + '('.repeat(100000) + 'x'],
  deepNeg: ['y=' + '-'.repeat(20000) + 'x'],
  deepBars: ['y=' + '|'.repeat(1000) + 'x'],
  deepPow: ['y=x' + '^x'.repeat(5000)],
  deepList: ['L=' + '['.repeat(5000) + '1' + ']'.repeat(5000)],
  longSum: ['y=' + Array.from({ length: 20000 }, () => 'x').join('+')],
  longText: ['y=' + 'x*'.repeat(100000) + '1'],
  manyItems: Array.from({ length: 2000 }, (_, i) => `y=${i}x`),
  nestedPiece: ['y=' + '{x<0:'.repeat(2000) + '1' + ',2}'.repeat(2000)],
  nestedSum: ['y=sum(k,1,10,'.repeat(1) + 'sum(j,1,10,sum(i,1,10,sum(l,1,10,x)))' + ')'],
  nestedInt: ['y=int(0,1,int(0,1,int(0,1,int(0,x,1))))'],
  slowInt: ['y=int(0,100,sin(x*t)/t,t)'],
  intOverInt: ['y=int(0,1,int(0,1,int(0,1,int(0,1,x))))'],
  derivNest: ["f(x)=sin(x)", "y=f''''''(x)"],
  derivNest2: ['y=' + 'd/dx '.repeat(8) + 'sin(x)'],
};
for (const [name, lines] of Object.entries(docs)) {
  const t0 = performance.now();
  let rows, err = null;
  try { rows = run(lines, undefined, true).rows; } catch (e) { err = e.constructor.name + ': ' + String(e.message).slice(0, 80); }
  const dt = performance.now() - t0;
  const last = rows && rows[rows.length - 1];
  console.log(name.padEnd(16), (dt.toFixed(0) + 'ms').padEnd(8), err ? 'THROW ' + err : `kind=${last.kind} err=${String(last.error || last.derr || '').slice(0, 70)} vt=${String(last.vt).slice(0, 30)} errCount=${rows.filter((r) => r.error).length}`);
}
