/**
 * Tile art of the sundries (16 x 16 each). `sundryTileRecipes()` plugs into textures/recipes.js; `SUNDRY_CUTOUT` and `SUNDRY_BLEND` join the
 * alpha sets of textures.js.
 *
 * Colour rule (owner msg 81: added blocks must not clash): every tile starts from a colour of a family the world already has. Iron is the
 * cool grey of the forge and cage bars, wood is the oak plank brown, stone the warm grey, copper the ore's orange going to a muted sea green,
 * brass the lantern gold. Strong colours appear only as small accents (a map's blue coast, the glaze motifs, the glow of a rod).
 */
import {N, noise, tones, surface, OCT_FINE} from "../textures/core.js";
import {planks} from "../textures/wood.js";
import {rock, dirt} from "../textures/ground.js";
import {hex, mix} from "../textures/color.js";
import {COPPER_STAGES, GLAZE_COLOURS, HEADS} from "./catalog.js";

export const SUNDRY_CUTOUT = new Set(["glimmer_lichen"]);
export const SUNDRY_BLEND = new Set(["tinted_glass", "jelly_block", "syrup_block"]);

/** Base colours (see the colour rule above). */
const IRON = [74, 77, 85], IRON_DARK = [52, 54, 60], OAK = [160, 122, 78], DARK_OAK = [108, 90, 74], STONE = [142, 140, 136], GRIT = [150, 146, 136];
const BRASS = [201, 162, 74], EARTH = [154, 122, 82], DRIP = [138, 128, 116], HUSH = [37, 67, 63], HUSH_GLOW = [110, 200, 190];
/** Colour of sand packed by feet (a shade darker than sand). Invented, not approved by owner. */
const TRODDEN_SAND = [201, 183, 132];
const LICHEN = [127, 208, 176], CHIME = [138, 106, 200], TINT = [74, 58, 92], SKY = [159, 224, 255], TIDE = [74, 176, 200], ROD = [244, 240, 230];
const PARCHMENT = [222, 204, 160], INK = [92, 70, 52], SEA_INK = [80, 120, 170], FEATHER = [232, 228, 218], HUMUS = [72, 54, 38], LEAF_BIT = [96, 140, 70];
const JELLY = [122, 208, 138], SYRUP = [216, 154, 58];
/** Copper: the bright metal of each age and the green that takes it over (share of the face that is green, by age). */
const COPPER = [201, 122, 78], VERDIGRIS = [95, 160, 142], GREEN_SHARE = [0, 0.25, 0.6, 0.95];
/** Glaze colours (the dye family of the plaster blocks) and the pale glaze ground under the motif. */
const GLAZE_RGB = {white: [150, 172, 198], gray: [132, 134, 138], black: [58, 58, 64], red: [178, 72, 62], orange: [210, 128, 60], yellow: [222, 186, 72], green: [96, 150, 84],
  teal: [64, 150, 150], blue: [70, 104, 170], purple: [128, 84, 160], pink: [214, 128, 160]};
const GLAZE_GROUND = [236, 230, 214];
/** Tone ramps: darkest, shadow, base, light, highlight. */
const FIVE = [-0.5, -0.22, 0, 0.22, 0.45];
/** Alpha of the see-through blocks (0..255). */
const ALPHA = {tint: 200, jelly: 150, jellyEdge: 220, syrup: 170};
/** Px from the edge of the frame painted round glass, jelly and the station tops. */
const FRAME = 1;

/** Pure function. Whether a pixel lies on the outer ring `w` px wide. @example onEdge(0, 5, 1) // true */
const onEdge = (x, y, w = FRAME) => x < w || y < w || x >= N - w || y >= N - w;

/** Command. Calm metal: fine noise in a narrow ramp, a lighter top row. */
function metal(t, r, c, amp = 0.35) {
  const sh = tones(c, FIVE, amp), g = noise(r, 8);
  t.each((x, y) => sh[Math.min(4, 1 + Math.floor(g[y * N + x] * 2.4) + (y === 0 ? 1 : 0))]);
}

/** Command. Rivets every `step` px along a row. */
const rivets = (t, row, c, step = 5, from = 2) => { for (let x = from; x < N; x += step) { t.set(x, row, tones(c, FIVE)[4]); t.set(x, row + 1, tones(c, FIVE)[0]); } };

