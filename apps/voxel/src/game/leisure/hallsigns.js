/**
 * The signs of the Rec Hall: the menu boards over the snack bar's pass, the shoe rental board, the lobby's board of lanes with the visitor's visits and best game, the VIP door,
 * the staff door and the plaque of the Hall of Fame with its wall of names. A sign is a flat picture on a plane (a canvas texture painted once per change), sized so that the letters
 * read from across the room: a menu board is 4 blocks wide and 3 tall, its letters about a third of a block high.
 *
 * `signsOf(hall)` is the list (data), `paint*` the painters, `HallSigns` the manager that puts the pictures of the halls near the player into the scene and takes them out again.
 * A picture is made when the player is within SHOW_RANGE blocks and freed when they are not; one is painted again when its text changes (the hall's `rev` counts changes).
 */
import * as THREE from "three";
import {insideHall} from "./halls.js";

/** Blocks from a sign within which its picture exists, and the blocks a sign is moved out from the wall (so it does not flicker against the wall's face). */
const SHOW_RANGE = 48, STANDOFF = 0.03;
/** Seconds between two passes of the manager over the halls. */
const PERIOD_S = 0.5;
/** Pixels of a canvas per block of a sign. */
const PX_PER_BLOCK = 100;
/** The yaw of a plane that looks toward each compass letter (a plane faces +z, south, as made). */
const PLANE_YAW = {S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2};
/** The share of a board's width a headline may take, and how much smaller it is made each time it does not fit. */
const TITLE_FILL = 0.9, TITLE_SHRINK = 0.92;
/** Menu colours: board, the lines' ink, the prices, the headline's gold, and the border. */
const MENU = {back: "#14110e", ink: "#f4ecd8", price: "#ffcf5a", head: "#ff7a3a", rim: "#d8b060"};

/** Pure function. Text broken into lines that fit `maxWidth` pixels in the font the context has. Needs a canvas context only to measure. */
function wrap(ctx, text, maxWidth) {
  const out = []; let line = "";
  for (const word of text.split(" ")) { const next = line ? `${line} ${word}` : word; if (line && ctx.measureText(next).width > maxWidth) { out.push(line); line = word; } else line = next; }
  if (line) out.push(line);
  return out;
}

/** Command. A board: a filled panel with a border and a headline, ready for lines under it. Returns the y (pixels) under the headline. */
function panel(ctx, w, h, {back, rim, head, title, size}) {
  ctx.fillStyle = back; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = rim; ctx.lineWidth = h * 0.02; ctx.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06);
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = head;
  let px = size; ctx.font = `bold ${px}px sans-serif`;
  while (ctx.measureText(title).width > w * TITLE_FILL) { px *= TITLE_SHRINK; ctx.font = `bold ${px}px sans-serif`; } // a long headline is made smaller until it fits the board
  ctx.fillText(title, w / 2, h * 0.11);
  return h * 0.2;
}

/** Command. A menu: a headline and rows of [name, price]. Rows share the height that is left, so any number of rows fits. */
function paintMenu(title, rows, note) {
  return (ctx, w, h) => {
    const top = panel(ctx, w, h, {...MENU, title, size: h * 0.12}), foot = note ? h * 0.1 : h * 0.03, rowH = (h - top - foot) / rows.length;
    rows.forEach(([name, price], i) => {
      const y = top + rowH * (i + 0.5);
      ctx.font = `bold ${Math.min(rowH * 0.62, h * 0.1)}px sans-serif`; ctx.textBaseline = "middle";
      ctx.textAlign = "left"; ctx.fillStyle = MENU.ink; ctx.fillText(name, w * 0.07, y);
      ctx.textAlign = "right"; ctx.fillStyle = MENU.price; ctx.fillText(price, w * 0.93, y);
      ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.07, y + rowH / 2); ctx.lineTo(w * 0.93, y + rowH / 2); ctx.stroke();
    });
    if (note) { ctx.textAlign = "center"; ctx.font = `bold ${h * 0.055}px sans-serif`; ctx.fillStyle = MENU.head; ctx.fillText(note, w / 2, h - h * 0.05); }
  };
}

