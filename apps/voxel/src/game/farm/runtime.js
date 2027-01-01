/**
 * Creature uses at run time (`game.farm`): the info card on a right click, saddles and riding, and the farm work (shears, milk, feeding, leads,
 * name tags, eggs). What each kind can do is data in uses.js; this file is the glue between that data, the creatures (mobs.js) and the player.
 *
 * An animal you changed (saddled, named) is "owned": it stays in the world where you left it. When you walk far from it the animal is stored as a
 * record (the creature list drops far creatures, mobs.js DESPAWN_DISTANCE) and comes back when you return; the records are saved with the world.
 */
import {KINDS} from "../mobs.js";
import {ITEM} from "../items.js";
import {cardOf, USES, rideStats} from "./uses.js";
import {stepMount, wishOf, getOffAt} from "./ride.js";
import {showSaddle, showShorn, showName, setSize, BABY_SCALE, PLATE_RANGE} from "./look.js";
import {shear, milk, feed, nameTag, tick} from "./care.js";
import {isBird, realRules, worldDays, needsRecord, restoreNeeds} from "./flock.js";
import {birdWord, hungerWord} from "./needs.js";
import {leadOn, unlead, tieAt, pullLeads, attach, detach} from "./lead.js";

/** Seconds an info card stays on screen after the last right click on a creature. */
const CARD_SECONDS = 7;
/** Volume of the page sound that goes with opening a card, and of a mount's voice when it jumps. */
const CARD_VOLUME = 0.3, JUMP_VOICE_VOLUME = 0.4;
/** Seconds between checks that store owned animals far from the player and bring them back near it. */
const KEEP_PERIOD = 1;
/** An owned animal farther than STORE_RADIUS blocks from the player is stored; a stored one nearer than LOAD_RADIUS comes back (the gap keeps one from flipping at the edge). Under the creature list's 72. */
const STORE_RADIUS = 64, LOAD_RADIUS = 48;
/** Items a right click can use on a creature other than mounting it: a mount is taken only when the hand holds none of these. */
const FARM_HELD = new Set(["saddle", "shears", "pail", "lead", "name_tag"]);

/** Kinds of item a right click uses by itself (eat, wear, read, a gadget's own action): with one in hand a click on a creature is not for the card, unless the item is a farm one that did not fit this animal. */
const OWN_USE_KINDS = new Set(["food", "armor", "book", "gadget", "gun"]);

