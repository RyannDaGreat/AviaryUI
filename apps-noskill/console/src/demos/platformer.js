import { CartBuilder } from '../lib/builder.js';

// Floe Hopper - side-scrolling penguin platformer.
// Sprite sheet (8x8 ids): tiles 1-15, decor 16-23, items 24-31, hero 32-38 (+16 = legs, 8x16), slide 40-41 (16x8),
// crab 42-43, seal 56-59 (16x8), gull 60-61, pine 64 (2x3), igloo 66 (2x2), snowman 68 (2x2), checkpoint 70/71 (8x16),
// UI 112-117.  Map markers 224-239 are consumed by the Lua at start-up.

// rows are padded/trimmed to w so the art can be slightly ragged
const S = (b, n, rows, w = 8) => b.sprite(n, rows.map((r) => (r + '.'.repeat(w)).slice(0, w)));

// bottom-align a big sprite: drop trailing empty rows, pad on top
function BA(b, n, rows, w, h) {
  const r = rows.map((x) => (x + '.'.repeat(w)).slice(0, w));
  while (r.length && /^\.*$/.test(r[r.length - 1])) r.pop();
  while (r.length < h) r.unshift('.'.repeat(w));
  b.sprite(n, r.slice(r.length - h));
}

function heroRows(v) {
  // 16 rows of 8 columns, facing right
  const head = ['........', '........', '..1111..', '.611111.', '.111991.', '.11191AA', '..1111A.', '.111111.'];
  let body = ['11199911', '11999991', '11999991', '11999991', '.119991.', '.111111.'];
  let feet = ['..BB.BB.', '.BBB.BBB'];
  if (v === 'walk1') feet = ['..BB....', '.BBB.BB.'];
  if (v === 'walk2') feet = ['....BB..', '.BB..BBB'];
  if (v === 'jump') { body = ['61199916', '11999991', '11999991', '11999991', '.119991.', '.111111.']; feet = ['..1111..', '..BBBB..']; }
  if (v === 'fall') { body = ['61199916', '61999916', '11999991', '11999991', '.119991.', '.111111.']; feet = ['..1..1..', '.BB..BB.']; }
  if (v === 'hurt') { head[4] = '.111CC1.'; head[5] = '.1111CAA'; body = ['61199916', '61999916', '11999991', '11999991', '.119991.', '.111111.']; feet = ['..1..1..', '.BB..BB.']; }
  if (v === 'blink') { head[4] = '.111111.'; head[5] = '.1111 1AA'.replace(' ', ''); }
  return head.concat(body, feet);
}

