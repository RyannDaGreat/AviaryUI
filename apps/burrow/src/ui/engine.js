/**
 * Engine: the browser side of a running game. Owns the renderer, camera, input and the frame loop; runs the game on a fixed 60 Hz step and draws once per animation frame.
 * Reads settings through `getSettings()` each frame, so changes in the settings dialog apply at once.
 */
import {Renderer} from "../game/render/renderer.js";
import {Camera} from "../game/render/camera.js";
import {drawScene} from "../game/render/scene.js";
import {registerSprites} from "../game/art/sprites.js";
import {registerCreatureSprites} from "../game/art/creatures.js";
import {registerBossSprites} from "../game/art/bosses.js";
import {Input} from "./input.js";
import {tryQuickHeal, tryQuickMana} from "../game/core/useitem.js";
import {DT, TILE} from "../game/consts.js";
import {ITEM} from "../game/data/items.js";
import {audio} from "./audio.js";
import {saveBytes} from "./files.js";

// A frame longer than this many fixed steps (a hidden tab, a debugger pause) is dropped instead of replayed: replaying would freeze the page for seconds.
const MAX_STEPS_PER_FRAME = 8;
const TEXT_FONT_PX = 11, TEXT_OUTLINE = 3;
const BAR_W = 22, BAR_H = 3, BAR_OFFSET = 6;
const FPS_WINDOW = 0.5;  // seconds over which the fps readout averages
const ZOOM_STEP = 1.15;
const DEFAULT_REACH_TILES = 4.5;

