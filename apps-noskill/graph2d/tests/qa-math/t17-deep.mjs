import { Engine, E } from './h.mjs';
for (const n of [500, 1000, 2000, 4000, 8000, 20000]) {
  const eng = new Engine();
  let where = 'ok';
  try { eng.update([E('y=' + Array.from({ length: n }, () => 'x').join('+'))]); } catch (e) { where = 'update THROW ' + e.message + ' @ ' + e.stack.split('\n')[1].trim(); }
  console.log(n, where, eng.nodes[0] && eng.nodes[0].kind, eng.nodes[0] && eng.nodes[0].error);
}
