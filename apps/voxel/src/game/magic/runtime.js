/**
 * Magic in the game: Mana, the spells you know, how often you cast each (mastery), the slots of your wand or staff, cooldowns, and the glowing motes of the Light spell.
 * One `Magic` per game (game.js `magic`). Casting is the right button with a focus (an item with a `focus` field: wand, staff, Glimmer Wand) in hand (interact.js `use`).
 * Rules (costs, regeneration, mastery, slot filling) are the pure functions of rules.js; the effects are cast.js. Mana is the primary resource: there is no per-cast reagent.
 *
 * Creative mode: unlimited Mana, every spell known, no cooldown. Spectators cannot cast. Nothing here sends anything over the network: block changes go through
 * `g.sim.set` (which syncs), the effects that are only light and particles (motes, puffs) are seen by the caster only.
 */
import {items} from "../items.js";
import {resolveShortcut} from "../shortcuts.js";
import "./range.js"; // registers the Magic Practice demo build
import {SPELLS, spellById} from "./spells.js";
import {CASTS} from "./cast.js";
import {masteryOf, costAt, reachAt, regenStep, tryCast, fillSlots, wheelOf} from "./rules.js";
import {MAX_MANA, DIZZY_SECONDS, DIZZY_SPEED, DUST_MANA, PUFF_COLOR, LIGHT_MOTE} from "./tuning.js";

/** Seconds a mote's twinkle repeats, and the distance (blocks) beyond which a mote is neither drawn nor lit (nothing there can be seen; it keeps counting down). */
const TWINKLE_PERIOD = 0.4, MOTE_SHOWN_RANGE = 48;

export class Magic {
  /** @param {object} game */
  constructor(game) { this.g = game; this.reset(); }

  /** Command. Forgets everything (a new world starts from nothing): full Mana, no spell known. */
  reset() {
    this.mana = MAX_MANA; this.since = 0;
    this.known = new Set(); this.casts = {}; this.loadouts = {}; this.selected = {};
    this.cd = {}; this.motes = []; this.featherT = 0; this.twinkle = 0; this.flash = 0; this.hint = null;
  }

  /** Command. A world starts: the saved state, or the defaults for a file with none. @param {object|null} saved - what `toJSON` wrote */
  start(saved) { this.reset(); if (saved) this.fromJSON(saved); }

  /** Command. A world ends: the motes of that world go. */
  stop() { this.motes = []; this.featherT = 0; }

  /** Query. What the world file keeps (cooldowns are not saved: they start over on load). */
  toJSON() { return {mana: this.mana, known: [...this.known], casts: this.casts, loadouts: this.loadouts, selected: this.selected, motes: this.motes.map(m => [...m.at, m.t])}; }

  /** Command. Loads `toJSON` output. @param {object} s */
  fromJSON(s) {
    this.mana = s.mana ?? MAX_MANA;
    this.known = new Set((s.known ?? []).filter(id => spellById(id))); // a spell removed from the table is forgotten
    this.casts = s.casts ?? {}; this.loadouts = s.loadouts ?? {}; this.selected = s.selected ?? {};
    this.motes = (s.motes ?? []).map(([x, y, z, t]) => ({at: [x, y, z], t}));
  }

  /** Query. Whether the player is in creative mode (unlimited Mana, everything known). */
  get creative() { return this.g.player.mode === "creative"; }

  /** Query. Ids of the spells the player may cast, in table order (all of them in creative mode). */
  knownIds() { return SPELLS.filter(s => this.creative || this.known.has(s.id)).map(s => s.id); }

  /** Query. Whether a spell is known. @param {string} id */
  knows(id) { return this.creative || this.known.has(id); }

  /** Query. The mastery (0..3) of a spell. @param {string} id */
  mastery(id) { return masteryOf(this.casts[id] ?? 0); }

  /** Query. The slots of a focus item (spell ids or null), filled from the known spells. @param {{key: string, focus: {slots: number}}} def */
  slotsOf(def) {
    const {slots, fixed} = def.focus, saved = this.loadouts[def.key], known = this.knownIds();
    return fixed ? [fixed, ...fillSlots(saved?.slice(1), slots - 1, known.filter(id => id !== fixed))] : fillSlots(saved, slots, known); // a fixed spell stays in slot 0 whether or not it is learned (the Glimmer Wand has always built its stair)
  }

  /** Query. The focus item definition in the hand, or null. */
  heldFocus() { const h = this.g.inventory.held; return h ? items[h.id].focus ? items[h.id] : null : null; }