function art(b) {
  // ---- tiles ----
  S(b, 1, ['99999999', '99999999', '98999989', '88988898', 'f8ffff8f', 'ffffffff', 'ffff1fff', 'ffffffff']);
  S(b, 2, ['ffffffff', 'fff1ffff', 'ffffffff', 'ffffff8f', 'f8ffffff', 'ffffff1f', 'ffffffff', 'ff1fffff']);
  S(b, 3, ['99999999', '89988899', '88878888', '78787887', '77767777', '67676766', '76667676', '66666666']);
  S(b, 4, ['67676767', '76768676', '67687676', '76786767', '67876676', '78766767', '67676767', '76767676']);
  S(b, 5, ['11111111', '2f222221', '22222221', '22222221', '11111111', '2221f222', '22212222', '22212222']);
  S(b, 6, ['99898989', '88888888', '12222221', '22222221', '11111111', '2221f222', '22212222', '22212222']);
  S(b, 7, ['ffffffff', 'ff1fffff', 'fffffff8', 'f1111fff', 'ffffffff', 'ffff1fff', '8fffffff', 'fff11fff']);
  S(b, 8, ['99999999', '98999899', '8f8f98f8', 'fffffff1', 'fff1ffff', 'f1fffff1', 'ffff1fff', '1fff6fff']);
  S(b, 9, ['........', '...1....', '.1.191.1', '.191881.', '19881881', '18881881', '18881881', '11111111']);
  S(b, 10, ['88888889', '87777778', '87666678', '87667678', '87666678', '87777778', '88888888', '11111111']);
  S(b, 11, ['88188889', '87717771', '87617678', '81667178', '87616678', '87717778', '88188818', '11111111']);
  S(b, 12, ['........', '........', '..BBBB..', '.B1111B.', '..1AA1..', '.1AAAA1.', '..1AA1..', '.BBBBBB.']);
  S(b, 13, ['........', '........', '........', '........', '..BBBB..', '.B1AA1B.', '.1AAAA1.', '.BBBBBB.']);
  S(b, 14, ['EAEEAEEA', 'E1E1E1E1', '.1.1.1.1', '........', '........', '........', '........', '........']);
  S(b, 15, ['11111111', '18888881', '.188881.', '.18881..', '..181...', '..11....', '........', '........']);
  b.flags({ 1: 1, 2: 1, 3: 5, 4: 5, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 17, 11: 17, 12: 33, 13: 33, 14: 8, 15: 2 });
  // ---- decor ----
  S(b, 16, ['11111111', '12111112', '11111111', '11112111', '11111111', '11211111', '11111211', '11111111']);
  S(b, 17, ['11111111', '11111111', '11181111', '11888111', '11181111', '11111111', '12111112', '11111111']);
  S(b, 18, ['........', '........', '..99....', '.9998.9.', '99999899', '98989998', '88888888', '........']);
  S(b, 19, ['........', '........', '........', '..ff....', '.fff1.ff', 'ff1ffff1', 'f1ffff1f', '........']);
  S(b, 20, ['........', '.EEEEEE.', '.E99E9E.', '.EEEEEE.', '...E....', '...E....', '...E....', '..EEE...']);
  S(b, 21, ['........', '...8....', '..878...', '.8778.8.', '.8678878', '.8678878', '.8668868', '.1111111']);
  S(b, 22, ['........', '....D...', '...D9D..', '..DD9D.D', '..D2DDDD', '.DD2DDD.', '.D22DD2.', '.1111111']);
  S(b, 23, ['........', '........', '...1....', '...21...', '..2221..', '..2221..', '.22221.1', '.2222211']);
  // ---- items ----
  S(b, 24, ['........', '..11....', '.1BB1.1.', '1AB1BB11', '1BBBBBB1', '.1BBB11.', '..11.1..', '........']);
  S(b, 25, ['........', '..11....', '.1AB1.1.', '1AB1BB11', '1BBABBB1', '.1BBB11.', '..11.1..', '........']);
  S(b, 26, ['...88...', '..8998..', '.879978.', '87999978', '.879978.', '..8778..', '...66...', '........']);
  S(b, 27, ['...99...', '..9889..', '.898898.', '98899889', '.898898.', '..9889..', '...99...', '........']);
  S(b, 28, ['........', '.CC..CC.', 'CDCCCCCC', 'CCCCCCCC', '.CCCCCC.', '..CCCC..', '...CC...', '........']);
  S(b, 29, ['........', '..9999..', '.988998.', '98899889', '98998888', '99888869', '.998869.', '..9999..']);
  S(b, 30, ['........', '..9999..', '.998898.', '98889989', '98889889', '99968889', '.988889.', '..9999..']);
  S(b, 31, ['.1111111', '.188888.', '..1881..', '..1881..', '...18...', '...18...', '....1...', '........']);
  // ---- hero ----
  ['idle', 'walk1', 'walk2', 'jump', 'fall', 'hurt', 'blink'].forEach((v, i) => {
    const r = heroRows(v);
    b.sprite(32 + i, r.slice(0, 8)); b.sprite(48 + i, r.slice(8));
  });
  // slide (16x8, facing right)
  b.sprite(40, [
    '................', '................', '.....6666611....', '..661111111111..', '.6111111111911AA',
    '.11199999911 1AA'.replace(' ', ''), '..B1111111111BB.', '..BB........BB..'].map((r) => (r + '.'.repeat(16)).slice(0, 16)));
  // crab
  S(b, 42, ['........', '........', 'CC.99.CC', 'C1C11C1C', '.CCCCCC.', 'CCCCCCCC', '.C1CC1C.', 'C.C..C.C']);
  S(b, 43, ['........', '........', 'CC.99.CC', 'C1C11C1C', '.CCCCCC.', 'CCCCCCCC', '.C1CC1C.', '.C.CC.C.']);
  S(b, 44, ['........', '........', '........', '..8.....', '.89.....', '..8.8...', '...8....', '........']);
  S(b, 45, ['........', '...9....', '..999...', '.99999..', '..999...', '...9....', '........', '........']);
  // seal rest + hop (16x8)
  b.sprite(56, ['................', '..........ff....', '....ffffffffff..', '..ffffffffff1ff.', '.ffff8888fffff1f'.slice(0, 16), 'ffff88888888ff..', '.ffff888888ff...', '..f1ffffff1f....'].map((r) => (r + '.'.repeat(16)).slice(0, 16)));
  b.sprite(58, ['................', '.........ff.....', '...ffffffffff...', '.ffffffffff1ff1.', 'ffff888888ffff1f'.slice(0, 16), 'fff8888888888ff.', '.ff1ffffffff1f..', '................'].map((r) => (r + '.'.repeat(16)).slice(0, 16)));
  S(b, 60, ['........', '........', '99...99.', '.999999A', '..9999AA', '...99...', '........', '........']);
  S(b, 61, ['........', '........', '........', '.9999 99A'.replace(' ', ''), '99999AA.', '9..99...', '........', '........']);
  // checkpoint post (8x16)
  b.sprite(70, ['....1...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '..1FF1..', '.1FFFF1.', '.111111.', '........'].map((r) => (r + '.'.repeat(8)).slice(0, 8)));
  b.sprite(71, ['...BB...', '..BAAB..', '..BAAB..', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '...1F...', '..1FF1..', '.1FFFF1.', '.111111.', '........'].map((r) => (r + '.'.repeat(8)).slice(0, 8)));
  // pine 2x3
  BA(b, 64, [
    '.......11.......', '......1441......', '.....144441.....', '....14444441....',
    '.....144441.....', '....14449441....', '...1444994441...', '..144444444441..',
    '....14444441....', '...1444499441...', '..144499994441..', '.14444499444441.',
    '1444444444444441', '.11111444411111.', '......1EE1......', '......1EE1......',
    '......1EE1......', '................',
  ], 16, 24);
  // igloo 2x2
  BA(b, 66, [
    '.....111111.....', '...1119999111...', '..199999999991..', '.19999889999991.', '.19998899999991.',
    '1999988999999991'.slice(0, 16), '1999999999999981', '1999911111999981'.slice(0, 16), '1999914444199981'.slice(0, 16),
    '1999914444199981'.slice(0, 16), '1999914444199981'.slice(0, 16), '1111114444111111', '.1888814444188881'.slice(0, 16), '.1111111111111111'.slice(0, 16), '................',
  ], 16, 16);
  // snowman 2x2
  BA(b, 68, [
    '................', '.....111111.....', '....19999991....', '...1991991991...', '...1999BB9991...',
    '....19999991....', '...111999911....', '..19999999991...', '.1999919919991..', '.1999999999991..',
    '.1999919919991..', '..19999999991...', '...111111111....', '................', '................', '................',
  ].map((r) => (r + '.'.repeat(16)).slice(0, 16)));
  // ---- UI ----
  S(b, 112, ['........', '.CC..CC.', 'CDCCCCCC', 'CCCCCCCC', '.CCCCCC.', '..CCCC..', '...CC...', '........']);
  S(b, 113, ['........', '.11..11.', '1F1111F1', '11111111', '.111111.', '..1111..', '...11...', '........']);
  S(b, 114, ['........', '..1111..', '.111111.', '.119911.', '.11191AA', '..1111..', '.119911.', '........']);
  S(b, 115, ['........', '........', '..BBB.B.', '.BAABBBB', 'BBBBBBB.', '.BBBB.BB', '........', '........']);
  // moving ice floe 2x1
  b.sprite(116, ['.9999999999999..', '9888888888888889', '1778777877787771', '.166666666666661', '..11111111111...'].map((r) => (r + '.'.repeat(16)).slice(0, 16)));
}


// ---------------------------------------------------------------------------------------------
// Level (128 x 32 tiles).  Built procedurally; markers (224+) are spawn points read by the Lua.
// 224 fish 225 gem 226 heart 227 crab 228 seal 229 snowball spawner 231 gull 232 icicle
// 233/234 horizontal platform ends 235/236 vertical platform ends 237 checkpoint 238 goal 239 start
// ---------------------------------------------------------------------------------------------
function level(b) {
  const M = new Uint8Array(128 * 64);
  const put = (x, y, t) => { if (x >= 0 && x < 128 && y >= 0 && y < 32) M[y * 128 + x] = t; };
  const get = (x, y) => M[y * 128 + x];
  const fill = (x, y, w, h, t) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, t); };
  const KIND = { snow: [1, 2], ice: [3, 4], cave: [6, 5], rock: [8, 7] };
  const ground = (x0, x1, y, k) => { for (let x = x0; x <= x1; x++) { put(x, y, KIND[k][0]); for (let j = y + 1; j < 32; j++) put(x, j, KIND[k][1]); } };
  const slab = (x0, x1, y, k) => { for (let x = x0; x <= x1; x++) { put(x, y, KIND[k][0]); put(x, y + 1, KIND[k][1]); } };
  const planks = (x0, x1, y) => { for (let x = x0; x <= x1; x++) put(x, y, 14); };
  const mark = (x, y, t) => put(x, y, t);
  const arc = (x0, x1, y, h, n, t = 224) => {
    for (let i = 0; i < n; i++) { const u = n === 1 ? 0.5 : i / (n - 1); put(Math.round(x0 + (x1 - x0) * u), Math.round(y - h * 4 * u * (1 - u)), t); }
  };
  const line = (x0, x1, y, t = 224) => { for (let x = x0; x <= x1; x++) put(x, y, t); };
  const pine = (x, gy) => { if (!get(x, gy - 3)) { put(x, gy - 3, 64); put(x + 1, gy - 3, 65); put(x, gy - 2, 80); put(x + 1, gy - 2, 81); put(x, gy - 1, 96); put(x + 1, gy - 1, 97); } };
  const decor = (x, gy, t) => put(x, gy - 1, t);
  const igloo = (x, gy) => { put(x, gy - 2, 66); put(x + 1, gy - 2, 67); put(x, gy - 1, 82); put(x + 1, gy - 1, 83); };
  const snowman = (x, gy) => { put(x, gy - 2, 68); put(x + 1, gy - 2, 69); put(x, gy - 1, 84); put(x + 1, gy - 1, 85); };

  // ===== ZONE 1: snowfield (x 0..40), ground row 24 =====
  ground(0, 25, 24, 'snow');
  ground(14, 17, 23, 'snow'); ground(18, 21, 22, 'snow');
  line(26, 29, 24, 10);                       // crumbling ice bridge over the water
  ground(30, 40, 24, 'snow');
  mark(3, 23, 239);                           // start
  line(6, 9, 22); mark(11, 23, 227);
  arc(14, 21, 20, 2, 7);
  arc(25, 30, 22, 3, 6);                      // fish over the bridge
  mark(33, 23, 237);                          // checkpoint 1
  mark(35, 23, 227);
  put(37, 23, 12);                            // spring -> high ledge
  planks(35, 39, 16); mark(37, 15, 225);      // gem on the ledge
  arc(34, 36, 20, 1, 3);
  pine(1, 24); pine(12, 24); pine(23, 24); pine(31, 24); pine(40, 24); decor(7, 24, 18); decor(16, 23, 18); snowman(18, 22);
  decor(20, 22, 19); decor(5, 24, 20); decor(34, 24, 19); decor(38, 24, 18); decor(9, 24, 19);

  // ===== ZONE 2: frozen lake (x 41..69), slippery ice row 25 =====
  ground(41, 52, 25, 'ice');
  mark(43, 24, 228);                          // seal
  line(44, 48, 23); put(50, 24, 9); put(51, 24, 9);
  arc(47, 52, 22, 3, 5);
  mark(54, 25, 233); mark(58, 25, 234);       // moving floe across the gap
  ground(60, 69, 25, 'ice');
  planks(50, 52, 22); planks(55, 57, 19); mark(56, 18, 225);      // gem above the lake (stepping planks)
  arc(53, 59, 21, 2, 7);
  mark(62, 24, 228);
  put(66, 24, 9); put(67, 24, 9);
  line(60, 64, 23);
  line(63, 64, 25, 0); fill(63, 25, 2, 7, 0); put(63, 25, 10); put(64, 25, 10);   // crumble stones over a pit
  mark(61, 24, 237);
  decor(44, 25, 21); decor(58, 25, 0); decor(68, 25, 21);
  planks(45, 49, 20); line(45, 49, 19);

  // ===== ZONE 3: ice caves (x 70..100), rock mass rows 8..31 =====
  fill(70, 8, 31, 24, 7);
  for (let x = 70; x <= 100; x++) put(x, 8, 8);
  // hall 1: x 70..84, rows 18..24
  fill(70, 18, 15, 7, 16);
  for (let x = 70; x <= 84; x++) if (x % 5 === 2) put(x, 21, 17);
  ground(70, 78, 25, 'cave');
  fill(79, 25, 4, 7, 0); fill(79, 25, 4, 4, 16);       // pit (water rows 29+)
  ground(83, 92, 25, 'cave');
  // tunnel (ice floor, 1 tile high) x 85..92
  fill(85, 18, 8, 6, 5); fill(85, 24, 8, 1, 16);
  for (let x = 85; x <= 92; x++) { put(x, 25, 3); }
  // hall 2: x 93..99 open to the sky
  fill(93, 9, 7, 16, 16); fill(93, 8, 7, 1, 0);
  for (let y = 10; y < 25; y += 3) put(96, y, 17);
  ground(93, 99, 25, 'cave');
    // hall 1 contents
  fill(72, 18, 5, 2, 5); put(73, 20, 15); put(74, 20, 15); put(75, 20, 15);
  mark(77, 18, 232); mark(82, 18, 232); mark(88, 23, 224);
  line(72, 76, 23); mark(71, 24, 224);
  slab(75, 78, 22, 'cave'); mark(76, 21, 225);
  mark(79, 21, 231); mark(84, 20, 231);
  arc(78, 83, 22, 3, 6);
  mark(73, 24, 237);
  line(86, 91, 24);
  decor(72, 25, 21); decor(77, 25, 22); decor(81, 25, 0); decor(83, 25, 23); decor(90, 25, 0);
  // hall 2: spikes + planks
  put(96, 24, 9); put(97, 24, 9); mark(94, 23, 226);
  planks(94, 96, 22); planks(97, 99, 19); planks(94, 96, 16); planks(97, 99, 13); planks(94, 96, 10);
  line(94, 96, 21); line(97, 99, 18); line(94, 96, 15); mark(98, 12, 224); mark(95, 9, 224);
  mark(98, 24, 231); mark(94, 13, 231);
  put(95, 24, 237);
  decor(93, 25, 21); decor(99, 25, 22);

  // ===== ZONE 4: sea stacks & cliffs (x 100..127) =====
  ground(100, 102, 8, 'rock'); ground(103, 105, 9, 'rock'); ground(106, 108, 10, 'rock');
  mark(101, 7, 237); mark(100, 6, 229);
  arc(104, 111, 7, 3, 6); mark(110, 6, 231); mark(111, 9, 224);
  ground(113, 120, 11, 'rock');
  mark(116, 10, 227); mark(119, 10, 227);
  planks(104, 106, 6); mark(105, 5, 225);   // hop up from the stairs
  put(104, 4, 224); put(106, 4, 224);
  arc(110, 117, 9, 3, 6);
  mark(121, 11, 235); mark(121, 6, 236);     // vertical platform (marker rows 6..11)
  put(121, 11, 235); put(121, 6, 236);
  ground(124, 127, 6, 'snow');
  mark(125, 5, 238);
  line(113, 118, 9, 0); arc(111, 117, 8, 2, 6);
  pine(100, 8); decor(127, 6, 18);
  mark(122, 4, 224); mark(123, 3, 225);

  for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) if (M[y * 128 + x]) b.mapSet(x, y, M[y * 128 + x]);
}


