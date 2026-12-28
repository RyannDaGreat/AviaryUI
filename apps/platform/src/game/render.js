/* Drawing of levels (editor) and live games (play) on a 2D canvas, with the art from art.js. The context is set up by
   the caller so that one unit is one art pixel; these functions draw in world px. */

import {TILE} from "./constants.js";
import {TILE_BY_CODE, EMPTY} from "./tiles.js";
import {ENTITY_BY_TYPE, entityRect} from "./entities.js";
import {tileOffset} from "./engine.js";
import {drawBackground} from "./backgrounds.js";
import {drawText, textWidth} from "./font.js";

const HUD_PAD = 6;  // art px between the HUD and the view's edges
const BLINK_STEPS = 4;  // the hurt blink toggles every this many steps
const ITEM_BOB = 2;  // px items float up and down
const ITEM_BOB_PERIOD = 40;  // steps per bob
const STAR_CYCLE = 3;  // steps per invincibility palette

/**
 * Pure function. The tile rectangle visible through a world-px rectangle, clamped to the level.
 *
 * @example visibleTiles({x: 20, y: 0, w: 64, h: 32}, 100, 100) // {x0: 1, y0: 0, x1: 5, y1: 2}
 */
export function visibleTiles(view, w, h) {
  return {
    x0: Math.max(0, Math.floor(view.x / TILE)), y0: Math.max(0, Math.floor(view.y / TILE)),
    x1: Math.min(w - 1, Math.floor((view.x + view.w) / TILE)), y1: Math.min(h - 1, Math.floor((view.y + view.h) / TILE)),
  };
}

/**
 * Command (draws). One tile layer over a tile rectangle. Autotile neighbours past the level's sides and bottom count as
 * the same code, so ground runs into the edges without caps.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} art - from createArt()
 * @param {string[]} cells - flat layer codes
 * @param {{w: number, h: number, theme: string}} size
 * @param {string} layer - "back" | "main" | "front"
 * @param {{x0, y0, x1, y1}} rect - tiles to draw
 * @param {number} frame - animation step
 * @param {(tx: number, ty: number) => {dx: number, dy: number}} [offset] - per-tile draw offset (bumps, crumbles)
 */
export function drawLayer(ctx, art, cells, {w, h, theme}, layer, rect, frame, offset = null) {
  for (let ty = rect.y0; ty <= rect.y1; ty++) {
    for (let tx = rect.x0; tx <= rect.x1; tx++) {
      const code = cells[ty * w + tx];
      if (code === EMPTY || !TILE_BY_CODE[code]) continue;
      const same = (dx, dy) => {
        const x = tx + dx, y = ty + dy;
        if (x < 0 || x >= w || y >= h) return true;
        if (y < 0) return false;
        return cells[y * w + x] === code;
      };
      const o = offset ? offset(tx, ty) : null;
      art.drawTile(ctx, code, theme, layer, tx * TILE + (o?.dx ?? 0), ty * TILE + (o?.dy ?? 0), same, frame);
    }
  }
}

/** Pure function. Whether a tile keeps going below the level's bottom edge: plain terrain and liquid (not blocks or decor). */
function runsOnBelow(code) {
  const info = TILE_BY_CODE[code];
  return Boolean(info) && (info.hazard === "liquid" || (info.solid === "solid" && !info.bump && !info.breakable && !info.crumble));
}

/**
 * Command (draws). The bottom row's terrain and liquid carried on below the level, when the view reaches past the
 * bottom edge (a short level in a tall window), so the ground never ends in a strip of sky.
 */
function drawBelowLevel(ctx, art, cells, {w, h, theme}, rect, bottom, frame) {
  const rows = Math.ceil(bottom / TILE);
  for (let ty = h; ty < rows; ty++) {
    for (let tx = rect.x0; tx <= rect.x1; tx++) {
      const code = cells[(h - 1) * w + tx];
      if (code !== EMPTY && runsOnBelow(code)) art.drawTile(ctx, code, theme, "main", tx * TILE, ty * TILE, () => true, frame);
    }
  }
}

/**
 * Pure function. The sprite an entity shows in the editor (its resting look).
 *
 * @example entitySprite({type: "door", color: "teal"}) // {name: "door_teal", flip: false}
 * @example entitySprite({type: "waddler", dir: "left"}) // {name: "waddler_walk", flip: true}
 */
export function entitySprite(entity) {
  const flip = entity.dir === "left";
  switch (entity.type) {
    case "waddler": case "spikeback": case "charger": return {name: `${entity.type}_walk`, flip};
    case "hopper": return {name: "hopper_idle", flip};
    case "flutter": return {name: "flutter_fly", flip: false};
    case "cannon": return {name: "cannon", flip};
    case "key": return {name: `key_${entity.color}`, flip: false};
    case "door": return {name: `door_${entity.color}`, flip: false};
    case "spring": return {name: entity.power === "super" ? "spring_super" : "spring", flip: false};
    case "checkpoint": return {name: "checkpoint_off", flip: false};
    default: return {name: entity.type, flip: false};
  }
}