/** Command. A plank station side with a darker band at `band` (rows) carrying `detail` on top of it. */
function stationSide(t, r, c, band, detail) {
  planks(t, c, r);
  const sh = tones(DARK_OAK, FIVE);
  for (let y = band[0]; y < band[1]; y++) for (let x = 0; x < N; x++) t.set(x, y, onEdge(x, y) ? sh[0] : sh[2]);
  for (let y = 0; y < N; y++) { t.set(0, y, sh[1]); t.set(N - 1, y, sh[1]); }
  detail?.(t, r);
}

/** Command. A station top: a frame of dark wood around a field painted by `field(x, y)` (returns a colour). */
function stationTop(t, r, field) {
  const frame = tones(DARK_OAK, FIVE), g = noise(r, 4);
  t.each((x, y) => onEdge(x, y, 2) ? frame[onEdge(x, y) ? 0 : 1 + Math.floor(g[y * N + x] * 2)] : field(x, y));
}


/* ---------- workstations ---------- */

/** Command. Iron pot wall: calm metal with dark bands and rivet rows at rim and foot. */
function cauldronSide(t, c, r) { metal(t, r, IRON); for (const y of [0, N - 3]) for (let x = 0; x < N; x++) t.set(x, y, IRON_DARK); rivets(t, 1, IRON); rivets(t, N - 2, IRON); }
/** Command. Inside of the pot: dark iron with a lighter lip round the edge. */
function cauldronRim(t, c, r) { metal(t, r, IRON_DARK, 0.25); t.each((x, y) => onEdge(x, y) ? tones(IRON, FIVE)[3] : null); }
/** Command. Whetwheel face: a round gritstone with its hub. */
function whetFace(t, c, r) {
  rock(t, GRIT, r, 6);
  const sh = tones(GRIT, FIVE), CX = 8, CY = 7, RIM = 6, HUB = 1.6;
  t.each((x, y) => { const d = Math.hypot(x + 0.5 - CX, y + 0.5 - CY); return d < HUB ? IRON_DARK : Math.abs(d - RIM + 0.5) < 0.6 ? sh[0] : Math.abs(d - 3.5) < 0.4 ? sh[1] : null; });
}
/** Command. Whetwheel rim: grit with fine rings. */
const whetEdge = (t, c, r) => { surface(t, r, GRIT, {oct: OCT_FINE, amp: 0.5}); for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x++) t.set(x, y, tones(GRIT, FIVE)[1]); };
/** Command. Whetwheel frame: dark oak planks. */
const whetFrame = (t, c, r) => planks(t, DARK_OAK, r);
/** Command. Stone saw top: stone bed with a frame and the blade slot down the middle. */
function sawTop(t, c, r) { rock(t, STONE, r, 5); const sh = tones(STONE, FIVE); t.each((x, y) => onEdge(x, y) ? sh[0] : (x === 7 || x === 8) && y > 1 && y < N - 2 ? IRON_DARK : null); }
/** Command. Stone saw side: stone with an oak band under the top. */
const sawSide = (t, c, r) => { rock(t, STONE, r, 5); for (let y = 2; y < 5; y++) for (let x = 0; x < N; x++) t.set(x, y, tones(OAK, FIVE)[y === 2 ? 3 : 1]); };
/** Command. Stone saw blade: bright steel with teeth along the top row. */
function sawBlade(t, c, r) { metal(t, r, [178, 182, 188], 0.3); for (let x = 0; x < N; x++) if (x % 3 === 0) t.set(x, 0, IRON_DARK); }
/** Command. Loom top: frame over a warp of threads. */
function loomTop(t, c, r) {
  const threads = [[214, 196, 160], [178, 72, 62], [70, 104, 170]];
  stationTop(t, r, (x, y) => x % 2 === 0 ? threads[Math.floor(x / 4) % threads.length] : y % 4 === 1 ? tones(OAK, FIVE)[3] : tones(OAK, FIVE)[1]);
}
/** Command. Loom side: oak with a woven strip. */
const loomSide = (t, c, r) => stationSide(t, r, OAK, [6, 9], tt => { for (let x = 3; x < N - 3; x++) for (let y = 10; y < 13; y++) tt.set(x, y, x % 2 ? [190, 92, 76] : [214, 196, 160]); });
/** Command. Tinker table top: dark oak bed with tools laid out. */
function tinkerTop(t, c, r) {
  stationTop(t, r, (x, y) => tones(DARK_OAK, FIVE)[(x + y * 3) % 7 === 0 ? 1 : 2]);
  for (let i = 0; i < 6; i++) t.set(4 + i, 5 + i, IRON); // tongs
  for (let i = 0; i < 6; i++) t.set(5 + i, 5 + i, IRON_DARK);
  t.rect(9, 3, 4, 3, IRON); t.rect(10, 6, 2, 6, tones(OAK, FIVE)[1]); // hammer
}
/** Command. Tinker table side: dark oak with an iron strap and rivets. */
const tinkerSide = (t, c, r) => stationSide(t, r, DARK_OAK, [3, 5], tt => { for (let x = 1; x < N - 1; x++) tt.set(x, 3, IRON); rivets(tt, 9, IRON, 6, 3); });
/** Command. Fletch bench top: pale wood bed with bolts and feathers. */
function fletchTop(t, c, r) {
  stationTop(t, r, (x, y) => tones([196, 170, 124], FIVE)[(x * 5 + y) % 9 === 0 ? 1 : 2]);
  for (const [x0, y0] of [[3, 4], [7, 3], [10, 6]]) { for (let i = 0; i < 7; i++) t.set(x0 + (i >> 2), y0 + i, tones(OAK, FIVE)[0]); t.rect(x0 - 1, y0, 3, 2, FEATHER); }
}
/** Command. Fletch bench side: feathered shafts hung in a row. */
const fletchSide = (t, c, r) => stationSide(t, r, [196, 170, 124], [11, 13], tt => { for (const x of [3, 7, 11]) { tt.set(x, 3, FEATHER); tt.set(x + 1, 3, FEATHER); for (let y = 4; y < 10; y++) tt.set(x, y, tones(OAK, FIVE)[0]); } });
/** Command. Map table top: parchment with a coast in sea ink. */
function mapTableTop(t, c, r) {
  const g = noise(r, 4);
  stationTop(t, r, (x, y) => {
    const coast = Math.sin(x * 0.7) * 2 + 7 + (g[y * N + x] - 0.5) * 2;
    if (Math.abs(y - coast) < 0.6) return INK;
    return y > coast ? mix(SEA_INK, PARCHMENT, 0.55) : tones(PARCHMENT, FIVE)[g[y * N + x] > 0.7 ? 1 : 2];
  });
  for (let x = 3; x < 12; x += 2) t.set(x, 4 + (x % 3 === 0 ? 1 : 0), [170, 60, 50]); // a dashed route
}
/** Command. Map table side: oak with a parchment edge. */
const mapTableSide = (t, c, r) => stationSide(t, r, OAK, [2, 4], tt => { for (let x = 2; x < N - 2; x++) tt.set(x, 2, PARCHMENT); });
/** Command. Compost bin top: humus with leaf bits. */
function compostTop(t, c, r) { const g = noise(r, 8); stationTop(t, r, (x, y) => g[y * N + x] > 0.78 ? LEAF_BIT : tones(HUMUS, FIVE)[1 + Math.floor(g[y * N + x] * 2.5)]); }
/** Command. Compost bin side: oak slats with humus between. */
const compostSide = (t, c, r) => { planks(t, OAK, r); for (let y = 3; y < N; y += 4) for (let x = 1; x < N - 1; x++) t.set(x, y, HUMUS); };
/** Command. Anvil side: dark iron with a bright top edge. */
function anvilSide(t, c, r) { metal(t, r, IRON_DARK, 0.3); for (let x = 0; x < N; x++) t.set(x, 0, tones(IRON, FIVE)[4]); }
/** Command. Anvil face: iron with a dark rim. */
function anvilTop(t, c, r) { metal(t, r, IRON, 0.25); t.each((x, y) => onEdge(x, y) ? IRON_DARK : null); }

