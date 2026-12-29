/**
 * Labels over the Frontier's people and towns, plain DOM projected onto the canvas each frame (like chat.js bubbles): over every resident in sight a job chip and what they are
 * doing, so a watcher reads a whole street; over every town, from far, its name and what it is for. People's labels are a toggle (the dock's Labels button); the town labels
 * show only while the player is outside that town (inside, the name plate says it). The texts come from peoplecard.js labelOf and towncard.js; nothing is decided here.
 * Distances and heights are invented, not approved by owner.
 *
 * Glossary: label = one DOM element; pool = the elements made so far, reused (a frame that needs fewer hides the rest).
 */
import * as THREE from "three";
import {labelOf} from "./peoplecard.js";
import {JOB_TUNIC} from "./goods.js";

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
  }

  /** Command. Puts a pooled label at a world point (blocks) with a chip colour, chip letter and text, or hides it when the point is behind the camera or off screen. */
  place(label, x, y, z, color, letter, text) {
    const p = this.v.set(x, y, z).project(this.g.renderer.camera), box = this.g.canvas.getBoundingClientRect();
    if (!(p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1)) { label.box.style.display = "none"; return; }
    label.chip.style.background = color; label.chip.textContent = letter; label.text.textContent = text;
    label.box.style.display = "block";
    label.box.style.transform = `translate(calc(${(p.x + 1) / 2 * box.width}px - 50%), calc(${(1 - p.y) / 2 * box.height}px - 100%))`;
  }

  /** Command. Draws the label of each resident near the player (or hides them all when the toggle is off). */
  updatePeople() {
    const av = this.rt.avatars, b = this.g.player.body, tod = this.rt.timeOfDay(); let used = 0;
    if (this.on) {
      for (const e of av.entries.values()) {
        if (!e.mob || Math.hypot(e.mob.body.x - b.x, e.mob.body.z - b.z) > PEOPLE_RADIUS) continue;
        const l = labelOf(e.person, e.chat ? `is talking with ${e.chat.with.person.name}` : e.mob.doing ?? av.placeAt(e, tod).doing);
        const label = (this.people[used] ??= makeLabel(this.host)); used++;
        this.place(label, e.mob.body.x, e.mob.body.y + PEOPLE_HEIGHT, e.mob.body.z, JOB_TUNIC[l.job] ?? "#8a8f98", l.job === "idle" ? IDLE_CHIP : l.job[0].toUpperCase(), `${e.person.name.split(" ")[0]}: ${l.text}`);
      }
    }
    for (let i = used; i < this.people.length; i++) this.people[i].box.style.display = "none";
  }

  /** Command. Draws the name and kind of every town the player is not in. */
  updateTowns() {
    const desk = this.rt.story, here = this.rt.townHere(); let used = 0;
    for (const t of this.rt.plan.towns) {
      const card = desk.card(t.id);
      if (!card || (here.inside && here.town.id === t.id)) continue;
      const label = (this.towns[used] ??= makeLabel(this.host)); used++;
      this.place(label, t.cx, this.rt.ground.heightAt(Math.floor(t.cx), Math.floor(t.cz)) + TOWN_HEIGHT, t.cz, card.color, card.name[0], `${card.name}: ${card.kind ?? "new"} ${card.stage}, ${card.pop}`);
    }
    for (let i = used; i < this.towns.length; i++) this.towns[i].box.style.display = "none";
  }

  /** Command. One frame. */
  update() { this.updatePeople(); this.updateTowns(); }

  /** Command. Removes every label. */
  dispose() { for (const l of [...this.people, ...this.towns]) l.box.remove(); this.people = []; this.towns = []; }
}