/**
 * Command (draws). A moving platform slab of `width` px at a top-left.
 */
export function drawPlatform(ctx, art, x, y, width) {
  const count = Math.max(1, Math.round(width / TILE));
  for (let i = 0; i < count; i++) {
    const name = count === 1 ? "platform_mid" : i === 0 ? "platform_left" : i === count - 1 ? "platform_right" : "platform_mid";
    art.drawSprite(ctx, name, x + i * TILE + TILE / 2, y + TILE / 2);
  }
}

/**
 * Command (draws). The level's entities as the editor shows them, with travel paths for moving things.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} art
 * @param {object} level
 * @param {number} frame
 * @param {{path: string, line: number}} colors - CSS colours for path guides; line is the guide width in px
 */
export function drawEditorEntities(ctx, art, level, frame, colors) {
  for (const e of level.entities) {
    const r = entityRect(e);
    if (e.type === "platform") {
      drawPlatform(ctx, art, e.x * TILE, e.y * TILE + TILE / 2, e.width * TILE);
      guide(ctx, colors, e.x * TILE, e.y * TILE + TILE / 2, e.width * TILE, TILE / 2, e.axis === "x" ? e.range * TILE : 0, e.axis === "y" ? -e.range * TILE : 0);
      continue;
    }
    const {name, flip} = entitySprite(e);
    art.drawSprite(ctx, name, (r.x + r.w / 2) * TILE, (e.y + 1) * TILE, {frame, flip});
    if (e.type === "flutter") {
      const half = e.range * TILE / 2;
      const cx = (e.x + 0.5) * TILE, cy = (e.y + 0.5) * TILE;
      ctx.save(); ctx.strokeStyle = colors.path; ctx.lineWidth = colors.line; ctx.setLineDash([colors.line * 3, colors.line * 3]);
      ctx.beginPath();
      if (e.axis === "x") { ctx.moveTo(cx - half, cy); ctx.lineTo(cx + half, cy); } else { ctx.moveTo(cx, cy - half); ctx.lineTo(cx, cy + half); }
      ctx.stroke(); ctx.restore();
    }
  }
}

/** Command (draws). A dashed ghost of where a platform travels to, with a line from its start. */
function guide(ctx, colors, x, y, w, h, dx, dy) {
  if (!dx && !dy) return;
  ctx.save();
  ctx.strokeStyle = colors.path; ctx.lineWidth = colors.line; ctx.setLineDash([colors.line * 3, colors.line * 3]);
  ctx.strokeRect(x + dx + colors.line / 2, y + dy + colors.line / 2, w - colors.line, h - colors.line);
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.lineTo(x + w / 2 + dx, y + h / 2 + dy); ctx.stroke();
  ctx.restore();
}

/**
 * Pure function. The sprite and options for a live actor, or null for actors drawn some other way.
 *
 * @example actorSprite({kind: "spring", power: "normal", squash: 3, alive: true}, 0).name // "spring"
 */
export function actorSprite(a, step) {
  const flip = a.dir < 0;
  const dead = !a.alive;
  switch (a.kind) {
    case "waddler": return a.dead === "squash" ? {name: "waddler_squash", flip} : {name: "waddler_walk", flip, flipY: dead, frame: a.t};
    case "spikeback": return {name: "spikeback_walk", flip, flipY: dead, frame: a.t};
    case "hopper": return {name: a.airborne ? "hopper_jump" : "hopper_idle", flip, flipY: dead, frame: a.t};
    case "flutter": return {name: "flutter_fly", flip, flipY: dead, frame: a.t};
    case "icicle": return {name: "icicle", dx: a.state === "shake" ? ((a.t >> 1) % 2 ? 1 : -1) : 0};
    case "cannon": return {name: "cannon", flip: a.entity.dir === "left"};
    case "shot": return {name: "cannonball", flip: a.vx < 0, frame: a.t};
    case "charger": return {name: a.state === "charge" ? "charger_charge" : "charger_walk", flip, flipY: dead, frame: a.state === "stun" ? 0 : a.t};
    case "coinpop": return {name: "coin", frame: a.t * 3};
    case "herring": case "frost": case "wing": case "shard": case "gem":
      return {name: a.kind, flip: a.kind === "herring" && a.dir < 0, frame: step, dy: a.bob ? Math.round(Math.sin((step / ITEM_BOB_PERIOD) * 2 * Math.PI) * ITEM_BOB) : 0};
    case "key": return {name: `key_${a.color}`, frame: step, dy: Math.round(Math.sin((step / ITEM_BOB_PERIOD) * 2 * Math.PI) * ITEM_BOB)};
    case "door": return {name: a.open ? "door_open" : `door_${a.color}`};
    case "spring": return {name: a.power === "super" ? "spring_super" : "spring", index: a.squash > 0 ? 1 : 0};
    case "checkpoint": return {name: a.on ? "checkpoint_on" : "checkpoint_off", frame: step};
    case "goal": return {name: "goal", frame: step};
    case "sign": return {name: "sign"};
    case "snowball": return {name: "snowball", frame: a.t};
    default: return null;
  }
}

