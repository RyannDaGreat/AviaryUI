import { run, E, TB } from './h.mjs';
const show = (title, lines, draw = false) => {
  const t0 = performance.now();
  let res;
  try { res = run(lines, undefined, draw); } catch (e) { console.log('THROW', title, e.stack); return; }
  const dt = performance.now() - t0;
  console.log('--', title, dt > 1000 ? 'SLOW ' + dt.toFixed(0) + 'ms' : '');
  for (const r of res.rows) {
    const v = r.value;
    console.log('  ', String(r.text ?? r.node.type).padEnd(34), r.kind.padEnd(9), 'err=' + (r.error || ''), '| vt=' + (r.vt || '').slice(0, 40), '| undef=' + r.inf.undef.join(','), r.node.cyc ? 'CYC' : '');
  }
  return res;
};
show('circular', ['a=b', 'b=a', 'c=a+1']);
show('self', ['a=a+1', 'q=q']);
show('3-cycle', ['a=b+1', 'b=c+1', 'c=a+1', 'd=5']);
show('dup', ['a=1', 'a=2', 'b=a']);
show('dup fn', ['f(x)=x', 'f(x)=2x', 'f(2)']);
show('dup var+fn', ['f=3', 'f(x)=x', 'f+1']);
show('reserved names', ['e=3', 'pi=3', 'x=3', 'y=3', 'inf=2', 'tau=1', 't=2', 'theta=1', 'r=2', 'e+1']);
show('slider named t', ['t=2', '(t,t^2)', 'x=t']);
show('fn recursion', ['f(x)=f(x)', 'f(1)', 'g(x)=g(x-1)+1', 'g(3)', 'h(n)={n<=1:1,n*h(n-1)}', 'h(5)', 'h(170)', 'h(1e6)', 'fib(n)={n<2:n,fib(n-1)+fib(n-2)}', 'fib(15)', 'fib(25)']);
show('undef', ['y=zz*x', 'y=a x', 'zz', 'g(3)', 'y=g(x)', 'L[1]', 'sum(k,1,n,k)']);
show('huge', ['[1...1e9]', 'L=[1...1e6]', 'length(L)', 'sum(L)', 'M=[1...200000]', 'length(M)', '[1...200001]', '[1...1e5]*[1...1e5]', 'sum(k,1,1e6,k)', 'sum(k,1,1e6+1,k)', '[0,1e-9...1]']);
show('huge plots', ['y=[1...1e5]x', 'y=[1...100]x', '(L,L)', 'L=[1...100000]', 'y=sum(k,1,1000,sin(kx)/k)', 'y=int(0,x,sin(t),t)'], true);
show('pt lists', ['L=[1...5]', '(L,L^2)', '(L,2)', '([1,2],[1,2,3])', 'P=[(1,2),(3,4)]', 'P.x', 'sum(P)', 'polygon(P)', 'polygon((0,0),(1,0),(0,1))', 'distance(P[1],P[2])', 'P[1]+P[2]', 'P[3]'], true);
show('regress', [TB([['x_1', [1, 2, 3, 4, 5]], ['y_1', [2, 4, 6, 8, 10]]]), 'y_1~mx_1+b', 'y_1~mx_1', 'y_1~a x_1^2+b x_1+c', 'y_1~a*e^(b x_1)', 'y_1~a*sin(b x_1+c)+d'], true);
show('inequalities', ['y>x^2', 'y<=x {x>0}', 'x^2+y^2<1', '1<x<3', '1<x^2+y^2<4', 'y>x>0', 'x>y>x^2', 'x^2+y^2=4 {x>0}', 'r<2', 'r=theta', 'r=1+cos(theta)', 'r=2 {theta<1}', 'theta=1', 'r=1', 'theta<1'], true);
show('odd forms', ['y=y', 'x=x', 'y=x=2', '1=1', 'x=1=2', 'y=x {0<x<2}', 'y=x {x<0, x>2}', 'y=x {1}', 'y=x {x}', 'x=2 {y>0}', 'y>1 {x>0}', 'x+y', 'x y', 'x^2=y^2', '(x,y)', '(x,y)=(1,2)', '(x,2)', '(t,t,t)', '(cos(t),sin(t)) {t<1}', '(t,t^2) {0<t<2}', '(cos(t),sin(u))'], true);