// ---------------------------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------------------------
// compact tracker helpers: tokens separated by spaces; '.' empty, '-' note off, 'k','s','h' drum hits
const trk = (str, inst, vol) => {
  const t = str.trim().split(/\s+/); const out = [];
  for (let i = 0; i < 32; i++) {
    const k = t[i] || '.';
    if (k === '.') out.push('...');
    else if (k === '-') out.push('OFF');
    else if (k === 'k') out.push('E2 4 F');
    else if (k === 's') out.push('C4 3 C');
    else if (k === 'h') out.push('C5 2 8');
    else if (k === 'H') out.push('C5 2 4');
    else { const [n, v] = k.split(':'); out.push(n + ' ' + inst + (v || vol ? ' ' + (v || vol) : '')); }
  }
  return out;
};
const bassBar = (r, o, f) => [r, '.', o, '.', r, '.', o, '.', r, '.', o, '.', r, '.', f, '.'].join(' ');
const arpBar = (a, b, c, a2) => [a, '.', b, '.', c, '.', b, '.', a2, '.', c, '.', b, '.', c, '.'].join(' ');
const arp16 = (a, b, c) => [a, b, c, b, a, b, c, b, a, b, c, b, a, b, c, b].join(' ');
const drumBar = 'k . h . s . h . k . h k s . h .';
const drumFill = 'k . h . s . h . k . s s s s s s';
const sustain = (n) => n + ' . . . . . . . . . . . . . . .';

function sounds(b) {
  b.sfx(0, { speed: 2, wave: 4, vol: 7, notes: [28, 32, 36, 40, 43, 45] });
  b.sfx(1, { speed: 2, wave: 6, vol: 7, notes: [14, 10, 6, '4,6,3,5'] });
  b.sfx(2, { speed: 3, wave: 6, vol: 7, fx: 5, notes: [34, 36, 38, 40, 38, 36, 34, 32, 30, 28] });
  [[36, 43], [38, 45], [40, 47], [43, 50], [45, 52]].forEach(([a, c], i) => b.sfx(3 + i, { speed: 2, wave: 4, vol: 5, notes: [a, a, c, c, c, c] }));
  b.sfx(8, { speed: 3, wave: 7, vol: 7, notes: [36, 40, 43, 48, 52, 55, 60, 64, '64,7,4,5'] });
  b.sfx(9, { speed: 2, wave: 3, vol: 7, notes: ['26,3,5,3', '20,3,5,3', '16,6,6,3', '8,6,5,5'] });
  b.sfx(10, { speed: 3, wave: 2, vol: 7, fx: 3, notes: [30, 26, 22, 18] });
  b.sfx(11, { speed: 4, wave: 2, vol: 7, fx: 1, notes: [30, 28, 25, 22, 19, 16, 12, 9, 6, 3, '0,2,3,5'] });
  b.sfx(12, { speed: 2, wave: 1, vol: 7, fx: 1, notes: [16, 24, 32, 40, 48, 52, 56, 56, '56,1,4,5'] });
  b.sfx(13, { speed: 4, wave: 7, vol: 7, notes: [36, 40, 43, 48, 43, 48, 52, 55, 60, '60,7,3,5'] });
  b.sfx(14, { speed: 3, wave: 3, vol: 7, notes: [36, 43, 48, 52, 55, 60, 55, 60, 64, 64, '64,3,3,5'] });
  b.sfx(15, { speed: 3, wave: 6, vol: 7, fx: 2, notes: [8, 10, 6, 9, 5, 8, 4] });
  b.sfx(16, { speed: 2, wave: 6, vol: 7, fx: 5, notes: [36, 30, 26, 20, 16, 12, 8] });
  b.sfx(17, { speed: 2, wave: 1, vol: 7, fx: 1, notes: [10, 14, 18, 22, 14] });
  b.sfx(18, { speed: 3, wave: 3, vol: 7, notes: [36, 43, 48, 55] });
  b.sfx(19, { speed: 3, wave: 6, vol: 7, fx: 5, notes: [26, 22, 20, 16, 12, 8] });
  b.sfx(20, { speed: 3, wave: 0, vol: 7, notes: [36, 40, 43, 48, 52, 55] });
  b.sfx(21, { speed: 2, wave: 6, vol: 7, notes: [16, 10, 6] });
  b.sfx(23, { speed: 3, wave: 3, vol: 7, notes: [43, 36] });
}