/** Query. Horizontal distance between two things with x and z. */
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Farm {
  /** Command. Makes the farm of a game. Call after `game.alive` (it chains the creature death hook). */
  constructor(game, saved) {
    this.g = game;
    this.shown = null;               // {card, mob, t}: the card on screen
    this.ride = null;                // {mob, stats}: the animal the player rides
    this.pending = saved?.animals ?? []; // records of owned animals that are not in the world now
    this.keepT = 0;
    this.led = new Set();            // creatures on a lead (lead.js)
    const hooks = game.mobs.hooks, before = hooks.died;
    hooks.died = m => { this.died(m); before?.(m); };
  }

  /* ---------------- the info card ---------------- */

  /**
   * Command. Right click on a creature that nothing else used: opens its info card.
   *
   * @param {object} m - the creature (mobs.js Mob)
   * @param {{kind: string, key: string}|undefined} held - the item in hand
   * @param {boolean} sneaking - sneaking with something in hand builds instead
   * @returns {boolean} whether the card opened: always, for an empty hand or an item with no use of its own
   */
  card(m, held, sneaking) {
    if (held && (sneaking || held.plants || (OWN_USE_KINDS.has(held.kind) && !FARM_HELD.has(held.key)))) return false;
    const g = this.g, def = isBird(m) ? {...m.def, name: birdWord({sex: m.variant.sex, young: !!m.variant.young})} : KINDS[m.kind]; // a bird is called what it is: Hen, Rooster, Chick
    this.shown = {card: cardOf(m.kind, def, g.inspect.mobLine(m), m.name ?? "", realRules(g)), mob: m, t: CARD_SECONDS};
    g.sound("ui_open", m.body.x, m.body.y, m.body.z, {volume: CARD_VOLUME});
    return true;
  }

  /** Query. The card for the HUD, or null: its text and the creature's health now. */
  hud() {
    const s = this.shown;
    return {card: s && {...s.card, health: s.mob.health, maxHealth: s.mob.def.health, states: this.statesOf(s.mob)}, mount: this.mountHud()};
  }

  /** Query. Words for what a creature is now (saddled, ridden). */
  statesOf(m) {
    const t = this.g.mobs.time;
    const bird = isBird(m) && m.needs;
    return [m.baby && "Baby", m.saddled && "Saddled", m.ridden && "Ridden", m.shorn && "Sheared", m.lead && "On a lead", m.loveUntil > t && "Ready to breed", bird && hungerWord(m.needs.hunger), bird && m.needs.sitting && "Sitting on eggs"].filter(Boolean);
  }

  /** Query. What the HUD shows while riding: the mount's name and its numbers, or null. */
  mountHud() {
    const r = this.ride;
    return r && {name: r.mob.name ?? r.mob.def.name, speed: r.stats.speed, reach: r.stats.reach};
  }

  /* ---------------- right click uses ---------------- */

  /**
   * Command. Right click on a creature: the use of the item in hand on it, or getting on a saddled one. Returns false when nothing here applies
   * (the caller goes on: a dog, a trade, the info card).
   *
   * @param {object} m - the creature
   * @param {{key: string}|undefined} held - the stack in hand
   * @param {boolean} sneaking
   * @returns {boolean} whether the click was used
   */
  use(m, held, sneaking) {
    if (m.puppet || m.removed) return false;
    const u = USES[m.kind];
    if (held?.key === "saddle" && u?.ride) return this.saddle(m, u.ride);
    if (shear(this, m, held) || milk(this, m, held) || feed(this, m, held) || leadOn(this, m, held) || nameTag(this, m, held)) return true;
    if (u?.ride && m.saddled && !m.ridden && !sneaking && !FARM_HELD.has(held?.key)) return this.mount(m, u.ride);
    if (m.lead && !held) return unlead(this, m);  // an empty hand takes a lead off (a saddled animal: hold Shift, or the click gets on it)
    return false;
  }

  /**
   * Command. Right click on a block: a fence ties the animals the player leads. Returns whether the click was used.
   *
   * @param {{x: number, y: number, z: number, id: number}} target - the block aimed at
   * @param {{key: string}|undefined} held
   * @param {boolean} sneaking - sneaking with something in hand builds instead
   */
  useBlock(target, held, sneaking) {
    if (sneaking && held) return false;
    return tieAt(this, target);
  }

  /**
   * Command. Gives an animal the name typed for a Name Tag (the dialog of ui/NameAnimal.svelte calls this): the tag is used up. An empty text changes nothing.
   *
   * @param {object} m - the creature @param {string} text
   */
  setName(m, text) {
    const g = this.g, name = text.trim();
    if (!name || m.removed) return;
    const inv = g.inventory;
    if (inv.slots[inv.selected]?.id === ITEM.name_tag) inv.takeOne(inv.selected);
    m.name = name; this.own(m); showName(m, name);
    g.say(`Now it is called ${name}`);
  }

  /** Command. Puts a saddle on an animal: the item is used up, the saddle shows, the animal is yours. Returns true (the click is used even when it says no). */
  saddle(m, ride) {
    const g = this.g;
    if (m.saddled) { g.say(`${m.name ?? m.def.name} already has a saddle`); return true; }
    if (m.provoked > 0) { g.say(`${m.def.name} will not stand still`); return true; }
    g.mobs.hooks.consumeHeld();
    m.saddled = true; this.own(m);
    showSaddle(m, true, ride);
    g.sound("farm_saddle", m.body.x, m.body.y + 1, m.body.z);
    g.say(`${m.name ?? m.def.name} is saddled. Right click it to ride`);
    return true;
  }

  /** Command. Marks an animal as owned: it is kept for you and saved. */
  own(m) { m.owned = true; }

  /* ---------------- riding ---------------- */

  /**
   * Command. The player gets on a saddled animal.
   *
   * @param {object} m @param {object} ride - the kind's ride entry
   * @returns {boolean} true (the click is used)
   */
  mount(m, ride) {
    const g = this.g, p = g.player;
    if (this.ride || p.locked || p.seat || p.dead) return false;
    const stats = rideStats(ride, m.id);
    this.ride = {mob: m, stats};
    m.ridden = true; m.fleeTimer = 0; m.provoked = 0; m.state = "ridden";
    p.locked = {x: m.body.x, y: m.body.y + stats.seat, z: m.body.z};
    g.sound(m.def.snd.idle ?? "ui_open", m.body.x, m.body.y + 1, m.body.z, {volume: JUMP_VOICE_VOLUME});
    g.say(`Riding ${m.name ?? m.def.name}: speed ${stats.speed.toFixed(1)}, jumps ${stats.reach.toFixed(1)} blocks. WASD steers, Space jumps, Shift gets off`);
    return true;
  }

  /** Command. The player gets off: onto a free spot beside the animal. `landed` false skips the move (the rider died). */
  dismount(landed = true) {
    const r = this.ride, g = this.g, p = g.player;
    if (!r) return;
    this.ride = null; r.mob.ridden = false; r.mob.timer = 0; r.mob.speedNow = 0; r.mob.body.vx = r.mob.body.vz = 0;
    p.locked = null;
    if (landed) p.teleport(...getOffAt(g.world, r.mob.body, r.mob.yaw));
  }

  /** Command. One step of the ride: reads the keys, moves the animal, pins the player to its saddle. Runs before the player's own step. */
  rideStep(dt) {
    const g = this.g, p = g.player, input = g.input, {mob: m, stats} = this.ride;
    if (m.removed || p.dead) { this.dismount(false); return; }
    if (input.wasPressed("sneak")) { this.dismount(); return; }
    const fwd = (input.isDown("forward") ? 1 : 0) - (input.isDown("back") ? 1 : 0), side = (input.isDown("right") ? 1 : 0) - (input.isDown("left") ? 1 : 0);
    const jumped = stepMount(g.world, m, stats, {wish: wishOf(p.yaw, fwd, side), gallop: input.isDown("sprint"), jump: input.isDown("jump")}, dt);
    if (jumped) g.sound(m.def.snd.idle, m.body.x, m.body.y + 1, m.body.z, {volume: JUMP_VOICE_VOLUME});
    m.age += dt;
    g.mobs.animate(m, dt);
    p.locked = {x: m.body.x, y: m.body.y + stats.seat, z: m.body.z};
  }

  /* ---------------- owned animals that stay ---------------- */

  /** Query. The saved record of an owned animal. */
  recordOf(m) {
    const b = m.body, t = this.g.mobs.time, left = at => (at > t ? at - t : 0); // times are saved as seconds left: the clock starts again with a world
    return {
      kind: m.kind, variant: {...m.variant}, x: b.x, y: b.y, z: b.z, yaw: m.yaw, name: m.name ?? null, saddled: !!m.saddled,
      baby: !!m.baby, growIn: m.baby ? left(m.growAt) : 0, shorn: !!m.shorn, woolIn: m.shorn ? left(m.woolAt) : 0, milkIn: left(m.milkAt), breedIn: left(m.bredUntil), layIn: m.layAt === undefined ? null : left(m.layAt),
      lead: m.lead ? {...m.lead} : null, needs: needsRecord(m),
    };
  }

  /** Command. Makes a creature from a record, as it was. */
  restore(r) {
    const m = this.g.mobs.spawn(r.kind, r.x, r.y, r.z, {variant: r.variant});
    const t = this.g.mobs.time;
    m.yaw = r.yaw; m.dir = r.yaw;
    if (r.name) { m.name = r.name; showName(m, r.name); }
    if (r.saddled) { m.saddled = true; showSaddle(m, true, USES[r.kind].ride); }
    if (r.baby) { m.baby = true; m.growAt = t + r.growIn; setSize(m, BABY_SCALE); }
    if (r.shorn) { m.shorn = true; m.woolAt = t + r.woolIn; showShorn(m, true); }
    m.milkAt = t + r.milkIn; m.bredUntil = t + r.breedIn;
    if (r.layIn !== null) m.layAt = t + r.layIn;
    if (r.needs) { restoreNeeds(m, r.needs, worldDays(this.g)); if (m.variant.young) setSize(m, BABY_SCALE); } // a kept bird (farm/flock.js)
    if (r.lead) attach(this, m, r.lead);
    this.own(m);
    return m;
  }

  /** Command. Stores owned animals far from the player and brings back stored ones near it. */
  keep() {
    const g = this.g, at = g.player.body;
    for (const m of [...g.mobs.list]) {
      if (m.plate) m.plate.visible = flat(m.body, at) <= PLATE_RANGE; // a name plate shows only near the player
      if (!m.owned || m.ridden || m.puppet || m.lead || flat(m.body, at) <= STORE_RADIUS) continue;
      this.pending.push(this.recordOf(m));
      g.mobs.remove(m);
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const r = this.pending[i];
      if (flat(r, at) >= LOAD_RADIUS || !g.world.column(Math.floor(r.x) >> 4, Math.floor(r.z) >> 4)?.ready) continue;
      this.pending.splice(i, 1);
      this.restore(r);
    }
  }

  /** Command. A creature died: a saddled one drops its saddle. */
  died(m) {
    if (m.saddled) this.g.drop("saddle", 1, m.body.x, m.body.y + 0.4, m.body.z);
    if (m.lead) detach(this, m, null);
  }

  /** Query. Everything the world file keeps of the farm: owned animals, near and stored. */
  toJSON() {
    return {animals: [...this.pending, ...this.g.mobs.list.filter(m => m.owned && !m.puppet).map(m => this.recordOf(m))]};
  }

  /* ---------------- every frame ---------------- */

  /** Command. One frame, before the player's own step: the ride, the card's fade, and the keeping of owned animals. */
  update(dt) {
    if (this.ride) this.rideStep(dt);
    if (this.led.size) pullLeads(this, dt);
    this.keepT -= dt;
    if (this.keepT <= 0) { this.keepT = KEEP_PERIOD; this.keep(); tick(this); }
    const s = this.shown;
    if (!s) return;
    s.t -= dt;
    if (s.t <= 0 || s.mob.removed) this.shown = null;
  }

  /** Command. A world ends: the rider gets off, nothing carries over. */
  clear() {
    if (this.ride) this.dismount(false);
    for (const m of this.led) if (m.leadRope) { m.leadRope.removeFromParent(); m.leadRope = null; }
    this.led.clear(); this.shown = null; this.pending = [];
  }
}
