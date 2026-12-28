// The game: title screen, run, pause and game over; scoring, collisions, camera shake and the HUD.
import {Penguin} from "./player.js";
import {World, GROUND_Y, drawFishShape} from "./world.js";
import {Particles, Snowfall, rand} from "./particles.js";
import {sfx} from "./audio.js";

const START_SPEED = 300;          // units/s at the start of a run
const TOP_SPEED = 560;            // the speed a long run settles at; faster than this, jumps no longer clear the widest crevasse
const RAMP_DISTANCE = 40000;      // units run before reaching top speed and full difficulty
const TITLE_SPEED = 170;          // the penguin's leisurely slide behind the title screen
const SLOPE = 0.14;               // radians the slope tilts downhill (about 8 degrees)
const PLAYER_SCREEN_X = 0.26;     // the penguin sits this far across the view
const GROUND_SCREEN_Y = 0.7;      // the slope passes under the penguin this far down the view
const UNITS_PER_POINT = 10;       // distance score: one point per 10 units
const FISH_POINTS = 10;
const COMBO_WINDOW = 1.1;         // seconds between fish that keep a combo going
const HIT_STOP = 0.14;            // the world freezes this long on a crash, so you feel the hit
const RESTART_DELAY = 0.7;        // seconds before a game over accepts "play again" (stops accidental restarts)
const FALL_DEPTH = 40;            // falling this far into a crevasse ends the run
const HITBOX_INSET = 4;           // hitboxes shrink by this much on every side: near misses count as misses
const MAX_SHAKE = 14;             // units of camera offset at full trauma
const SHAKE_DECAY = 1.6;          // trauma lost per second
const SPRAY_RATE = 0.06;          // snow spray particles per unit travelled on the ground
const BEST_KEY = "penguin-dash.best";
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const HUD_COLOR = "#ffffff";
const ACCENT = "#ffd36b";

/**
 * Pure function. Do two boxes {x, y, w, h} overlap?
 *
 * @example overlaps({x: 0, y: 0, w: 10, h: 10}, {x: 5, y: 5, w: 10, h: 10})  // true
 * @example overlaps({x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 0, w: 10, h: 10}) // false
 */
export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Pure function. Shrinks a box by `d` on every side.
 *
 * @example inset({x: 0, y: 0, w: 20, h: 10}, 2) // {x: 2, y: 2, w: 16, h: 6}
 */
export function inset(box, d) {
  return {x: box.x + d, y: box.y + d, w: box.w - 2 * d, h: box.h - 2 * d};
}

/**
 * Pure function. Run speed after `distance` units: eases from START_SPEED up to TOP_SPEED.
 *
 * @example speedAt(0)     // 300
 * @example speedAt(40000) // 560
 */
export function speedAt(distance) {
  const t = Math.min(1, distance / RAMP_DISTANCE);
  return START_SPEED + (TOP_SPEED - START_SPEED) * (1 - (1 - t) ** 2);
}

export class Game {
  /** Command. Builds the world and shows the title screen. */
  constructor() {
    this.penguin = new Penguin(GROUND_Y);
    this.world = new World();
    this.particles = new Particles();
    this.snow = new Snowfall();
    this.best = Number(localStorage.getItem(BEST_KEY) ?? 0);
    this.state = "title";
    this.time = 0;
    this.x = 0;
    this.speed = TITLE_SPEED;
    this.slideHeld = false;
    this.trauma = 0;
    this.flash = 0;
    this.hitStop = 0;
    this.message = null;
    this.resetRun();
  }

  /** Command. Zeroes the score and puts the penguin at the current spot. */
  resetRun() {
    this.distance = 0;
    this.fishCount = 0;
    this.fishScore = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.newBest = false;
    this.cause = "";
    this.fellInto = null;
    this.penguin.reset(this.x);
    this.world.reset(this.x);
    this.particles.clear();
  }

