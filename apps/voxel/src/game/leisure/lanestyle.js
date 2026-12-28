/**
 * The kinds of lane of a bowling centre (leisure/alleysite.js draws them on top of the lane's blocks). A real centre does not have one kind of lane: league lanes with plain maple,
 * "cosmic" lanes that glow under black light, a 1970s lane in orange and brown, a children's lane with bumpers, and a private VIP lane. Each style is one row of this table: the
 * floor block that marks it in the world (so a player can build one by laying that block), how the boards, the masking unit behind the pins, the sign over the approach and
 * the score screen are painted, a tint for the pins, and whether bumpers fill the gutters (alley.js physics).
 *
 * The scene has no lights (every mesh is unlit), so a "glow" is just very saturated paint on dark boards: it reads as light next to the baked block light of the hall.
 */
import {paintBoards, paintLane, paintMask as paintClassicMask, LANE_PX} from "./alleymeshes.js";
import {LANE_HALF} from "./alley.js";

/** Blocks between two of the seven marks across a lane (alleymeshes.js: the marks are an eighth of the canvas apart). */
const MARK_GAP = 2 * LANE_HALF / 8;
/** Canvas size (pixels) of the sign over the approach, and its size in blocks. */
export const BANNER_PX = {w: 640, h: 160}, BANNER_BLOCKS = {w: 5, h: 1.25};
/** Size (pixels) of the smallest stars on a cosmic lane. */
const STAR_PX = 3;