/** Command. A plain notice: a headline, and lines under it wrapped to fit. */
function paintNotice(spec, linesOf) {
  return (ctx, w, h, hall) => {
    const top = panel(ctx, w, h, {...spec, size: h * 0.2}), lines = linesOf(hall);
    ctx.font = `bold ${h * 0.1}px sans-serif`;
    const wrapped = lines.flatMap(l => wrap(ctx, l, w * 0.86)), rowH = Math.min(h * 0.13, (h - top - h * 0.05) / Math.max(1, wrapped.length));
    ctx.font = `bold ${rowH * 0.72}px sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = spec.ink;
    wrapped.forEach((l, i) => ctx.fillText(l, w / 2, top + rowH * (i + 0.7)));
  };
}

/** Pure function. The lines of the lobby board: the lanes, and what the hall remembers of the visitor. @example lobbyLines({visits: 2, best: {name: "You", score: 187}}).at(-1) // "Visits: 2.  Best game here: 187" */
export function lobbyLines(hall) {
  return ["Lane 1  League  -  maple boards", "Lane 2  Cosmic Bowl  -  glow", "Lane 3  Retro 70s", "Lane 4  Kids  -  bumpers on", "VIP lane  -  through the lounge", `Visits: ${hall.visits}.  ${hall.best ? `Best game here: ${hall.best.score}` : "No game played yet"}`];
}

/** Pure function. The names on the Hall of Fame wall: one line each, or a line that says it is waiting. @example fameLines({perfect: [{name: "Bea", score: 300}], best: null})[0] // "Bea  -  300" */
export function fameLines(hall) {
  return hall.perfect.length ? hall.perfect.map(p => `${p.name}  -  ${p.score}`) : ["Nobody yet"];
}

/** Command. The Hall of Fame wall: the headline, the names (any number: the rows shrink to fit), and the best game of the hall. */
function paintFame(ctx, w, h, hall) {
  const top = panel(ctx, w, h, {back: "#0b0806", rim: "#e0b85a", head: "#e0b85a", title: "HALL OF FAME", size: h * 0.13}), lines = fameLines(hall), foot = h * 0.14, rowH = Math.min(h * 0.13, (h - top - foot) / lines.length);
  ctx.font = `bold ${rowH * 0.7}px serif`; ctx.fillStyle = "#f6e8c8";
  lines.forEach((l, i) => ctx.fillText(l, w / 2, top + rowH * (i + 0.6)));
  ctx.font = `bold ${h * 0.065}px sans-serif`; ctx.fillStyle = "#a8905a";
  ctx.fillText(hall.best ? `Best game bowled here: ${hall.best.name} ${hall.best.score}` : "Twelve strikes in a row", w / 2, h - h * 0.07);
}

/**
 * Pure function. The signs of a hall: [{id, at: [x, y, z] (the middle of the picture, hall coordinates), face (the compass letter the picture looks toward), w, h (blocks),
 * paint(ctx, pixelsW, pixelsH, hall), shown(hall) (default always)}]. The picture is put STANDOFF in front of `at`'s wall in the direction it looks.
 *
 * @example signsOf().length > 8 // true
 * @example signsOf().find(s => s.id === "fame_plaque").shown({perfect: []}) // true
 * @example signsOf().find(s => s.id === "fame_plaque").shown({perfect: [{name: "Bea", score: 300}]}) // false
 */
export const signsOf = () => [
  {id: "menu_burgers", at: [33.2, 5.5, -17], face: "S", w: 4.4, h: 2.8, paint: paintMenu("BURGERS", [["Classic Burger", "$5"], ["Cheeseburger", "$6"], ["Veggie Burger", "$5"], ["Chili Dog", "$4"], ["Kids Meal", "$4"]], "ALL WITH FRIES")},
  {id: "menu_sides", at: [38, 5.5, -17], face: "S", w: 4.4, h: 2.8, paint: paintMenu("SIDES & DRINKS", [["Fries", "$3"], ["Onion Rings", "$4"], ["Nachos", "$5"], ["Soda", "$2"], ["Coffee", "$2"], ["Milkshake", "$4"]])},
  {id: "menu_today", at: [42.6, 5.5, -17], face: "S", w: 3.4, h: 2.8, paint: paintNotice({...MENU, title: "TODAY", ink: MENU.ink}, () => ["Cosmic night: Fridays", "Kids lane bumpers: always", "League: Mondays", "Two-for-one soda before 5"])},
  {id: "shoes", at: [15, 5.4, -18], face: "S", w: 10, h: 2.6, paint: paintNotice({back: "#9a2a1a", rim: "#f2e8c8", head: "#f6e04a", ink: "#fff4dc", title: "BOWLING SHOE RENTAL"}, () => ["All sizes, kids to 14  -  $2", "Socks $1  -  please return your shoes"])},
  {id: "lobby_board", at: [9, 1.8, -23], face: "S", w: 6, h: 2.6, paint: paintNotice({back: "#1c2a4a", rim: "#e8c868", head: "#e8c868", ink: "#f6ecd4", title: "TODAY AT THE HALL"}, lobbyLines)},
  {id: "arcade_sign", at: [29, 5.5, -6], face: "E", w: 8, h: 1.6, paint: paintNotice({back: "#10062a", rim: "#3dffe8", head: "#ff3df2", ink: "#e8ffff", title: "POOL  -  ARCADE"}, () => ["Tokens at the prize counter"])},
  {id: "vip_sign", at: [47, 5.6, 7.5], face: "W", w: 5, h: 1.6, paint: paintNotice({back: "#0b0806", rim: "#e0b85a", head: "#e0b85a", ink: "#a8905a", title: "VIP LANE"}, () => ["Members and guests"])},
  {id: "staff_sign", at: [34, 3.5, 20], face: "N", w: 2.6, h: 0.9, paint: paintNotice({back: "#7a1a1a", rim: "#f2e8c8", head: "#f6e04a", ink: "#fff", title: "STAFF ONLY"}, () => [])},
  {id: "fame_plaque", at: [47, 1.4, -20], face: "W", w: 2.8, h: 1.6, paint: paintNotice({back: "#14110e", rim: "#d8b060", head: "#d8b060", ink: "#f4ecd8", title: "THE PERFECT GAME"}, () => ["Twelve strikes in a row", "300"]), shown: hall => hall.perfect.length === 0},
  {id: "fame_wall", at: [58, 1.8, -19], face: "W", w: 6, h: 3, paint: paintFame},
  {id: "janitor", at: [41, 3.5, 23], face: "N", w: 2.4, h: 0.7, paint: paintNotice({back: "#1f5a4a", rim: "#f2e8c8", head: "#f2e8c8", ink: "#fff", title: "JANITOR"}, () => [])},
];

export class HallSigns {
  /** @param {object} leisure - the Leisure manager (its halls and game) */
  constructor(leisure) {
    this.L = leisure; this.g = leisure.g; this.shown = new Map(); // "hallKey/signId" -> {mesh, rev}
    this.timer = 0; this.group = new THREE.Group(); this.g.renderer.scene.add(this.group);
    this.defs = signsOf();
  }

  /** Command. Once per PERIOD_S: pictures near the player are made or painted again, those far away or no longer shown are freed. */
  update(dt) {
    if ((this.timer -= dt) > 0) return;
    this.timer = PERIOD_S;
    const p = this.g.player.body, seen = new Set();
    for (const hall of this.L.halls.list) {
      if (!insideHall(hall.o, p.x, p.z, SHOW_RANGE)) continue;
      for (const def of this.defs) {
        const key = `${hall.key}/${def.id}`, at = [hall.o.x + def.at[0], hall.o.y + def.at[1], hall.o.z + def.at[2]];
        if (def.shown && !def.shown(hall)) continue;
        if (Math.hypot(at[0] - p.x, at[2] - p.z) > SHOW_RANGE) continue;
        seen.add(key);
        const have = this.shown.get(key);
        if (!have) this.shown.set(key, this.make(def, hall, at, key));
        else if (have.rev !== hall.rev) { have.rev = hall.rev; this.paint(have.mesh.material.map, def, hall); }
      }
    }
    for (const [key, s] of this.shown) if (!seen.has(key)) { this.group.remove(s.mesh); s.mesh.material.map.dispose(); s.mesh.material.dispose(); s.mesh.geometry.dispose(); this.shown.delete(key); }
  }

  /** Command (allocates). The picture of one sign: a plane in front of its wall. */
  make(def, hall, at, key) {
    const canvas = document.createElement("canvas"); canvas.width = Math.round(def.w * PX_PER_BLOCK); canvas.height = Math.round(def.h * PX_PER_BLOCK);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    this.paint(map, def, hall);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), new THREE.MeshBasicMaterial({map}));
    const step = {S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0]}[def.face];
    mesh.position.set(at[0] + step[0] * STANDOFF, at[1], at[2] + step[1] * STANDOFF); mesh.rotation.y = PLANE_YAW[def.face];
    this.group.add(mesh);
    return {mesh, rev: hall.rev, key};
  }

  /** Command. Paints a sign's texture from the hall's state. */
  paint(map, def, hall) {
    const c = map.image; def.paint(c.getContext("2d"), c.width, c.height, hall);
    map.needsUpdate = true;
  }

  /** Command. Frees every picture. */
  dispose() {
    for (const s of this.shown.values()) { s.mesh.material.map.dispose(); s.mesh.material.dispose(); s.mesh.geometry.dispose(); }
    this.shown.clear(); this.g.renderer.scene.remove(this.group);
  }
}
