/**
 * The weapon wheel. Hold the Weapon Wheel key (Y) and move the mouse to a weapon in the ring, let go to take it in your hand (a weapon in the pack swaps with the
 * hotbar slot in your hand). A quick tap swaps back to the weapon you held before. While the wheel is open the mouse moves the pointer in the ring, not the view.
 * `Wheel` is updated by military/index.js; the ring is drawn by ui/WeaponWheel.svelte from `hud()`.
 * With a wand or staff in hand (magic/) the same key opens the Cast Wheel instead: the ring holds the spells of the focus, taking one selects its slot, a tap picks the next spell.
 */
import {HOTBAR_SLOTS} from "../inventory.js";
import {items} from "../items.js";

/** Longest tap (seconds) of the key that still counts as a tap and swaps to the last weapon. */
const TAP_SECONDS = 0.2;
/** How far the pointer can leave the middle (mouse counts: the sum of mouse movement). */
const POINTER_REACH = 140;
/** Share of the reach in the middle where no weapon is picked. */
const DEAD_SHARE = 0.3;
/** Mouse counts of movement under which a hold is still a tap. */
const TAP_MOVE = 10;

/**
 * Pure function. The weapons in the pack for the ring, in slot order: guns, blades, shields and the grapple hook.
 *
 * @param {Array<{id: number}|null>} slots - inventory slots
 * @param {Array<object|null>} defs - items.js items
 * @returns {{slot: number, id: number, name: string}[]}
 *
 * @example wheelChoices([{id: 1}, null, {id: 2}, {id: 3}], [null, {kind: "gun", name: "Rifle"}, {kind: "block", name: "Dirt"}, {kind: "weapon", name: "Machete"}]) // [{slot: 0, id: 1, name: "Rifle"}, {slot: 3, id: 3, name: "Machete"}]
 */
export const wheelChoices = (slots, defs) => slots.flatMap((s, slot) => {
  const d = s && defs[s.id];
  return d && (d.kind === "gun" || d.kind === "weapon" || d.grapple) ? [{slot, id: s.id, name: d.name}] : [];
});

/**
 * Pure function. The weapon the pointer is over: the ring is cut into `n` equal wedges, the first one centred straight up, going clockwise; null in the middle.
 *
 * @param {number} x - pointer, right is positive
 * @param {number} y - pointer, down is positive
 * @param {number} n - weapons in the ring
 * @returns {number|null}
 *
 * @example segmentAt(0, -100, 4) // 0  (straight up)
 * @example segmentAt(100, 0, 4) // 1  (right)
 * @example segmentAt(0, 100, 4) // 2
 * @example segmentAt(-100, 0, 4) // 3
 * @example segmentAt(5, -5, 4) // null  (in the middle)
 */
export function segmentAt(x, y, n) {
  if (n === 0 || Math.hypot(x, y) < POINTER_REACH * DEAD_SHARE) return null;
  const turn = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI), wedge = 2 * Math.PI / n;
  return Math.floor((turn + wedge / 2) / wedge) % n;
}

/**
 * Pure function. What taking a weapon in the ring does: select its hotbar slot, or swap a pack weapon with the hotbar slot in the hand.
 *
 * @param {number} selected - hotbar slot in the hand
 * @param {number} slot - slot of the chosen weapon
 * @returns {{select: number, swap: number[]|null}}
 *
 * @example takeSlot(2, 5) // {select: 5, swap: null}
 * @example takeSlot(2, 14) // {select: 2, swap: [2, 14]}
 */
export const takeSlot = (selected, slot) => slot < HOTBAR_SLOTS ? {select: slot, swap: null} : {select: selected, swap: [selected, slot]};

export class Wheel {
  /** @param {object} game - the Game */
  constructor(game) { this.g = game; this.open = false; this.held = 0; this.moved = 0; this.pointer = [0, 0]; this.choices = []; this.spells = false; this.previous = null; this.current = null; }

  /** Command. One frame: remembers the weapon in the hand, opens on the key, moves the pointer, takes the weapon on release. @param {number} dt */
  update(dt) {
    const g = this.g, input = g.input, sel = g.inventory.selected;
    if (sel !== this.current) { this.previous = this.current; this.current = sel; }
    const wanted = input.isDown("weaponWheel") && !g.player.dead && !g.military.vehicles.driving && input.locked;
    if (wanted && !this.open) this.begin();
    else if (this.open && wanted) this.move(dt);
    else if (this.open) this.end();
  }

  /** Command. Opens: lists the weapons and holds the view still. */
  begin() {
    const g = this.g;
    this.open = true; this.held = 0; this.moved = 0; this.pointer = [0, 0];
    const spells = g.magic.wheelChoices();
    this.spells = spells !== null;
    this.choices = spells ?? wheelChoices(g.inventory.slots, items);
    g.input.captureLook = true; g.input.takeCaptured();
  }

  /** Command. The pointer follows the mouse, kept inside the reach. */
  move(dt) {
    const {dx, dy} = this.g.input.takeCaptured();
    this.held += dt; this.moved += Math.abs(dx) + Math.abs(dy);
    const x = this.pointer[0] + dx, y = this.pointer[1] + dy, r = Math.hypot(x, y), k = r > POINTER_REACH ? POINTER_REACH / r : 1;
    this.pointer = [x * k, y * k];
  }

  /** Command. Closes: takes the weapon under the pointer, or after a tap swaps to the last weapon. */
  end() {
    const g = this.g, hit = segmentAt(this.pointer[0], this.pointer[1], this.choices.length);
    this.open = false; g.input.captureLook = false;
    if (this.spells) { // the Cast Wheel: a wedge selects that slot of the focus, a tap in the middle picks the next spell
      if (hit !== null) g.magic.pickSlot(this.choices[hit].slot); else if (this.held < TAP_SECONDS && this.moved < TAP_MOVE) g.magic.cycle(1);
      return;
    }
    const tap = this.held < TAP_SECONDS && this.moved < TAP_MOVE;
    const slot = tap ? this.previous : hit === null ? null : this.choices[hit].slot;
    if (slot === null || slot === undefined || slot === g.inventory.selected) return;
    const {select, swap} = takeSlot(g.inventory.selected, slot), s = g.inventory.slots;
    if (swap) [s[swap[0]], s[swap[1]]] = [s[swap[1]], s[swap[0]]];
    g.inventory.selected = select;
  }

  /** Query. What the screen draws: null while closed, else the ring (slot, item id, name), the pointer and the wedge under it. */
  hud() { return this.open ? {spells: this.spells, choices: this.choices, pointer: this.pointer, hovered: segmentAt(this.pointer[0], this.pointer[1], this.choices.length), reach: POINTER_REACH} : null; }
}
