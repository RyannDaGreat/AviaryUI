// Built-in demo graphs. Each demo has make() -> { items, view, settings }.

const E = (text, o = {}) => ({ type: 'expr', text, ...o });
const N = (text) => ({ type: 'note', text, color: '#3a4150' });
const S = (text, min, max, step, o = {}) => E(text, { ...o, slider: { min, max, step, ...(o.slider || {}) } });
const fill = (text, color, a = 1, extra = {}) => E(text, { color, style: { fill: a, width: 0, ...extra } });
const line = (text, color, w = 2.5, extra = {}) => E(text, { color, style: { width: w, ...extra } });

// ---------------------------------------------------------------- 1. Graph art
function penguinArt() {
  const items = [
    N('Pablo the Penguin — every shape here is an inequality, a polygon or a point. Open any line to change it, press Space to make him blink.'),
    fill('y>=-3.6', '#bfe4f7'),
    fill('(x-5.6)^2+(y-4.6)^2<=3.2', '#e3f2fb'),
    fill('(x-5.6)^2+(y-4.6)^2<=1.1', '#ffe9a3'),
    fill('polygon((-12,-3.6),(-7,1.7),(-2.2,-3.6))', '#9db8d0'),
    fill('polygon((-6.5,-3.6),(-2.6,0.9),(1.4,-3.6))', '#b6cbdf'),
    fill('polygon((1.5,-3.6),(6.2,2.0),(11.5,-3.6))', '#a6c0d8'),
    fill('polygon((-7.78,0.3),(-7,1.7),(-6.22,0.3),(-6.8,0.05),(-7.25,0.3))', '#f6fbff'),
    fill('polygon((-3.25,-0.1),(-2.6,0.9),(-1.95,-0.1),(-2.4,-0.3),(-2.8,-0.1))', '#f6fbff'),
    fill('polygon((5.45,0.75),(6.2,2.0),(6.95,0.75),(6.4,0.55),(5.9,0.75))', '#f6fbff'),
    fill('y<-3.6', '#eaf5fc'),
    fill('((x+5.2)/2.6)^2+((y+4.1)/0.62)^2<=1', '#ffffff'),
    fill('((x-6)/2.2)^2+((y+4.6)/0.55)^2<=1', '#ffffff'),
    fill('((x)/3.2)^2+((y+3.95)/0.55)^2<=1', '#c9dcea'),
    fill('((x+1.15)/0.95)^2+((y+3.8)/0.34)^2<=1', '#ff9a1f'),
    fill('((x-1.15)/0.95)^2+((y+3.8)/0.34)^2<=1', '#ff9a1f'),
    fill('((0.94(x+2.7)-0.342(y+0.35))/0.5)^2+((0.342(x+2.7)+0.94(y+0.35))/1.75)^2<=1', '#27333f'),
    fill('((0.94(x-2.7)+0.342(y+0.35))/0.5)^2+((-0.342(x-2.7)+0.94(y+0.35))/1.75)^2<=1', '#27333f'),
    fill('(x/2.45)^2+((y+0.7)/3.1)^2<=1', '#1d2733'),
    fill('(x/1.65)^2+((y-2.35)/1.5)^2<=1', '#1d2733'),
    fill('(x/1.7)^2+((y+1.0)/2.45)^2<=1', '#f7fbff'),
    fill('((x+0.55)/0.78)^2+((y-2.4)/0.85)^2<=1', '#fbfdff'),
    fill('((x-0.55)/0.78)^2+((y-2.4)/0.85)^2<=1', '#fbfdff'),
    fill('((x+0.95)/0.26)^2+((y-1.95)/0.17)^2<=1', '#ff8fa3', 0.6),
    fill('((x-0.95)/0.26)^2+((y-1.95)/0.17)^2<=1', '#ff8fa3', 0.6),
    S('blink=1', '0.08', '1', '0.01', { slider: { mode: 'bounce', speed: 1.6, anim: true } }),
    fill('(x+0.55)^2+((y-2.5)/blink)^2<=0.045', '#1d2733'),
    fill('(x-0.55)^2+((y-2.5)/blink)^2<=0.045', '#1d2733'),
    E('([-0.47,0.63],[2.58,2.58])', { color: '#ffffff', style: { size: 2.6 } }),
    fill('polygon((-0.42,2.08),(0.42,2.08),(0,1.58))', '#ffa21f'),
    fill('polygon((-0.3,1.9),(0.3,1.9),(0,1.45))', '#ff7a00'),
    fill('(x/2.0)^2+((y-1.0)/0.4)^2<=1', '#e8453c'),
    fill('polygon((0.55,0.85),(1.45,0.55),(1.7,-0.95),(0.95,-0.7))', '#c7352e'),
    E('([-7.4,-6.3,-4.9,-3.7,-2.2,-1.1,0.4,1.9,3.2,4.1,7.7,8.4,-8.4,2.7],[5.4,3.4,5.9,2.8,5.2,6.1,5.8,4.3,6.0,3.6,2.6,5.6,4.0,5.0])', { color: '#ffffff', style: { size: 3.2 } }),
  ];
  return { items, view: { cx: 0, cy: 0.4, sx: 52, sy: 52 }, settings: { showGrid: false, showAxes: false, showNumbers: false } };
}