function music(b) {  // returns Lua constants for the song sections
  b.instrument(0, { name: 'lead', wave: 4, vol: 15, a: 0, d: 6, s: 11, r: 4, vib: 0 });
  b.instrument(1, { name: 'bass', wave: 1, vol: 15, a: 0, d: 5, s: 13, r: 3, vib: 0 });
  b.instrument(2, { name: 'hat', wave: 6, vol: 9, a: 0, d: 2, s: 0, r: 1, vib: 0 });
  b.instrument(3, { name: 'snare', wave: 6, vol: 14, a: 0, d: 5, s: 0, r: 3, vib: 0 });
  b.instrument(4, { name: 'kick', wave: 0, vol: 14, a: 0, d: 5, s: 0, r: 3, vib: 0 });
  b.instrument(5, { name: 'arp', wave: 5, vol: 12, a: 0, d: 5, s: 5, r: 3, vib: 0 });
  b.instrument(6, { name: 'pad', wave: 7, vol: 11, a: 5, d: 8, s: 9, r: 8, vib: 0 });
  b.instrument(7, { name: 'bell', wave: 0, vol: 15, a: 0, d: 9, s: 4, r: 8, vib: 0 });
  b.instrument(8, { name: 'deep pad', wave: 1, vol: 13, a: 6, d: 8, s: 9, r: 9, vib: 0 });
  b.instrument(9, { name: 'lead2', wave: 3, vol: 12, a: 0, d: 6, s: 10, r: 4, vib: 3 });
  b.instrument(10, { name: 'fanfare', wave: 4, vol: 15, a: 0, d: 7, s: 11, r: 5, vib: 1 });

  const pat = (id, speed, lead, li, bass, arp, ai, drums) => b.pattern(id, { speed, ch: [trk(lead, li), trk(bass, 1), trk(arp, ai), trk(drums, 0)] });
  // --- title (calm, bells) ---
  const tl1 = 'E5 . . . G5 . . . C6 . . . G5 . . .  A5 . . . E5 . . . C6 . . . E5 . . .';
  const tl2 = 'F5 . . . A5 . . . C6 . . . A5 . . .  G5 . . . B5 . . . D6 . . . B5 . . .';
  pat(0, 16, tl1, 7, 'C3 . . . . . . . C3 . . . . . . . A2 . . . . . . . A2 . . . . . . .', sustain('C4') + ' ' + sustain('A3'), 6, 'h . . . h . . . h . . . h . . . h . . . h . . . h . . . h . . H');
  pat(1, 16, tl2, 7, 'F2 . . . . . . . F2 . . . . . . . G2 . . . . . . . G2 . . . . . . .', sustain('F3') + ' ' + sustain('G3'), 6, 'h . . . h . . . h . . . h . . . h . . . h . . . h . . . h . H H');
  b.pattern(2, { len: 1, speed: 1, ch: [] });
  // --- overworld ---
  const A1l = 'E5 . G5 . C6 . . G5 . E5 . G5 . . . .  A5 . . E5 . . C6 . A5 . C6 . E6 . . .';
  const A2l = 'F5 . A5 . C6 . A5 . F5 . A5 . . . . .  G5 . B5 . D6 . B5 . G5 . D6 . B5 . G5 .';
  const A3l = 'C6 . . B5 . . A5 . G5 . . E5 . G5 . .  A5 . C6 . E6 . D6 . C6 . A5 . . . . .';
  const A3b = 'F5 . . A5 . . C6 . A5 . . F5 . A5 . .  G5 . F5 . E5 . D5 . C5 . . . . . . .';
  pat(3, 13, A1l, 0, bassBar('C3', 'C4', 'G3') + ' ' + bassBar('A2', 'A3', 'E3'), arpBar('C4', 'E4', 'G4', 'C5') + ' ' + arpBar('A3', 'C4', 'E4', 'A4'), 5, drumBar + ' ' + drumBar);
  pat(4, 13, A2l, 0, bassBar('F2', 'F3', 'C3') + ' ' + bassBar('G2', 'G3', 'D3'), arpBar('F3', 'A3', 'C4', 'F4') + ' ' + arpBar('G3', 'B3', 'D4', 'G4'), 5, drumBar + ' ' + drumBar);
  pat(5, 13, A3l, 0, bassBar('C3', 'C4', 'G3') + ' ' + bassBar('A2', 'A3', 'E3'), arpBar('C4', 'E4', 'G4', 'C5') + ' ' + arpBar('A3', 'C4', 'E4', 'A4'), 5, drumBar + ' ' + drumBar);
  pat(14, 13, A3b, 0, bassBar('F2', 'F3', 'C3') + ' ' + bassBar('G2', 'G3', 'D3'), arpBar('F3', 'A3', 'C4', 'F4') + ' ' + arpBar('G3', 'B3', 'D4', 'G4'), 5, drumBar + ' ' + drumFill);
  // --- cave ---
  const C1l = 'A5 . . . . . E5 . . . C6 . . . . .  . . . . C6 . . . A5 . . . F5 . . .';
  const C2l = 'D5 . . . F5 . . . A5 . . . . . . .  E5 . . . G#5 . . . B5 . . . . . . .';
  pat(6, 17, C1l, 7, sustain('A2') + ' ' + sustain('F2'), arpBar('A3', 'C4', 'E4', 'A4') + ' ' + arpBar('F3', 'A3', 'C4', 'F4'), 8, 'k . . . . . . . k . . . . . h . . k . . . . . . . k . . . . . h .');
  pat(7, 17, C2l, 7, sustain('D3') + ' ' + sustain('E3'), arpBar('D4', 'F4', 'A4', 'D5') + ' ' + arpBar('E4', 'G#4', 'B4', 'E5'), 8, 'k . . . . . . . k . . . . . h . . k . . . . . . . k . . . h . h h');
  // --- night cliffs ---
  const N1l = 'D5 . F5 . A5 . F5 . D6 . . C6 . A5 . .  A#5 . . A5 . F5 . . G5 . A5 . A#5 . . .';
  const N2l = 'C6 . . A5 . F5 . . A5 . C6 . F6 . . .  E6 . D6 . C6 . G5 . E5 . G5 . C6 . . .';
  const N3l = 'A5 . D6 . F6 . D6 . A5 . . G5 . A5 . .  E6 . . C#6 . A5 . . E5 . A5 . C#6 . . .';
  const nb = (r, o) => [r, '.', r, '.', r, '.', o, '.', r, '.', r, '.', o, '.', r, '.'].join(' ');
  pat(8, 12, N1l, 9, nb('D3', 'D4') + ' ' + nb('A#2', 'A#3'), arp16('D4', 'F4', 'A4') + ' ' + arp16('A#3', 'D4', 'F4'), 5, drumBar + ' ' + drumBar);
  pat(9, 12, N2l, 9, nb('F2', 'F3') + ' ' + nb('C3', 'C4'), arp16('F4', 'A4', 'C5') + ' ' + arp16('E4', 'G4', 'C5'), 5, drumBar + ' ' + drumBar);
  pat(10, 12, N3l, 9, nb('D3', 'D4') + ' ' + nb('A2', 'A3'), arp16('D4', 'F4', 'A4') + ' ' + arp16('E4', 'A4', 'C#5'), 5, drumBar + ' ' + drumFill);
  // --- win + game over ---
  pat(11, 10, 'C5 . E5 . G5 . C6 . . . C6 . D6 . E6 .  G6 . . . . . E6 . C6 . . . . . . .', 10, 'C3 . C4 . C3 . C4 . G2 . G3 . G2 . G3 .  C3 . . . . . . . C3 . . . . . . .', arpBar('C4', 'E4', 'G4', 'C5') + ' ' + arpBar('E4', 'G4', 'C5', 'E5'), 5, 'k . h . s . h . k . h . s . s s  k . . . . . . . k . . . . . . .');
  pat(12, 18, 'E5 . . . D5 . . . C5 . . . A4 . . .  B4 . . . . . . . A4 . . . . . . .', 9, 'A2 . . . . . . . F2 . . . . . . .  E2 . . . . . . . A2 . . . . . . .', sustain('A3') + ' ' + sustain('E3'), 8, '. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .');
  b.pattern(13, { len: 1, speed: 1, ch: [] });
  const secs = [['TITLE', [0, 1]], ['OVER', [3, 4, 3, 5, 14]], ['CAVE', [6, 7]], ['NIGHT', [8, 9, 8, 10]], ['WIN', [11]], ['GAMEOVER', [12]]];
  const order = []; let consts = '';
  for (const [name, pats] of secs) {
    consts += `M_${name}=${order.length} `; order.push(...pats); consts += `M_${name}_END=${order.length} `; order.push(2);
  }
  b.order(order, 0);
  return consts + '\n';
}