  /** Query. The index of the selected slot of a focus (always inside its slots). */
  selectedSlot(def) { return Math.min(this.selected[def.key] ?? 0, def.focus.slots - 1); }

  /** Command. Puts a spell in a slot of a focus (null empties it). @param {string} focusKey @param {number} slot @param {string|null} id */
  setSlot(def, slot, id) {
    if (def.focus.fixed && (slot === 0 || id === def.focus.fixed)) return; // the fixed spell owns slot 0
    const slots = this.slotsOf(def);
    if (id !== null) { const was = slots.indexOf(id); if (was >= 0) slots[was] = slots[slot]; } // a spell sits in one slot of a focus: picking it swaps
    slots[slot] = id; this.loadouts[def.key] = slots;
  }

  /** Command. Next (1) or previous (-1) filled slot of the focus in hand; does nothing when it holds fewer than two spells. @param {number} dir */
  cycle(dir) {
    const def = this.heldFocus();
    if (!def) return;
    const slots = this.slotsOf(def), n = slots.length, from = this.selectedSlot(def);
    for (let k = 1; k <= n; k++) {
      const i = ((from + dir * k) % n + n) % n;
      if (slots[i]) { this.selected[def.key] = i; this.hint = null; return; }
    }
  }

  /** Command. Learns spells (a spellbook's Learn button). Returns the ids that were new. @param {string[]} ids */
  learn(ids) {
    const fresh = ids.filter(id => spellById(id) && !this.known.has(id));
    for (const id of fresh) this.known.add(id);
    if (fresh.length) { this.g.say(`You learned ${fresh.map(id => spellById(id).name).join(" and ")}.`); this.g.sound("ui_open", undefined, undefined, undefined, {volume: 0.5}); }
    return fresh;
  }

  /** Command. Fills the bar by a share of the maximum; false when it is already full (the potion is kept). @param {number} share */
  restore(share) {
    if (this.mana >= MAX_MANA) return false;
    this.mana = Math.min(MAX_MANA, this.mana + MAX_MANA * share);
    return true;
  }

  /**
   * Command. The right button with `held` in hand. A focus casts the selected slot; Glow Dust in hand (for anyone who knows a spell) is used up for Mana.
   * Returns whether the click was used (interact.js then stops).
   *
   * @param {object|null} held - the item in hand
   * @returns {boolean}
   */
  use(held) {
    if (!held || this.g.player.mode === "spectator") return false;
    const def = items[held.id];
    if (def.key === "glow_dust" && this.knownIds().length) return this.feed();
    if (!def.focus) return false;
    const slots = this.slotsOf(def), index = this.selectedSlot(def), spell = spellById(slots[index]);
    if (!spell) { this.g.say("No spell in this slot. Open the pack (Spells) to choose one."); return true; }
    if (def.focus.fixed === spell.id) return false; // the Glimmer Wand's own stair keeps working as before: its durability, no Mana (interact.js gadget)
    this.cast(spell);
    return true;
  }

  /** Command. Glow Dust in hand: one dust becomes DUST_MANA Mana. Returns whether it was used (not when the bar is full: the click then goes on to whatever it was aimed at). */
  feed() {
    const g = this.g;
    if (!this.restore(DUST_MANA / MAX_MANA)) return false;
    if (!this.creative) g.inventory.takeOne(g.inventory.selected);
    g.sound("eat_juicy", undefined, undefined, undefined, {volume: 0.4}); g.hand.eatNow();
    return true;
  }

  /**
   * Command. Casts a spell: checks the wait and the Mana, runs the handler, and only when the handler worked pays Mana, starts the wait and counts the cast for mastery.
   * A fizzle (not enough Mana) costs nothing. Sneaking pushes a small spell past an empty bar (overcast: Mana 0, a few seconds slowed, never hurt).
   *
   * @param {{id: string, tier: number}} spell
   * @returns {boolean} whether the spell was cast
   */
  cast(spell) {
    const g = this.g, p = g.player, creative = this.creative;
    if (!creative && (this.cd[spell.id] ?? 0) > 0) return false;
    const mastery = this.mastery(spell.id), cost = costAt(spell, mastery);
    const out = creative ? {result: "ok", mana: this.mana} : tryCast(this.mana, spell, cost, p.sneaking);
    if (out.result === "fizzle") { this.fizzle(); return false; }
    const refused = CASTS[spell.id](g, {mastery, reach: reachAt(spell, mastery), magic: this});
    if (refused) { g.say(refused); return false; }
    this.mana = out.mana; this.since = 0;
    if (!creative) this.cd[spell.id] = spell.cd;
    const first = !this.casts[spell.id];
    this.casts[spell.id] = (this.casts[spell.id] ?? 0) + 1;
    if (this.mastery(spell.id) > mastery) g.say(`${spell.name} is now mastery ${mastery + 1}.`);
    else if (first) g.say(spell.hint);
    if (out.result === "overcast") { g.slowTimer = DIZZY_SECONDS; p.speedBoost = DIZZY_SPEED; g.say("You pushed too hard and feel dizzy."); }
    g.hand.swingNow();
    return true;
  }

