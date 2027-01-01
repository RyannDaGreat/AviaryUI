/**
 * Labels over the Frontier's people and towns, plain DOM projected onto the canvas each frame (like chat.js bubbles): over every resident in sight a job chip and what they are
 * doing, so a watcher reads a whole street; over every town, from far, its name and what it is for. People's labels are a toggle (the dock's Labels button); the town labels
 * show only while the player is outside that town (inside, the name plate says it). The texts come from peoplecard.js labelOf and towncard.js; nothing is decided here.
 * Distances and heights are invented, not approved by owner.
 *
 * Glossary: label = one DOM element; pool = the elements made so far, reused (a frame that needs fewer hides the rest).
 */
import * as THREE from "three";
import {labelOf, bodyDoing} from "./peoplecard.js";
import {JOB_TUNIC} from "./goods.js";
import {OPAQUE} from "../../blocks.js";

/** Seconds a town label keeps its last answer to "can the player see that town" (a walk of one block cell per step is long for 400 blocks; a view does not change in a quarter of a second). Invented, not approved by owner. */
const SIGHT_REFRESH_SECONDS = 0.25;

/**
 * Query (reads blocks). Whether an opaque block lies between two points: the straight line is walked one block at a time (a block is the smallest thing that can hide a label).
 * A cell that is not loaded ends the walk as clear: what lies there is not known, and far land is drawn without blocks.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock - world.getBlock: id, or -1 where nothing is loaded
 * @param {number[]} from - [x, y, z] the eye
 * @param {number[]} to - [x, y, z] the point looked at
 * @returns {boolean}
 * @example lineBlocked((x, y, z) => x === 5 ? 1 : 0, [0.5, 1, 0.5], [10.5, 1, 0.5]) // true when block id 1 is opaque (a wall at x = 5)
 * @example lineBlocked(() => 0, [0, 1, 0], [10, 1, 0]) // false (open air)
 */
export function lineBlocked(getBlock, from, to) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), steps = Math.ceil(length);
  for (let i = 1; i < steps; i++) {
    const t = i / steps, id = getBlock(Math.floor(from[0] + (to[0] - from[0]) * t), Math.floor(from[1] + (to[1] - from[1]) * t), Math.floor(from[2] + (to[2] - from[2]) * t));
    if (id < 0) return false;
    if (OPAQUE[id] === 1) return true;
  }
  return false;
}

/**
 * Pure function. Whether two screen rectangles overlap.
 *
 * @param {{left: number, top: number, right: number, bottom: number}} a
 * @param {{left: number, top: number, right: number, bottom: number}} b
 * @returns {boolean}
 * @example rectsOverlap({left: 0, top: 0, right: 10, bottom: 10}, {left: 5, top: 5, right: 15, bottom: 15}) // true
 * @example rectsOverlap({left: 0, top: 0, right: 10, bottom: 10}, {left: 10, top: 0, right: 20, bottom: 10}) // false (they only touch)
 */
export const rectsOverlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Blocks within which a resident's label is drawn (further, the words are too small to read and the street too crowded). */
const PEOPLE_RADIUS = 40;
/** Blocks above a resident's feet where their label sits, and above the ground at a town's middle where its label sits. */
const PEOPLE_HEIGHT = 2.2, TOWN_HEIGHT = 18;
/** The chip letter of a resident with no job (a child, an elder). */
const IDLE_CHIP = "-";
/** Layer over the canvas (under the dialogs, over the world and the bubbles). */
const LAYER = 3;
const BOX_CSS = `position:absolute;left:0;top:0;display:none;pointer-events:none;white-space:nowrap;z-index:${LAYER};background:var(--panel, rgba(16,18,24,0.85));color:var(--text, #e8e8e8);box-shadow:0 0 0 var(--line-width, 1px) var(--strong-line, #5a6070);font-size:var(--font-size-small, 13px);padding:0 var(--space-small, 3px);line-height:1.4;`;
const CHIP_CSS = "display:inline-block;width:1.2em;text-align:center;margin-right:var(--space-small, 3px);color:#fff;text-shadow:0 0 2px #000;";