//LUA-BEGIN
const LUA = String.raw`
-- FLOE HOPPER ------------------------------------------------------------------------------
FL={} ORIG={} SP={}
SOLID,HAZ,ICE,ONE,CRUM,SPRG=1,2,4,8,16,32
WW,WH,WATER=1024,256,232
state="title" st=0
cam={x=0,y=0,ty=0}
shake=0
E={} PT={} TT={} armed={}
score,fish,gems,lives,hi=0,0,0,3,0
tfish,tgems=0,0
combo,combot=0,0
ptime=0
sch=2
startx,starty=24,200
cp=nil
zone=1
SIGNS={
 {x=32,y=184,t="Z = JUMP"},
 {x=104,y=184,t="HOLD JUMP = HIGHER"},
 {x=176,y=184,t="X = BELLY SLIDE"},
 {x=200,y=184,t="ICE CRACKS - RUN!"},
 {x=272,y=184,t="SPRING UP!"},
 {x=336,y=192,t="ICE IS SLIPPERY"},
 {x=656,y=192,t="TUNNEL AHEAD: SLIDE"},
}

-- ===== helpers =====
function snd(n) sch=(sch==2) and 3 or 2 sfx(n,sch) end
function tx_(s,x,y,c) text(s,x+1,y+1,1) text(s,x,y,c) end
function ctext(s,y,c) tx_(s,64-textw(s)//2,y,c) end
function part(x,y,vx,vy,life,col,g)
  if #PT>160 then return end
  PT[#PT+1]={x=x,y=y,vx=vx,vy=vy,l=life,c=col,g=g or 0.08}
end
function burst(x,y,n,col,spd,life,g)
  for i=1,n do
    local a=rnd(6.283) local s=rnd(spd or 1.5)+0.3
    local c=col if type(col)=="table" then c=col[rndi(#col)] end
    part(x,y,cos(a)*s,sin(a)*s-0.5,(life or 20)+rnd(12),c,g)
  end
end
function tf(tx,ty)
  if tx<0 or tx>=128 then return 1 end
  if ty<0 or ty>=32 then return 0 end
  return FL[mget(tx,ty)] or 0
end
function aabb(ax,ay,aw,ah,bx,by,bw,bh) return ax<bx+bw and bx<ax+aw and ay<by+bh and by<ay+ah end

function movex(e,dx)
  e.x=e.x+dx
  local ty0,ty1=flr(e.y/8),flr((e.y+e.h-0.01)/8)
  if dx>0 then
    local tx=flr((e.x+e.w-0.01)/8)
    for ty=ty0,ty1 do if (tf(tx,ty)&1)~=0 then e.x=tx*8-e.w return true end end
  elseif dx<0 then
    local tx=flr(e.x/8)
    for ty=ty0,ty1 do if (tf(tx,ty)&1)~=0 then e.x=(tx+1)*8 return true end end
  end
  return false
end
function movey(e,dy)
  local oy=e.y+e.h
  e.y=e.y+dy
  local tx0,tx1=flr(e.x/8),flr((e.x+e.w-0.01)/8)
  if dy>=0 then
    local ty=flr((e.y+e.h)/8)
    for tx=tx0,tx1 do
      local f=tf(tx,ty)
      if (f&1)~=0 or ((f&8)~=0 and oy<=ty*8+0.01) then e.y=ty*8-e.h e.vy=0 return 1,tx0,tx1,ty end
    end
  else
    local ty=flr(e.y/8)
    for tx=tx0,tx1 do if (tf(tx,ty)&1)~=0 then e.y=(ty+1)*8 e.vy=0 return -1 end end
  end
  return 0
end
function headroom(p)
  -- is there room for the standing hitbox (12 high)?
  local bot=p.y+p.h
  local ty0,ty1=flr((bot-12)/8),flr((p.y-0.01)/8)
  for tx=flr(p.x/8),flr((p.x+p.w-0.01)/8) do
    for ty=ty0,ty1 do if (tf(tx,ty)&1)~=0 then return false end end
  end
  return true
end
function under(p,mask)
  local ty=flr((p.y+p.h+0.5)/8)
  local a=tf(flr((p.x+1)/8),ty) local b=tf(flr((p.x+p.w-1)/8),ty)
  return ((a|b)&mask)~=0
end

-- ===== big title logo (custom 5x7 letters) =====
GL={
 F={"#####","#....","#....","####.","#....","#....","#...."},
 L={"#....","#....","#....","#....","#....","#....","#####"},
 O={".###.","#...#","#...#","#...#","#...#","#...#",".###."},
 E={"#####","#....","#....","####.","#....","#....","#####"},
 H={"#...#","#...#","#...#","#####","#...#","#...#","#...#"},
 P={"####.","#...#","#...#","####.","#....","#....","#...."},
 R={"####.","#...#","#...#","####.","#.#..","#..#.","#...#"},
}
-- bake a logo word into the sprite sheet (x3 scale, outline + drop shadow) so drawing it is one sspr
function bake(s,sy,sc)
  local W=#s*6*sc-sc+8 local H=7*sc+8
  local function on(x,y)
    x=x-4 y=y-4
    if x<0 or y<0 then return false end
    local gx,gy=x//sc,y//sc
    if gy>6 then return false end
    local g=GL[s:sub(gx//6+1,gx//6+1)]
    local cx=gx%6
    return g~=nil and cx<5 and g[gy+1]:sub(cx+1,cx+1)=="#"
  end
  for y=0,H-1 do for x=0,W-1 do
    local c=0
    if on(x,y) then c=((y-4)//sc>=4) and 8 or 9
    elseif on(x-1,y) or on(x+1,y) or on(x,y-1) or on(x,y+1) then c=6
    elseif on(x-2,y-2) or on(x-1,y-1) or on(x-2,y-1) or on(x-1,y-2) then c=1 end
    if c~=0 then sset(x,sy+y,c) end
  end end
  return W,H
end

-- ===== world loading =====
function init()
  for t=0,255 do FL[t]=fget(t) end
  hi=dget(0)
  for ty=0,31 do for tx=0,127 do
    local t=mget(tx,ty)
    if t>=224 then SP[#SP+1]={t,tx,ty} mset(tx,ty,0)
    elseif t>0 then ORIG[ty*128+tx]=t end
  end end
  tfish,tgems=0,0
  for _,s in ipairs(SP) do if s[1]==224 then tfish=tfish+1 elseif s[1]==225 then tgems=tgems+1 end end
  spawn_player(startx,starty)
  LW1,LH1=bake("FLOE",64,3) LW2,LH2=bake("HOPPER",93,3)
  cam.x=0 cam.y=96
  music(M_TITLE)
  mus_loop,mus_start,mus_stop=true,M_TITLE,M_TITLE_END
end

function load_world()
  for ty=0,31 do for tx=0,127 do
    local o=ORIG[ty*128+tx] or 0
    if mget(tx,ty)~=o then mset(tx,ty,o) end
  end end
  E,PT,TT,armed={},{},{},{}
  local hs,he,vs,ve={},{},{},{}
  for _,s in ipairs(SP) do
    local t,tx,ty=s[1],s[2],s[3]
    local x,y=tx*8,ty*8
    if t==224 then E[#E+1]={k="fish",x=x,y=y,ph=rnd(6)}
    elseif t==225 then E[#E+1]={k="gem",x=x,y=y,ph=rnd(6)}
    elseif t==226 then E[#E+1]={k="heart",x=x,y=y,ph=rnd(6)}
    elseif t==227 then E[#E+1]={k="crab",x=x+0.5,y=y+2,w=7,h=6,vx=(chance(0.5) and 0.35 or -0.35),vy=0,f=0}
    elseif t==228 then E[#E+1]={k="seal",x=x-3,y=y+1,w=14,h=7,vx=0,vy=0,dir=-1,cd=rndi(30,90),air=false}
    elseif t==229 then E[#E+1]={k="spawner",x=x,y=y,cd=0}
    elseif t==231 then E[#E+1]={k="gull",x=x,y=y,bx=x,by=y,w=7,h=5,ph=rnd(6),dir=1}
    elseif t==232 then E[#E+1]={k="icicle",x=x+2,y=y,w=4,h=7,s=0,t=0,vy=0,y0=y}
    elseif t==233 then hs[#hs+1]={tx,ty}
    elseif t==234 then he[#he+1]={tx,ty}
    elseif t==235 then vs[#vs+1]={tx,ty}
    elseif t==236 then ve[#ve+1]={tx,ty}
    elseif t==237 then E[#E+1]={k="cp",x=x,y=y,on=false}
    elseif t==238 then E[#E+1]={k="goal",x=x,y=y}
    elseif t==239 then startx,starty=x+4,y+8 end
  end
  for i,a in ipairs(hs) do local b=he[i]
    E[#E+1]={k="plat",x=a[1]*8,y=a[2]*8,w=16,h=5,ax=0,lo=a[1]*8,hi=b[1]*8,dir=1,sp=0.45,dx=0,dy=0}
  end
  for i,a in ipairs(vs) do local b=ve[i]
    E[#E+1]={k="plat",x=a[1]*8,y=a[2]*8+2,w=16,h=5,ax=1,lo=b[2]*8,hi=a[2]*8+2,dir=1,sp=0.4,dx=0,dy=0}
  end
end

function new_game()
  score,fish,gems,lives=0,0,0,3
  ptime=0 combo=0 combot=0 cp=nil
  load_world()
  spawn_player(startx,starty)
  cam_update(true)
  state="play" st=0
  play_zone_music(true)
end

function spawn_player(x,y)
  P={x=x-3,y=y-12,w=6,h=12,vx=0,vy=0,face=1,ground=false,coyote=0,jbuf=0,slide=false,scd=0,inv=0,hp=3,
     anim=0,dead=false,dt=0,jumping=false,riding=nil,pb=y,sq=0,water=false}
end
function respawn()
  local x,y=startx,starty
  if cp then x,y=cp.x+4,cp.y+8 end
  spawn_player(x,y) P.inv=90
  cam_update(true)
end

-- ===== music zones =====
function zone_of(p)
  local tx=flr((p.x+3)/8)
  if tx>=101 or (tx>=93 and p.y<70) then return 4 end
  if tx>=70 and tx<=100 then return 3 end
  return 1
end
function play_zone_music(force)
  local z=zone_of(P)
  if z==zone and not force then return end
  zone=z
  if z==1 then mus_start,mus_stop=M_OVER,M_OVER_END
  elseif z==3 then mus_start,mus_stop=M_CAVE,M_CAVE_END
  else mus_start,mus_stop=M_NIGHT,M_NIGHT_END end
  mus_loop=true
  music(mus_start,400)
end
function music_poll()
  if mus_stop and musicpos()==mus_stop then
    if mus_loop then music(mus_start) else music(-1) mus_stop=nil end
  end
end
function jingle(a,b) mus_start,mus_stop,mus_loop=a,b,false music(a) end

-- ===== player =====
function start_slide(p,dir)
  p.slide=true p.y=p.y+7 p.h=5
  local s=max(abs(p.vx)+0.7,1.9)
  p.vx=s*(dir~=0 and dir or p.face)
  p.face=sgn(p.vx)
  snd(2) burst(p.x+3,p.y+p.h,5,{9,8},0.8,14,0.02)
end
function end_slide(p) p.slide=false p.y=p.y-7 p.h=12 p.scd=12 end

function hurt(srcx)
  local p=P
  if p.inv>0 or p.dead then return end
  p.hp=p.hp-1
  if p.hp<=0 then kill_player() return end
  if p.slide and headroom(p) then end_slide(p) end
  p.inv=100 p.vy=-2.6 p.vx=((p.x+3)<srcx) and -1.6 or 1.6
  p.ground=false shake=6 snd(10)
  burst(p.x+3,p.y+6,8,{12,13,9},1.6,18)
end
function kill_player(water)
  local p=P
  if p.dead then return end
  p.dead=true p.dt=0 lives=lives-1 p.vx=0 p.vy=-3.2 p.slide=false p.h=12
  if water then p.water=true p.vy=0 snd(19)
    burst(p.x+3,WATER,14,{8,9,7},1.8,24,0.12)
  else snd(11) shake=8 burst(p.x+3,p.y+6,14,{12,13,9,10},2,26) end
  music(-1)
end
function game_over()
  state="over" st=0
  if score>hi then hi=score dset(0,hi) end
  jingle(M_GAMEOVER,M_GAMEOVER_END)
end
function win_level()
  state="win" st=0
  local secs=flr(ptime/60)
  bonus=max(0,240-secs)*5+lives*200
  score=score+500+bonus
  newbest=false
  if score>hi then hi=score dset(0,hi) newbest=true end
  jingle(M_WIN,M_WIN_END) snd(14)
  P.vx=0
  for i=1,50 do part(cam.x+rnd(128),cam.y-rnd(40),rnd(1)-0.5,rnd(1)+0.3,200,({12,10,7,9,13,5})[rndi(6)],0.01) end
end
function add_fish()
  fish=fish+1 score=score+10
  combot=45 combo=combo+1
  snd(3+min(combo-1,4))
  if fish%40==0 then lives=lives+1 snd(14) msg={"1UP!",90} end
end

function player_update()
  local p=P
  if p.dead then
    p.dt=p.dt+1 p.vy=min(p.vy+0.2,4)
    if not p.water then p.y=p.y+p.vy p.x=p.x+p.vx end
    if p.dt==80 then if lives<0 then game_over() else respawn() play_zone_music(true) end end
    return
  end
  local rp=p.riding
  if rp then movex(p,rp.dx) p.y=rp.y-p.h end
  p.riding=nil
  if p.inv>0 then p.inv=p.inv-1 end
  p.pb=p.y+p.h
  local dir=0
  if btn(LEFT) then dir=dir-1 end
  if btn(RIGHT) then dir=dir+1 end
  local dn=btn(DOWN) or btn(BTN_B)
  local ice=p.ground and under(p,ICE)
  if btnp(BTN_A) then p.jbuf=6 elseif p.jbuf>0 then p.jbuf=p.jbuf-1 end
  if p.ground then p.coyote=6 elseif p.coyote>0 then p.coyote=p.coyote-1 end
  if p.scd>0 then p.scd=p.scd-1 end
  -- slide state
  if p.slide then
    if (not dn) or abs(p.vx)<0.25 then
      if headroom(p) then end_slide(p) elseif abs(p.vx)<0.5 and dir~=0 then p.vx=dir*0.6 end
    end
    if not p.ground then if headroom(p) then end_slide(p) end end
  elseif dn and p.ground and p.scd<=0 and (abs(p.vx)>0.4 or dir~=0) then
    start_slide(p,dir)
  end
  -- horizontal
  if p.slide then
    local fr=ice and 0.004 or 0.014
    p.vx=p.vx-sgn(p.vx)*min(abs(p.vx),fr)
    if p.ground and chance(0.5) then part(p.x+3-p.face*3,p.y+p.h-1,-p.face*0.3,-0.2,12,ice and 8 or 9,0.01) end
  else
    local acc,fr,top=0.14,0.16,1.35
    if ice then acc,fr=0.035,0.012 end
    if not p.ground then acc,fr=0.10,0.015 end
    if dir~=0 then
      p.face=dir
      local a=acc
      if p.vx*dir<0 and p.ground and not ice then a=acc*2.2 end
      if p.vx*dir<top then p.vx=min(top,p.vx*dir+a)*dir
      elseif p.ground and not ice then p.vx=p.vx*0.96 end
    else
      p.vx=p.vx-sgn(p.vx)*min(abs(p.vx),fr)
    end
  end
  -- jump
  if p.jbuf>0 and p.coyote>0 and ((not p.slide) or headroom(p)) then
    if p.slide then end_slide(p) end
    p.vy=-4.3 p.ground=false p.coyote=0 p.jbuf=0 p.jumping=true
    snd(0) burst(p.x+3,p.y+p.h,4,{9,8},0.7,12,0.02)
  end
  local g=0.28
  if btn(BTN_A) and abs(p.vy)<1 then g=0.2 end
  p.vy=min(p.vy+g,4.2)
  if p.vy<-1.2 and p.jumping and not btn(BTN_A) then p.vy=p.vy*0.5 end
  local vyb=p.vy
  if movex(p,p.vx) then
    if p.slide and abs(p.vx)>1.2 then shake=4 snd(21) burst(p.x+3+p.face*3,p.y+3,6,{9,8,15},1.2,14) end
    p.vx=0
  end
  local r,tx0,tx1,ty=movey(p,p.vy)
  local landed=(r==1)
  -- moving platforms
  if not landed and p.vy>=0 then
    for i=1,#E do local e=E[i]
      if e.k=="plat" and p.x+p.w>e.x+1 and p.x<e.x+e.w-1 and p.pb<=e.y-e.dy+5 and p.y+p.h>=e.y and p.y+p.h<=e.y+9 then
        p.y=e.y-p.h p.vy=0 landed=true p.riding=e
        break
      end
    end
  end
  if landed then
    if not p.ground and vyb>1.5 then burst(p.x+3,p.y+p.h,4,{9,8},0.8,10,0.02) snd(1) p.sq=6 end
    p.jumping=false
    if ty then
      for tx=tx0,tx1 do
        local f=tf(tx,ty)
        if (f&SPRG)~=0 then
          p.vy=btn(BTN_A) and -7 or -6.2 landed=false p.jumping=btn(BTN_A)
          mset(tx,ty,13) TT[#TT+1]={x=tx,y=ty,t=9,id=12}
          snd(12) burst(tx*8+4,ty*8+2,6,{10,11,9},1.2,14)
        elseif (f&CRUM)~=0 and not armed[ty*128+tx] then
          armed[ty*128+tx]=true
          TT[#TT+1]={x=tx,y=ty,t=24,id=11,fx=1,k=15}
        end
      end
    end
  end
  p.ground=landed
  if p.slide==false and p.ground then p.anim=p.anim+abs(p.vx)*0.18 end
  -- hazards
  local x0,x1=flr((p.x+1)/8),flr((p.x+p.w-1)/8)
  local y0,y1=flr((p.y+1)/8),flr((p.y+p.h-1)/8)
  for ty2=y0,y1 do for tx2=x0,x1 do
    local t=mget(tx2,ty2)
    if t==9 or t==15 then
      local hy=(t==9) and ty2*8+3 or ty2*8
      if p.y+p.h-1>hy and p.y+1<hy+5 then hurt(tx2*8+4) end
    end
  end end
  if p.y+p.h>WATER+5 then kill_player(true) end
  if combot>0 then combot=combot-1 else combo=0 end
end

-- ===== tile timers (crumble / spring / respawn) =====
function tiles_update()
  for i=#TT,1,-1 do
    local t=TT[i]
    t.t=t.t-1
    if t.t<=0 then
      if t.fx==1 then
        -- cracked -> gone
        mset(t.x,t.y,0) snd(15) burst(t.x*8+4,t.y*8+4,10,{8,7,9},1.3,22,0.12)
        t.id=10 t.t=260 t.fx=2 t.k=nil
      elseif t.fx==2 then
        local p=P
        if aabb(p.x,p.y,p.w,p.h,t.x*8,t.y*8,8,8) then t.t=20
        else mset(t.x,t.y,10) armed[t.y*128+t.x]=nil table.remove(TT,i) burst(t.x*8+4,t.y*8+4,4,{9,8},0.6,12,0) end
      else
        mset(t.x,t.y,t.id) table.remove(TT,i)
      end
    elseif t.k and t.t==12 and t.fx==1 then
      -- visual: cracked sprite shortly before breaking
      mset(t.x,t.y,11)
    end
  end
end

-- ===== entities =====
function kill_enemy(e,stomp)
  e.dead=true score=score+50 snd(9)
  local cx,cy=e.x+e.w/2,e.y+e.h/2
  burst(cx,cy,10,(e.k=="crab") and {12,13,9} or {15,8,9},1.6,18)
  part(cx,cy-4,0,-0.6,22,10,0)
end
function ents_update()
  local cl,cr=cam.x-56,cam.x+184
  local p=P
  for i=#E,1,-1 do
    local e=E[i]
    if e.dead then table.remove(E,i) else
      local act=e.x>cl and e.x<cr
      e.act=act
      local k=e.k
      if k=="plat" then
        if act or p.riding==e then
          local ox,oy=e.x,e.y
          if e.ax==0 then e.x=e.x+e.dir*e.sp if e.x>=e.hi then e.x=e.hi e.dir=-1 elseif e.x<=e.lo then e.x=e.lo e.dir=1 end
          else e.y=e.y+e.dir*e.sp if e.y>=e.hi then e.y=e.hi e.dir=-1 elseif e.y<=e.lo then e.y=e.lo e.dir=1 end end
          e.dx,e.dy=e.x-ox,e.y-oy
        else e.dx,e.dy=0,0 end
      elseif act then
        if k=="crab" then
          e.vy=min(e.vy+0.2,3)
          if movex(e,e.vx) then e.vx=-e.vx end
          local r=movey(e,e.vy)
          if r==1 then
            local ahead=(e.vx>0) and (e.x+e.w+1) or (e.x-1)
            if (tf(flr(ahead/8),flr((e.y+e.h+1)/8))&9)==0 then e.vx=-e.vx end
          end
          e.f=e.f+abs(e.vx)*0.25
        elseif k=="seal" then
          e.vy=min(e.vy+0.2,3)
          if e.air then
            movex(e,e.vx)
            local r=movey(e,e.vy)
            if r==1 then e.air=false e.vx=0 e.cd=rndi(50,90) burst(e.x+7,e.y+7,3,{9,8},0.6,10,0.02) end
          else
            movey(e,0.3)
            e.cd=e.cd-1
            local dx=(p.x+3)-(e.x+7)
            if abs(dx)<90 then e.dir=sgn(dx) end
            if e.cd<=0 and abs(dx)<80 and abs(p.y-e.y)<50 then
              e.vx=e.dir*1.15 e.vy=-3.0 e.air=true snd(17)
            end
          end
        elseif k=="gull" then
          e.ph=e.ph+0.03
          local ox=e.x
          e.x=e.bx+sin(e.ph)*30
          e.y=e.by+sin(e.ph*2.3)*5
          e.dir=(e.x>ox) and 1 or -1
        elseif k=="spawner" then
          e.cd=e.cd-1
          if e.cd<=0 and (not e.ball or e.ball.dead) then
            e.ball={k="ball",x=e.x,y=e.y,w=7,h=7,vx=0.7,vy=0,rot=0}
            E[#E+1]=e.ball e.cd=150
          end
        elseif k=="ball" then
          e.vy=min(e.vy+0.22,3.5)
          if movex(e,e.vx) then e.dead=true burst(e.x+4,e.y+4,8,{9,8,15},1.5,16) snd(16) end
          movey(e,e.vy)
          e.rot=e.rot+0.25
          if e.y>WATER then e.dead=true burst(e.x+4,WATER,6,{8,9},1.4,16) end
        elseif k=="icicle" then
          if e.s==0 then
            if abs(p.x+3-(e.x+2))<14 and p.y>e.y and p.y-e.y<130 then e.s=1 e.t=22 end
          elseif e.s==1 then
            e.t=e.t-1
            if e.t<=0 then e.s=2 end
          else
            e.vy=min(e.vy+0.25,4)
            e.y=e.y+e.vy
            if (tf(flr((e.x+2)/8),flr((e.y+e.h)/8))&1)~=0 then
              e.dead=true snd(16) burst(e.x+2,e.y+e.h,10,{8,9,7},1.5,20,0.1)
            end
          end
        end
      end
    end
  end
end

function ents_vs_player()
  local p=P
  if p.dead then return end
  local pcx,pcy=p.x+p.w/2,p.y+p.h/2
  for i=1,#E do
    local e=E[i]
    if not e.dead and e.act then
      local k=e.k
      if k=="fish" then
        if abs(e.x+4-pcx)<8 and abs(e.y+4-pcy)<10 then e.dead=true add_fish() burst(e.x+4,e.y+4,5,{10,9,7},1,14,0.02) end
      elseif k=="gem" then
        if abs(e.x+4-pcx)<8 and abs(e.y+4-pcy)<10 then
          e.dead=true gems=gems+1 score=score+100 snd(8)
          burst(e.x+4,e.y+4,16,{8,9,7,13},2,26,0.03)
        end
      elseif k=="heart" then
        if abs(e.x+4-pcx)<8 and abs(e.y+4-pcy)<10 then
          e.dead=true snd(20) p.hp=min(3,p.hp+1) burst(e.x+4,e.y+4,10,{12,13,9},1.2,20,0.02)
        end
      elseif k=="cp" then
        if not e.on and abs(e.x+4-pcx)<12 and abs(e.y-pcy)<20 then
          e.on=true cp={x=e.x,y=e.y} snd(13) burst(e.x+4,e.y-4,14,{10,11,9},1.6,26,0.03)
        end
      elseif k=="goal" then
        if abs(e.x+8-pcx)<14 and abs(e.y-pcy)<18 and state=="play" then win_level() end
      elseif k=="crab" or k=="seal" or k=="gull" then
        if aabb(p.x,p.y,p.w,p.h,e.x,e.y,e.w,e.h) then
          if p.slide then kill_enemy(e)
          elseif p.vy>0.3 and p.pb<=e.y+4 then
            kill_enemy(e) p.vy=btn(BTN_A) and -4.6 or -3.2 p.jumping=btn(BTN_A) p.coyote=0
          else hurt(e.x+e.w/2) end
        end
      elseif k=="ball" then
        if aabb(p.x,p.y,p.w,p.h,e.x,e.y,e.w,e.h) then hurt(e.x+3) end
      elseif k=="icicle" and e.s==2 then
        if aabb(p.x,p.y,p.w,p.h,e.x,e.y,e.w,e.h) then hurt(e.x+2) e.dead=true burst(e.x+2,e.y+6,8,{8,9},1.3,18) snd(16) end
      end
    end
  end
end

function particles_update()
  for i=#PT,1,-1 do
    local q=PT[i]
    q.x=q.x+q.vx q.y=q.y+q.vy q.vy=q.vy+q.g q.l=q.l-1
    if q.l<=0 then PT[i]=PT[#PT] PT[#PT]=nil end
  end
end

function cam_update(snap)
  local p=P
  local tx=p.x+3-64+p.face*16+p.vx*6
  if snap or p.ground or p.y+p.h>cam.y+108 or p.y+p.h<cam.y+30 then cam.ty=p.y+p.h-78 end
  if snap then cam.x,cam.y=tx,cam.ty
  else cam.x=cam.x+(tx-cam.x)*0.1 cam.y=cam.y+(cam.ty-cam.y)*0.1 end
  cam.x=clamp(cam.x,0,WW-128) cam.y=clamp(cam.y,0,WH-128)
end

-- ===== update =====
function update()
  music_poll()
  st=st+1
  if state=="title" then
    cam.x=(st*0.5)%240 cam.y=96
    if btnp(BTN_A) or btnp(START) then snd(18) new_game() end
  elseif state=="play" then
    if btnp(START) then state="pause" snd(23) music(-1) return end
    ptime=ptime+1
    tiles_update()
    ents_update()
    player_update()
    ents_vs_player()
    particles_update()
    cam_update(false)
    if shake>0 then shake=shake-1 end
    if st%30==0 and not P.dead then play_zone_music(false) end
    if msg then msg[2]=msg[2]-1 if msg[2]<=0 then msg=nil end end
  elseif state=="pause" then
    if btnp(START) then state="play" snd(23) play_zone_music(true) end
  elseif state=="over" then
    particles_update()
    if st>60 and (btnp(BTN_A) or btnp(START)) then snd(18) state="title" st=0 cam.y=96 jingle(M_TITLE,M_TITLE_END) mus_loop=true end
  elseif state=="win" then
    particles_update()
    if st%4==0 and st<300 then part(cam.x+rnd(128),cam.y-4,rnd(1)-0.5,rnd(1)+0.3,160,({12,10,7,9,13,5})[rndi(6)],0.01) end
    if st>150 and (btnp(BTN_A) or btnp(START)) then snd(18) state="title" st=0 cam.y=96 jingle(M_TITLE,M_TITLE_END) mus_loop=true end
  end
end

-- ===== drawing: backgrounds =====
SETS={ {6,7,7,7,8,8,8,9}, {1,1,2,2,13,13,11,10}, {0,0,1,1,1,2,2,3} }
MTN_FAR={15,2,1} CAP_FAR={9,13,3}
MTN_NEAR={7,15,2} CAP_NEAR={9,10,15}
function skyu(cx)
  local t=(cx+64)/8
  if t<24 then return 0 elseif t<60 then return (t-24)/36 elseif t<88 then return 1 end
  return min(2,1+(t-88)/20)
end
function ridge(wx,s) return 8+22*(1-abs(sin(wx*0.02*s+1)))^1.6+5*sin(wx*0.09*s) end
function draw_sky(cx,cy)
  local u=skyu(cx)
  local oy=(114-cy)*0.3
  for k=0,7 do
    local uu=u+(k-3.5)*0.05
    local i=min(3,flr(clamp(uu,0,2))+1)
    local y0=oy+k*13
    local y1=y0+13
    if k==0 then y0=-4 end
    if k==7 then y1=128 end
    rectf(0,y0,128,y1-y0,SETS[i][k+1])
  end
  local ui=flr(clamp(u+0.5,0,2.999))+1
  local t=time()
  -- stars + aurora at night
  if u>1.2 then
    for i=1,26 do
      local sx,sy=(i*53)%128,(i*37)%60+oy*0.5
      if (flr(t*2+i)%5)~=0 then px(sx,sy,(i%3==0) and 8 or 9) end
    end
  end
  if u>1.35 then
    for x=0,127,3 do
      local wx=x+cx*0.1
      local y1=14+sin(wx*0.045+t*0.7)*8+sin(wx*0.11+t*0.4)*4+oy*0.3
      local h=18+sin(wx*0.07+t*0.5)*7
      rectf(x,y1-5,3,5,2)
      rectf(x,y1,3,h*0.5,3)
      rectf(x,y1+h*0.5,3,h*0.35,4)
      rectf(x,y1+h*0.85,3,3,5)
    end
  end
  if u<1.1 then
    -- sun / moon glow
    local sx,sy=112-cx*0.02,22+oy+u*50
    circf(sx,sy,7,(u<0.5) and 10 or 11) circf(sx-1,sy-1,4,(u<0.5) and 9 or 10)
    for i=0,3 do
      local cxx=(i*61-cx*0.12)%190-30
      local cyy=14+(i*17)%30+oy
      circf(cxx,cyy,5,(u<0.6) and 9 or 13) circf(cxx+6,cyy+1,4,(u<0.6) and 9 or 13) circf(cxx-6,cyy+2,3,(u<0.6) and 9 or 13)
      rectf(cxx-7,cyy+3,16,2,(u<0.6) and 8 or 11)
    end
  else
    local mx,my=24-cx*0.02,18+oy*0.6
    if u>1.3 then circf(mx+80,my,6,9) circf(mx+82,my-1,5,1) end
  end
  -- far mountains
  local base=84+(114-cy)*0.25
  local cf,cp_=MTN_FAR[ui],CAP_FAR[ui]
  for x=0,127,2 do
    local h=ridge(x+cx*0.12,1)+6
    rectf(x,base-h,2,h+60,cf)
    if h>24 then rectf(x,base-h,2,min(5,(h-24)*0.8+2),cp_) end
  end
  -- near hills
  base=96+(114-cy)*0.45
  cf,cp_=MTN_NEAR[ui],CAP_NEAR[ui]
  for x=0,127,2 do
    local h=ridge(x+cx*0.3+300,0.7)*0.8-2
    rectf(x,base-h,2,h+60,cf)
    rectf(x,base-h,2,2,cp_)
  end
end
function draw_snow(cx,cy)
  local t=time()
  for i=1,34 do
    local x=(i*37+t*(6+i%5)*0.7-cx*(0.4+(i%4)*0.12))%132-2
    local y=(i*71+t*(14+i%7*3)-cy*0.3)%132-2
    px(x,y,(i%3==0) and 8 or 9)
  end
end
function draw_water(cx,u)
  local c1,c2=6,7
  if u>0.6 then c1,c2=2,13 end
  if u>1.4 then c1,c2=1,3 end
  rectf(cx,WATER,128,WH-WATER,c1)
  local t=time()
  for x=cx-(cx%4),cx+128,4 do
    local y=WATER+flr(sin(x*0.2+t*2)*1.2)
    rectf(x,y,4,1,c2)
    rectf(x+2,y+5,3,1,c2)
  end
end

-- ===== drawing: entities =====
function draw_hero(p)
  local cx=flr(p.x+p.w/2)
  local bot=flr(p.y+p.h)
  local fx=p.face<0
  if p.inv>0 and (p.inv//4)%2==0 and not p.dead then return end
  local function body(ox,oy)
    if p.slide then spr(40,cx-8+ox,bot-8+oy,2,1,fx)
    else
      local n=32
      if p.dead then n=37
      elseif p.inv>85 then n=37
      elseif not p.ground then n=(p.vy<0) and 35 or 36
      elseif abs(p.vx)>0.15 then n=33+flr(p.anim)%2
      elseif (st//90)%6==5 and st%90<8 then n=38 end
      local sq=0
      spr(n,cx-4+ox,bot-16+oy+sq,1,2,fx)
    end
  end
  for c=1,15 do pal(c,0) end
  body(1,0) body(-1,0) body(0,1) body(0,-1)
  pal()
  body(0,0)
end
function draw_ents()
  local t=time()
  for i=1,#E do
    local e=E[i]
    local k=e.k
    if e.x>cam.x-24 and e.x<cam.x+150 then
      if k=="plat" then spr(116,e.x,e.y,2,1)
      elseif k=="fish" then spr(24+flr(t*5+e.ph)%2,e.x,e.y+sin(t*3+e.ph)*1.5)
      elseif k=="gem" then
        spr(26+flr(t*4)%2,e.x,e.y+sin(t*2+e.ph)*1.2)
        if flr(t*10+e.ph)%9==0 then px(e.x+rndi(0,7),e.y+rndi(0,7),9) end
      elseif k=="heart" then spr(28,e.x,e.y+sin(t*3+e.ph)*1.5)
      elseif k=="crab" then spr(42+flr(e.f)%2,e.x-0.5,e.y-2,1,1,e.vx<0)
      elseif k=="seal" then spr(e.air and 58 or 56,e.x-1,e.y-1,2,1,e.dir<0)
      elseif k=="gull" then
        if e.x>560 and e.x<800 then for _,c in ipairs({9,8,10}) do pal(c,(c==10) and 12 or 2) end end
        spr(60+flr(t*7+e.ph)%2,e.x-1,e.y-1,1,1,e.dir<0)
        pal()
      elseif k=="ball" then spr(29+flr(e.rot)%2,e.x-0.5,e.y-1)
      elseif k=="icicle" then
        local ox=(e.s==1) and rndi(-1,1) or 0
        spr(31,e.x-2+ox,e.y)
      elseif k=="cp" then spr(e.on and 71 or 70,e.x,e.y-8,1,2)
      elseif k=="goal" then
        spr(66,e.x-4,e.y-8,2,2)
        local fx=e.x+3
        line(fx,e.y-8,fx,e.y-22,14)
        for j=0,5 do rectf(fx+1+j,e.y-22+j*0.5+sin(t*5+j*0.6)*1,1,5-j*0.7,12) end
      end
    end
  end
end
function draw_signs()
  for _,s in ipairs(SIGNS) do
    if s.x>cam.x-60 and s.x<cam.x+128 then
      spr(20,s.x,s.y)
      local px_=abs((P.x+3)-(s.x+4))
      if px_<30 and state=="play" then
        local w=textw(s.t)
        rectf(s.x+4-w/2-2,s.y-26,w+4,8,1)
        text(s.t,s.x+4-w/2,s.y-24,9)
      end
    end
  end
end

function draw_world()
  local sx,sy=0,0
  if shake>0 then sx=rndi(-shake,shake)//2 sy=rndi(-shake,shake)//2 end
  local cx,cy=flr(cam.x)+sx,flr(cam.y)+sy
  draw_sky(cx,cy)
  draw_snow(cx,cy)
  camera(cx,cy)
  draw_water(cx,skyu(cx))
  map(cx//8,cy//8,(cx//8)*8,(cy//8)*8,17,17)
  draw_signs()
  draw_ents()
  if P and state~="title" then draw_hero(P) end
  for i=1,#PT do local q=PT[i] rectf(q.x,q.y,(q.l>6) and 2 or 1,(q.l>6) and 2 or 1,q.c) end
  camera()
end

function draw_hud()
  for i=1,3 do spr((P.hp>=i) and 112 or 113,2+(i-1)*9,1) end
  spr(115,48,1) tx_(fish,58,2,10)
  spr(26,76,1) tx_(gems.."/"..tgems,86,2,8)
  spr(114,108,1) tx_("x"..max(lives,0),117,2,9)
  tx_(score,2,10,9)
  if msg then ctext(msg[1],40,10) end
end

function panel(x,y,w,h)
  rectf(x,y,w,h,1) rect(x,y,w,h,8) rect(x+1,y+1,w-2,h-2,6)
end

function draw()
  if state=="title" then
    draw_world()
    local t=time()
    -- runner
    local rx=(st*1.2)%180-24
    local ground=192-cam.y
    spr(33+flr(st/6)%2,rx,ground-16,1,2)
    -- logo
    local bob=sin(t*2)*1.5
    rectf(6,4,116,63,1) rect(6,4,116,63,6) rect(7,5,114,61,2)
    sspr(0,64,LW1,LH1,64-LW1//2,6+bob)
    sspr(0,93,LW2,LH2,64-LW2//2,30+bob)
    ctext("AN ARCTIC ADVENTURE",57,8)
    if hi>0 then ctext("BEST "..hi,70,10) end
    rectf(0,97,128,31,1) rect(0,97,128,1,6)
    if (st//30)%2==0 then ctext("PRESS Z OR ENTER",100,10) end
    ctext("ARROWS MOVE  Z JUMP",110,9)
    ctext("X OR DOWN: BELLY SLIDE",117,8)
    return
  end
  draw_world()
  if state=="play" or state=="pause" then draw_hud() end
  if state=="pause" then
    panel(32,50,64,28) ctext("PAUSED",56,10) ctext("START TO RESUME",67,9)
  elseif state=="over" then
    panel(22,34,84,60)
    ctext("GAME OVER",42,12)
    ctext("SCORE "..score,56,9)
    ctext("BEST "..hi,66,10)
    ctext("FISH "..fish.."/"..tfish,76,8)
    if st>60 and (st//30)%2==0 then ctext("PRESS Z",86,9) end
  elseif state=="win" then
    if st>40 then
      panel(14,20,100,86)
      ctext("COURSE CLEAR!",29,10)
      spr(33+flr(st/8)%2,60,40-abs(sin(st*0.12))*6,1,2)
      ctext("FISH  "..fish.."/"..tfish,53,9)
      ctext("GEMS  "..gems.."/"..tgems,60,8)
      local s=flr(ptime/60)
      ctext("TIME  "..(s//60)..":"..string.format("%02d",s%60),67,9)
      ctext("BONUS "..bonus,74,9)
      ctext("SCORE "..score,83,10)
      if newbest then ctext("NEW BEST!",92,12) else ctext("BEST "..hi,92,7) end
      if st>150 and (st//30)%2==0 then ctext("PRESS Z",96,9) end
    end
  end
end
`;
//LUA-END

export function buildPlatformer() {
  const b = new CartBuilder({ title: 'Floe Hopper', author: 'Penguin Suite', description: 'Hop, slide and flap across a scrolling arctic world.' });
  art(b);
  level(b);
  sounds(b);
  b.code(music(b) + LUA);
  return b.build();
}
