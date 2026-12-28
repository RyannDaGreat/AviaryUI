/**
 * The player's side of the full-size alley (leisure/alleysite.js is the lane's): taking a ball, throwing it, and the picture hints that say what to do without reading.
 *
 *   take    right click a Bowling Ball Rack for its ball, or the Ball Return for the ball that came back (the ball is an item in your hand, alleyitems.js);
 *   throw   standing on a lane's approach with a ball: press the right button (the aim is where you look), hold it to throw harder, turn while you hold it to curve the
 *           ball, let go to throw. A line of cubes shows the way the ball will go, the hook included;
 *   hints   a few pictures at the bottom of the screen: a mouse with the right button lit, a ball, an arrow, a bar that fills. No word is needed.
 */
import {ITEM} from "../items.js";
import {HOTBAR_SLOTS} from "../inventory.js";
import {BALLS, LANE_HALF, makeShot} from "./alley.js";
import {ballItemKey} from "./alleyitems.js";

/** Seconds the button must be held for a full-strength throw. A quick click still throws (at the slowest speed). */
const CHARGE_S = 1.2;
/** Spin of the ball per radian the player turns while holding: a quarter turn (about 1.6 rad) is a hook of 1.6, half the lane's width at the pins and more. */
const SPIN_PER_RAD = 1;
/** Seconds between updates of the aim cubes. */
const GUIDE_PERIOD = 0.05;
/** The look at which hints show: the lane counts as near within this many blocks of the foul line. */
const NEAR_LANE = 30;
/** Power used for the aim line before the button is pressed: half, so the line shows a typical throw. */
const PREVIEW_POWER = 0.5;

/** Pure function. The index in BALLS of a ball item definition, or -1. @example ballOf({key: "bowling_ball_blue"}) // 2 */
export const ballOf = item => item ? BALLS.findIndex((_, i) => ballItemKey(i) === item.key) : -1;

/**
 * Pure function. The angle (radians, positive toward +v) of a direction in a lane frame, from the lane's axis.
 *
 * @param {{ax: number, az: number}} frame @param {number[]} dir - [dx, dy, dz]
 * @example angleIn({ax: 0, az: 1}, [0, 0, 1]) // 0
 * @example angleIn({ax: 0, az: 1}, [1, 0, 1]) // -0.7853981633974483
 */
export const angleIn = (frame, dir) => Math.atan2(-dir[0] * frame.az + dir[2] * frame.ax, dir[0] * frame.ax + dir[2] * frame.az);

/** Pictures (inline SVG, 48 by 48): a mouse whose right button is lit, an arrow, the lane with its pins, a bent arrow for the curve (flipped for the other way). */
const PICTURES = {
  mouse: `<svg viewBox="0 0 48 48"><rect x="12" y="4" width="24" height="40" rx="12" fill="#2a2a32" stroke="#f6ecd4" stroke-width="2"/><path d="M24 4 H28 A8 8 0 0 1 36 12 V22 H24Z" fill="#ffc83a"/><path d="M24 4 V22 M12 22 H36" stroke="#f6ecd4" stroke-width="2" fill="none"/></svg>`,
  arrow: `<svg viewBox="0 0 48 48"><path d="M6 24 H34 M24 12 L36 24 L24 36" stroke="#f6ecd4" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  lane: `<svg viewBox="0 0 48 48"><path d="M14 44 L20 6 H28 L34 44Z" fill="#dcbd80" stroke="#f6ecd4" stroke-width="2"/><g fill="#f4f0e6"><circle cx="24" cy="10" r="2"/><circle cx="21.5" cy="13" r="2"/><circle cx="26.5" cy="13" r="2"/></g></svg>`,
  curve: `<svg viewBox="0 0 48 48"><path d="M10 40 C10 20 26 20 36 8 M28 8 H36 V16" stroke="#ffc83a" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};
/** Pure function. A picture of a ball in a colour (hex number). @example ballPicture(0xff0000).includes("#ff0000") // true */
export const ballPicture = colour => `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="#${colour.toString(16).padStart(6, "0")}" stroke="#f6ecd4" stroke-width="2"/><g fill="#14141a"><circle cx="19" cy="17" r="2.4"/><circle cx="26" cy="15" r="2.4"/><circle cx="23" cy="22" r="2.4"/></g></svg>`;