/* ---------- town ---------- */

/** Command. Bell: brass in bright and dark bands. */
function bellBrass(t, c, r) { const sh = tones(BRASS, FIVE), g = noise(r, 4, 16); t.each((x, y) => sh[(y % 5 === 1 ? 4 : y % 5 === 3 ? 1 : 2) + (g[y * N + x] > 0.8 ? -1 : 0)]); }
/** Command. Bell beam: dark oak planks. */
const bellBeam = (t, c, r) => planks(t, DARK_OAK, r);
/** Command. Path top: trodden earth with a few pale stones. */
function pathTop(t, c, r) { surface(t, r, EARTH, {oct: OCT_FINE, amp: 0.45}); const g = noise(r, 16); t.each((x, y) => g[y * N + x] > 0.93 ? tones(STONE, FIVE)[3] : null); }
/** Command. Path side: dirt under a band of trodden earth. */
function pathSide(t, c, r) { dirt(t, [134, 100, 74], r); const sh = tones(EARTH, FIVE); for (let x = 0; x < N; x++) { t.set(x, 0, sh[1]); t.set(x, 1, sh[2]); } }
/** Command. Trodden sand: sand packed darker and finer, with a few pale grains (the path a spade makes on sand). */
function pathSand(t, c, r) { surface(t, r, TRODDEN_SAND, {oct: OCT_FINE, amp: 0.3}); const g = noise(r, 16); t.each((x, y) => g[y * N + x] > 0.94 ? tones(TRODDEN_SAND, FIVE)[4] : null); }

