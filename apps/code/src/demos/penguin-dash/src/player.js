// The penguin: jump physics, belly-sliding, squash and stretch, and drawing it in code.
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

/** Command. Fills a flipper hinged at (x, y), rotated by `angle` radians. */
function flipper(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ellipse(ctx, 0, 9, 3.5, 10, 0);
  ctx.restore();
}