/** Sizes of the hint bar (pixels): a picture's side, the gap, the padding, the corner, the power bar's width and height, and how far above the bottom of the screen the bar sits (a share of the height). */
const HINT = {picture: 56, gap: 12, pad: 12, corner: 16, barW: 120, barH: 16, lift: "26%", z: 30};

export class AlleyHand {
  /** @param {object} leisure */
  constructor(leisure) {
    this.L = leisure; this.g = leisure.g; this.charge = null; this.guideT = 0; this.hintKey = "";
    this.el = document.createElement("div");
    Object.assign(this.el.style, {position: "fixed", left: "50%", bottom: HINT.lift, transform: "translateX(-50%)", display: "none", alignItems: "center", gap: `${HINT.gap}px`,
      padding: `${HINT.pad}px`, background: "rgba(20,16,12,0.75)", border: "2px solid #d8b878", borderRadius: `${HINT.corner}px`, pointerEvents: "none", zIndex: String(HINT.z)});
    document.body.appendChild(this.el);
  }

  /* ---------------- the ball in the hand ---------------- */

  /** Command. Puts ball `i` in the player's hand: into the selected slot when it is empty, else into a free slot, which is then selected. */
  give(i) {
    const inv = this.g.inventory, id = ITEM[ballItemKey(i)];
    if (!inv.slots[inv.selected]) { inv.slots[inv.selected] = {id, n: 1}; return; }
    const hotbarFree = inv.slots.findIndex((s, k) => !s && k < HOTBAR_SLOTS);
    if (hotbarFree >= 0) { inv.slots[hotbarFree] = {id, n: 1}; inv.selected = hotbarFree; return; }
    const packFree = inv.slots.findIndex((s, k) => !s && k >= HOTBAR_SLOTS); // a full hotbar: the stack in hand moves to the pack and the ball takes its place
    if (packFree < 0) { this.g.say("Your pack is full"); return; }
    inv.slots[packFree] = inv.slots[inv.selected]; inv.slots[inv.selected] = {id, n: 1};
  }

  /** Command. Takes the ball out of the hand (it was thrown or put back). */
  takeAway(slot) { this.g.inventory.takeOne(slot); }

  /* ---------------- right click ---------------- */

  /**
   * Command. A right click on a rack or a ball return, with anything in hand (even a block: these are things to use, sneak to build against them). A rack gives its ball, or
   * takes the ball in hand back; a return gives the ball that came back. Returns true when it was used.
   *
   * @param {{target: object|null}} interact @param {{key: string}|null} held - the item in hand
   */
  take(interact, held) {
    const t = interact.target, ball = ballOf(held);
    if (!t) return false;
    for (const site of this.L.sites.values()) {
      if (site.kind === "rack" && site.owns(t.x, t.y, t.z)) { if (ball >= 0) this.takeAway(this.g.inventory.selected); else this.give(site.ball); return true; }
      if (site.kind === "alley" && site.isHood(t.x, t.y, t.z) && site.dock >= 0 && ball < 0) { this.give(site.takeDocked()); return true; }
    }
    return false;
  }

  /**
   * Command. A right click with a ball in hand: starts the throw when the player stands on a lane's approach. Returns true when it did.
   *
   * @param {{key: string}|null} held - the item in hand
   */
  use(held) {
    const ball = ballOf(held);
    if (ball < 0) return false;
    const site = this.laneUnder();
    if (!site) return false;
    this.charge = {site, ball, slot: this.g.inventory.selected, t: 0, angle: angleIn(site.frame, this.g.player.dir)};
    return true;
  }

  /** Query. The lane whose approach the player stands on, or null. */
  laneUnder() {
    const body = this.g.player.body;
    for (const site of this.L.sites.values()) if (site.kind === "alley" && site.placeOf(body).onApproach) return site;
    return null;
  }

  /* ---------------- every frame ---------------- */

  /** Command. One frame: grows the charge and throws when the button is let go, keeps the aim cubes, shows the hint. */
  update(dt) {
    const p = this.g.player, held = this.g.interact.held, ball = ballOf(held);
    if (this.charge) this.updateCharge(dt, p);
    else this.updateAim(dt, p, ball);
    this.showHint(this.hintFor(ball));
  }

