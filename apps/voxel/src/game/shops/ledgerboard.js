/**
 * The Town ledger (owner msg 279): a chalkboard in the town hall that shows what the town's shops have on their shelves and what they ask: the good,
 * a bar for the stock against what the town aims to hold, and the price of one pack. It is a prop kind of finds/propkinds.js: the generator only
 * writes the spot ({town: id}); the board is drawn in the browser, and the numbers come from the running game's economy (shops/runtime.js) through
 * `host`, so the bars move as the shelves fill and empty. Several pages in turn when the town has more goods than fit.
 */
import * as THREE from "three";

/** What the running game's `Shops` fills in: `ledgerTable(townId)` returns {day, rows: [{name, stock, target, price, pack}]} or null. One object, never a global the props write. */
export const host = {shops: null};

/** Pixels per block of the board's texture, rows on a page, seconds a page stays, and seconds between two looks at the numbers. */
const PIXELS_PER_BLOCK = 64, ROWS_PER_PAGE = 7, PAGE_SECONDS = 6, REFRESH_SECONDS = 1.5;
/** Board and chalk colours; the bar is green while the shelf is full enough, amber when it runs low, red when it is nearly out. */
const COLOURS = {board: "#2c3a30", frame: "#6a4a2a", chalk: "#e8e8d8", dim: "#9aa898", bar: "#7ac070", low: "#d8b040", out: "#d05a48"};
/** Share of the target below which the bar turns amber, and red. */
const LOW_SHARE = 0.5, OUT_SHARE = 0.15;
/** Layout in the texture, as shares of its height: the title row, the first goods row and the row step; and the left edge of the bar and the right edge of the price as shares of the width. */
const TITLE_Y = 0.1, ROW_Y0 = 0.27, ROW_STEP = 0.105, BAR_X0 = 0.42, BAR_X1 = 0.72, PRICE_X = 0.97, NAME_X = 0.04;

/**
 * Pure function. The rows of one page of the board: ROWS_PER_PAGE goods from the list, starting at the page number (the list wraps).
 *
 * @param {Array<object>} rows @param {number} page @returns {Array<object>}
 * @example pageOf([1, 2, 3, 4, 5, 6, 7, 8, 9], 1) // [8, 9, 1, 2, 3, 4, 5] (page 1 starts after the first seven)
 * @example pageOf([1, 2], 0) // [1, 2]
 */
export function pageOf(rows, page) {
  if (rows.length <= ROWS_PER_PAGE) return rows;
  return Array.from({length: ROWS_PER_PAGE}, (_, i) => rows[(page * ROWS_PER_PAGE + i) % rows.length]);
}

/** Pure function. The colour of a stock bar. @example barColour(0.9) === COLOURS.bar // true */
export const barColour = share => share < OUT_SHARE ? COLOURS.out : share < LOW_SHARE ? COLOURS.low : COLOURS.bar;

/** Command. Draws the board's table on its canvas. */
function paint(canvas, table, page) {
  const ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height, font = Math.round(H * 0.085);
  ctx.fillStyle = COLOURS.frame; ctx.fillRect(0, 0, W, H);
  const edge = Math.round(H * 0.04);
  ctx.fillStyle = COLOURS.board; ctx.fillRect(edge, edge, W - 2 * edge, H - 2 * edge);
  ctx.textBaseline = "middle";
  ctx.font = `bold ${Math.round(font * 1.15)}px monospace`; ctx.fillStyle = COLOURS.chalk; ctx.textAlign = "left";
  ctx.fillText("TOWN LEDGER", W * NAME_X, H * TITLE_Y);
  ctx.textAlign = "right"; ctx.fillStyle = COLOURS.dim; ctx.font = `${font}px monospace`;
  ctx.fillText(table ? `day ${table.day}` : "", W * PRICE_X, H * TITLE_Y);
  if (!table) { ctx.textAlign = "left"; ctx.fillText("the ledger is closed", W * NAME_X, H * ROW_Y0); return; }
  pageOf(table.rows, page).forEach((r, i) => {
    const y = H * (ROW_Y0 + i * ROW_STEP), share = r.target > 0 ? r.stock / r.target : 0;
    ctx.textAlign = "left"; ctx.fillStyle = COLOURS.chalk; ctx.fillText(r.name.slice(0, 16), W * NAME_X, y);
    const x0 = W * BAR_X0, w = W * (BAR_X1 - BAR_X0), h = font * 0.7;
    ctx.fillStyle = "#1c241e"; ctx.fillRect(x0, y - h / 2, w, h);
    ctx.fillStyle = barColour(share); ctx.fillRect(x0, y - h / 2, w * Math.min(1, share), h);
    ctx.textAlign = "right"; ctx.fillStyle = r.stock < r.pack ? COLOURS.out : COLOURS.chalk;
    ctx.fillText(r.stock < r.pack ? "sold out" : `${r.price}c x${r.pack}`, W * PRICE_X, y);
  });
}

/**
 * Command (browser). The board for a spot: a canvas plane that reads the town's numbers now and then.
 *
 * @param {{x: number, y: number, z: number, rot: number, w: number, h: number, lean: number, town: string}} spec
 */
export function makeLedgerBoard(spec) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(spec.w * PIXELS_PER_BLOCK); canvas.height = Math.round(spec.h * PIXELS_PER_BLOCK);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({map: tex, side: THREE.DoubleSide, toneMapped: false});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat);
  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = -(spec.rot ?? 0) * Math.PI / 2;
  mesh.position.z = -0.02 + (spec.lean ?? 0); mesh.rotation.y = Math.PI;
  group.add(mesh);
  let seen = -Infinity, shownPage = -1;
  paint(canvas, null, 0); tex.needsUpdate = true;
  return {group, bright: null, lit: mat, dispose: () => { tex.dispose(); mat.dispose(); mesh.geometry.dispose(); },
    update: clock => {
      const page = Math.floor(clock / PAGE_SECONDS);
      if (clock - seen < REFRESH_SECONDS && page === shownPage) return;
      seen = clock; shownPage = page;
      paint(canvas, host.shops?.ledgerTable(spec.town) ?? null, page);
      tex.needsUpdate = true;
    }};
}

/** Prop kinds this file adds to finds/propkinds.js. The board is read from inside the hall, so it is drawn within this distance (blocks). */
export const LEDGER_RADIUS = 40;
export const SHOP_PROP_KINDS = {ledgerboard: {radius: LEDGER_RADIUS, make: makeLedgerBoard}};