// ---------------------------------------------------------------- 2. Projectile
function projectile() {
  const items = [
    N('Projectile motion. Drag the sliders (or press Space to play the clock). The dashed grey curve is the 45° launch that gives the longest range on level ground.'),
    S('v=18', '1', '30', '0.5'),
    S('ang=45', '0', '90', '1'),
    S('g=9.8', '1', '25', '0.1'),
    S('h=0', '0', '25', '0.5'),
    fill('y<0', '#cfe6c8', 0.7),
    line('y=0', '#5a8f4e', 3),
    E('T=(v sin(ang°)+sqrt((v sin(ang°))^2+2g h))/g', { color: '#6042a6' }),
    E('R=v cos(ang°) T', { color: '#c74440' }),
    E('H=h+(v sin(ang°))^2/(2g)', { color: '#388c46' }),
    E('(v cos(ang°) t,h+v sin(ang°) t-g t^2/2)', { color: '#2d70b3', domain: { min: '0', max: 'T' }, style: { width: 3.5 } }),
    line('y=x tan(45°)-g x^2/(2 v^2 cos(45°)^2) {0<=x<=v^2/g}', '#8a94a3', 2, { dash: 'dashed' }),
    S('time=0', '0', '10', '0.01', { slider: { mode: 'loop', speed: 0.9, anim: true } }),
    E('tt=min(time,T)', { color: '#3a4150' }),
    E('vx=v cos(ang°)', { color: '#3a4150' }),
    E('vy=v sin(ang°)-g tt', { color: '#3a4150' }),
    E('(vx tt,h+v sin(ang°) tt-g tt^2/2)', { color: '#fa7e19', style: { size: 9 } }),
    E('[(vx tt,h+v sin(ang°) tt-g tt^2/2),(vx tt+0.35vx,h+v sin(ang°) tt-g tt^2/2+0.35vy)]', { color: '#d6409f', style: { points: false, width: 3 } }),
    E('(0,h)', { color: '#3a4150', style: { size: 6 } }),
    E('(vx v sin(ang°)/g,H)', { color: '#388c46', style: { size: 6, label: 'coords' } }),
    E('(R,0)', { color: '#c74440', style: { size: 6, label: 'coords' } }),
  ];
  return { items, view: { cx: 17, cy: 6, sx: 21, sy: 21 }, settings: {} };
}

// ---------------------------------------------------------------- 3. Fourier
function fourier() {
  const items = [
    N('Fourier series: a square wave is a sum of odd sine harmonics. Raise n (or press Space) and watch the sum hug the square wave, with the Gibbs overshoot at every jump.'),
    S('n=3', '1', '30', '1', { slider: { mode: 'bounce', speed: 0.5, anim: true } }),
    E('S(x)=4/pi sum(k,1,n,sin((2k-1)x)/(2k-1))', { color: '#c74440', style: { width: 3.5 } }),
    E('y={sin(x)>0:1,sin(x)<0:-1}', { color: '#2d70b3', style: { width: 2.5, dash: 'dashed' } }),
    E('K=[1...n]', { color: '#3a4150' }),
    E('y=4/pi sin((2K-1)x)/(2K-1)', { color: '#6042a6', style: { width: 1.2 } }),
    E('err=int(0,pi,abs(S(x)-1))/pi', { color: '#388c46' }),
    E('(pi/2,S(pi/2))', { color: '#c74440', style: { size: 6, label: 'coords' } }),
  ];
  return { items, view: { cx: 0, cy: 0, sx: 62, sy: 120 }, settings: { piX: true } };
}