/** Command. Makes a label element with a chip and a text span. */
function makeLabel(host) {
  const box = Object.assign(document.createElement("div"), {style: BOX_CSS}), chip = Object.assign(document.createElement("span"), {style: CHIP_CSS}), text = document.createElement("span");
  box.append(chip, text); host.appendChild(box);
  return {box, chip, text};
}

export class Labels {
  /** @param {object} rt - the FrontierRuntime (g, avatars, plan, ground, state, timeOfDay, story) */
  constructor(rt) {
    this.rt = rt; this.g = rt.g; this.host = rt.g.canvas.parentElement ?? document.body;
    this.people = []; this.towns = []; this.on = false; this.v = new THREE.Vector3();
    this.sight = new Map(); // town id -> {at: seconds of the look, seen}
  }

  /**
   * Command. Puts a pooled label at a world point (blocks) with a chip colour, chip letter and text, or hides it when the point is behind the camera or off screen.
   * @returns {{left: number, top: number, right: number, bottom: number}|null} where the label now stands on screen (canvas pixels), or null when it is hidden
   */
  place(label, x, y, z, color, letter, text) {
    const p = this.v.set(x, y, z).project(this.g.renderer.camera), box = this.g.canvas.getBoundingClientRect();
    if (!(p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1)) { label.box.style.display = "none"; return null; }
    label.chip.style.background = color; label.chip.textContent = letter; label.text.textContent = text;
    label.box.style.display = "block";
    const px = (p.x + 1) / 2 * box.width, py = (1 - p.y) / 2 * box.height, w = label.box.offsetWidth, h = label.box.offsetHeight;
    label.box.style.transform = `translate(calc(${px}px - 50%), calc(${py}px - 100%))`;
    return {left: px - w / 2, top: py - h, right: px + w / 2, bottom: py};
  }