  /** Query. The current score: distance plus fish. */
  get score() {
    return Math.floor(this.distance / UNITS_PER_POINT) + this.fishScore;
  }

  // ---------------------------------------------------------------- actions (called by input.js)

  /** Command. Jump; on the title or game-over screen, start a new run. */
  pressJump() {
    if (this.state === "title" || (this.state === "over" && this.overTime > RESTART_DELAY)) this.start();
    else if (this.state === "paused") this.togglePause();
    else if (this.state === "playing") this.penguin.pressJump();
  }

  /** Command. Jump key released: a short tap makes a short hop. */
  releaseJump() {
    this.penguin.releaseJump();
  }

  /** Command. Slide key held or released. */
  setSlide(held) {
    this.slideHeld = held;
  }

  /** Command. Pauses or resumes a run. */
  togglePause() {
    if (this.state === "playing") this.state = "paused";
    else if (this.state === "paused") this.state = "playing";
    else return;
    sfx.pause();
  }

  /** Command. Pauses when the preview loses focus, so you never lose a run by clicking elsewhere. */
  autoPause() {
    if (this.state === "playing") this.togglePause();
  }

  /** Command. Shows a short message at the top of the screen. */
  toast(text) {
    this.message = {text, age: 0};
  }

  /** Command. Starts a new run. */
  start() {
    this.resetRun();
    this.state = "playing";
    this.speed = START_SPEED;
    sfx.start();
  }