// ---------------------------------------------------------------- 4. Calculus
function tangent() {
  const items = [
    N('Tangent explorer. Slide a to move the tangent point, shrink dh to watch the secant line become the tangent. Click any curve for roots and extrema.'),
    E('f(x)=0.25x^3-0.75x^2-1.5x+3', { color: '#2d70b3', style: { width: 3.5 } }),
    S('a=1', '-3.5', '4', '0.01', { slider: { mode: 'bounce', speed: 0.8, anim: true } }),
    E('y=f(a)+f\'(a)(x-a)', { color: '#c74440' }),
    E('(a,f(a))', { color: '#c74440', style: { size: 8 } }),
    S('dh=1.5', '0.001', '3', '0.001'),
    E('y=f(a)+(f(a+dh)-f(a))/dh (x-a)', { color: '#fa7e19', style: { dash: 'dashed', width: 2 } }),
    E('(a+dh,f(a+dh))', { color: '#fa7e19', style: { size: 5 } }),
    E('m=f\'(a)', { color: '#c74440' }),
    E('y=f\'(x)', { color: '#6042a6', style: { dash: 'dashed', width: 2.2 } }),
    E('(a,f\'(a))', { color: '#6042a6', style: { size: 6 } }),
    E('x=a', { color: '#8a94a3', style: { dash: 'dotted', width: 1.6 } }),
    S('b=3', '-3.5', '4', '0.01'),
    E('min(0,f(x))<=y<=max(0,f(x)) {a<=x<=b}', { color: '#388c46', style: { fill: 0.35, width: 0 } }),
    E('area=int(a,b,f(x))', { color: '#388c46' }),
  ];
  return { items, view: { cx: 0.6, cy: 1, sx: 62, sy: 46 }, settings: {} };
}