/** Pure function. A pseudo random number in [0, 1) from an integer (a painter must paint the same lane every time). @example hash01(3) === hash01(3) // true */
const hash01 = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Command. Text with a soft glow of its own colour (a neon tube). */
function glowText(ctx, text, x, y, size, colour, font = "sans-serif") {
  ctx.font = `bold ${size}px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.shadowColor = colour; ctx.shadowBlur = size * 0.35; ctx.fillStyle = colour; ctx.fillText(text, x, y);
  ctx.shadowBlur = 0; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 0.55; ctx.fillText(text, x, y); ctx.globalAlpha = 1;
}

/** Command. A lane-local helper: `y(u)` is the canvas row of a point u blocks from the foul line, `x(v)` the column of a point v blocks across. */
const axes = (width, height) => ({y: u => height - u * LANE_PX, x: v => width / 2 + (v / (2 * LANE_HALF)) * width});

/* ---------------- cosmic ---------------- */

const COSMIC = {boards: ["#0b0d33", "#0e1140"], seam: "#1c2a8a", deck: "#171a63", mark: "#ff3df2", foul: "#e8ffff", spot: "#3dffe8"};

/** Command. A cosmic lane: a midnight board with a field of stars, two neon edge lines, ringed planets and a comet, neon arrows and dots. */
function paintCosmicLane(ctx, w, h) {
  paintBoards(ctx, w, h, COSMIC);
  const {x, y} = axes(w, h);
  for (let i = 0; i < 260; i++) {
    const px = hash01(i) * w, py = hash01(i + 500) * h, big = hash01(i + 900) > 0.9;
    ctx.fillStyle = ["#9fe8ff", "#ff9ff0", "#fff6a8"][i % 3]; ctx.globalAlpha = 0.5 + hash01(i + 1300) * 0.5;
    ctx.fillRect(px, py, big ? STAR_PX + 2 : STAR_PX, big ? STAR_PX + 2 : STAR_PX);
  }
  ctx.globalAlpha = 1;
  for (const [u, v, r, rgb] of [[7.5, -0.8, 0.5, "#ff3df2"], [11.5, 0.75, 0.38, "#3dffe8"], [14.5, -0.6, 0.28, "#ffe23d"]]) { // planets with a ring
    ctx.shadowColor = rgb; ctx.shadowBlur = 18; ctx.fillStyle = rgb;
    ctx.beginPath(); ctx.arc(x(v), y(u), r * LANE_PX, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x(v), y(u), r * LANE_PX * 1.8, r * LANE_PX * 0.45, -0.4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "#3dffe8"; ctx.shadowColor = "#3dffe8"; ctx.shadowBlur = 12; ctx.lineWidth = 5;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x(side * (LANE_HALF - 0.08)), 0); ctx.lineTo(x(side * (LANE_HALF - 0.08)), h); ctx.stroke(); }
  ctx.shadowBlur = 0;
  for (let k = 0; k < 7; k++) { ctx.strokeStyle = "#ff3df2"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x(MARK_GAP * (k - 3)), y(2.9)); ctx.lineTo(x(MARK_GAP * (k - 3)), y(2.9 - 0.8)); ctx.stroke(); } // the dots get a tail
  ctx.fillStyle = "#e8ffff"; ctx.fillRect(0, y(0) - 3, w, 3);
}

/** Command. The masking unit of a cosmic lane: deep purple space, a big neon ringed planet, a rainbow nebula and three glowing pin silhouettes. */
function paintCosmicMask(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#05031a"); g.addColorStop(0.6, "#2a0a5e"); g.addColorStop(1, "#6b1a8a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 0.4 + hash01(i) * 0.6; ctx.fillRect(hash01(i + 40) * w, hash01(i + 80) * h * 0.8, 2 + (i % 3), 2 + (i % 3)); }
  ctx.globalAlpha = 1;
  ctx.shadowColor = "#3dffe8"; ctx.shadowBlur = 30; ctx.fillStyle = "#1ec8ff"; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.4, h * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = "#ff3df2"; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.4, h * 0.38, h * 0.09, -0.35, 0, Math.PI * 2); ctx.stroke();
  for (const cx of [0.2, 0.5, 0.8]) {
    const px = cx * w, top = h * 0.55;
    ctx.shadowColor = "#ff3df2"; ctx.shadowBlur = 22; ctx.strokeStyle = "#ff8cf6"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(px, top + h * 0.2, h * 0.09, h * 0.14, 0, 0, Math.PI * 2); ctx.moveTo(px - h * 0.03, top + h * 0.08); ctx.lineTo(px - h * 0.03, top - h * 0.05); ctx.moveTo(px + h * 0.03, top + h * 0.08); ctx.lineTo(px + h * 0.03, top - h * 0.05); ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

/* ---------------- retro ---------------- */

const RETRO = {boards: ["#c9802e", "#bd7426"], seam: "#8a4f18", deck: "#a8601c", mark: "#4a2a0e", foul: "#3a1e08", spot: "#f2c230"};

/** Command. A 1970s lane: orange wood with harvest-gold and brown racing stripes along the edges, daisies, bold yellow arrows. */
function paintRetroLane(ctx, w, h) {
  paintBoards(ctx, w, h, RETRO);
  const {x, y} = axes(w, h);
  ["#f2c230", "#6a3a14", "#e8541e"].forEach((c, i) => { for (const side of [-1, 1]) { ctx.fillStyle = c; ctx.fillRect(x(side * (LANE_HALF - 0.1 - i * 0.12)) - 3, 0, 6, h); } });
  for (const [u, v] of [[6.6, -0.75], [6.6, 0.75], [11.5, 0], [15.2, -0.7], [15.2, 0.7]]) { // daisies: eight yellow petals round an orange eye
    ctx.fillStyle = "#f6e04a"; for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.ellipse(x(v) + Math.cos(k * Math.PI / 4) * 14, y(u) + Math.sin(k * Math.PI / 4) * 14, 9, 5, k * Math.PI / 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#e8541e"; ctx.beginPath(); ctx.arc(x(v), y(u), 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#f2c230"; ctx.fillRect(0, y(3.6), w, 6); ctx.fillStyle = "#6a3a14"; ctx.fillRect(0, y(3.6) + 10, w, 6);
  ctx.fillStyle = "#f2c230";
  for (let k = 0; k < 7; k++) { const reach = 3 - Math.abs(k - 3), cx = x(MARK_GAP * (k - 3)); ctx.beginPath(); ctx.moveTo(cx, y(5.6 - reach * 0.3)); ctx.lineTo(cx - 9, y(4 + reach * 0.3)); ctx.lineTo(cx + 9, y(4 + reach * 0.3)); ctx.closePath(); ctx.fill(); }
}

/** Command. The masking unit of a retro lane: a sunburst of orange, gold and brown rays with "STRIKE" in fat 70s letters. */
function paintRetroMask(ctx, w, h) {
  const rays = ["#e8541e", "#f2882e", "#f2c230", "#c9802e"];
  for (let i = 0; i < 24; i++) { ctx.fillStyle = rays[i % rays.length]; ctx.beginPath(); ctx.moveTo(w / 2, h * 0.95); ctx.arc(w / 2, h * 0.95, w, Math.PI + i * Math.PI / 24, Math.PI + (i + 1) * Math.PI / 24); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = "#4a2a0e"; ctx.beginPath(); ctx.arc(w / 2, h * 0.95, h * 0.3, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#f6e04a"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "bold 96px serif"; ctx.fillText("STRIKE", w / 2, h * 0.3);
  ctx.strokeStyle = "#4a2a0e"; ctx.lineWidth = 6; ctx.strokeText("STRIKE", w / 2, h * 0.3);
  ctx.fillStyle = "#f4f0e6"; for (const cx of [0.3, 0.5, 0.7]) { ctx.beginPath(); ctx.ellipse(w * cx, h * 0.78, h * 0.06, h * 0.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(w * cx - h * 0.02, h * 0.6, h * 0.04, h * 0.1); }
}

/* ---------------- kids ---------------- */

const KIDS = {boards: ["#ffe9a8", "#ffdf8c"], seam: "#e6c46a", deck: "#ffd36a", mark: "#ff5a8a", foul: "#d83a3a", spot: "#3a8aff"};
const RAINBOW = ["#ff5a5a", "#ffa23a", "#ffe23a", "#4ad86a", "#3a9aff", "#9a5aff"];

/** Command. A children's lane: cream boards with a rainbow dot at every board mark, paw prints, stars, a big smile and a red foul line. */
function paintKidsLane(ctx, w, h) {
  paintBoards(ctx, w, h, KIDS);
  const {x, y} = axes(w, h);
  for (let k = 0; k < 7; k++) { ctx.fillStyle = RAINBOW[k % RAINBOW.length]; ctx.beginPath(); ctx.arc(x(MARK_GAP * (k - 3)), y(2), 9, 0, Math.PI * 2); ctx.fill(); }
  for (let i = 0; i < 18; i++) { // paw prints marching toward the pins
    const u = 5 + i * 0.7, v = (i % 2 ? 0.55 : -0.55) + Math.sin(i * 0.7) * 0.2;
    ctx.fillStyle = RAINBOW[i % RAINBOW.length]; ctx.beginPath(); ctx.ellipse(x(v), y(u), 10, 8, 0, 0, Math.PI * 2); ctx.fill();
    for (const dx of [-8, 0, 8]) { ctx.beginPath(); ctx.arc(x(v) + dx, y(u) - 12 - (dx === 0 ? 3 : 0), 4, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.fillStyle = "#ffcf2a"; for (const [u, v] of [[9.5, -1], [10.5, 1], [13, -0.3], [8, 0.9], [14.8, 0.8]]) { ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 7 : 16, a = k * Math.PI / 5 - Math.PI / 2; ctx.lineTo(x(v) + Math.cos(a) * r, y(u) + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = "#ff5a8a"; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(x(0), y(11.4), 30, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.fillStyle = "#ff5a8a"; for (const dx of [-14, 14]) { ctx.beginPath(); ctx.arc(x(0) + dx, y(11.4) - 16, 5, 0, Math.PI * 2); ctx.fill(); }
}

/** Command. The masking unit of a kids lane: blue sky, clouds, a rainbow arc and three smiling pins with arms up. */
function paintKidsMask(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#5ab4ff"); g.addColorStop(1, "#bfe8ff");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  RAINBOW.forEach((c, i) => { ctx.strokeStyle = c; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(w / 2, h * 0.9, h * (0.62 - i * 0.045), Math.PI, 0); ctx.stroke(); });
  ctx.fillStyle = "#ffffff"; for (const [cx, cy] of [[0.15, 0.2], [0.85, 0.18], [0.5, 0.08]]) for (const dx of [-30, 0, 30]) { ctx.beginPath(); ctx.arc(w * cx + dx, h * cy + Math.abs(dx) * -0.2, 30, 0, Math.PI * 2); ctx.fill(); }
  for (const cx of [0.2, 0.5, 0.8]) {
    const px = w * cx, py = h * 0.62;
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(px, py + h * 0.1, h * 0.12, h * 0.16, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(px - h * 0.04, py - h * 0.12, h * 0.08, h * 0.16);
    ctx.beginPath(); ctx.arc(px, py - h * 0.14, h * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#222"; for (const dx of [-8, 8]) { ctx.beginPath(); ctx.arc(px + dx, py - h * 0.15, 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = "#222"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py - h * 0.13, 10, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    ctx.strokeStyle = "#ff5a5a"; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(px - h * 0.1, py + h * 0.05); ctx.lineTo(px - h * 0.2, py - h * 0.06); ctx.moveTo(px + h * 0.1, py + h * 0.05); ctx.lineTo(px + h * 0.2, py - h * 0.06); ctx.stroke();
  }
}

/* ---------------- VIP ---------------- */

const VIP = {boards: ["#1d1510", "#251a13"], seam: "#3a2a1c", deck: "#2c2018", mark: "#e0b85a", foul: "#e0b85a", spot: "#e0b85a"};

/** Command. The VIP lane: ebony boards with fine gold inlay, a gold diamond in the middle, gold arrows and dots, gold edge lines. */
function paintVipLane(ctx, w, h) {
  paintBoards(ctx, w, h, VIP);
  const {x, y} = axes(w, h);
  ctx.strokeStyle = "#e0b85a"; ctx.lineWidth = 3;
  for (const side of [-1, 1]) for (const inset of [0.06, 0.16]) { ctx.beginPath(); ctx.moveTo(x(side * (LANE_HALF - inset)), 0); ctx.lineTo(x(side * (LANE_HALF - inset)), h); ctx.stroke(); }
  for (const u of [8, 12, 15.4]) { ctx.beginPath(); ctx.moveTo(x(0), y(u) - 26); ctx.lineTo(x(0.5), y(u)); ctx.lineTo(x(0), y(u) + 26); ctx.lineTo(x(-0.5), y(u)); ctx.closePath(); ctx.stroke(); }
  ctx.fillStyle = "#e0b85a"; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(x(0), y(10) - 12); ctx.lineTo(x(0.22), y(10)); ctx.lineTo(x(0), y(10) + 12); ctx.lineTo(x(-0.22), y(10)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
}

/** Command. The masking unit of the VIP lane: black with a gold art deco fan, and the letters VIP. */
function paintVipMask(ctx, w, h) {
  ctx.fillStyle = "#0b0806"; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#e0b85a"; ctx.lineWidth = 3;
  for (let i = 0; i < 15; i++) { const a = Math.PI + (i + 0.5) * Math.PI / 15; ctx.beginPath(); ctx.moveTo(w / 2, h * 0.95); ctx.lineTo(w / 2 + Math.cos(a) * w * 0.7, h * 0.95 + Math.sin(a) * w * 0.7); ctx.stroke(); }
  for (const r of [0.15, 0.28, 0.42]) { ctx.beginPath(); ctx.arc(w / 2, h * 0.95, h * r * 2, Math.PI, 0); ctx.stroke(); }
  ctx.fillStyle = "#0b0806"; ctx.beginPath(); ctx.arc(w / 2, h * 0.95, h * 0.2, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#e0b85a"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "bold 110px serif"; ctx.fillText("VIP", w / 2, h * 0.42);
}

/* ---------------- the banners over the approach ---------------- */

/** Command. A banner: a coloured board with a border, a name in big letters and a small line under it. */
function paintBanner(back, edge, ink, title, line, neon) {
  return (ctx, w, h) => {
    ctx.fillStyle = back; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = edge; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
    if (neon) glowText(ctx, title, w / 2, h * 0.42, h * 0.46, ink); else { ctx.fillStyle = ink; ctx.font = `bold ${h * 0.46}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(title, w / 2, h * 0.42); }
    ctx.fillStyle = edge; ctx.font = `bold ${h * 0.17}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(line, w / 2, h * 0.82);
  };
}

/** Score screen colours of each style (alleyscreen.js reads this shape). */
const SCREEN_INK = {
  classic: null,
  cosmic: {back: "#0a0630", cell: "#1a1060", cellNow: "#3a1a9a", text: "#e8ffff", dim: "#7a8ae8", strike: "#ff3df2", spare: "#3dffe8", gutter: "#7a8ae8", pin: "#e8ffff", pinDown: "#2a1a6a", rim: "#3dffe8"},
  retro: {back: "#3a1e0a", cell: "#5a3012", cellNow: "#8a4a1a", text: "#fbe9c0", dim: "#c9944a", strike: "#f2c230", spare: "#9acd32", gutter: "#c9944a", pin: "#fbe9c0", pinDown: "#6a3a14", rim: "#e8541e"},
  kids: {back: "#2a2a7a", cell: "#4a4aa8", cellNow: "#6a6aff", text: "#ffffff", dim: "#c8c8ff", strike: "#ffe23a", spare: "#4ad86a", gutter: "#c8c8ff", pin: "#ffffff", pinDown: "#3a3a8a", rim: "#ff5a8a"},
  vip: {back: "#0b0806", cell: "#1d1510", cellNow: "#3a2a1c", text: "#f6e8c8", dim: "#a8905a", strike: "#e0b85a", spare: "#9acd8a", gutter: "#a8905a", pin: "#f6e8c8", pinDown: "#2a2018", rim: "#e0b85a"},
};

/**
 * The lane styles. Fields: `name` (the sign says it, the card reads it), `floor` (the key of the block that the lane's boards are laid with: it marks the style in the world),
 * `bumpers`, `pinTint` (multiplies the pins' colours, a hex colour or null), the four painters, the banner's words, and `ink` (the score screen's colours or null for the default).
 */
export const LANE_STYLES = {
  classic: {name: "League Lane", floor: "cloud_planks", bumpers: false, pinTint: null, paintLane, paintMask: paintClassicMask, ink: SCREEN_INK.classic,
    paintBanner: paintBanner("#1c2a4a", "#e8c868", "#f6ecd4", "LEAGUE LANE", "MAPLE BOARDS  -  HOUSE PATTERN", false)},
  cosmic: {name: "Cosmic Bowl", floor: "plaster_black", bumpers: false, pinTint: 0x9fe0ff, paintLane: paintCosmicLane, paintMask: paintCosmicMask, ink: SCREEN_INK.cosmic,
    paintBanner: paintBanner("#08051f", "#3dffe8", "#ff3df2", "COSMIC BOWL", "GLOW IN THE DARK  -  FRIDAY NIGHT", true)},
  retro: {name: "Retro 70s Lane", floor: "pine_planks", bumpers: false, pinTint: 0xffe2a8, paintLane: paintRetroLane, paintMask: paintRetroMask, ink: SCREEN_INK.retro,
    paintBanner: paintBanner("#6a3a14", "#f2c230", "#f6e04a", "GROOVY 70s", "ORANGE WOOD  -  EST. 1974", false)},
  kids: {name: "Kids Lane", floor: "plaster_yellow", bumpers: true, pinTint: null, paintLane: paintKidsLane, paintMask: paintKidsMask, ink: SCREEN_INK.kids,
    paintBanner: paintBanner("#3a9aff", "#ffe23a", "#ffffff", "KIDS LANE", "BUMPERS ON  -  NO GUTTER BALLS", false)},
  vip: {name: "VIP Lane", floor: "marble_dark", bumpers: false, pinTint: null, paintLane: paintVipLane, paintMask: paintVipMask, ink: SCREEN_INK.vip,
    paintBanner: paintBanner("#0b0806", "#e0b85a", "#e0b85a", "VIP LANE", "PRIVATE  -  MEMBERS AND GUESTS", false)},
};

/**
 * Pure function. The style a lane is by the key of the block its middle board is laid with; a lane laid with any other block is a classic one.
 *
 * @param {string} floorKey
 * @returns {string} a LANE_STYLES key
 *
 * @example styleOfFloor("plaster_black") // "cosmic"
 * @example styleOfFloor("plaster_yellow") // "kids"
 * @example styleOfFloor("cloud_planks") // "classic"
 * @example styleOfFloor("stone") // "classic"
 */
export const styleOfFloor = floorKey => Object.keys(LANE_STYLES).find(k => LANE_STYLES[k].floor === floorKey) ?? "classic";
