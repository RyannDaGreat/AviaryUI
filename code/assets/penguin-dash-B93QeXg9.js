var e=Object.assign({"../penguin-dash/README.md":`# Penguin Dash

A small endless runner, written in plain JavaScript with no libraries. A penguin slides down an icy slope at dusk:
jump the ice blocks and rocks, belly-slide under the glacier ledges, leap the crevasses, and catch fish for points.
Catch fish quickly one after another to build a combo: each fish in a combo is worth more than the last.

The game is running in the **live preview** next to this file. Click it, then press **Space**.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Start / jump | Space, Up or W (hold for a higher jump) | Tap |
| Belly-slide (and dive while in the air) | Down or S | Hold the left side of the screen |
| Pause | P or Esc | |
| Sound on / off | M | |

## How it is built

Everything is drawn in code on one \`<canvas>\`: the penguin, the mountains, the aurora, the fish. Sound effects come from a tiny
WebAudio synthesizer, so there are no image or audio files at all.

| File | What it does |
| --- | --- |
| \`index.html\` | The page: one canvas and one script tag |
| \`style.css\` | Makes the canvas fill the window |
| \`src/main.js\` | Sizes the canvas (sharp on high-DPI screens) and runs the fixed-step game loop |
| \`src/game.js\` | Title, playing, paused and game-over states; scoring, collisions, camera shake, the HUD |
| \`src/player.js\` | Penguin physics (jump buffering, coyote time, short hops), squash and stretch, drawing |
| \`src/world.js\` | Sky, aurora, parallax mountains, the slope, and the obstacle and fish patterns |
| \`src/particles.js\` | Snow spray, sparkles, floating score text and falling snow |
| \`src/audio.js\` | The synthesizer: jump, land, fish chime, crash |
| \`src/input.js\` | Keyboard, mouse and touch controls |

## Things to try

The preview reloads as you type, so tweaks show up right away.

- In \`src/player.js\`, raise \`JUMP_SPEED\` to jump higher, or lower \`GRAVITY\` for a floaty moon jump.
- In \`src/game.js\`, change \`TOP_SPEED\` or \`RAMP_DISTANCE\` to make the game harder or gentler.
- In \`src/world.js\`, edit the \`SKY\` colours for a different time of day, or add a new pattern to \`spawnPattern\`.
- Put the cursor on a function name and press F12 to jump to where it is defined.

Your best score is kept for this session.
`,"../penguin-dash/index.html":`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Penguin Dash</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <!-- The whole game draws into this one canvas. src/main.js sizes it to the window. -->
  <canvas id="game" tabindex="0" aria-label="Penguin Dash game. Space to jump, Down to slide, P to pause."></canvas>
  <script type="module" src="src/main.js"><\/script>
</body>
</html>
`,"../penguin-dash/src/audio.js":`// A tiny WebAudio synth for the sound effects. No sound files: every effect is a few oscillators and a burst of noise.

const MASTER_VOLUME = 0.35;
const NOISE_SECONDS = 1;          // length of the shared white-noise buffer; effects play slices of it
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // semitone steps; fish chimes climb this scale with the combo

let audio = null;
let master = null;
let noiseBuffer = null;
let muted = false;

/**
 * Command. Creates the AudioContext on the first key press or tap (browsers only allow sound after a user gesture).
 */
export function unlockAudio() {
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(audio.destination);
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * NOISE_SECONDS, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audio.state === "suspended") audio.resume();
}

/**
 * Command. Flips sound on or off.
 *
 * @returns {boolean} true when sound is now muted
 */
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
  return muted;
}

/**
 * Command. Plays one oscillator that glides from one pitch to another and fades out.
 */
function tone({type = "sine", from, to = from, duration, volume = 0.5, delay = 0}) {
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + duration);
}

/**
 * Command. Plays a slice of white noise through a sweeping low-pass filter (thumps, whooshes, crashes).
 */
function noise({duration, volume = 0.5, from = 4000, to = 200, delay = 0}) {
  const t = audio.currentTime + delay;
  const src = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  src.buffer = noiseBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(filter).connect(gain).connect(master);
  src.start(t, Math.random() * (NOISE_SECONDS - duration));
  src.stop(t + duration);
}

/**
 * Pure function. Frequency in Hz of the note \`steps\` semitones above A4 (440 Hz).
 *
 * @example noteHz(0)  // 440
 * @example noteHz(12) // 880
 */
function noteHz(steps) {
  return 440 * 2 ** (steps / 12);
}

/** Sound effects. Each is a Command that does nothing until audio is unlocked by the first key press or tap. */
export const sfx = {
  jump: () => audio && tone({type: "square", from: 300, to: 720, duration: 0.12, volume: 0.12}),
  land: () => audio && noise({duration: 0.09, volume: 0.25, from: 1200, to: 150}),
  slide: () => audio && noise({duration: 0.18, volume: 0.12, from: 6000, to: 1500}),
  fish(combo) {
    if (!audio) return;
    const step = PENTATONIC[combo % PENTATONIC.length] + 12 * Math.floor(combo / PENTATONIC.length);
    tone({type: "triangle", from: noteHz(step), duration: 0.12, volume: 0.3});
    tone({type: "sine", from: noteHz(step + 7), duration: 0.18, volume: 0.2, delay: 0.05});
  },
  crash() {
    if (!audio) return;
    noise({duration: 0.5, volume: 0.6, from: 3000, to: 80});
    tone({type: "sawtooth", from: 220, to: 40, duration: 0.45, volume: 0.25});
  },
  start() {
    if (!audio) return;
    [0, 4, 7, 12].forEach((s, i) => tone({type: "triangle", from: noteHz(s), duration: 0.16, volume: 0.25, delay: i * 0.07}));
  },
  pause: () => audio && tone({type: "sine", from: 660, to: 440, duration: 0.1, volume: 0.2}),
};
`,"../penguin-dash/src/game.js":`// The game: title screen, run, pause and game over; scoring, collisions, camera shake and the HUD.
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
 * Pure function. Shrinks a box by \`d\` on every side.
 *
 * @example inset({x: 0, y: 0, w: 20, h: 10}, 2) // {x: 2, y: 2, w: 16, h: 6}
 */
export function inset(box, d) {
  return {x: box.x + d, y: box.y + d, w: box.w - 2 * d, h: box.h - 2 * d};
}

/**
 * Pure function. Run speed after \`distance\` units: eases from START_SPEED up to TOP_SPEED.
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
      this.particles.add({x: f.x, y: f.y - 14, vy: -50, life: 0.7, size: 12, color: ACCENT, kind: "text", text: \`+\${points}\`});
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
      ctx.fillStyle = \`rgba(255, 255, 255, \${this.flash * 0.6})\`;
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
    ctx.font = \`\${weight} \${size}px \${FONT}\`;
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
    if (this.combo > 1) this.text(ctx, \`combo x\${this.combo}\`, M + 56, M + 49, {size: 15, color: ACCENT});
    this.text(ctx, \`BEST \${Math.max(this.best, this.score)}\`, view.width - M, M + 20, {size: 13, align: "right", alpha: 0.85});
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

  /** Command. A dark, rounded pill centred on (cx, cy), sized to fit \`str\` at the current font. */
  pill(ctx, str, cx, cy, size, weight, padding) {
    ctx.font = \`\${weight} \${size}px \${FONT}\`;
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
    if (this.best > 0) this.text(ctx, \`Best \${this.best}\`, cx, y + 104, {size: 14, align: "center", alpha: 0.85});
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
    const detail = \`\${this.fishCount} fish  ·  \${Math.floor(this.distance / UNITS_PER_POINT)} m\`;
    this.text(ctx, detail, cx, y + 122, {size: 14, weight: 500, align: "center", alpha: 0.85});
    this.text(ctx, this.newBest ? "New best!" : \`Best \${this.best}\`, cx, y + 146, {size: 15, align: "center", color: this.newBest ? ACCENT : HUD_COLOR});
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
`,"../penguin-dash/src/input.js":`// Keyboard, mouse and touch controls, turned into game actions.
import {unlockAudio, toggleMute} from "./audio.js";

const SLIDE_ZONE = 0.35;   // on touch screens, holding the left 35% of the screen slides; the rest jumps

const JUMP_KEYS = new Set(["Space", "ArrowUp", "KeyW"]);
const SLIDE_KEYS = new Set(["ArrowDown", "KeyS"]);
const PAUSE_KEYS = new Set(["KeyP", "Escape"]);

export class Input {
  /**
   * Command. Listens on the canvas and window and calls the game's action methods.
   *
   * @param {HTMLCanvasElement} canvas - Receives pointer events
   * @param {import("./game.js").Game} game - Gets pressJump / releaseJump / setSlide / togglePause
   */
  constructor(canvas, game) {
    this.slidePointer = null;
    window.addEventListener("keydown", (e) => {
      unlockAudio();
      if (JUMP_KEYS.has(e.code) || e.code === "Enter") {
        e.preventDefault();
        if (!e.repeat) game.pressJump();
      } else if (SLIDE_KEYS.has(e.code)) {
        e.preventDefault();
        game.setSlide(true);
      } else if (PAUSE_KEYS.has(e.code) && !e.repeat) {
        game.togglePause();
      } else if (e.code === "KeyM" && !e.repeat) {
        game.toast(toggleMute() ? "Sound off" : "Sound on");
      }
    });
    window.addEventListener("keyup", (e) => {
      if (JUMP_KEYS.has(e.code) || e.code === "Enter") game.releaseJump();
      if (SLIDE_KEYS.has(e.code)) game.setSlide(false);
    });
    canvas.addEventListener("pointerdown", (e) => {
      unlockAudio();
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      const rect = canvas.getBoundingClientRect();
      const inSlideZone = e.pointerType !== "mouse" && (e.clientX - rect.left) / rect.width < SLIDE_ZONE;
      if (inSlideZone && game.state === "playing") {
        this.slidePointer = e.pointerId;
        game.setSlide(true);
      } else {
        game.pressJump();
      }
    });
    const release = (e) => {
      if (e.pointerId === this.slidePointer) {
        this.slidePointer = null;
        game.setSlide(false);
      } else {
        game.releaseJump();
      }
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }
}
`,"../penguin-dash/src/main.js":`// Entry point: sizes the canvas, runs the fixed-step game loop, and connects input to the game.
import {Game} from "./game.js";
import {Input} from "./input.js";

const VIEW_HEIGHT = 360;      // the game is designed for 360 units of height; everything scales from this
const MIN_VIEW_WIDTH = 560;   // narrow screens zoom out so you can always see this far ahead
const STEP = 1 / 120;         // physics step in seconds; fixed so jumps feel the same at any frame rate
const MAX_FRAME = 0.1;        // a frame longer than this (tab was hidden) is not replayed in full

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const game = new Game();
const view = {width: 0, height: 0, scale: 1, dpr: 1};

/**
 * Command. Matches the canvas backing store to its CSS size times devicePixelRatio, so lines stay crisp.
 */
function resize() {
  const rect = canvas.getBoundingClientRect();
  view.dpr = window.devicePixelRatio || 1;
  view.scale = Math.min(rect.height / VIEW_HEIGHT, rect.width / MIN_VIEW_WIDTH);
  view.width = rect.width / view.scale;
  view.height = rect.height / view.scale;
  canvas.width = Math.round(rect.width * view.dpr);
  canvas.height = Math.round(rect.height * view.dpr);
}

new ResizeObserver(resize).observe(canvas);
resize();

new Input(canvas, game);
// The canvas takes focus on the first click or tap (input.js); focusing it here would be refused in a sandboxed preview.
window.addEventListener("blur", () => game.autoPause());
document.addEventListener("visibilitychange", () => document.hidden && game.autoPause());

let last = performance.now();
let pending = 0;

/**
 * Command. One animation frame: advance the simulation in fixed steps, then draw once.
 */
function frame(now) {
  pending += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  while (pending >= STEP) {
    game.update(STEP, view);
    pending -= STEP;
  }
  const s = view.scale * view.dpr;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  game.draw(ctx, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
`,"../penguin-dash/src/particles.js":`// Particles: snow spray, sparkles, floating score text, and the falling snow in front of everything.

const FLAKE_COUNT = 140;          // falling snowflakes on screen at once
const FLAKE_FALL = 26;            // base fall speed of a flake, units/s
const FLAKE_WIND = 0.35;          // flakes drift left at this share of the run speed (we are moving right)
const SPARKLE_POINTS = 4;         // sparkles are four-pointed stars

/**
 * Near-pure function (uses Math.random). A random number in [min, max).
 *
 * @example rand(2, 4) // 3.1704...
 */
export function rand(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Command. Draws a four-pointed sparkle centred on (x, y).
 */
function drawSparkle(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < SPARKLE_POINTS * 2; i++) {
    const a = (i / (SPARKLE_POINTS * 2)) * Math.PI * 2;
    const d = i % 2 === 0 ? r : r * 0.3;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fill();
}

/** Short-lived world-space particles. Each particle is a plain object; \`kind\` picks how it is drawn. */
export class Particles {
  /** Command. Starts with no particles. */
  constructor() {
    this.list = [];
  }

  /**
   * Command. Adds one particle.
   *
   * @param {{x:number, y:number, vx?:number, vy?:number, life:number, size:number, color:string,
   *          kind?:"dot"|"sparkle"|"text", gravity?:number, text?:string, drag?:number}} p
   */
  add(p) {
    this.list.push({vx: 0, vy: 0, gravity: 0, drag: 0, kind: "dot", ...p, age: 0});
  }

  /**
   * Command. Adds \`count\` particles built by \`make(i)\`.
   */
  burst(count, make) {
    for (let i = 0; i < count; i++) this.add(make(i));
  }

  /** Command. Moves every particle and drops the expired ones. */
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  /** Command. Removes every particle. */
  clear() {
    this.list.length = 0;
  }

  /** Command. Draws every particle; they fade and shrink as they age. */
  draw(ctx) {
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      if (p.kind === "text") {
        ctx.font = \`800 \${p.size}px system-ui, sans-serif\`;
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
      } else if (p.kind === "sparkle") {
        drawSparkle(ctx, p.x, p.y, p.size * (0.4 + t * 0.6));
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Screen-space snowfall, drawn over the world. Near flakes are bigger, brighter and faster (parallax). */
export class Snowfall {
  /** Command. Scatters flakes over a nominal screen; they wrap around the real view as it changes size. */
  constructor() {
    this.flakes = Array.from({length: FLAKE_COUNT}, () => ({
      x: Math.random(), y: Math.random(), depth: rand(0.3, 1), phase: rand(0, Math.PI * 2),
    }));
  }

  /**
   * Command. Moves the flakes.
   *
   * @param {number} dt - Seconds
   * @param {number} speed - Run speed in units/s (flakes stream past faster when you go faster)
   * @param {{width:number, height:number}} view - View size in units
   */
  update(dt, speed, view) {
    for (const f of this.flakes) {
      f.x -= ((speed * FLAKE_WIND * f.depth) / view.width) * dt;
      f.y += ((FLAKE_FALL * (0.5 + f.depth)) / view.height) * dt;
      f.phase += dt;
      f.x -= Math.floor(f.x);   // wrap into [0, 1)
      f.y -= Math.floor(f.y);
    }
  }

  /** Command. Draws the flakes. */
  draw(ctx, view) {
    ctx.fillStyle = "#ffffff";
    for (const f of this.flakes) {
      ctx.globalAlpha = 0.25 + f.depth * 0.6;
      ctx.beginPath();
      ctx.arc(f.x * view.width + Math.sin(f.phase) * 6 * f.depth, f.y * view.height, 0.6 + f.depth * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
`,"../penguin-dash/src/player.js":`// The penguin: jump physics, belly-sliding, squash and stretch, and drawing it in code.
// Try changing JUMP_SPEED or GRAVITY and watch the preview reload.

export const GRAVITY = 2300;     // units/s²
export const JUMP_SPEED = 760;   // upward speed at take-off: a full jump rises ~125 units and lasts ~0.66 s
const JUMP_CUT = 0.45;           // let go of jump early and keep only this share of the rising speed: a short hop
const DIVE_SPEED = 950;          // slide in mid-air to dive back to the ground at this speed
const COYOTE_TIME = 0.08;        // you can still jump this many seconds after running off an edge
const JUMP_BUFFER = 0.12;        // a jump pressed this long before landing still happens on landing
const SQUASH_STIFFNESS = 260;    // spring that pulls squash and stretch back to normal
const SQUASH_DAMPING = 16;
const LAND_SQUASH = 0.35;        // how flat the penguin goes on a hard landing
const JUMP_STRETCH = 0.3;        // how tall the penguin stretches at take-off
const TILT_EASE = 10;            // how fast the body leans into its target angle, per second

/** Hitbox sizes in units: upright, and flat on the belly. */
export const STAND = {w: 24, h: 40};
export const SLIDE = {w: 42, h: 18};

const COLORS = {body: "#1c2233", sheen: "#36405c", belly: "#fbfcff", bellyShade: "#dfe6f5", beak: "#ffa53b", feet: "#ff8a2b"};

export class Penguin {
  /** Command. Creates a penguin standing on the ground at y = groundY. */
  constructor(groundY) {
    this.groundY = groundY;
    this.reset(0);
  }

  /** Command. Puts the penguin back on the ground at world x. */
  reset(x) {
    Object.assign(this, {
      x, y: this.groundY, vx: 0, vy: 0, onGround: true, sliding: false, airTime: 0, coyote: 0, buffer: 0,
      jumpHeld: false, squash: 0, squashVel: 0, tilt: 0, spin: 0, dead: false, flap: 0,
    });
  }

  /** Command. Remembers a jump press; it fires on the next update if the penguin can jump. */
  pressJump() {
    this.buffer = JUMP_BUFFER;
    this.jumpHeld = true;
  }

  /** Command. Letting go early while still rising cuts the jump short. */
  releaseJump() {
    if (this.jumpHeld && this.vy < 0) this.vy *= JUMP_CUT;
    this.jumpHeld = false;
  }

  /** Query. The penguin's current hitbox {x, y, w, h} (top-left corner), smaller when sliding. */
  hitbox() {
    const size = this.sliding ? SLIDE : STAND;
    return {x: this.x - size.w / 2, y: this.y - size.h, w: size.w, h: size.h};
  }

  /**
   * Command. Advances physics by dt.
   *
   * @param {number} dt - Seconds
   * @param {boolean} wantSlide - Slide key held
   * @param {boolean} supported - Solid ground under the penguin (false over a crevasse)
   * @returns {{jumped:boolean, landed:number, startedSlide:boolean}} events for sound and particles;
   *   landed is the downward speed at touchdown, or 0
   */
  update(dt, wantSlide, supported) {
    const events = {jumped: false, landed: 0, startedSlide: false};
    this.buffer -= dt;
    this.coyote = this.onGround ? COYOTE_TIME : this.coyote - dt;

    if (this.dead) {
      this.vy += GRAVITY * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.tilt += this.spin * dt;
      if (supported && this.y > this.groundY && this.vy > 0) {
        this.y = this.groundY;
        this.vy *= -0.3;
        this.vx *= 0.6;
        this.spin *= 0.5;
      }
      return events;
    }

    if (this.buffer > 0 && this.coyote > 0) {
      this.vy = -JUMP_SPEED;
      this.onGround = false;
      this.buffer = 0;
      this.coyote = 0;
      this.squashVel -= JUMP_STRETCH * SQUASH_STIFFNESS * 0.1;
      events.jumped = true;
      if (!this.jumpHeld) this.vy *= JUMP_CUT;
    }

    const wasSliding = this.sliding;
    this.sliding = wantSlide;
    events.startedSlide = this.sliding && !wasSliding && this.onGround;
    if (!this.onGround && wantSlide && this.vy < DIVE_SPEED) this.vy = DIVE_SPEED;

    if (this.onGround && !supported && this.coyote <= 0) this.onGround = false;   // ran off the edge of a crevasse
    if (!this.onGround) {
      this.airTime += dt;
      this.vy += GRAVITY * dt;
      const nextY = this.y + this.vy * dt;
      if (supported && this.y <= this.groundY && nextY >= this.groundY) {
        events.landed = this.vy;
        this.y = this.groundY;
        this.vy = 0;
        this.onGround = true;
        this.airTime = 0;
        this.squashVel += Math.min(1, events.landed / JUMP_SPEED) * LAND_SQUASH * SQUASH_STIFFNESS * 0.1;
      } else {
        this.y = nextY;
      }
    }

    // Squash and stretch: a damped spring around 0 (positive = flatter, negative = taller).
    this.squashVel += (-this.squash * SQUASH_STIFFNESS - this.squashVel * SQUASH_DAMPING) * dt;
    this.squash += this.squashVel * dt;

    const targetTilt = this.onGround ? 0 : Math.max(-0.5, Math.min(0.6, this.vy / JUMP_SPEED * 0.5));
    this.tilt += (targetTilt - this.tilt) * Math.min(1, TILT_EASE * dt);
    this.flap += dt * (this.onGround ? 6 : 22);
    return events;
  }

  /** Command. Knocks the penguin backwards, spinning: the crash. */
  crash() {
    this.dead = true;
    this.vx = -160;
    this.vy = -520;
    this.spin = -9;
    this.onGround = false;
  }

  /**
   * Command. Draws the penguin with its feet at (x, y), in world space.
   *
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const sx = 1 + this.squash * 0.8;
    const sy = 1 - this.squash;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(sx, sy);
    if (this.sliding && !this.dead) this.drawBelly(ctx);
    else this.drawUpright(ctx);
    ctx.restore();
  }

  /** Command. Draws the upright, skating pose (origin at the feet). */
  drawUpright(ctx) {
    const flap = Math.sin(this.flap) * (this.onGround ? 0.15 : 0.9);
    ctx.rotate(this.tilt);
    // feet
    ctx.fillStyle = COLORS.feet;
    ellipse(ctx, -6, -1.5, 6, 2.5, 0);
    ellipse(ctx, 6, -1.5, 6, 2.5, 0);
    // back flipper
    ctx.fillStyle = COLORS.body;
    flipper(ctx, -9, -26, -0.5 - flap);
    // body
    ctx.fillStyle = COLORS.body;
    ellipse(ctx, 0, -21, 13, 21, 0);
    ctx.fillStyle = COLORS.sheen;
    ellipse(ctx, -5, -27, 4, 9, 0.3);
    // belly
    ctx.fillStyle = COLORS.belly;
    ellipse(ctx, 4, -17, 8.5, 15, 0);
    ctx.fillStyle = COLORS.bellyShade;
    ellipse(ctx, 6, -10, 5, 6, 0);
    // face
    ctx.fillStyle = COLORS.belly;
    ellipse(ctx, 6, -32, 5, 4.5, 0);
    ctx.fillStyle = COLORS.body;
    ellipse(ctx, 7.5, -32.5, 1.8, 2.2, 0);
    ctx.fillStyle = "#ffffff";
    ellipse(ctx, 8.1, -33.4, 0.7, 0.7, 0);
    // beak
    ctx.fillStyle = COLORS.beak;
    ctx.beginPath();
    ctx.moveTo(11, -31);
    ctx.lineTo(19, -28.5);
    ctx.lineTo(11, -26.5);
    ctx.fill();
    // front flipper
    ctx.fillStyle = COLORS.body;
    flipper(ctx, 0, -24, 0.4 + flap);
  }

  /** Command. Draws the belly-slide pose: lying flat, flippers back, beak forward. */
  drawBelly(ctx) {
    ctx.fillStyle = COLORS.feet;
    ellipse(ctx, -23, -6, 5, 2.5, -0.3);
    ctx.fillStyle = COLORS.body;
    ellipse(ctx, 0, -9, 22, 9, 0);
    ctx.fillStyle = COLORS.belly;
    ellipse(ctx, 2, -4.5, 17, 4.5, 0);
    ctx.fillStyle = COLORS.sheen;
    ellipse(ctx, -4, -14, 9, 2.5, 0);
    ctx.fillStyle = COLORS.body;
    flipper(ctx, -2, -9, 1.35);
    ctx.fillStyle = COLORS.belly;
    ellipse(ctx, 16, -12, 4, 3.5, 0);
    ctx.fillStyle = COLORS.body;
    ellipse(ctx, 17, -12.5, 1.6, 1.8, 0);
    ctx.fillStyle = COLORS.beak;
    ctx.beginPath();
    ctx.moveTo(21, -11);
    ctx.lineTo(29, -8.5);
    ctx.lineTo(21, -7);
    ctx.fill();
  }
}

/** Command. Fills an ellipse. */
function ellipse(ctx, x, y, rx, ry, rotation) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fill();
}

/** Command. Fills a flipper hinged at (x, y), rotated by \`angle\` radians. */
function flipper(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ellipse(ctx, 0, 9, 3.5, 10, 0);
  ctx.restore();
}
`,"../penguin-dash/src/world.js":`// The world: sky, aurora, parallax mountains, the snowy slope, crevasses, obstacles and fish.
// Everything here is generated as you go, so the run never ends.
import {GRAVITY, JUMP_SPEED} from "./player.js";
import {rand} from "./particles.js";

export const GROUND_Y = 0;            // world y of the snow surface (up is negative, like the canvas)
const SPAWN_AHEAD = 1.4;              // keep the world generated this many view-widths ahead
const START_RUNWAY = 700;             // empty snow at the start of a run, units
const LEDGE_CLEARANCE = 30;           // gap under an ice ledge: taller than a sliding penguin, shorter than a standing one
const GAP_FORGIVENESS = 6;            // you only fall if your feet are this far inside a crevasse
const FISH_SIZE = 11;
const STREAK_SPACING = 46;            // average spacing of the ice streaks that show how fast you move
const STAR_COUNT = 90;

const SKY = ["#0b1636", "#22306a", "#4c4f94", "#c98aa8", "#f6c3a6"];   // top to horizon: polar twilight
const MOUNTAIN_LAYERS = [
  // parallax: how fast the layer scrolls compared with the ground; base: share of view height where its foot sits;
  // fade: the colour its foot melts into (distant haze, then the snowfield in front)
  {parallax: 0.06, base: 0.5, height: 120, color: "#7f7fbc", fade: "#c99fb6", snow: "#d9d6f3", seed: 1.7, frequency: 0.004},
  {parallax: 0.14, base: 0.56, height: 95, color: "#5b65a6", fade: "#b9a6c8", snow: "#c8d2f2", seed: 4.2, frequency: 0.006},
  {parallax: 0.3, base: 0.62, height: 55, color: "#a9bce4", fade: "#dfe7f7", snow: "#eef3fd", seed: 8.9, frequency: 0.009},
];
const ICE = {light: "#e4f8ff", mid: "#9ddcf5", deep: "#4fa8d6", edge: "#2f7fb3"};
const SNOW = {top: "#f4f8ff", mid: "#dbe7f7", deep: "#aac0e2", streak: "#ffffff"};

/**
 * Pure function. A repeatable pseudo-random number in [0, 1) for an integer, used to place scenery details.
 *
 * @example hash(3) === hash(3) // true
 * @example hash(3)             // 0.4120...
 */
export function hash(i) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Pure function. Mountain ridge height in [0, 1] at x: a sum of sharpened sine waves, so the peaks come out pointed.
 *
 * @example ridge(0, 1.7, 0.004) // 0.31...
 */
export function ridge(x, seed, frequency) {
  const peak = (f, p) => (1 - Math.abs(Math.sin(x * f + p))) ** 2;
  return 0.55 * peak(frequency, seed) + 0.3 * peak(frequency * 2.3, seed * 1.9) + 0.15 * peak(frequency * 5.1, seed * 3.3);
}

/**
 * Pure function. Points along a jump that starts at x0 with run speed \`speed\`: where to put fish so a full jump eats them all.
 *
 * @example jumpArc(0, 300, 3) // [{x: 47.5, y: -82.6}, {x: 95, y: -114.4}, ...]
 */
export function jumpArc(x0, speed, count) {
  const airTime = (2 * JUMP_SPEED) / GRAVITY;
  return Array.from({length: count}, (_, i) => {
    const t = (airTime * (i + 1)) / (count + 1);
    return {x: x0 + speed * t, y: GROUND_Y - (JUMP_SPEED * t - (GRAVITY * t * t) / 2)};
  });
}

export class World {
  /** Command. Creates an empty world with fixed stars. */
  constructor() {
    this.stars = Array.from({length: STAR_COUNT}, (_, i) => ({x: hash(i), y: hash(i + 500) ** 1.6 * 0.55, r: 0.4 + hash(i + 900) * 1.1}));
    this.reset(0);
  }

  /** Command. Clears obstacles, crevasses and fish; the next ones start after a runway. */
  reset(x) {
    this.obstacles = [];
    this.gaps = [];
    this.fish = [];
    this.nextSpawn = x + START_RUNWAY;
  }

  /** Query. Is there solid snow under world x? */
  supported(x) {
    return !this.gaps.some((g) => x > g.x + GAP_FORGIVENESS && x < g.x + g.w - GAP_FORGIVENESS);
  }

  /** Query. The crevasse under world x, if any. */
  gapAt(x) {
    return this.gaps.find((g) => x > g.x && x < g.x + g.w);
  }

  /**
   * Command. Generates new stretches of slope ahead and forgets the ones behind.
   *
   * @param {number} camX - World x at the left edge of the view
   * @param {number} viewWidth - View width in units
   * @param {number} speed - Run speed, units/s (spacing grows with speed so there is always time to react)
   * @param {number} difficulty - 0 at the start of a run, 1 once it is as hard as it gets
   * @param {boolean} spawn - false on the title screen: scenery only
   */
  update(camX, viewWidth, speed, difficulty, spawn) {
    const behind = camX - viewWidth;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > behind);
    this.gaps = this.gaps.filter((g) => g.x + g.w > behind);
    this.fish = this.fish.filter((f) => f.x > behind && !f.gone);
    if (!spawn) {
      this.nextSpawn = Math.max(this.nextSpawn, camX + viewWidth * SPAWN_AHEAD);
      return;
    }
    while (this.nextSpawn < camX + viewWidth * SPAWN_AHEAD) {
      const length = this.spawnPattern(this.nextSpawn, speed, difficulty);
      const reaction = speed * rand(0.75, 1.5) * (1 - 0.35 * difficulty);   // seconds of warning, shrinking as you improve
      this.nextSpawn += length + reaction + 90;
    }
  }

  /**
   * Command. Places one random pattern of obstacles and fish starting at x.
   *
   * @returns {number} how much slope the pattern used, in units
   */
  spawnPattern(x, speed, difficulty) {
    const block = (bx, h) => this.obstacles.push({type: "block", x: bx, w: rand(30, 38), h});
    const arc = (x0, n) => this.fish.push(...jumpArc(x0, speed, n).map((p) => ({...p, phase: rand(0, 6)})));
    const line = (x0, n, y) => {
      for (let i = 0; i < n; i++) this.fish.push({x: x0 + i * 32, y, phase: i * 0.6});
    };
    const takeoff = speed * 0.28;   // jump this far before an obstacle to land well past it

    const patterns = [
      {weight: 3, run: () => { block(x, rand(28, 40)); arc(x - takeoff, 5); return 40; }},
      {weight: 2, run: () => { this.obstacles.push({type: "rock", x, w: rand(40, 52), h: rand(22, 30)}); return 52; }},
      {weight: 2, run: () => { line(x, 6, GROUND_Y - 16); return 190; }},
      {weight: 1 + 2 * difficulty, run: () => {
        const w = rand(70, 100) + speed * 0.12 * difficulty;
        this.gaps.push({x, w});
        arc(x + w / 2 - speed * 0.33, 5);
        return w;
      }},
      {weight: 1 + 2 * difficulty, run: () => {
        const w = rand(70, 130);
        this.obstacles.push({type: "ledge", x, w, h: LEDGE_CLEARANCE});
        line(x + 6, Math.floor(w / 32) + 1, GROUND_Y - 12);
        return w;
      }},
      {weight: 3 * difficulty, run: () => {
        block(x, rand(30, 40));
        block(x + 70, rand(30, 46));
        arc(x - takeoff + 35, 6);
        return 110;
      }},
      {weight: 2 * difficulty, run: () => {
        block(x, rand(28, 36));
        const lx = x + speed * 0.9;
        this.obstacles.push({type: "ledge", x: lx, w: rand(60, 90), h: LEDGE_CLEARANCE});
        return lx - x + 90;
      }},
    ];
    let pick = rand(0, patterns.reduce((s, p) => s + p.weight, 0));
    for (const p of patterns) {
      pick -= p.weight;
      if (pick <= 0) return p.run();
    }
    return patterns[0].run();
  }

  /** Query. The world-space hitbox {x, y, w, h} of an obstacle. Ledges reach up past the top of the screen. */
  static hitbox(o) {
    if (o.type === "ledge") return {x: o.x, y: GROUND_Y - 2000, w: o.w, h: 2000 - o.h};
    return {x: o.x, y: GROUND_Y - o.h, w: o.w, h: o.h};
  }

  // ---------------------------------------------------------------- drawing: screen space (behind the slope)

  /** Command. Paints the twilight sky, stars, moon and a slowly moving aurora. */
  drawSky(ctx, view, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, view.height * 0.7);
    SKY.forEach((c, i) => sky.addColorStop(i / (SKY.length - 1), c));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.width, view.height);

    ctx.fillStyle = "#ffffff";
    for (const [i, s] of this.stars.entries()) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(time * 1.3 + i) ** 2;
      ctx.fillRect(s.x * view.width, s.y * view.height, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    const moon = {x: view.width * 0.78, y: view.height * 0.16, r: 16};
    const glow = ctx.createRadialGradient(moon.x, moon.y, moon.r, moon.x, moon.y, moon.r * 5);
    glow.addColorStop(0, "rgba(255, 240, 220, 0.35)");
    glow.addColorStop(1, "rgba(255, 240, 220, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(moon.x - moon.r * 5, moon.y - moon.r * 5, moon.r * 10, moon.r * 10);
    ctx.fillStyle = "#fff4e6";
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
    ctx.fill();

    this.drawAurora(ctx, view, time);
  }

  /** Command. Two translucent ribbons of green and violet light that wave slowly. */
  drawAurora(ctx, view, time) {
    const ribbons = [
      {y: 0.12, amp: 18, thick: 46, color: "120, 255, 190", speed: 0.25, alpha: 0.32},
      {y: 0.2, amp: 14, thick: 34, color: "170, 140, 255", speed: -0.18, alpha: 0.22},
    ];
    const STEP = 8;   // units between ribbon samples
    ctx.globalCompositeOperation = "lighter";
    for (const r of ribbons) {
      const top = (x) => view.height * r.y + Math.sin(x * 0.012 + time * r.speed) * r.amp + Math.sin(x * 0.031 - time * r.speed * 2) * r.amp * 0.4;
      const grad = ctx.createLinearGradient(0, view.height * r.y - r.amp, 0, view.height * r.y + r.thick + r.amp);
      grad.addColorStop(0, \`rgba(\${r.color}, 0)\`);
      grad.addColorStop(0.7, \`rgba(\${r.color}, \${r.alpha})\`);
      grad.addColorStop(1, \`rgba(\${r.color}, 0)\`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let x = 0; x <= view.width + STEP; x += STEP) ctx.lineTo(x, top(x));
      for (let x = view.width + STEP; x >= 0; x -= STEP) ctx.lineTo(x, top(x) + r.thick * (0.6 + 0.4 * Math.sin(x * 0.02 + time)));
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  /** Command. Three layers of snowy mountains that scroll at different speeds (parallax). */
  drawMountains(ctx, view, scroll) {
    const STEP = 6;   // units between ridge samples
    for (const m of MOUNTAIN_LAYERS) {
      const offset = scroll * m.parallax;
      const foot = view.height * m.base;
      const y = (sx) => foot - ridge(sx + offset, m.seed, m.frequency) * m.height;
      ctx.beginPath();
      ctx.moveTo(0, view.height);
      for (let sx = 0; sx <= view.width + STEP; sx += STEP) ctx.lineTo(sx, y(sx));
      ctx.lineTo(view.width + STEP, view.height);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, foot - m.height, 0, foot + m.height * 0.5);
      fill.addColorStop(0, m.color);
      fill.addColorStop(1, m.fade);
      ctx.fillStyle = fill;
      ctx.fill();
      // snow caps: the same shape, clipped above a wavy snow line
      ctx.save();
      ctx.clip();
      ctx.fillStyle = m.snow;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let sx = 0; sx <= view.width + STEP; sx += STEP) {
        ctx.lineTo(sx, foot - m.height * (0.55 + 0.08 * Math.sin((sx + offset) * 0.05)));
      }
      ctx.lineTo(view.width + STEP, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- drawing: world space (on the slope)

  /**
   * Command. Draws the snow, crevasses and speed streaks between world x \`left\` and \`right\`.
   */
  drawGround(ctx, left, right, depth) {
    // crevasse interiors first, then the snow is drawn around them
    for (const g of this.gaps) {
      const inside = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + depth * 0.5);
      inside.addColorStop(0, ICE.deep);
      inside.addColorStop(1, "#0b1636");
      ctx.fillStyle = inside;
      ctx.fillRect(g.x, GROUND_Y, g.w, depth);
    }
    const snow = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + depth * 0.4);
    snow.addColorStop(0, SNOW.top);
    snow.addColorStop(0.15, SNOW.mid);
    snow.addColorStop(1, SNOW.deep);
    ctx.fillStyle = snow;
    let x = left;
    for (const g of [...this.gaps].sort((a, b) => a.x - b.x)) {
      if (g.x > x) ctx.fillRect(x, GROUND_Y, g.x - x, depth);
      x = Math.max(x, g.x + g.w);
    }
    if (x < right) ctx.fillRect(x, GROUND_Y, right - x, depth);

    // icy lips on crevasse edges
    ctx.fillStyle = ICE.mid;
    for (const g of this.gaps) {
      ctx.fillRect(g.x - 3, GROUND_Y, 3, 26);
      ctx.fillRect(g.x + g.w, GROUND_Y, 3, 26);
    }

    // streaks: fixed to the ground, so they rush past and show your speed
    ctx.strokeStyle = SNOW.streak;
    ctx.lineCap = "round";
    for (let i = Math.floor(left / STREAK_SPACING); i * STREAK_SPACING < right; i++) {
      const sx = i * STREAK_SPACING + hash(i) * STREAK_SPACING;
      if (!this.supported(sx) || !this.supported(sx + 30)) continue;
      const sy = GROUND_Y + 5 + hash(i + 77) * 40;
      ctx.globalAlpha = 0.35 + hash(i + 13) * 0.4;
      ctx.lineWidth = 1 + hash(i + 31) * 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 12 + hash(i + 5) * 30, sy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Command. Draws ice blocks, rocks and ice ledges. */
  drawObstacles(ctx) {
    for (const o of this.obstacles) {
      if (o.type === "block") drawIceBlock(ctx, o.x, GROUND_Y - o.h, o.w, o.h);
      else if (o.type === "rock") drawRock(ctx, o);
      else drawLedge(ctx, o);
    }
  }

  /** Command. Draws the fish that are still waiting to be caught, bobbing gently. */
  drawFish(ctx, time) {
    for (const f of this.fish) drawFishShape(ctx, f.x, f.y + Math.sin(time * 4 + f.phase) * 3, FISH_SIZE);
  }
}

/** Command. A translucent ice cube with a bright top edge and a glint. */
function drawIceBlock(ctx, x, y, w, h) {
  const fill = ctx.createLinearGradient(x, y, x + w, y + h);
  fill.addColorStop(0, ICE.light);
  fill.addColorStop(0.5, ICE.mid);
  fill.addColorStop(1, ICE.deep);
  ctx.fillStyle = fill;
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fillRect(x + 3, y + 2, w - 6, 3);
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + h - 6);
  ctx.lineTo(x + w * 0.55, y + 8);
  ctx.lineTo(x + w * 0.7, y + 8);
  ctx.lineTo(x + 12, y + h - 6);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Command. A dark rock with a snow cap. */
function drawRock(ctx, o) {
  const {x, w, h} = o;
  const shape = [[0, 0], [0.08, -0.6], [0.3, -1], [0.62, -0.88], [0.85, -0.55], [1, 0]];
  ctx.fillStyle = "#3a4158";
  ctx.beginPath();
  for (const [px, py] of shape) ctx.lineTo(x + px * w, GROUND_Y + py * h);
  ctx.fill();
  ctx.fillStyle = "#4d5672";
  ctx.beginPath();
  ctx.moveTo(x + 0.3 * w, GROUND_Y - h);
  ctx.lineTo(x + 0.62 * w, GROUND_Y - 0.88 * h);
  ctx.lineTo(x + 0.5 * w, GROUND_Y);
  ctx.lineTo(x + 0.2 * w, GROUND_Y);
  ctx.fill();
  ctx.fillStyle = SNOW.top;
  ctx.beginPath();
  ctx.moveTo(x + 0.06 * w, GROUND_Y - 0.55 * h);
  ctx.lineTo(x + 0.3 * w, GROUND_Y - h - 2);
  ctx.lineTo(x + 0.62 * w, GROUND_Y - 0.9 * h - 2);
  ctx.lineTo(x + 0.8 * w, GROUND_Y - 0.6 * h);
  ctx.quadraticCurveTo(x + 0.5 * w, GROUND_Y - 0.62 * h, x + 0.06 * w, GROUND_Y - 0.55 * h);
  ctx.fill();
}

/** Command. A wall of glacier ice hanging from above, with icicles: slide under it. */
function drawLedge(ctx, o) {
  const bottom = GROUND_Y - o.h;
  const top = GROUND_Y - 2000;
  const fill = ctx.createLinearGradient(0, bottom - 120, 0, bottom);
  fill.addColorStop(0, ICE.deep);
  fill.addColorStop(0.7, ICE.mid);
  fill.addColorStop(1, ICE.light);
  ctx.fillStyle = fill;
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 1.5;
  ctx.fillRect(o.x, top, o.w, bottom - top);
  ctx.strokeRect(o.x, top, o.w, bottom - top);
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.fillRect(o.x + 4, top, 3, bottom - top - 4);
  // strata: old snow layers pressed into the glacier
  const STRATA = 7;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  for (let i = 1; i <= STRATA; i++) {
    const sy = bottom - 10 - i * 22 - hash(Math.floor(o.x) + i * 7) * 8;
    ctx.beginPath();
    ctx.moveTo(o.x + 8, sy);
    ctx.quadraticCurveTo(o.x + o.w / 2, sy + 5 - hash(i) * 10, o.x + o.w - 2, sy + 2);
    ctx.stroke();
  }
  // icicles: tiny so the visible gap matches the hitbox
  ctx.fillStyle = ICE.light;
  const count = Math.max(2, Math.floor(o.w / 12));
  for (let i = 0; i < count; i++) {
    const ix = o.x + ((i + 0.5) * o.w) / count;
    const len = 4 + hash(Math.floor(o.x) + i) * 6;
    ctx.beginPath();
    ctx.moveTo(ix - 3, bottom);
    ctx.lineTo(ix, bottom + len);
    ctx.lineTo(ix + 3, bottom);
    ctx.fill();
  }
}

/** Command. A golden fish centred on (x, y), facing left (towards the penguin). */
export function drawFishShape(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const body = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  body.addColorStop(0, "#ffe27a");
  body.addColorStop(1, "#ff9f2e");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.8, 0);
  ctx.lineTo(size * 1.6, -size * 0.6);
  ctx.lineTo(size * 1.6, size * 0.6);
  ctx.fill();
  ctx.fillStyle = "#1c2233";
  ctx.beginPath();
  ctx.arc(-size * 0.5, -size * 0.12, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

`,"../penguin-dash/style.css":`:root {
  --night: #0d1b3e;
}

html, body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  background: var(--night);
}

#game {
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
  touch-action: none;         /* we handle taps and holds ourselves */
  user-select: none;
  -webkit-user-select: none;
  cursor: pointer;
}
`}),t=Object.assign({});export{t as binary,e as text};