  /** Command. The button is down: more power, the spin from how far the player turned; letting go throws. */
  updateCharge(dt, p) {
    const c = this.charge, inv = this.g.inventory;
    c.t += dt;
    const power = Math.min(1, c.t / CHARGE_S), turn = angleIn(c.site.frame, p.dir) - c.angle, spin = turn * SPIN_PER_RAD;
    const v = Math.max(-LANE_HALF, Math.min(LANE_HALF, c.site.placeOf(p.body).v)), shot = makeShot(v, c.angle, power, spin, c.ball);
    c.power = power; c.spin = spin;
    if (this.g.input.isDown("use") && inv.slots[c.slot]) { this.aim(c.site, shot, dt); return; }
    this.charge = null; c.site.showGuide(null);
    if (!shot || !inv.slots[c.slot]) return;
    if (c.site.throwBall(shot)) this.takeAway(c.slot);
  }

  /** Command. Not charging: while a ball is in hand on an approach, the cubes show a straight throw where the player looks. */
  updateAim(dt, p, ball) {
    const site = ball >= 0 ? this.laneUnder() : null;
    for (const s of this.L.sites.values()) if (s.kind === "alley" && s !== site && s.guideShot) s.showGuide(null);
    if (!site) return;
    const v = Math.max(-LANE_HALF, Math.min(LANE_HALF, site.placeOf(p.body).v));
    this.aim(site, makeShot(v, angleIn(site.frame, p.dir), PREVIEW_POWER, 0, ball), dt);
  }

  /** Command. Updates the aim cubes about 20 times a second. */
  aim(site, shot, dt) {
    this.guideT -= dt;
    if (this.guideT > 0) return;
    this.guideT = GUIDE_PERIOD; site.showGuide(shot);
  }

  /* ---------------- the pictures ---------------- */

  /** Query. The hint to show as a list of pictures (names of PICTURES, or a ball's number in BALLS), a charge bar, or null. */
  hintFor(ball) {
    if (this.charge) return {charge: true};
    const t = this.g.interact.target;
    if (ball < 0) {
      if (!t) return null;
      for (const s of this.L.sites.values()) {
        if (s.kind === "rack" && s.owns(t.x, t.y, t.z)) return {pics: ["mouse", s.ball]};
        if (s.kind === "alley" && s.isHood(t.x, t.y, t.z) && s.dock >= 0) return {pics: ["mouse", s.dock]};
      }
      return null;
    }
    if (this.laneUnder()) return {pics: ["mouse", ball, "arrow", "lane"]};
    for (const s of this.L.sites.values()) if (s.kind === "alley" && s.distanceTo(this.g.player.body) < NEAR_LANE) return {pics: [ball, "arrow", "lane"]};
    return null;
  }

  /** Command. Shows a hint (the DOM is rebuilt only when the hint changes; the power bar only changes its width). */
  showHint(hint) {
    if (!hint) { if (this.hintKey) { this.el.style.display = "none"; this.hintKey = ""; } return; }
    const c = this.charge, key = JSON.stringify(hint) + (c ? Math.sign(c.spin) : "");
    if (key !== this.hintKey) {
      this.hintKey = key; this.el.style.display = "flex";
      const pic = html => `<div style="width:${HINT.picture}px;height:${HINT.picture}px">${html}</div>`, named = n => typeof n === "number" ? ballPicture(BALLS[n].colour) : PICTURES[n];
      if (hint.charge) {
        const flip = c.spin < 0 ? "transform:scaleX(-1)" : "";
        this.el.innerHTML = `${pic(PICTURES.mouse)}${pic(ballPicture(BALLS[c.ball].colour))}<div style="width:${HINT.barW}px;height:${HINT.barH}px;border:2px solid #f6ecd4;border-radius:${HINT.barH}px;overflow:hidden"><div data-bar style="height:100%;width:0;background:#ffc83a"></div></div><div data-curve style="width:${HINT.picture}px;height:${HINT.picture}px;${flip}">${PICTURES.curve}</div>`;
      } else this.el.innerHTML = hint.pics.map(n => pic(named(n))).join("");
    }
    if (c) {
      this.el.querySelector("[data-bar]").style.width = `${Math.round(c.power * 100)}%`;
      this.el.querySelector("[data-curve]").style.opacity = Math.abs(c.spin) > 0.05 ? "1" : "0.25";
    }
  }

  /** Command. Removes the hint bar. */
  dispose() { this.el.remove(); }
}