// ---------------------------------------------------------------- 5. Regression
function regression() {
  const ages = ['0', '5', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60', ''];
  const wts = ['0.3', '0.4', '0.7', '0.9', '1.4', '1.9', '2.7', '3.4', '4.7', '5.8', '7.4', '8.6', '10.3', ''];
  const items = [
    N('Colony data: chick weight (kg) against age (days). Drag a point, edit a cell, or compare three fits. R² tells you how well each model explains the data.'),
    { type: 'table', color: '#3a4150', cols: [{ name: 'x_1', cells: ages }, { name: 'y_1', cells: wts, color: '#3a4150' }], style: { size: 6 } },
    E('y_1~m x_1+b', { color: '#c74440' }),
    E('y_1~a_1 x_1^2+b_1 x_1+c_1', { color: '#388c46' }),
    E('y_1~k e^(s x_1)', { color: '#6042a6' }),
    E('rho=corr(x_1,y_1)', { color: '#3a4150' }),
    S('day=70', '0', '90', '1'),
    E('(day,m day+b)', { color: '#c74440', style: { size: 6, label: 'coords' } }),
    E('(day,a_1 day^2+b_1 day+c_1)', { color: '#388c46', style: { size: 6, label: 'coords' } }),
    E('(day,k e^(s day))', { color: '#6042a6', style: { size: 6, label: 'coords' } }),
  ];
  return { items, view: { cx: 38, cy: 8, sx: 10, sy: 30 }, settings: { lockRatio: false } };
}

// ---------------------------------------------------------------- 6. Curve garden
function garden() {
  const items = [
    N('Curve garden: polar, parametric and implicit curves, all live. Move the sliders or press Space to animate the phase.'),
    S('k=5', '1', '12', '1'),
    E('r=3cos(k theta)', { color: '#c74440', domain: { min: '0', max: '2pi' }, style: { width: 2.8 } }),
    E('r=0.12theta', { color: '#388c46', domain: { min: '0', max: '7pi' }, style: { width: 2 } }),
    S('ph=0', '0', '6.2832', '0.01', { slider: { mode: 'loop', speed: 0.6, anim: true } }),
    E('(4sin(3t+ph),4sin(2t))', { color: '#2d70b3', style: { width: 2.6 } }),
    S('d=5', '0', '8', '0.05'),
    E('((5-3)cos(t)+d cos((5-3)/3 t),(5-3)sin(t)-d sin((5-3)/3 t))', { color: '#6042a6', domain: { min: '0', max: '6pi' }, style: { width: 2 } }),
    S('q=2', '0', '3', '0.05'),
    E('x^3+y^3=3q x y', { color: '#fa7e19', style: { width: 2.6 } }),
    E('sin(x)+sin(y)=0.9', { color: '#0fb5ae', style: { width: 1.6 } }),
  ];
  return { items, view: { cx: 0, cy: 0, sx: 50, sy: 50 }, settings: {} };
}

// ---------------------------------------------------------------- 7. Lists, piecewise, inequalities
function lab() {
  const items = [
    N('Lists, piecewise functions and shaded inequalities. Drag the corners A, B and C of the triangle: area and centroid follow.'),
    E('f(x)={x<-1:-x-1,-1<=x<=1:x^2-1,x>1:ln(x)}', { color: '#2d70b3', style: { width: 3.2 } }),
    E('L=[-3,-2.5...3]', { color: '#3a4150' }),
    E('(L,f(L))', { color: '#c74440', style: { size: 5 } }),
    E('y<f(x)-3', { color: '#6042a6', style: { fill: 0.18, width: 1.8, dash: 'dashed' } }),
    E('mean(f(L))', { color: '#c74440' }),
    E('A=(2,-1)', { color: '#388c46', style: { size: 8, label: 'text', labelText: 'A' } }),
    E('B=(5.5,-1.5)', { color: '#388c46', style: { size: 8, label: 'text', labelText: 'B' } }),
    E('C=(3.5,2.6)', { color: '#388c46', style: { size: 8, label: 'text', labelText: 'C' } }),
    E('polygon(A,B,C)', { color: '#388c46', style: { fill: 0.25, width: 2.2 } }),
    E('G=((A.x+B.x+C.x)/3,(A.y+B.y+C.y)/3)', { color: '#fa7e19', style: { size: 6, label: 'coords' } }),
    E('area=abs((B.x-A.x)(C.y-A.y)-(C.x-A.x)(B.y-A.y))/2', { color: '#388c46' }),
    E('x^2+y^2<=1 {y>0}', { color: '#d6409f', style: { fill: 0.3 } }),
  ];
  return { items, view: { cx: 1.2, cy: 0.5, sx: 60, sy: 60 }, settings: {} };
}

export const DEMOS = [
  { id: 'penguin', title: 'Penguin portrait', blurb: 'Graph art built from ellipses, polygons and a blinking slider.', tags: ['art', 'inequalities', 'polygons'], make: penguinArt },
  { id: 'projectile', title: 'Projectile motion', blurb: 'Launch angle, speed, gravity and height sliders with a live flight clock.', tags: ['sliders', 'parametric', 'animation'], make: projectile },
  { id: 'fourier', title: 'Fourier square wave', blurb: 'Build a square wave from sine harmonics and watch the Gibbs overshoot.', tags: ['series', 'lists', 'π axis'], make: fourier },
  { id: 'tangent', title: 'Calculus tangent explorer', blurb: 'Tangent, secant, derivative curve and shaded integral in one picture.', tags: ['derivatives', 'integrals', 'tangents'], make: tangent },
  { id: 'regression', title: 'Data regression', blurb: 'Chick-growth data with linear, quadratic and exponential fits and R².', tags: ['table', 'regression', 'draggable'], make: regression },
  { id: 'garden', title: 'Curve garden', blurb: 'Rose, spiral, Lissajous, hypotrochoid and implicit curves.', tags: ['polar', 'parametric', 'implicit'], make: garden },
  { id: 'lab', title: 'Lists, piecewise & shading', blurb: 'Piecewise function, list points, inequality shading, draggable triangle.', tags: ['piecewise', 'lists', 'points'], make: lab },
];