  /** Query. Whether nothing solid lies between the player's eyes and a point (a name tag must not show through a wall). @param {number[]} at - [x, y, z] */
  seen(at) {
    const eye = this.g.player.eye, d = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], len = Math.hypot(...d);
    return len < 1e-6 || this.g.world.firstSolidT(eye, d.map(v => v / len), len) === Infinity;
  }

  /** Command. Draws the label of each resident near the player (or hides them all when the toggle is off): nearest first, a tag behind a wall is left out, and one that would land on a nearer tag (or on the corner panel) is left out too. */
  updatePeople() {
    const av = this.rt.avatars, b = this.g.player.body, tod = this.rt.timeOfDay(); let used = 0;
    const picked = this.rt.story.selected ?? (this.rt.story.follow.active ? this.rt.story.follow.id : null); // the person whose card is up: their tag shows even with the tags off, and first, so the card says which villager on screen it is about
    if (this.on || picked !== null) {
      const near = [...av.entries.values()].filter(e => e.mob && (this.on || e.person.id === picked)).map(e => ({e, dist: e.person.id === picked ? -1 : Math.hypot(e.mob.body.x - b.x, e.mob.body.z - b.z)})).filter(({dist}) => dist <= PEOPLE_RADIUS).sort((x, y) => x.dist - y.dist), taken = this.hudRects();
      for (const {e} of near) {
        const plan = e.chat || e.mob.doing ? null : av.placeAt(e, tod); // the words follow the body, not the plan's leg name (peoplecard.js bodyDoing)
        const l = labelOf(e.person, e.chat ? `is talking with ${e.chat.with.person.name}` : e.mob.doing ?? bodyDoing(plan.doing, plan, e.mob.body).doing);
        const label = (this.people[used] ??= makeLabel(this.host)); used++;
        const at = [e.mob.body.x, e.mob.body.y + PEOPLE_HEIGHT, e.mob.body.z];
        const rect = e.person.id === picked || this.seen(at) ? this.place(label, at[0], at[1], at[2], JOB_TUNIC[l.job] ?? "#8a8f98", l.job === "idle" ? IDLE_CHIP : l.job[0].toUpperCase(), `${e.person.name.split(" ")[0]}: ${l.text}`) : null;
        if (rect && e.person.id !== picked && taken.some(r => rectsOverlap(r, rect))) label.box.style.display = "none";
        else if (rect) taken.push(rect);
        else label.box.style.display = "none";
      }
    }
    for (let i = used; i < this.people.length; i++) this.people[i].box.style.display = "none";
  }

  /**
   * Command (refreshes the sight cache every SIGHT_REFRESH_SECONDS). Whether the player can see the point a town's label hangs at: nothing opaque on the line from the eye to it.
   * @param {number} id - the town
   * @param {number[]} eye - [x, y, z]
   * @param {number[]} at - [x, y, z] the label's anchor
   * @param {number} now - seconds
   * @returns {boolean}
   */
  townInSight(id, eye, at, now) {
    const old = this.sight.get(id);
    if (old && now - old.at < SIGHT_REFRESH_SECONDS) return old.seen;
    const seen = !lineBlocked((x, y, z) => this.g.world.getBlock(x, y, z), eye, at);
    this.sight.set(id, {at: now, seen});
    return seen;
  }

  /**
   * Query (reads layout). The screen rectangles a tag must stay off: the corner panel and the game's toast (the Field Guide line, a camera mode: it stands at the top centre for a few seconds).
   * @returns {Array<{left: number, top: number, right: number, bottom: number}>}
   */
  hudRects() {
    const box = this.g.canvas.getBoundingClientRect();
    const toasts = [...document.querySelectorAll(".hud-top .hud-pill")].map(el => { const r = el.getBoundingClientRect(); return {left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top}; });
    return [this.wherePanelRect(), ...toasts];
  }

  /**
   * Query (reads layout). Where the game's own corner panel ("On the road, ..." / the town the player is in) stands, in canvas pixels, so a town tag never lands on it.
   * @returns {{left: number, top: number, right: number, bottom: number}}
   */
  wherePanelRect() {
    const r = this.rt.hud.where.getBoundingClientRect(), box = this.g.canvas.getBoundingClientRect();
    return {left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top};
  }

  /**
   * Command. Draws the name and kind of every town the player is not in and can see (a name hangs over a town like a signpost: a wall or a house in the way hides it), nearest first;
   * a label that would land on a nearer one is left out, so two towns in the same direction do not print over each other.
   */
  updateTowns() {
    const desk = this.rt.story, here = this.rt.townHere(), cam = this.g.renderer.camera.position, eye = [cam.x, cam.y, cam.z], now = performance.now() / 1000, taken = this.hudRects();
    const drawn = this.g.renderer.fog.far; // past this the land fades to pure fog: a tag there would hang over ground nobody can see, and no town stands under it
    const towns = this.rt.plan.towns.filter(t => desk.card(t.id) && !(here.inside && here.town.id === t.id)).map(t => ({t, dist: Math.hypot(t.cx - cam.x, t.cz - cam.z)})).filter(({dist}) => dist <= drawn).sort((a, b) => a.dist - b.dist);
    let used = 0;
    for (const {t} of towns) {
      const card = desk.card(t.id), label = (this.towns[used] ??= makeLabel(this.host)); used++;
      const at = [t.cx, this.rt.ground.heightAt(Math.floor(t.cx), Math.floor(t.cz)) + TOWN_HEIGHT, t.cz];
      const rect = this.townInSight(t.id, eye, at, now) ? this.place(label, at[0], at[1], at[2], card.color, card.name[0], `${card.name}: ${card.kind ?? "new"} ${card.stage}, ${card.pop}`) : null;
      if (rect && taken.some(r => rectsOverlap(r, rect))) label.box.style.display = "none";
      else if (rect) taken.push(rect);
      else label.box.style.display = "none";
    }
    for (let i = used; i < this.towns.length; i++) this.towns[i].box.style.display = "none";
  }

  /** Command. One frame. Tags are drawn only while the player has the game (the pointer is locked or free): over the Ready card or a menu they would print over it. */
  update() {
    const input = this.g.input;
    if (!input.locked && !input.free) { for (const l of [...this.people, ...this.towns]) l.box.style.display = "none"; return; }
    this.updatePeople();
    if (this.rt.story.notes) this.updateTowns();
    else for (const l of this.towns) l.box.style.display = "none";
  }

  /** Command. Removes every label. */
  dispose() { for (const l of [...this.people, ...this.towns]) l.box.remove(); this.people = []; this.towns = []; }
}