/* ---------- caves ---------- */

/** Command. Drip rock: flowstone bands with dark and pale streaks. */
function dripRock(t, c, r) {
  rock(t, DRIP, r, 6);
  const sh = tones(DRIP, FIVE), g = noise(r, 16, 2), band = noise(r, 2, 6);
  t.each((x, y) => g[y * N + x] > 0.74 ? sh[0] : g[y * N + x] < 0.16 ? sh[4] : band[y * N + x] > 0.62 ? sh[1] : null); // dark and pale drip streaks over flowstone bands
}
/** Command. Drip spike: drip rock going dark toward the tip. */
function dripSpike(t, c, r) { dripRock(t, c, r); t.each((x, y) => y > N - 5 ? mix(t.get(x, y), tones(DRIP, FIVE)[0], (y - N + 5) / 5) : null); }
/** Command. Hush moss top: deep teal moss with a few glowing specks. */
function hushTop(t, c, r) { surface(t, r, HUSH, {amp: 0.6}); const g = noise(r, 16); t.each((x, y) => g[y * N + x] > 0.95 ? HUSH_GLOW : null); }
/** Command. Hush moss side: dirt under a ragged fringe of moss. */
function hushSide(t, c, r) { dirt(t, [122, 92, 64], r); const sh = tones(HUSH, FIVE), g = noise(r, 16, 1); t.each((x, y) => y < 3 + Math.floor(g[x] * 3) ? sh[1 + (y % 2)] : null); }
/** Command. Glimmer lichen: pale glowing patches, clear between (cutout). */
function glimmerLichen(t, c, r) {
  const g = noise(r, 4), sh = tones(LICHEN, FIVE), fine = noise(r, 16);
  t.each((x, y) => g[y * N + x] > 0.52 ? [...sh[fine[y * N + x] > 0.85 ? 4 : fine[y * N + x] > 0.4 ? 2 : 1], 255] : [0, 0, 0, 0]);
}
/** Command. Chimestone: purple crystal facets. */
function chimestone(t, c, r) {
  const sh = tones(CHIME, FIVE), g = noise(r, 4);
  t.each((x, y) => { const band = Math.floor((x + y + g[y * N + x] * 4) / 4) % 4; return sh[[1, 2, 3, 2][band] + ((x * 7 + y) % 13 === 0 ? 2 : 0)] ?? sh[4]; });
}
/** Command. Tinted glass: dark violet see-through pane in a solid frame (blend). */
function tintedGlass(t) { const sh = tones(TINT, FIVE); t.each((x, y) => onEdge(x, y) ? [...sh[0], 255] : [...sh[(x + y) % 11 === 0 ? 3 : 2], ALPHA.tint]); }

/* ---------- copper ---------- */

/** Command. Copper of one age: riveted plates whose bright metal gives way to verdigris in patches (share GREEN_SHARE[age]). */
const copper = age => (t, c, r) => {
  const metalSh = tones(mix(COPPER, [150, 120, 96], age * 0.18), FIVE, 0.5), green = tones(VERDIGRIS, FIVE, 0.5), g = noise(r, 4), fine = noise(r, 16);
  t.each((x, y) => {
    const seam = x % 8 === 7 || y % 8 === 7, v = g[y * N + x] * 0.8 + fine[y * N + x] * 0.2;
    const sh = v < GREEN_SHARE[age] ? green : metalSh;
    return sh[seam ? 0 : (x % 8 === 0 || y % 8 === 0) ? 3 : 1 + Math.floor(fine[y * N + x] * 2)];
  });
};