  /** Command. Ends the run: crash effects, best score. */
  end(cause) {
    this.state = "over";
    this.overTime = 0;
    this.cause = cause;
    this.trauma = 1;
    this.flash = 1;
    this.hitStop = HIT_STOP;
    sfx.crash();
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      localStorage.setItem(BEST_KEY, String(this.best));
    }
  }

  // ---------------------------------------------------------------- simulation

  /**
   * Command. Advances the whole game by one fixed step.
   *
   * @param {number} dt - Seconds (the fixed step from main.js)
   * @param {{width:number, height:number}} view - View size in units
   */
  update(dt, view) {
    this.time += dt;
    if (this.message && (this.message.age += dt) > 1.5) this.message = null;
    if (this.state === "paused") return;
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }
    this.trauma = Math.max(0, this.trauma - SHAKE_DECAY * dt);
    this.flash = Math.max(0, this.flash - dt * 4);

    const p = this.penguin;
    if (this.state === "playing") this.speed = speedAt(this.distance);
    else if (this.state === "title") this.speed = TITLE_SPEED;
    else {
      this.overTime += dt;
      this.speed *= Math.exp(-6 * dt);   // the camera glides to a stop after a crash
    }
    this.x += this.speed * dt;
    if (this.state === "playing") this.distance += this.speed * dt;
    if (!p.dead && !this.fellInto) p.x = this.x;

    const camX = this.x - view.width * PLAYER_SCREEN_X;
    const difficulty = Math.min(1, this.distance / RAMP_DISTANCE);
    this.world.update(camX, view.width, this.speed, difficulty, this.state === "playing");

    const events = p.update(dt, this.slideHeld && this.state === "playing", this.world.supported(p.x));
    this.react(events, dt);
    if (this.state === "playing") this.collide();

    this.particles.update(dt);
    this.snow.update(dt, this.speed, view);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;
  }

  /** Command. Turns the penguin's physics events into sound, particles and shake. */
  react(events, dt) {
    const p = this.penguin;
    if (events.jumped) {
      sfx.jump();
      this.puff(p.x, GROUND_Y, 8);
    }
    if (events.landed > 0) {
      sfx.land();
      this.puff(p.x, GROUND_Y, 6 + Math.floor(events.landed / 60));
      this.trauma = Math.max(this.trauma, Math.min(0.35, events.landed / 3000));
    }
    if (events.startedSlide) sfx.slide();
    if (p.onGround && !p.dead && this.world.supported(p.x)) {
      const count = this.speed * dt * SPRAY_RATE * (p.sliding ? 2 : 1);
      const n = Math.floor(count) + (Math.random() < count % 1 ? 1 : 0);   // keeps the average rate exact
      for (let i = 0; i < n; i++) {
        this.particles.add({
          x: p.x - 10, y: GROUND_Y - 2, vx: -rand(40, 140), vy: -rand(30, 120), gravity: 400,
          life: rand(0.3, 0.6), size: rand(1.2, 2.6), color: "#ffffff",
        });
      }
    }
  }

  /** Command. A puff of snow at (x, y). */
  puff(x, y, count) {
    this.particles.burst(count, () => ({
      x: x + rand(-10, 10), y, vx: rand(-90, 90), vy: -rand(20, 120), gravity: 300, drag: 2,
      life: rand(0.3, 0.7), size: rand(1.5, 3.5), color: "#f4f8ff",
    }));
  }

  /** Command. Checks the penguin against obstacles, crevasses and fish. */
  collide() {
    const p = this.penguin;
    const box = inset(p.hitbox(), HITBOX_INSET);
    for (const o of this.world.obstacles) {
      if (overlaps(box, inset(World.hitbox(o), HITBOX_INSET / 2))) {
        p.crash();
        this.shatter(p.x + 10, p.y - 20);
        this.end(o.type === "ledge" ? "Bonk! Slide under the ice." : o.type === "rock" ? "Hit a rock!" : "Wiped out on the ice!");
        return;
      }
    }
    if (p.y > GROUND_Y + FALL_DEPTH) {
      this.fellInto = this.world.gapAt(p.x) ?? {x: p.x - 30, w: 60};
      this.end("Into the crevasse!");
      return;
    }
    const reach = {x: box.x - 6, y: box.y - 6, w: box.w + 12, h: box.h + 12};   // fish are easier to catch than rocks are to hit
    for (const f of this.world.fish) {
      if (f.gone || !overlaps(reach, {x: f.x - 10, y: f.y - 6, w: 20, h: 12})) continue;
      f.gone = true;
      this.combo += 1;
      this.comboTimer = COMBO_WINDOW;
      const points = FISH_POINTS * this.combo;
      this.fishCount += 1;
      this.fishScore += points;
      sfx.fish(this.combo - 1);
      this.particles.burst(7, () => ({
        x: f.x, y: f.y, vx: rand(-120, 120), vy: rand(-140, 60), drag: 3, life: rand(0.35, 0.6),
        size: rand(3, 6), color: ACCENT, kind: "sparkle",
      }));
      this.particles.add({x: f.x, y: f.y - 14, vy: -50, life: 0.7, size: 12, color: ACCENT, kind: "text", text: `+${points}`});
    }
  }

  /** Command. Ice shards and stars burst out of a crash. */
  shatter(x, y) {
    this.particles.burst(22, (i) => ({
      x, y, vx: rand(-260, 260), vy: rand(-320, 40), gravity: 900, life: rand(0.5, 1),
      size: rand(2, 5), color: i % 3 ? "#bfeaff" : "#ffffff", kind: i % 2 ? "sparkle" : "dot",
    }));
  }

  // ---------------------------------------------------------------- drawing

  /**
   * Command. Draws one frame: sky, mountains, the tilted slope with everything on it, snow, HUD and overlays.
   *
   * @param {CanvasRenderingContext2D} ctx - Already scaled so 1 unit = 1 game unit
   * @param {{width:number, height:number}} view
   */
  draw(ctx, view) {
    const shake = MAX_SHAKE * this.trauma ** 2;
    ctx.save();
    ctx.translate(rand(-shake, shake), rand(-shake, shake));
    this.world.drawSky(ctx, view, this.time);
    this.world.drawMountains(ctx, view, this.x);

    ctx.save();
    ctx.translate(view.width * PLAYER_SCREEN_X, view.height * GROUND_SCREEN_Y);
    ctx.rotate(SLOPE);
    ctx.translate(-this.x, -GROUND_Y);
    const left = this.x - view.width;
    const right = this.x + view.width * 1.5;
    this.world.drawGround(ctx, left, right, view.height * 2);
    this.world.drawObstacles(ctx);
    this.world.drawFish(ctx, this.time);
    this.drawPenguin(ctx);
    this.particles.draw(ctx);
    ctx.restore();

    this.snow.draw(ctx, view);
    this.drawSpeedLines(ctx, view);
    ctx.restore();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.6})`;
      ctx.fillRect(0, 0, view.width, view.height);
    }
    this.drawVignette(ctx, view);
    if (this.state !== "title") this.drawHud(ctx, view);
    if (this.state === "title") this.drawTitle(ctx, view);
    if (this.state === "paused") this.drawPaused(ctx, view);
    if (this.state === "over") this.drawGameOver(ctx, view);
    if (this.message) this.drawToast(ctx, view);
  }

  /** Command. The penguin and its shadow; clipped to the crevasse once it falls in. */
  drawPenguin(ctx) {
    const p = this.penguin;
    const height = GROUND_Y - p.y;
    if (height > 0 && this.world.supported(p.x)) {
      ctx.fillStyle = "rgba(30, 50, 100, 0.25)";
      ctx.beginPath();
      ctx.ellipse(p.x, GROUND_Y + 1, Math.max(4, 14 - height * 0.06), 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    if (this.fellInto) {
      const BIG = 4000;   // larger than any view, for "everything above the snow"
      ctx.beginPath();
      ctx.rect(p.x - BIG, GROUND_Y - BIG, BIG * 2, BIG);
      ctx.rect(this.fellInto.x, GROUND_Y - 1, this.fellInto.w, BIG);
      ctx.clip();
    }
    p.draw(ctx);
    ctx.restore();
  }

  /** Command. Faint streaks across the screen once you are going fast. */
  drawSpeedLines(ctx, view) {
    const strength = (this.speed - START_SPEED) / (TOP_SPEED - START_SPEED);
    if (strength <= 0 || this.state !== "playing") return;
    const LINES = 12;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    for (let i = 0; i < LINES; i++) {
      const y = (i + 0.5) * (view.height / LINES) + Math.sin(i * 7.1) * 10;
      const len = 40 + 60 * strength;
      const x = view.width - (((this.time * this.speed * 1.5 + i * 211) % (view.width + len)));
      ctx.globalAlpha = 0.12 * strength;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Command. Darkens the corners slightly to frame the scene. */
  drawVignette(ctx, view) {
    const r = Math.hypot(view.width, view.height) / 2;
    const g = ctx.createRadialGradient(view.width / 2, view.height / 2, r * 0.55, view.width / 2, view.height / 2, r);
    g.addColorStop(0, "rgba(5, 10, 30, 0)");
    g.addColorStop(1, "rgba(5, 10, 30, 0.35)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.width, view.height);
  }

  /** Command. Draws text with a soft shadow so it reads on any background. */
  text(ctx, str, x, y, {size = 16, weight = 700, color = HUD_COLOR, align = "left", alpha = 1} = {}) {
    ctx.globalAlpha = alpha;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(8, 14, 40, 0.45)";
    ctx.fillText(str, x + 1, y + 2);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.globalAlpha = 1;
  }

  /** Command. Score, fish and best score. */
  drawHud(ctx, view) {
    const M = 18;   // margin from the edges
    this.text(ctx, String(this.score), M, M + 26, {size: 30, weight: 800});
    drawFishShape(ctx, M + 9, M + 44, 7);
    this.text(ctx, String(this.fishCount), M + 26, M + 49, {size: 15});
    if (this.combo > 1) this.text(ctx, `combo x${this.combo}`, M + 56, M + 49, {size: 15, color: ACCENT});
    this.text(ctx, `BEST ${Math.max(this.best, this.score)}`, view.width - M, M + 20, {size: 13, align: "right", alpha: 0.85});
  }

  /** Command. A rounded, translucent panel behind overlay text. */
  panel(ctx, view, w, h) {
    const x = (view.width - w) / 2;
    const y = (view.height - h) / 2;
    ctx.fillStyle = "rgba(10, 18, 48, 0.55)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
    return {x, y, cx: view.width / 2};
  }

  /** Command. A dark, rounded pill centred on (cx, cy), sized to fit `str` at the current font. */
  pill(ctx, str, cx, cy, size, weight, padding) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const w = ctx.measureText(str).width + padding * 2;
    const h = size + padding * 1.2;
    ctx.fillStyle = "rgba(10, 18, 48, 0.5)";
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fill();
  }

  /** Command. The title screen. */
  drawTitle(ctx, view) {
    const cx = view.width / 2;
    const y = view.height * 0.3 + Math.sin(this.time * 2) * 4;
    this.text(ctx, "Penguin Dash", cx, y, {size: 52, weight: 900, align: "center"});
    this.text(ctx, "Slide downhill, jump the ice, catch every fish.", cx, y + 30, {size: 15, weight: 500, align: "center", alpha: 0.9});
    const start = "Press Space or tap to start";
    this.pill(ctx, start, cx, y + 66, 18, 700, 16);
    this.text(ctx, start, cx, y + 72, {size: 18, align: "center", color: ACCENT, alpha: 0.75 + 0.25 * Math.sin(this.time * 4)});
    if (this.best > 0) this.text(ctx, `Best ${this.best}`, cx, y + 104, {size: 14, align: "center", alpha: 0.85});
    const keys = "Space / Up: jump (hold for higher)   ·   Down: slide   ·   P: pause   ·   M: sound";
    const touch = "Touch: tap to jump, hold the left side to slide";
    this.pill(ctx, keys, cx, view.height - 40, 12, 500, 14);
    this.text(ctx, keys, cx, view.height - 36, {size: 12, weight: 500, align: "center", alpha: 0.9});
    this.pill(ctx, touch, cx, view.height - 16, 11, 500, 12);
    this.text(ctx, touch, cx, view.height - 12, {size: 11, weight: 500, align: "center", alpha: 0.8});
  }

  /** Command. The pause overlay. */
  drawPaused(ctx, view) {
    const {y, cx} = this.panel(ctx, view, 260, 110);
    this.text(ctx, "Paused", cx, y + 50, {size: 32, weight: 800, align: "center"});
    this.text(ctx, "P or Space to continue", cx, y + 82, {size: 14, weight: 500, align: "center", alpha: 0.85});
  }

  /** Command. The game-over panel with the score. */
  drawGameOver(ctx, view) {
    const {y, cx} = this.panel(ctx, view, 360, 190);
    this.text(ctx, this.cause, cx, y + 42, {size: 20, weight: 800, align: "center"});
    this.text(ctx, String(this.score), cx, y + 96, {size: 48, weight: 900, align: "center"});
    const detail = `${this.fishCount} fish  ·  ${Math.floor(this.distance / UNITS_PER_POINT)} m`;
    this.text(ctx, detail, cx, y + 122, {size: 14, weight: 500, align: "center", alpha: 0.85});
    this.text(ctx, this.newBest ? "New best!" : `Best ${this.best}`, cx, y + 146, {size: 15, align: "center", color: this.newBest ? ACCENT : HUD_COLOR});
    if (this.overTime > RESTART_DELAY) {
      this.text(ctx, "Space or tap to go again", cx, y + 174, {size: 13, weight: 600, align: "center", alpha: 0.6 + 0.4 * Math.sin(this.time * 4)});
    }
  }

  /** Command. A short message near the top (sound on/off). */
  drawToast(ctx, view) {
    const alpha = Math.min(1, (1.5 - this.message.age) * 3);
    this.text(ctx, this.message.text, view.width / 2, 34, {size: 14, align: "center", alpha});
  }
}