  /** Command. Not enough Mana: a small grey puff and a sad sound, the bar flashes. Nothing is lost. */
  fizzle() {
    const g = this.g, e = g.player.eye, d = g.player.dir;
    g.particles.burst([e[0] + d[0], e[1] + d[1], e[2] + d[2]], PUFF_COLOR, 6, 0.6, 0.09, 0.6, 0.1);
    g.sound("steam_hiss", undefined, undefined, undefined, {volume: 0.4});
    this.flash = 0.4;
  }

  /** Command. A glowing mote that lasts `seconds`. @param {number[]} at - [x, y, z] @param {number} seconds */
  addMote(at, seconds) { this.motes.push({at, t: seconds}); }

  /** Command. One frame: Mana comes back, waits and timers run down, motes twinkle and expire. @param {number} dt */
  update(dt) {
    const g = this.g;
    if (this.heldFocus() && g.input.wasPressed("sprint") && resolveShortcut("sprint", {container: !!g.openCrate, focus: true}) === "nextSpell") this.cycle(g.player.sneaking ? -1 : 1);
    if (g.player.mode === "creative") this.mana = MAX_MANA;
    else ({mana: this.mana, since: this.since} = regenStep({mana: this.mana, since: this.since}, dt));
    for (const id in this.cd) if ((this.cd[id] -= dt) <= 0) delete this.cd[id];
    this.featherT = Math.max(0, this.featherT - dt); this.flash = Math.max(0, this.flash - dt);
    if (!this.motes.length) return;
    this.motes = this.motes.filter(m => (m.t -= dt) > 0);
    if ((this.twinkle -= dt) > 0) return;
    this.twinkle = TWINKLE_PERIOD;
    const b = g.player.body;
    for (const m of this.motes) if (Math.hypot(m.at[0] - b.x, m.at[1] - b.y, m.at[2] - b.z) < MOTE_SHOWN_RANGE) g.particles.burst(m.at, LIGHT_MOTE.color, 1, 0.15, 0.09, 0.8, 0);
  }

  /** Query. The lights of the motes near the eye, for the game's dynamic lights ([x, y, z, radius]). @param {number[]} eye */
  lights(eye) {
    return this.motes.filter(m => Math.hypot(m.at[0] - eye[0], m.at[1] - eye[1], m.at[2] - eye[2]) < MOTE_SHOWN_RANGE).map(m => [...m.at, LIGHT_MOTE.radius]);
  }

  /** Query. The worn gear with Feather Fall on top (falls do no harm while it lasts). @param {object} gear - player.gear */
  wornGear(gear) { return this.featherT > 0 ? {...gear, fall: 1} : gear; }

  /** Query. The ring of the Cast Wheel for the focus in hand, or null when no focus is held (the wheel shows weapons then). */
  wheelChoices() {
    const def = this.heldFocus();
    return def ? wheelOf(this.slotsOf(def), id => { const s = spellById(id); return {name: s.name, icon: s.icon}; }) : null;
  }

  /** Command. The wheel chose a slot of the focus in hand. @param {number} slot */
  pickSlot(slot) { const def = this.heldFocus(); if (def) this.selected[def.key] = slot; }

  /** Query. What the screen draws: the Mana bar and the focus strip. Null when there is nothing to show (no focus in hand, bar full, no spell known). */
  hud() {
    const def = this.heldFocus(), creative = this.creative;
    if (!def && this.mana >= MAX_MANA) return null;
    if (!def && !this.known.size && !creative) return null;
    const slots = def ? this.slotsOf(def) : [], sel = def ? this.selectedSlot(def) : 0, spell = spellById(slots[sel]);
    return {
      mana: this.mana, max: MAX_MANA, unlimited: creative, flash: this.flash > 0,
      cost: spell ? costAt(spell, this.mastery(spell.id)) : 0,
      slots: slots.map((id, i) => { const s = id && spellById(id); return {id, name: s?.name ?? "", icon: s?.icon ?? "", wait: s ? Math.max(0, this.cd[id] ?? 0) / s.cd : 0, selected: i === sel}; }),
    };
  }
}