/**
 * Pure function. The player's sprite name and options.
 *
 * @example playerSprite({big: false, pose: "run", animStep: 3, facing: -1, star: 0, power: "none", invuln: 0}, 0).name // "pip_small_run"
 */
export function playerSprite(p, step) {
  const variant = p.star > 0 ? `star${Math.floor(step / STAR_CYCLE) % 4}` : p.power === "frost" ? "frost" : "normal";
  return {name: `pip_${p.big ? "big" : "small"}_${p.pose}`, frame: Math.floor(p.animStep), flip: p.facing < 0, variant};
}

/**
 * Command (draws). A whole game frame: background, layers, actors, player, particles and the HUD.
 *
 * @param {CanvasRenderingContext2D} ctx - transform: identity
 * @param {object} art
 * @param {object} game - engine state
 * @param {number} scale - device px per art px
 * @param {{width: number, height: number}} canvas - device px
 * @param {{showHud?: boolean, time?: number, colors: object}} options
 */
export function drawGame(ctx, art, game, scale, canvas, {showHud = true, time = 0} = {}) {
  const viewW = canvas.width / scale, viewH = canvas.height / scale;
  const shakeX = game.shake ? Math.round(Math.sin(game.step * 1.7) * game.shake) : 0;
  const shakeY = game.shake ? Math.round(Math.cos(game.step * 2.3) * game.shake) : 0;
  const camX = Math.round((game.camera.x + shakeX) * scale) / scale, camY = Math.round((game.camera.y + shakeY) * scale) / scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  drawBackground(ctx, game.theme, camX, camY, viewW, viewH, time);
  ctx.setTransform(scale, 0, 0, scale, -camX * scale, -camY * scale);
  const rect = visibleTiles({x: camX - TILE, y: camY - TILE, w: viewW + 2 * TILE, h: viewH + 2 * TILE}, game.w, game.h);
  const size = {w: game.w, h: game.h, theme: game.theme};
  drawLayer(ctx, art, game.level.layers.back, size, "back", rect, game.step);
  for (const plat of game.platforms) drawPlatform(ctx, art, Math.round(plat.x), Math.round(plat.y), plat.w);
  drawLayer(ctx, art, game.tiles, size, "main", rect, game.step, (tx, ty) => tileOffset(game, tx, ty));
  drawBelowLevel(ctx, art, game.tiles, size, rect, camY + viewH, game.step);
  for (const a of game.actors) {
    const s = actorSprite(a, game.step);
    if (s) art.drawSprite(ctx, s.name, Math.round(a.x + (s.dx ?? 0)), Math.round(a.y + (s.dy ?? 0)), s);
  }
  drawPlayer(ctx, art, game);
  drawParticles(ctx, art, game);
  drawLayer(ctx, art, game.level.layers.front, size, "front", rect, game.step);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (game.flash) { ctx.fillStyle = `rgba(255,255,255,${game.flash / 40})`; ctx.fillRect(0, 0, viewW, viewH); }
  if (showHud) drawHud(ctx, art, game, viewW);
}

/** Command (draws). The player, with blink, wings and invincibility palette. */
function drawPlayer(ctx, art, game) {
  const p = game.player;
  if (p.invuln > 0 && Math.floor(p.invuln / BLINK_STEPS) % 2 === 0 && game.status === "playing") return;
  const s = playerSprite(p, game.step);
  const x = Math.round(p.x), y = Math.round(p.y);
  const WING_LIFT = 0.55;  // the wings sit a little above the middle of the body
  if (p.power === "wing") art.drawSprite(ctx, "wings", x - p.facing * 3, Math.round(y - p.h * WING_LIFT) + 5, {frame: p.onGround ? 0 : game.step * 2, flip: s.flip});
  art.drawSprite(ctx, s.name, x, y, s);
}