/* ---------- wonders ---------- */

/** Command. Skybeam top: glowing sky-blue core in an iron frame. */
function skybeamTop(t) { const frame = tones(IRON, FIVE), glow = tones(SKY, FIVE); t.each((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6 ? frame[1] : d > 5 ? frame[3] : glow[d < 2 ? 4 : d < 4 ? 3 : 2]; }); }
/** Command. Skybeam side: iron frame round a glowing upright strip. */
function skybeamSide(t) { const frame = tones(IRON, FIVE), glow = tones(SKY, FIVE); t.each((x, y) => onEdge(x, y, 2) ? frame[onEdge(x, y) ? 0 : 2] : glow[Math.abs(x - 7.5) < 2 ? 4 : 2]); }
/** Command. Tide heart shell: sea-blue ribbed shell. */
function tideShell(t, c, r) { const sh = tones(TIDE, FIVE, 0.6), g = noise(r, 8); t.each((x, y) => sh[x % 4 === 0 ? 0 : 1 + Math.floor(g[y * N + x] * 3)]); }
/** Command. Tide heart core: pale glowing centre. */
function tideCore(t) { const sh = tones([170, 240, 250], FIVE, 0.4); t.each((x, y) => sh[Math.hypot(x - 7.5, y - 7.5) < 4 ? 4 : 3]); }
/** Command. Light rod: pale bright rod in two tones. */
const lightRod = t => { const sh = tones(ROD, FIVE, 0.3); t.each(x => sh[x % 16 < 8 ? 3 : 4]); };
/** Command. Light rod end: the brightest tone filling the tile. */
const lightRodEnd = t => t.fill(tones(ROD, FIVE)[4]);
/** Command. Light rod base: grey metal. */
const lightRodBase = (t, c, r) => metal(t, r, [150, 150, 156], 0.3);

/* ---------- trophies ---------- */

/** Command. The face of a head (front tile): eyes, mouth and marks of its look (`face` in catalog.js HEADS). The box is 8 px tall and 8 wide, centred (x 4..11, rows 8..15). */
const headFace = h => (t, c, r) => {
  const skin = hex(h.skin), dark = hex(h.dark), accent = hex(h.accent);
  surface(t, r, skin, {amp: 0.4});
  const eye = (x, y, col) => { t.set(x, y, col); t.set(x + 1, y, col); };
  if (h.face === "slack") { eye(5, 10, dark); eye(9, 10, dark); t.rect(6, 13, 4, 1, dark); t.set(9, 14, dark); }
  if (h.face === "maw") { eye(5, 9, accent); eye(9, 9, accent); t.rect(5, 12, 6, 3, dark); for (let x = 5; x < 11; x += 2) t.set(x, 12, accent); }
  if (h.face === "visor") { t.rect(4, 10, 8, 2, dark); eye(5, 10, accent); eye(9, 10, accent); for (let y = 12; y < 16; y++) t.set(7 + (y % 2), y, dark); }
  if (h.face === "grin") { eye(5, 10, accent); eye(9, 10, accent); for (let x = 5; x < 11; x++) t.set(x, 13 + (x === 5 || x === 10 ? -1 : 0), dark); }
  if (h.face === "facets") t.each((x, y) => y < 8 ? null : Math.abs(x - 7.5) + Math.abs(y - 11.5) < 2.5 ? accent : (x + y) % 4 === 0 ? dark : null);
};
/** Command. Head side: skin with a dark band at the box top. */
const headSide = h => (t, c, r) => { surface(t, r, hex(h.skin), {amp: 0.4}); for (let x = 4; x < 12; x++) t.set(x, 8, hex(h.dark)); };
/** Command. Head top: darker skin with two accent specks. */
const headTop = h => (t, c, r) => { surface(t, r, mix(hex(h.skin), hex(h.dark), 0.3), {amp: 0.5}); t.set(7, 7, hex(h.accent)); t.set(8, 8, hex(h.accent)); };

/* ---------- glazed tiles ---------- */