export class Engine {
  /**
   * @param {{canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, getSettings: () => object, isBlocked: () => boolean, onAction: (name: string) => void}} o
   *   isBlocked: true while a dialog or panel holds the keyboard; onAction: UI actions (inventory, map, pause...)
   */
  constructor({canvas, overlay, getSettings, isBlocked, onAction, onError}) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.ctx = overlay.getContext("2d");
    this.getSettings = getSettings;
    this.isBlocked = isBlocked;
    this.onError = onError;
    this.renderer = new Renderer(canvas);
    registerSprites(this.renderer.sprites);
    registerCreatureSprites(this.renderer.sprites);
    registerBossSprites(this.renderer.sprites);
    this.camera = new Camera();
    this.audio = audio;
    this.input = new Input({canvas, getSettings, isBlocked, onAction, onHotbar: i => this.selectSlot(i), onZoom: d => this.zoomBy(d), onQuick: k => this.quick(k)});
    this.game = null;
    this.zoom = getSettings().quality.zoom;
    this.running = false;
    this.accumulator = 0;
    this.last = 0;
    this.time = 0;
    this.fps = 0; this.fpsFrames = 0; this.fpsClock = 0;
    this.stats = {updateMs: 0, renderMs: 0, steps: 0};
    this.frame = this.frame.bind(this);
  }

  /** Command. Attach a game: renderer world, listeners, camera. */
  setGame(game) {
    this.game = game;
    this.renderer.setWorld(game.world);
    this.camera.placed = false;
    this.camera.snap(game);
    this.audio.attach(game);
    this.input.attach(game, this.camera, () => this.zoom);
  }

  /** Command. Start the frame loop. */
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.input.listen();
    requestAnimationFrame(this.frame);
  }

  /** Command. Stop the loop and release the input listeners. */
  stop() {
    this.running = false;
    this.input.unlisten();
    this.audio.detach();
  }

  /** Command. Change the zoom by a factor (the wheel with Ctrl, or the zoom keys). */
  zoomBy(direction) {
    this.zoom *= direction > 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    this.getSettings().quality.zoom = this.zoom;
  }

  /** Command. Select a hotbar slot. */
  selectSlot(i) { if (this.game) this.game.player.selected = ((i % 10) + 10) % 10; }

  /** Command. Quick heal or quick mana from the key. */
  quick(kind) {
    const g = this.game;
    if (!g || g.player.dead) return;
    (kind === "heal" ? tryQuickHeal : tryQuickMana)(g, g.player);
  }

  /** Command. One animation frame: step the game, draw. */
  frame(now) {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const game = this.game;
    if (!game) return;
    const dt = Math.max(0, Math.min((now - this.last) / 1000, MAX_STEPS_PER_FRAME * DT));  // the first frame's timestamp can be older than `last`
    this.last = now;
    this.time += dt;
    this.accumulator += dt;
    const t0 = performance.now();
    let steps = 0;
    while (this.accumulator >= DT) {
      this.input.apply(game.player);
      game.update(DT);
      this.camera.update(game, DT);
      this.accumulator -= DT;
      steps++;
    }
    this.stats.updateMs = performance.now() - t0;
    this.stats.steps = steps;
    this.draw();
    this.audio.update(game, dt, this.camera);
    this.trackFps(dt);
  }

  /** Command. Draw the current state without stepping it (also used by tests that drive `game.update` themselves). */
  draw() {
    const game = this.game, s = this.getSettings();
    const t0 = performance.now();
    this.audio.applySettings(s.audio);
    this.zoom = s.quality.zoom;  // the settings slider, the wheel and the zoom keys all write this one value
    const view = this.camera.view(game, this.zoom, this.time, {shake: s.quality.screenShake, ambient: game.creative && game.fullbright ? 1 : 0});
    const cursor = this.cursorHighlight(game);
    const snap = this.renderer.render(view, batch => drawScene(batch, game, this.time, cursor));
    this.snap = snap;
    this.input.snap = snap;
    this.drawOverlay(game, snap, s);
    if (this.wantScreenshot) { this.wantScreenshot = false; this.saveScreenshot().catch(this.onError); }
    this.stats.renderMs = performance.now() - t0;
  }

  /** Query. The tile under the mouse and whether the held item can reach it (null while the mouse is off the canvas or a panel is open). */
  cursorHighlight(game) {
    if (!this.input.mouseInside || this.isBlocked() || game.player.dead) return null;
    const p = game.player, tx = Math.floor(p.input.aimX / TILE), ty = Math.floor(p.input.aimY / TILE);
    const held = p.inv.slots[p.selected], def = held && ITEM[held.id];
    const reach = ((def?.reach ?? DEFAULT_REACH_TILES) + p.stats.build) * TILE;
    const ok = Math.hypot((tx + 0.5) * TILE - (p.x + p.w / 2), (ty + 0.5) * TILE - (p.y + p.h / 2)) <= reach;
    return {tx, ty, ok};
  }

  /** Command. Floating damage numbers and small health bars on the 2D overlay canvas. */
  drawOverlay(game, snap, s) {
    const c = this.ctx, o = this.overlay, dpr = this.renderer.width / o.clientWidth;
    if (o.width !== this.renderer.width || o.height !== this.renderer.height) { o.width = this.renderer.width; o.height = this.renderer.height; }
    c.clearRect(0, 0, o.width, o.height);
    const toX = wx => (wx - snap.camX) * snap.scale, toY = wy => (wy - snap.camY) * snap.scale;
    if (s.interface.damageNumbers) {
      c.textAlign = "center"; c.lineJoin = "round";
      for (const t of game.texts) {
        const fade = Math.min(1, t.life / (t.max * 0.5));
        c.globalAlpha = fade;
        c.font = `bold ${Math.round(TEXT_FONT_PX * (t.size ?? 1) * dpr)}px var(--font-interface, sans-serif)`;
        c.lineWidth = TEXT_OUTLINE * dpr; c.strokeStyle = "rgba(0,0,0,0.75)"; c.strokeText(t.text, toX(t.x), toY(t.y));
        c.fillStyle = t.color; c.fillText(t.text, toX(t.x), toY(t.y));
      }
      c.globalAlpha = 1;
    }
    for (const e of game.enemies) {
      if (e.dead || e.noHealthBar || e.hp >= e.maxHp || e.boss) continue;
      const w = BAR_W * snap.scale, h = BAR_H * snap.scale, x = toX(e.x + e.w / 2) - w / 2, y = toY(e.y) - BAR_OFFSET * snap.scale;
      c.fillStyle = "rgba(0,0,0,0.7)"; c.fillRect(x - 1, y - 1, w + 2, h + 2);
      c.fillStyle = "#e0505a"; c.fillRect(x, y, w * Math.max(0, e.hp / e.maxHp), h);
    }
  }

  /** Command. Ask for a screenshot of the next frame (the canvas must be read in the frame it was drawn). */
  requestScreenshot() { this.wantScreenshot = true; }

  /** Command. Save the game canvas (with its overlay) as a PNG file. Rejects when the PNG cannot be made or saved; the caller reports it. */
  async saveScreenshot() {
    const flat = Object.assign(document.createElement("canvas"), {width: this.canvas.width, height: this.canvas.height});
    const c = flat.getContext("2d");
    c.drawImage(this.canvas, 0, 0); c.drawImage(this.overlay, 0, 0);
    const blob = await new Promise((resolve, reject) => flat.toBlob(b => (b ? resolve(b) : reject(new Error("the browser could not encode the PNG"))), "image/png"));
    await saveBytes(new Uint8Array(await blob.arrayBuffer()), {suggestedName: `penguin-burrow-${Date.now()}.png`, description: "PNG image", extension: ".png"});
  }

  /** Command. Update the fps readout. */
  trackFps(dt) {
    this.fpsFrames++; this.fpsClock += dt;
    if (this.fpsClock >= FPS_WINDOW) { this.fps = this.fpsFrames / this.fpsClock; this.fpsFrames = 0; this.fpsClock = 0; }
  }
}