/** Command (draws). Dust, sparkles, debris, score text. */
function drawParticles(ctx, art, game) {
  const colors = art.themeColors(game.theme);
  for (const q of game.particles) {
    const x = Math.round(q.x), y = Math.round(q.y);
    switch (q.kind) {
      case "puff": art.drawSprite(ctx, "puff", x, y, {index: Math.floor((q.t / q.life) * 4)}); break;
      case "sparkle": art.drawSprite(ctx, "sparkle", x, y + 4, {index: Math.floor((q.t / q.life) * 4)}); break;
      case "ring": art.drawSprite(ctx, "ring", x, y + 8, {index: Math.floor((q.t / q.life) * 4)}); break;
      case "bit": art.drawSprite(ctx, "brickbit", x, y + 4, {flip: q.vx < 0, flipY: Math.floor(q.t / 6) % 2 === 1}); break;
      case "feather": ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 1 - q.t / q.life; ctx.fillRect(x, y, 2, 1); ctx.globalAlpha = 1; break;
      case "splash": ctx.fillStyle = colors.accent; ctx.fillRect(x, y, 2, 2); break;
      case "text": drawText(ctx, q.text, x, y - 4, {align: "center", color: "#ffffff"}); break;
      default: throw new Error(`Unknown particle kind ${q.kind}`);
    }
  }
}

/**
 * Pure function. Seconds left as the clock shows it.
 *
 * @example clockText(61 * 60) // "061"
 * @example clockText(Infinity) // "--"
 */
export function clockText(steps) {
  return isFinite(steps) ? String(Math.ceil(steps / 60)).padStart(3, "0") : "--";
}

/** Command (draws). Coins, gems, keys, score and clock along the top; the sign's text. */
function drawHud(ctx, art, game, viewW) {
  const s = game.stats;
  const y = HUD_PAD;
  art.drawSprite(ctx, "coin", HUD_PAD + 6, y + 10, {index: 0});
  drawText(ctx, `×${String(s.coins).padStart(2, "0")}`, HUD_PAD + 14, y + 2);
  if (s.gemsTotal) {
    art.drawSprite(ctx, "gem", HUD_PAD + 56, y + 11, {index: 0});
    drawText(ctx, `${s.gems}/${s.gemsTotal}`, HUD_PAD + 65, y + 2);
  }
  game.keys.forEach((color, i) => art.drawSprite(ctx, `key_${color}`, HUD_PAD + 106 + i * 14, y + 10, {index: 0}));
  drawText(ctx, String(s.score).padStart(6, "0"), viewW / 2, y + 2, {align: "center"});
  const clock = clockText(game.timeLeft);
  drawText(ctx, `TIME ${clock}`, viewW - HUD_PAD, y + 2, {align: "right", color: game.hurry && game.step % 30 < 15 ? "#ff8a7a" : "#ffffff"});
  if (game.sign) drawSign(ctx, game.sign.text, viewW);
}

/** Command (draws). A sign's message in a box near the top of the view, wrapped to lines. */
function drawSign(ctx, text, viewW) {
  const LINE = 10;  // art px per text line
  const PAD = 6;
  const maxW = Math.min(viewW - 40, 260);
  const lines = wrapText(text.toUpperCase(), maxW);
  const w = Math.max(...lines.map(line => textWidth(line))) + PAD * 2;
  const h = lines.length * LINE + PAD * 2 - 3;
  const x = Math.round((viewW - w) / 2), y = 28;
  ctx.fillStyle = "rgba(10, 16, 28, 0.86)"; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  lines.forEach((line, i) => drawText(ctx, line, x + PAD, y + PAD + i * LINE));
}

/**
 * Pure function (given textWidth). Greedy word wrap to a pixel width.
 *
 * @example wrapText("A B", 1000) // ["A B"]
 */
export function wrapText(text, maxW) {
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next) > maxW && line) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Command (draws). A tile or entity icon for the palette into a small canvas (the palette's button art).
 *
 * @param {HTMLCanvasElement} canvas - drawn at its own size, art centred and scaled by whole pixels
 * @param {object} art
 * @param {{kind: "tile"|"entity", id: string}} item
 * @param {string} theme
 */
export function drawIcon(canvas, art, item, theme) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  if (item.kind === "tile") {
    const scale = Math.max(1, Math.floor(canvas.width / TILE));
    const off = (canvas.width - TILE * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, off, off);
    art.drawTile(ctx, item.id, theme, "main", 0, 0, (dx, dy) => dy > 0 || (dy === 0 && dx !== 0), 0);
    return;
  }
  const info = ENTITY_BY_TYPE[item.id];
  const sprite = item.id === "platform" ? {name: "platform_mid"} : entitySprite({type: item.id, ...Object.fromEntries(info.props.map(p => [p.key, p.default])), dir: "right"});
  const {w, h} = art.spriteSize(sprite.name);
  const scale = Math.max(1, Math.floor(canvas.width / Math.max(w, h, TILE)));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const cw = canvas.width / scale, ch = canvas.height / scale;
  art.drawSprite(ctx, sprite.name, cw / 2, Math.round((ch + h) / 2), {index: 0, flip: sprite.flip});
}