/** Pure function. Whether a pixel is ink in a glaze motif (symmetric patterns that tile across blocks). @example motifInk("rings", 0, 0) // true */
export function motifInk(motif, x, y) {
  const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5), d = Math.hypot(dx, dy);
  switch (motif) {
    case "diamond": return Math.abs(dx + dy - 6) < 1 || dx + dy < 2;
    case "rings": return Math.abs(d - 3) < 0.8 || d > 9.5;
    case "rosette": return Math.abs(d - 5) < 0.8 || (d < 4 && (Math.round(Math.atan2(y - 7.5, x - 7.5) / (Math.PI / 4)) % 2 === 0) && d > 1.5);
    case "chevron": return (y + Math.abs(x - 7.5)) % 6 < 2;
    case "wave": return Math.abs(y % 8 - (4 + 2 * Math.sin(x * Math.PI / 8))) < 1;
    default: throw new Error(`glazed tile: unknown motif ${motif}`);
  }
}
/** Command. Glazed tile: a glaze motif (motifInk) in one colour on a pale ground. */
const glazed = (colour, motif) => (t, c, r) => {
  const ink = tones(GLAZE_RGB[colour], FIVE, 0.4), ground = tones(GLAZE_GROUND, FIVE, 0.2), g = noise(r, 16);
  t.each((x, y) => (motifInk(motif, x, y) ? ink : ground)[g[y * N + x] > 0.9 ? 3 : 2]);
};

/* ---------- bounce ---------- */

/** Command. Jelly block: green see-through with a firmer rim and core (blend). */
function jellyBlock(t) { const sh = tones(JELLY, FIVE, 0.5); t.each((x, y) => onEdge(x, y) ? [...sh[1], ALPHA.jellyEdge] : (x > 3 && x < 12 && y > 3 && y < 12) ? [...sh[2], ALPHA.jellyEdge] : [...sh[3], ALPHA.jelly]); t.set(3, 3, [...sh[4], 255]); }
/** Command. Syrup: amber with a darker rim and a few round bubbles. */
function syrupBlock(t, c, r) {
  const sh = tones(SYRUP, FIVE, 0.6), BUBBLES = [[4, 5, 1.6], [10, 9, 1.2], [6, 11, 0.9], [11, 3, 0.8]];
  t.each((x, y) => {
    const ring = BUBBLES.find(([bx, by, br]) => Math.abs(Math.hypot(x - bx, y - by) - br) < 0.55);
    return [...sh[ring ? 4 : onEdge(x, y) ? 1 : 2], ring ? ALPHA.jellyEdge : ALPHA.syrup];
  });
}

/**
 * Query. Painter of every sundry tile name.
 * @returns {Record<string, Function>} tile name -> painter (t, colour, rng)
 */
export function sundryTileRecipes() {
  const R = {
    cauldron_side: cauldronSide, cauldron_rim: cauldronRim, whet_face: whetFace, whet_edge: whetEdge, whet_frame: whetFrame, saw_top: sawTop, saw_side: sawSide, saw_blade: sawBlade,
    loom_top: loomTop, loom_side: loomSide, tinker_top: tinkerTop, tinker_side: tinkerSide, fletch_top: fletchTop, fletch_side: fletchSide, maptable_top: mapTableTop,
    maptable_side: mapTableSide, compost_top: compostTop, compost_side: compostSide, anvil_side: anvilSide, anvil_top: anvilTop, bell_brass: bellBrass, bell_beam: bellBeam,
    path_top: pathTop, path_side: pathSide, drip_rock: dripRock, drip_spike: dripSpike, hush_top: hushTop, hush_side: hushSide, glimmer_lichen: glimmerLichen,
    chimestone, tinted_glass: tintedGlass, skybeam_top: skybeamTop, skybeam_side: skybeamSide, tide_shell: tideShell, tide_core: tideCore,
    light_rod: lightRod, light_rod_end: lightRodEnd, light_rod_base: lightRodBase, jelly_block: jellyBlock, syrup_block: syrupBlock,
  };
  COPPER_STAGES.forEach(([stage], i) => { R[`copper_${stage}`] = copper(i); });
  for (const h of HEADS) { R[`head_${h.id}_face`] = headFace(h); R[`head_${h.id}_side`] = headSide(h); R[`head_${h.id}_top`] = headTop(h); }
  for (const [c, motif] of GLAZE_COLOURS) R[`glazed_${c}`] = glazed(c, motif);
  R.path_sand = pathSand;
  return R;
}
