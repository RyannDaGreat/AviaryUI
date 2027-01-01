/**
 * What the player does with the world: aiming, mining with a crack, placing blocks, hitting creatures, firing guns and
 * using gadgets (reel hook, zip line, bridge roll, glimmer wand, pails, fuse lighter, glow sticks, lantern).
 */
import * as THREE from "three";
import {blocks, ID, TILE_COLOR, facingOfYaw} from "./blocks.js";
import {REACH, NO_ROOM, breakTime, fellsOnBreak, leftBehind, canPlace, resolvePlacement, commitPlacement, pourPail, scoopPail, doorFlips, CONTAINER_SLOTS} from "./blockwork.js";
import {items, ITEM, GUNS} from "./items.js";
import {cureSelf} from "./plague/infection.js";
import {SHOPS} from "./trades.js";
import {resolveShortcut} from "./shortcuts.js";
import {soundOf} from "./combat.js";
import {throwChips} from "./effects/chips.js";
import {foodKind} from "./sfx/bodykinds.js";
import {EXHAUSTION, saturationOfFood} from "./saturation.js";
import {overlaps} from "./physics.js";
import {hexRgb} from "./color.js";
import {CRACK_STAGES} from "./render.js";
import {canRoot} from "./sim.js";
import {SNOW_LEVELS} from "./nature/blockdefs.js";
import {sitOn} from "./furniture/sit.js";
import {useKeepBlock} from "./biomes2/use.js";
import {shapeBoxesIn} from "./shapes/runtime.js";
import {slabMergeId, strippedId} from "./shapes/place.js";
import {useStory} from "./landmarks/story.js";
import {useMusicBox} from "./music/use.js";
import {useCabinet} from "./arcade/use.js";
import {KINDS} from "./multiblock/define.js";
import {armoryUnlocks} from "./front/armory.js";
import {SWING_COOLDOWN, SWING_SOUND_VOLUME, mobReachOf, swingDamage, swingCooldown, wearsOnStrike} from "./mobwork.js"; // the rules of a blow, shared with the villagers (actor/actor.js)
import {lookCloser, vehicleEntryId} from "./look.js";
import {kilnFire, kindOfBlock, kilnsOf} from "./actor/kilnfire.js";
import {KILN_SPECS, canFeed, feedKiln} from "./actor/kilnheat.js";

/* ---------- tuning (blocks, seconds, blocks per second) ---------- */
/** The blocks that are torches (the torch sound when placed; other light blocks sound like what they are made of). */
const TORCH_KEY = /^(frost_)?torch|^flare/;
/** Strength (0..1, see effects/splashes.js) of the splash of a bucket of water poured out or scooped up. */
const PAIL_SPLASH = 0.3;
/** Volume of the sound of a refused action. */
const REFUSE_VOLUME = 0.5;
/** Creative mode breaks and places at this repeat interval while the button is held. */
const CREATIVE_REPEAT = 0.2, PLACE_REPEAT = 0.25;
/** Reel hook: range, pull speed, give-up time, distance at which it lets go. */
const HOOK_RANGE = 40, HOOK_SPEED = 20, HOOK_TIME = 4, HOOK_DONE = 2.2;
/** Zip lines: speed ramp, final speed, and how far below the line the rider hangs. */
const ZIP_START = 4, ZIP_TOP = 17, ZIP_ACCEL = 9, ZIP_HANG = 1.85;
/** Bridges: length and width in planks, planks placed per second, wand lifetime follows the block (decays). */
const BRIDGE = {roll: {length: 14, width: 3}, wand: {length: 18, width: 3}}, BRIDGE_RATE = 45;
/** Fuse before a blast keg goes off, blast radius is the block's `explosive` value. */
const FUSE_TIME = 2.6;
/** Radius in blocks of held-lantern and head-lamp light. */
const LAMP_LEVEL = 12;
/** Muzzle flash light time. */
const MUZZLE_TIME = 0.07;
/** View-field multiplier of a plain gun raised to its sights (a little zoom; the military guns have their own, military/guns.js). */
const SIGHT_ZOOM = 0.88;

export class Interact {
  constructor(game) {
    this.g = game;
    this.target = null; this.mobTarget = null; this.mining = null;
    this.attackCd = 0; this.useCd = 0; this.gunCd = 0; this.muzzle = 0; this.repeat = 0;
    this.hook = null; this.ride = null; this.zipFrom = null; this.bridgeQueue = []; this.fuses = [];
    this.lampOn = false; this.zipGroup = null; this.hookLine = null;
  }

  /** Command. Clears per-world state and builds the zip line meshes from the saved list. */
  reset(zips) {
    this.clear();
    this.zipGroup = new THREE.Group();
    this.g.renderer.scene.add(this.zipGroup);
    this.hookLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({color: "#d8c8a0"}));
    this.hookLine.visible = false; this.hookLine.frustumCulled = false;
    this.g.renderer.scene.add(this.hookLine);
    this.zipMeshes = [];
    for (const z of zips) this.addZipMesh(z);
  }

  /** Command. Removes world-specific objects. */
  clear() {
    for (const o of [this.zipGroup, this.hookLine]) if (o) { this.g.renderer.scene.remove(o); o.traverse?.(c => c.geometry?.dispose()); }
    this.zipGroup = this.hookLine = null; this.hook = this.ride = this.zipFrom = this.mining = null; this.bridgeQueue = []; this.fuses = [];
  }

  /** Query. The item definition in hand, or null. */
  get held() { const s = this.g.inventory.held; return s ? items[s.id] : null; }

  /** Query. Light radius from the lantern in hand (when on) or a lamp cap, else 0. */
  lampLevel() {
    const inv = this.g.inventory, held = this.held;
    const glow = held?.block ? blocks[held.block].light : 0; // a held light block (torch, lantern, lamp, glowing ore) lights the space around you at its own level
    return Math.max(inv.wornLight, this.g.shops.sight(), this.lampOn && held?.key === "hand_lantern" ? LAMP_LEVEL : 0, glow);
  }

  /** Query. The pointer gadget readout: distance, bearing (radians, 0 ahead, positive left) and name of what it points at: the locator's target (locate/), else the spawn point. */
  pointerInfo() {
    if (this.held?.key !== "pointer") return null;
    const p = this.g.player, dest = this.g.locator.target, [x, z, label] = dest ? [dest.x, dest.z, dest.label] : [p.spawn[0], p.spawn[2], "spawn"];
    const dx = x - p.body.x, dz = z - p.body.z;
    return {distance: Math.hypot(dx, dz), bearing: Math.atan2(-dx, -dz) - p.yaw + this.g.spores.needle(), label}; // dazed in the Spore Maze the needle swims
  }

  /** Query. View-field multiplier of a plain gun raised to its sights (1 otherwise; the military guns zoom in military/guns.js). */
  get zoom() { const held = this.held; return (held?.kind === "gun" && !held.mil && !held.arsenal ? 1 - this.g.hand.raised() * (1 - SIGHT_ZOOM) : 1) * this.g.gaps.zoom; }

  /** Query. Ammo readout for a held gun. */
  ammoInfo() {
    const d = this.held;
    if (d?.mil) return this.g.military.ammoInfo(d); // military guns: magazine, reserve, reload (military/guns.js)
    if (d?.arsenal) return this.g.arsenal.ammoInfo(d); // the arsenal weapons (arsenal/runtime.js)
    if (!d || d.kind !== "gun") return null;
    const gun = GUNS[d.gun];
    return {gun: gun.name, ammo: items[ITEM[gun.ammo]].name, count: this.g.player.mode === "creative" ? -1 : this.g.inventory.count(gun.ammo)};
  }

  /** Command. One frame of interaction. */
  update(dt) {
    const g = this.g, p = g.player, input = g.input, inv = g.inventory;
    this.attackCd = Math.max(0, this.attackCd - dt); this.useCd = Math.max(0, this.useCd - dt); this.gunCd = Math.max(0, this.gunCd - dt); this.muzzle = Math.max(0, this.muzzle - dt);
    g.hand.setItem(inv.held?.id ?? 0);
    if (p.dead) { g.renderer.setTarget(null); return; }
    if (input.wasPressed("lamp")) {
      if (resolveShortcut("lamp", g.flashlights.shortcutContext()) === "toggleLight") g.flashlights.toggle(); // a light in hand: the Hand light key is its switch (shortcuts.js)
      else { this.lampOn = !this.lampOn; g.sound("torch_place", undefined, undefined, undefined, {volume: 0.4}); }
    }
    this.updateFuses(dt); this.updateBridge(dt); this.updateHook(dt); this.updateRide(dt);
    if (p.mode === "spectator") { this.mining = null; this.target = null; g.renderer.setTarget(null); return; }  // a spectator touches nothing: no outline either
    this.aim();
    if (g.space.flown) { this.mining = null; if (input.wasPressed("use")) this.use(this.held); this.showTarget(); return; } // at a ship's helm the attack button fires the guns (space/combat.js)
    if (g.military.vehicles.driving) { this.mining = null; if (input.wasPressed("use")) this.use(this.held); this.showTarget(); return; } // at the wheel of a vehicle the buttons drive and fire it; right click gets out (military/)
    const held = this.held;
    // attack: guns fire, weapons and tools hit or mine
    if (g.testlab.attack(held)) this.mining = null; // a carried test cube takes the left button (testlab/runtime.js)
    else if (g.portalGun.attack(held)) this.mining = null; // the Portal Gun fires its red portal (portalgun/gun.js)
    else if (input.wasPressed("attack") && g.ages.run?.pickAimed?.(this.mobTarget?.mob)) { this.mining = null; g.hand.swingNow(); } // a click on a resident of the Frontier meets them, however short the click or slow the frame (a press shorter than a frame never shows as "held"; wasPressed always does)
    else if (input.wasPressed("attack") && g.sleds?.attack(g.player.eye, g.player.dir)) { this.mining = null; g.hand.swingNow(); } // a hit on an empty sled takes it back (sleds/index.js)
    else if (input.wasPressed("attack") && g.boats?.attack(g.player.eye, g.player.dir)) { this.mining = null; g.hand.swingNow(); } // a hit on an empty boat takes it back (boats/index.js)
    else if (held?.kind === "gun") { // guns of the military module (held.mil) run in military/guns.js; the old ones fire here
      this.mining = null;
      const gun = held.mil ? null : GUNS[held.gun];
      if (gun && (gun.auto ? input.isDown("attack") : input.wasPressed("attack")) && this.gunCd <= 0) this.fire(held, gun);
    } else if (input.isDown("attack")) this.attackOrMine(dt, held);
    else this.mining = null;
    // a click always acts; only holding the button repeats (blocks and seedlings), paced by the cooldown
    if (input.wasPressed("use") || (input.isDown("use") && this.useCd <= 0 && held && (held.kind === "block" || held.key === "seedling" || held.plants))) this.use(held);
    if (input.wasPressed("pick") && this.target) this.pickBlock();
    if (input.wasPressed("look") && !g.space?.flown) this.lookCloser(held);  // at a spaceship helm the same key hails a shuttle (space/index.js hail()); look.js is the one priority list
    this.showTarget();
  }

  /** Command. Finds what the crosshair touches (block and creature). */
  aim() {
    const g = this.g, p = g.player, eye = p.eye, dir = p.dir;
    const held = this.held;
    const reach = REACH[p.mode];
    this.target = g.world.raycast(eye, dir, reach, false);
    const mobReach = mobReachOf(reach, held);
    const mob = g.mobs.rayHit(eye, dir, mobReach);
    this.mobTarget = mob && (!this.target || mob.t < this.target.t) ? mob : null;
    if (this.mobTarget) this.target = null;
    g.assemblies.adjustAim(this, reach); // a block of an assembly or a tether chain nearer than all of that becomes `asmTarget` (assembly/interact.js)
  }

  /** Command. Draws the block outline and crack. */
  showTarget() {
    const t = this.target, r = this.g.renderer;
    if (this.asmTarget) { this.g.assemblies.showTarget(this); return; }
    if (!t) { r.setTarget(null); return; }
    const def = blocks[t.id], list = (def.dyn ? shapeBoxesIn(def, this.g.world, t.x, t.y, t.z).visual : def.boxes) ?? [[0, 0, 0, 16, 16, 16]];
    const lo = [16, 16, 16], hi = [0, 0, 0];
    for (const b of list) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], b[a]); hi[a] = Math.max(hi[a], b[a + 3]); }
    const stage = this.mining && this.mining.x === t.x && this.mining.y === t.y && this.mining.z === t.z ? Math.min(CRACK_STAGES - 1, Math.floor(this.mining.progress * CRACK_STAGES)) : -1;
    r.setTarget([t.x + lo[0] / 16, t.y + lo[1] / 16, t.z + lo[2] / 16, t.x + hi[0] / 16, t.y + hi[1] / 16, t.z + hi[2] / 16], stage);
  }

  /* ---------------- attack and mining ---------------- */

  /** Command. Left button held: strike a creature, or mine the targeted block. */
  attackOrMine(dt, held) {
    const g = this.g, creative = g.player.mode === "creative";
    const far = !this.mobTarget && !this.asmTarget ? g.ages.run?.aimedResident?.(g.player.eye, g.player.dir) : null; // a resident of the Frontier far off in the crosshair (frontier/world/runtime.js)
    if (far) { this.mining = null; if (this.attackCd === 0 && g.ages.run.pick(far)) this.attackCd = SWING_COOLDOWN; return; }
    if (this.mobTarget) {
      this.mining = null;
      if (this.attackCd > 0) return;
      if (g.ages.run?.pick?.(this.mobTarget.mob)) { this.attackCd = SWING_COOLDOWN; return; } // a click on a resident of the Frontier demo shows who they are and what they do (frontier/world/storydesk.js), it does not strike them
      const dmg = swingDamage(held, !g.player.body.onGround && g.player.body.vy < -2);
      this.attackCd = swingCooldown(held);
      g.hand.swingNow();
      g.hitFeel(held?.kind === "weapon" ? 1 : 0);
      const m = this.mobTarget.mob;
      g.mobs.hurt(m, dmg, g.player.body.x, g.player.body.z);
      g.player.exhaust(EXHAUSTION.fight);
      if (held?.kind === "weapon") g.sound("sword_swing", undefined, undefined, undefined, {volume: SWING_SOUND_VOLUME});
      g.sound(held?.kind === "weapon" ? "sword_hit_flesh" : "impact_flesh", m.body.x, m.body.y + 0.5, m.body.z);
      if (wearsOnStrike(held)) this.wearHeld(1);
      return;
    }
    if (this.asmTarget) { g.assemblies.mine(this, dt, held); return; }
    const t = this.target;
    if (!t) { this.mining = null; if (this.attackCd <= 0) { g.hand.swingNow(); g.sound(held?.kind === "weapon" ? "sword_swing" : "tool_swing", undefined, undefined, undefined, {volume: SWING_SOUND_VOLUME}); this.attackCd = SWING_COOLDOWN; } return; }
    const def = blocks[t.id];
    if (def.hardness < 0) { this.mining = null; return; }
    if (creative) {
      if (this.repeat <= 0 || g.input.wasPressed("attack")) { this.breakAt(t.x, t.y, t.z, true); this.fellAfter(t.x, t.y, t.z, t.id, held); this.repeat = CREATIVE_REPEAT; g.hand.swingNow(); }
      this.repeat -= dt;
      return;
    }
    if (!this.mining || this.mining.x !== t.x || this.mining.y !== t.y || this.mining.z !== t.z) this.mining = {x: t.x, y: t.y, z: t.z, progress: 0, tick: 0};
    const {time, harvest} = this.breakTime(def, held);
    this.mining.progress += dt / time;
    this.mining.tick -= dt;
    if (this.mining.tick <= 0) {
      this.mining.tick = 0.22; g.hand.swingNow();
      g.sound(`dig_${soundOf(t.id)}`, t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.7});
      throwChips(g.particles, t.x, t.y, t.z, this.chipColor(def), soundOf(t.id), 3, 2); // chips and dust by material (effects/chips.js)
    }
    if (this.mining.progress >= 1) {
      this.mining = null;
      this.breakAt(t.x, t.y, t.z, harvest);
      this.fellAfter(t.x, t.y, t.z, t.id, held);
      if (held?.area && held.kind === "tool") this.breakArea(t, held);
      if (held?.kind === "tool" && this.wearHeld(1)) g.say("Your tool broke");
      g.player.exhaust(EXHAUSTION.mine);
    }
  }

  /** Pure function. Seconds to break a block with an item and whether it drops. */
  breakTime(def, held) { return breakTime(def, held); }

  /** Query. Colour for chips of a block. */
  chipColor(def) { const name = def.tileNames[2] ?? def.tileNames[0]; return hexRgb(TILE_COLOR[name] ?? def.color); }

  /** Command. Mallet: also breaks the eight blocks around the target on the face plane. */
  breakArea(t, held) {
    const g = this.g;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue;
      const [dx, dy, dz] = t.ny ? [a, 0, b] : t.nx ? [0, a, b] : [a, b, 0];
      const x = t.x + dx, y = t.y + dy, z = t.z + dz, id = g.world.getBlock(x, y, z);
      if (id <= 0 || blocks[id].hardness < 0 || blocks[id].hardness > blocks[t.id].hardness + 1.5) continue;
      this.breakAt(x, y, z, this.breakTime(blocks[id], held).harvest);
    }
  }

  /** Command. Wears the held item; true when it broke. */
  wearHeld(n) {
    const g = this.g;
    if (g.player.mode === "creative") return false;
    const broke = g.inventory.wear(g.inventory.selected, n);
    if (broke) g.sound("tool_break");
    return broke;
  }

  /**
   * Command. A block was cut with the held item: a log cut with an axe may sever a tree, which then falls away from the player (nature/fellrun.js, rules in nature/felling.js).
   * Without an axe a log is only a block that breaks. A villager's layer (actor1) calls this too, after its own breakAt, with its own position and `{drops: true}`.
   *
   * @param {number} x @param {number} y @param {number} z - the cell that was cut
   * @param {number} id - the block it was
   * @param {object|null} held - the held stack
   * @param {number[]} [from] - [x, z] of whoever cut (default the player)
   * @param {{drops?: boolean}} [options] - see Felling.cut
   * @returns {object|null} what Felling.cut says, or null when this cut cannot fell
   */
  fellAfter(x, y, z, id, held, from = [this.g.player.body.x, this.g.player.body.z], options) {
    const g = this.g;
    if (!fellsOnBreak(blocks[id], held)) return null;
    return g.felling.cut(x, y, z, from, options);
  }

  /** Command. Breaks a block: sound, chips, drops, neighbour updates. */
  breakAt(x, y, z, harvest) {
    const g = this.g, id = g.mb.trueId(x, y, z); // a door in mid-swing is still its own block (multiblock/manager.js)
    if (id <= 0) return;
    const def = blocks[id];
    g.sound(`break_${soundOf(id)}`, x + 0.5, y + 0.5, z + 0.5);
    throwChips(g.particles, x, y, z, this.chipColor(def), soundOf(id), 12, 3.2);
    if (def.container) g.spillCrate(x, y, z);
    g.silk.onBreak(def, x, y, z); // an egg sac hatches (deep/biomes/silk_watch.js)
    g.cracks.onBreak(def, x, y, z, harvest); // a Geode cracks open with a pick and gives its loot (deep/biomes/geode_crack.js)
    if (def.toolOnly && !harvest && g.player.mode === "survival") g.say("It crumbles. A Dig Brush lifts it whole.");
    if (g.player.mode === "survival") g.dropBlock(x, y, z, id, harvest);
    g.sim.set(x, y, z, leftBehind(def, harvest)); // a waterlogged block leaves its water behind; a cracked Geode leaves its open half; a fruit leaves its bud (`regrows`: the Ember Orchard)
    this.zipCheck();
  }

  /**
   * Command. The Look closer key (U) away from a helm; look.js decides (a sign: the reading view; a person or vehicle with words and a guide entry: that entry, with a Read
   * button; else the Field Guide on the creature you look at, the held item, or the block you look at).
   * @param {object|null} held - the held stack
   */
  lookCloser(held) {
    const g = this.g, m = this.mobTarget, t = this.target, a = g.signReader.aimed;
    const creatureNearer = m && a && a.kind !== "mob" && m.t < a.t; // a creature without words stands in front of a far board: look at the creature
    const entryId = a?.kind === "mob" ? `creature:${m.kind}` : a?.kind === "asm" ? vehicleEntryId(this.asmTarget.asm.kind) : null;
    const guideId = m ? `creature:${m.kind}` : held ? `item:${items[held.id].key}` : t && blocks[t.id].item ? `item:${blocks[t.id].item}` : null;
    const r = lookCloser({helm: false, aimed: a && !creatureNearer ? {kind: a.kind, entryId} : null, guideId});
    if (r.act === "read") g.signReader.open(a);
    else if (r.act === "guide") g.emit("open-guide", {id: r.id, sign: r.read ? a.sign : null});
    else g.say("Nothing to look up. Hold an item or look at something.");
  }

  /** Command. Middle click: copy the block (creative) or select it in the hotbar. */
  pickBlock() {
    const g = this.g, def = blocks[this.target.id], key = def.item, id = ITEM[key];
    if (id === undefined) return;
    const inv = g.inventory;
    const slot = inv.slots.findIndex((s, i) => i < 9 && s && s.id === id);
    if (slot >= 0) { inv.selected = slot; return; }
    if (g.player.mode !== "creative") return;
    let empty = inv.slots.findIndex((s, i) => i < 9 && !s);
    if (empty < 0) empty = inv.selected;
    inv.slots[empty] = {id, n: items[id].stack}; inv.selected = empty;
  }

  /* ---------------- guns ---------------- */

  /** Command. Fires the held gun. */
  fire(held, gun) {
    const g = this.g, p = g.player, inv = g.inventory;
    const creative = p.mode === "creative";
    if (!creative && inv.count(gun.ammo) < 1) { g.sound("gun_empty"); this.gunCd = 0.3; g.say(`Out of ${items[ITEM[gun.ammo]].name}s`); return; }
    if (!creative) { inv.remove(gun.ammo, 1); this.wearHeld(1); }
    this.gunCd = gun.cooldown; this.muzzle = MUZZLE_TIME;
    g.projectiles.fireGun(held, p.eye, p.dir, g.hand.raised());
    g.sound(gun.sound);
    g.hand.swingNow();
    p.pitch = Math.min(Math.PI / 2 - 0.02, p.pitch + gun.pitchKick * Math.PI / 180);
    if (gun.push) { const d = p.dir; p.push(-d[0] * gun.push, -d[1] * gun.push * 0.6, -d[2] * gun.push); }
  }

  /* ---------------- use (right button) ---------------- */

  /** Command. Right button: talk, open, place, eat, equip or use a gadget. */
  use(held) {
    const g = this.g, p = g.player;
    if (g.assemblies.releaseHelmOnUse()) return; // right click lets go of an airship helm
    if (held?.arsenal && g.arsenal.use(held)) { g.hand.swingNow(); return; } // the gauntlet lifts and drops (arsenal/kinetic.js)
    this.useCd = PLACE_REPEAT;
    const key = held?.key;
    if (held?.spawnEgg && g.summon.use(held)) { g.hand.swingNow(); return; } // a spawn egg summons what it is, at the crosshair (summon/runtime.js)
    if (g.ages.run?.useBlock?.(this.target, held, p.sneaking)) { g.hand.swingNow(); return; } // a sign or board of a Frontier town opens the town panel (frontier/world/runtime.js)
    if (g.signReader.use(held, p.sneaking)) { g.hand.swingNow(); return; } // a sign, a board or a plaque opens the reading view (signs/runtime.js); sneaking with an item in hand still places it
    if (g.shops.use(this.target)) return; // a carrier of the town's goods says what it brings (shops/runtime.js)
    if (g.cinder.use(this.target, held)) return; // Flint and Steel on a Cinder Frame lights the gate (worlds/cinder/gate.js); before the hand tools, which would take the click
    if (g.gaps.use(this.target, held)) return; // hoe, flint and steel, clock, depth meter, spyglass, magic mirror (gaps/handtools/runtime.js)
    if (g.magic.use(held)) { return; } // a wand or staff casts its spell; Glow Dust in hand feeds the Mana bar (magic/runtime.js)
    if (g.buddies.use(this, held)) return; // throw a Buddyball, send out or call back a Buddy, tell it to stay or feed it (buddies/runtime.js)
    if (g.throwables.use(this.target, held, p.sneaking, Boolean(this.mobTarget))) return; // throw a snowball, or scoop one out of snow (throwables/runtime.js)
    if (g.testlab.use(this.target, held)) { g.hand.swingNow(); return; } // the Portal Gun's case and the test cubes (testlab/runtime.js)
    if (g.portalGun.use(this.target, held)) return; // the Portal Gun fires its blue portal, or closes both while sneaking (portalgun/gun.js)
    if (g.space?.yard?.show?.crew?.use(this, held)) { g.hand.swingNow(); return; } // an astronaut of the landed ship opens its trade card; the hull says where the ship goes (space/crew/index.js)
    const far = !this.mobTarget ? g.ages.run?.aimedResident?.(g.player.eye, g.player.dir) : null; // a resident far off in the crosshair: right click meets them as left click does (frontier/world/runtime.js)
    if (far && g.ages.run.pick(far)) { g.hand.swingNow(); return; }
    if (this.mobTarget && g.ages.run?.talk?.(this.mobTarget.mob)) { g.hand.swingNow(); return; } // a resident of the Frontier demo says what its town's numbers say (frontier/world/runtime.js)
    if (this.mobTarget && g.vast.talk(this.mobTarget.mob)) { g.hand.swingNow(); return; } // residents of the silo city and the starship's crew (vast/residents.js)
    if (g.vast.use(this.target, held)) { g.hand.swingNow(); return; } // wells, winch, lecterns and books of Undermere; the silo's and the starship's machines (vast/)
    // world finds: map in hand, map scraps, people on the road, rumour boards
    if (g.sleds?.use(this.target, p.eye, p.dir, held)) { g.hand.swingNow(); return; } // sit on a sled, or put a Sled on the ground (sleds/index.js)
    if (g.boats?.use(this.target, p.eye, p.dir, held)) { g.hand.swingNow(); return; } // sit in a boat, or put a Rowboat on the water (boats/index.js)
    if (g.vignettes.use(this.target, held, p.eye, p.dir)) { g.hand.swingNow(); return; }
    if (g.finds.use(this.target, held, p.eye, p.dir)) { g.hand.swingNow(); return; }
    if (this.target && !(p.sneaking && held) && g.alive.jobs.use(this.target)) { g.hand.swingNow(); return; } // a scribe's desk with books on it opens the newest (occupations/runtime.js)
    if (g.military.use(this.target, held)) { g.hand.swingNow(); return; } // bandages, armoury keys, fuel cans, vehicles (military/use.js)
    // creatures
    if (this.mobTarget && g.farm.use(this.mobTarget.mob, held, p.sneaking)) { g.hand.swingNow(); return; } // saddle a horse, get on a saddled animal, and the farm work (farm/runtime.js)
    if (this.mobTarget && g.mobs.interact(this.mobTarget.mob, key)) { g.hand.swingNow(); return; }
    if (this.mobTarget?.mob.kind === "gnome") {
      const m = this.mobTarget.mob;
      g.sound("mob_gnome_hello", m.body.x, m.body.y + 1, m.body.z);
      if (m.folk) { g.shops.folk.talk(m); return; } // a person of a cave folk camp: its own window (deep/folk/runtime.js)
      if (!held && !this.tradesWith(m) && g.talks.open(m)) return; // an empty hand and nothing to trade: a short talk (talk/runtime.js). A trader opens its trade window at once; the window has a Talk button.
      this.openTrade(m);
      return;
    }
    if (this.mobTarget && g.farm.card(this.mobTarget.mob, held, p.sneaking)) { g.hand.swingNow(); return; } // anything else on a creature: its info card (farm/runtime.js decides: not while eating, wearing, a gadget's own use, or building)
    if (g.park.use(this, held, p)) { g.hand.swingNow(); return; } // bumper cars, fairground games (themepark/runtime.js)
    if (g.leisure.use(this, held, p)) { g.hand.swingNow(); return; } // bowling lanes and pool tables: sit down, roll, stand up (leisure/runtime.js)
    if (this.asmTarget && g.assemblies.use(this, held)) return; // doors, stations, crates and placing on assemblies (assembly/interact.js)
    const t = this.target;
    if (g.assemblies.useHeld(held, t)) { g.hand.swingNow(); return; } // the Hot-Air Balloon item: set the balloon up on the ground aimed at (assembly/balloon.js)
    if (t && !(p.sneaking && held) && g.assemblies.launch(t)) { g.hand.swingNow(); return; } // a Ship Helm in a build on the water: launch the hull as a boat (assembly/boat.js)
    if (t && g.elevators.use(t, held, p.sneaking)) { g.hand.swingNow(); return; } // lift consoles: call the car, choose a floor (elevator/runtime.js)
    if (cureSelf(g, held) || g.vampirism.cureSelf(held)) { g.hand.swingNow(); return; } // a Plague Cure used on oneself ends the sickness (plague/infection.js)
    if (t && g.blight.use(t, held)) { g.hand.swingNow(); return; } // an Antidote cleanses sick soil and a Blight Heart (plague/blight.js)
    if (t && g.tardis.use(t)) { g.hand.swingNow(); return; } // right click on a Tardis box: its door opens (tardis/manager.js)
    if (t && g.gates.use(t, held, p.sneaking)) { g.hand.swingNow(); return; } // a Gate Dialer: read its ring, open the dial panel (gates/runtime.js)
    if (t && g.signals.use(t, held, p.sneaking)) { g.hand.swingNow(); return; } // signal parts, signs, banners, frames, pots (signals/runtime.js)
    if (t && g.farm.useBlock(t, held, p.sneaking)) { g.hand.swingNow(); return; } // a fence takes the leads of the animals you lead (farm/lead.js)
    if (t && g.light.use(t, held, p.sneaking)) { g.hand.swingNow(); return; }
    if (t && useKeepBlock(g, t, held)) { g.hand.swingNow(); return; } // key locks and boss seals (biomes2/use.js)
    if (t && useStory(g, t)) { g.hand.swingNow(); return; } // letters, keepsakes and loose shelves of the family house (landmarks/story.js)
    if (t && useMusicBox(g, t)) { g.hand.swingNow(); return; } // record or wipe a music box (music/use.js)
    if (t && !(p.sneaking && held?.kind === "block") && useCabinet(g, t)) { g.hand.swingNow(); return; } // an arcade cabinet opens its game over the world (arcade/use.js)
    if (t && !(p.sneaking && held?.kind === "block") && g.geode.strike(blocks[t.id], t.x, t.y, t.z)) { g.hand.swingNow(); return; } // a Great Crystal rings, the Heart Crystal sings, the Resonant Seal says what opens it (deep/biomes/geode_ring.js)
    if (t && !(p.sneaking && held?.kind === "block") && g.hallWatch?.use(t)) { g.hand.swingNow(); return; } // a glyph plinth of the Column Hall is pressed; its sealed sarcophagus says what opens it (deep/biomes/hall_watch.js)
    if (t && !(p.sneaking && held?.kind === "block") && g.cracks.tap(blocks[t.id], t.x, t.y, t.z)) { g.hand.swingNow(); return; } // tap a Geode and listen to its grade (deep/biomes/geode_crack.js)
    if (t && g.clockwork.use(t)) { g.hand.swingNow(); return; } // a dial of the Clockwork Ruins' vault lock (clockwork/lock.js); before the age machines, which also own dials
    if (t && g.ages.use(t)) { g.hand.swingNow(); return; } // linking books, journals, steam machines, sap wheels, the crank (ages/)
    if (t && g.weather.works?.use(t)) { g.hand.swingNow(); return; } // a glowing Storm Orb gives its charge (lightrods/works.js)
    if (t && !(p.sneaking && held?.kind === "block") && g.sundries.use(t, held, p.sneaking)) { g.hand.swingNow(); return; } // bell, anvil, oiling and scraping copper, spade paths and tilled soil (sundries/runtime.js)
    if (g.rails.use(t, held, p)) { g.hand.swingNow(); return; } // hop into a cart on the rail aimed at, throw a switch (rails/runtime.js)
    if (t && kilnFire.enabled && held && g.inventory.matches(g.inventory.held.id, "#log") && kindOfBlock(t.id)) { this.feedKiln(t); return; } // switch kilnFire: logs put in a kiln feed its fire (the villagers' feedKilnJob, same Kilns)
    // blocks with a use of their own (unless sneaking with something to place)
    if (t && !(p.sneaking && held)) {
      const def = blocks[t.id];
      if (def.station && def.station !== "cot") { g.emit("open-station", def.station); g.sound("ui_open", undefined, undefined, undefined, {volume: 0.5}); return; }
      if (def.station === "cot") { this.sleep(t); return; }
      if (def.seat && sitOn(g, t)) { g.finds.seated(t); return; } // a giant's seat shows its view (giantseats/view.js)
      if (def.key === "vault_chest" && !g.containers.has(`${t.x},${t.y},${t.z}`)) g.music.stinger("vault"); // first opening of a vault: a short chime over the music (music/stingers.js)
      if (def.container) { g.openCrate = {x: t.x, y: t.y, z: t.z, slots: g.crateSlots(t.x, t.y, t.z)}; g.emit("open-crate", g.openCrate); g.sound(def.openSound ?? "chest_open", t.x + 0.5, t.y + 0.5, t.z + 0.5); return; }
      if (def.shrine) { g.useShrine(t); return; }
      if (g.mb.use(t)) { g.hand.swingNow(); return; } // multi-cell doors and gates: any part opens the whole (multiblock/manager.js)
      if (def.shape === "door") { this.toggleDoor(t); return; }
      if (held?.kind === "tool" && held.tool === "axe" && strippedId(def) !== null) { this.strip(t, def); return; }
      if (held?.key === "shears" && def.trimTo && !def.wet) { this.trim(t, def); return; } // a hedge cut into the next topiary shape (garden/blocks.js)
      if (def.explosive && key === "fuse_lighter") { this.light(t); return; }
    }
    if (!held && t && g.inspect.use(t)) { g.hand.swingNow(); return; } // an empty hand on a block: a line about it, or about the place it is in (inspect/)
    if (!held) return;
    switch (held.kind) {
      case "block": this.place(held); break;
      case "food": this.eat(held); break;
      case "armor": this.equip(held); break;
      case "gadget": this.gadget(held); break;
      case "book": if (held.tome) g.tomes.read(held.tome); else g.ages.openBook(held.age); break;
      default: if (key === "seedling" || held.plants) this.plantSeedling(held); break;
    }
  }

  /** Query. The offers of a gnome: its shop's goods or its job's goods at prices that follow the town's stock (shops/runtime.js), the armoury unlocks, and what its stall holds (occupations/runtime.js). Empty for a gnome with nothing to trade. */
  offersOf(m) {
    const g = this.g;
    return [...g.shops.tradeOffersOf(m), ...(m.shop === "armory" ? armoryUnlocks(g) : []), ...g.alive.jobs.offersFor(m)];
  }

  /** Query. Whether a gnome trades: it keeps a shop, or has offers or books on its stall. A trader's right click opens the trade window straight away; talking is the extra. */
  tradesWith(m) { return Boolean(m.shop) || this.offersOf(m).length > 0 || this.g.alive.jobs.readablesFor(m).length > 0; }

  /**
   * Command. Opens the trade window of a gnome: the gnome's card (who, what trade, what it is doing), the goods on its stall, the books it holds (occupations/runtime.js), and the offers at prices that follow the town's stock (shops/runtime.js).
   * The window gets `talkWith` (the gnome, when it can talk) for its Talk button.
   */
  openTrade(m) {
    const g = this.g, jobs = g.alive.jobs;
    g.emit("trade", {mob: m, talkWith: m.kind === "gnome" && !m.folk ? m : null, offers: this.offersOf(m), shop: m.shop ? SHOPS[m.shop].name : null, card: jobs.cardFor(m), readables: jobs.readablesFor(m)});
    if (m.shop) g.shops.greet(m);
  }

  /** Command. Adds one layer of snow to the snow layer block aimed at (level 7 plus one makes a snow block). Returns whether it did. */
  stackSnow(held, t) {
    const g = this.g, level = blocks[t.id].snowLevel;
    if (held.key !== "snow_layer" || !level) return false;
    const next = level + 1 > SNOW_LEVELS ? ID.snow : ID[`snow_layer_${level + 1}`];
    g.sim.set(t.x, t.y, t.z, next);
    g.sound(`place_${soundOf(next)}`, t.x + 0.5, t.y + 0.5, t.z + 0.5);
    g.hand.swingNow();
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    return true;
  }

  /** Command. Places the held block at the aimed face. */
  place(held) {
    const g = this.g, t = this.target;
    if (!t) return;
    if (this.stackSnow(held, t)) return;
    const def = blocks[held.block];
    if (g.signals.quickPlace(held, t)) return; // scaffolding grows from the top of a scaffold column (signals/runtime.js)
    const merged = slabMergeId(def, blocks[t.id], t); // a slab on the open side of the same slab makes the full block
    if (merged) { this.mergeSlab(def, t, merged); return; }
    const kindKey = def.mbItem ?? (def.place === "door" ? "door_oak" : null); // the old single-cell door item places the oak door
    if (kindKey) { if (!g.mb.place(KINDS.get(kindKey), t)) this.refuse(NO_ROOM); return; }
    const p = resolvePlacement(held, t, g.player.yaw, g.world, box => this.occupied(box));
    if (p.problem) { if (p.problem === NO_ROOM) this.refuse(p.problem); else g.say(p.problem); return; }
    if (blocks[p.id].rail) p.id = g.rails.autoconnect(p.x, p.y, p.z, p.id, facingOfYaw(g.player.yaw)); // a rail takes its shape from its neighbours (rails/autoconnect.js)
    const done = commitPlacement(g.sim, p, () => blocks[p.id].shipKit && g.space.placeKit(p.x, p.y, p.z, g.player.yaw)); // a keel becomes a shuttle (space/index.js)
    if (done.handled) { if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected); return; }
    if (done.problem) { g.say(done.problem); return; }
    const {x, y, z, id} = p;
    g.sound(TORCH_KEY.test(blocks[id].key) ? "torch_place" : `place_${soundOf(id)}`, x + 0.5, y + 0.5, z + 0.5);
    throwChips(g.particles, x, y, z, this.chipColor(blocks[id]), soundOf(id), 3, 1.4); // a few chips and a small puff where the block lands
    g.hand.swingNow();
    if (blocks[id].container) g.containers.set(`${x},${y},${z}`, Array(CONTAINER_SLOTS).fill(null));
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  }

  /** Command. Turns the aimed slab into the full block of its material (the slab in hand is used up). */
  mergeSlab(def, t, fullId) {
    const g = this.g, box = [t.x, t.y, t.z, t.x + 1, t.y + 1, t.z + 1];
    if (overlaps(g.player.body, box) || g.mobs.list.some(m => overlaps(m.body, box))) { this.refuse("No room there"); return; }
    g.sim.set(t.x, t.y, t.z, fullId);
    g.sound(`place_${soundOf(fullId)}`, t.x + 0.5, t.y + 0.5, t.z + 0.5);
    g.hand.swingNow();
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  }

  /** Command. A hatchet on a log takes the bark off (the same axis); the hatchet wears. */
  strip(t, def) {
    const g = this.g, id = strippedId(def);
    g.sim.set(t.x, t.y, t.z, id);
    g.sound("dig_wood", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.7});
    g.particles.chips(t.x, t.y, t.z, this.chipColor(blocks[id]), 6, 2);
    g.hand.swingNow();
    this.wearHeld(1);
  }

  /** Command. Shears on a hedge cut it into its next shape (hedge, ball, cone, tiers, hedge); the shears wear. */
  trim(t, def) {
    const g = this.g, id = ID[def.trimTo];
    g.sim.set(t.x, t.y, t.z, id);
    g.sound(`dig_${def.sound}`, t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.7});
    g.particles.chips(t.x, t.y, t.z, this.chipColor(blocks[id]), 6, 2);
    g.hand.swingNow();
    this.wearHeld(1);
  }

  /** Query. Whether a block may go in a cell: cell is free and the player or a creature is not standing in it (blockwork.js). */
  canPlace(id, x, y, z) { return canPlace(id, x, y, z, this.g.world, box => this.occupied(box)); }

  /** Query. Whether the player or a creature overlaps a box [x0, y0, z0, x1, y1, z1]. */
  occupied(box) { const g = this.g; return overlaps(g.player.body, box) || g.mobs.list.some(m => overlaps(m.body, box)); }

  /** Command. Plants a seedling (or a seed item with `plants`, which names its sapling block) on soil; it grows into a tree. */
  plantSeedling(held) {
    const g = this.g, t = this.target;
    if (!t || t.ny !== 1) { g.say(`${held.name} goes on the top of soil`); return; }
    const below = t.id, x = t.x, y = t.y + 1, z = t.z;
    const sprout = held.plants ? ID[held.plants] : ID.sprout_a;
    if (!canRoot(below, blocks[sprout].grows ?? "oak")) { g.say(`${held.name} needs soil to grow in`); return; }
    if (g.world.getBlock(x, y, z) !== 0 && !blocks[g.world.getBlock(x, y, z)].replaceable) { g.say("No room there"); return; }
    g.hand.swingNow();
    g.sim.set(x, y, z, sprout);
    g.sound("place_grass", x + 0.5, y + 0.5, z + 0.5);
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  }

  /** Command. Opens or closes an old single-cell door, together with the old doors stacked above and below it that match (both halves move). */
  toggleDoor(t) {
    const g = this.g, open = blocks[t.id].open;
    for (const [x, y, z, id] of doorFlips((x, y, z) => g.world.getBlock(x, y, z), t)) g.sim.set(x, y, z, id); // blockwork.js: every block of the door flips together
    g.sound(open ? "door_close" : "door_open", t.x + 0.5, t.y + 0.5, t.z + 0.5);
  }

  /** Command. A refused action: the line on screen and the error sound of the interface (a quiet one: it happens often). */
  refuse(text) { this.g.say(text); this.g.sound("ui_error", undefined, undefined, undefined, {volume: REFUSE_VOLUME}); }

  /**
   * Command (untested: it needs the running game; the villagers' feedKilnJob, which this mirrors, is tested by frontier_kilnfire). Switch kilnFire: the held logs go into the kiln aimed at, one log for a lit kiln, the logs to light for a cold one;
   * refused with the words when the stack is too small. The logs are used up; the block shows the fire from the next tick of the kilns (actor/kilnfire.js). Mutates the pack, the game's Kilns.
   * @param {{x: number, y: number, z: number, id: number}} t - the kiln block aimed at
   */
  feedKiln(t) {
    const g = this.g, kilns = kilnsOf(g), spec = KILN_SPECS[kindOfBlock(t.id)], state = kilns.stateAt(t), logs = state.phase === "cold" ? spec.logsToLight : 1;
    if (g.inventory.count("#log") < logs || !canFeed(state, logs, spec)) { this.refuse(`The kiln is cold: it needs ${spec.logsToLight} logs to light`); return; }
    if (g.player.mode === "survival") g.inventory.remove("#log", logs);
    kilns.put(t, feedKiln(state, logs, spec));
    g.hand.swingNow();
  }

  /** Command. Sleeping on a cot sets the spawn point and skips the night. */
  sleep(t) {
    const g = this.g;
    g.player.spawn = [t.x + 0.5, t.y + 1, t.z + 0.5];
    g.sound("bed_creak", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    if (!g.net.sleepSkips) g.say("Spawn point set here (the sky is shared, so sleeping does not skip the night)");
    else if (g.timeOfDay > 0.5 && g.timeOfDay < 0.98) { g.timeOfDay = 0.02; g.say("Morning. Spawn point set here"); g.emit("sleep"); }
    else g.say("Spawn point set here (you can only sleep at night)");
  }

  /** Command. Eats the held food. */
  eat(held) {
    const g = this.g, p = g.player;
    if (held.potion) { // a potion is always drinkable, and kept when it would do nothing (shops/runtime.js)
      if (!g.shops.drink(held.potion)) { this.refuse("It would do nothing now"); return; }
      g.sound("drink"); g.hand.eatNow();
      if (p.mode === "survival") g.inventory.takeOne(g.inventory.selected);
      return;
    }
    if (p.hunger >= 20 && held.hunger <= 0) return;
    if (p.hunger >= 19.5 && p.mode === "survival") { this.refuse("Not hungry"); return; }
    p.feed(held.hunger, saturationOfFood(held));
    g.sound(`eat_${foodKind(held.key)}`); g.hand.eatNow(); // the food picks the bite: crunchy, juicy, chewy, bread, soup (sfx/bodykinds.js)
    if (held.glow) p.speedBoost = 0.15;
    if (p.mode === "survival") { g.inventory.takeOne(g.inventory.selected); if (held.leaves) g.inventory.slots[g.inventory.selected] ??= {id: ITEM[held.leaves], n: 1}; } // a pail of milk leaves its pail
  }

  /** Command. Wears the held armour piece, swapping what was there. */
  equip(held) {
    const inv = this.g.inventory, old = inv.armor[held.slot];
    inv.armor[held.slot] = inv.slots[inv.selected];
    inv.slots[inv.selected] = old;
    this.g.sound("equip"); this.g.hand.swingNow();
  }

  /* ---------------- gadgets ---------------- */

  /** Command. Right button with a gadget in hand. */
  gadget(held) {
    const g = this.g;
    g.hand.swingNow();
    switch (held.key) {
      case "reel_hook": return this.hook ? this.releaseHook() : this.fireHook();
      case "zip_handle": return this.zipUse();
      case "bridge_roll": return this.startBridge(BRIDGE.roll, ID.bridge_plank, true);
      case "glimmer_wand": return this.startBridge(BRIDGE.wand, ID.glimmer_plank, false);
      case "hand_lantern": this.lampOn = !this.lampOn; return g.sound("torch_place", undefined, undefined, undefined, {volume: 0.4});
      case "miner_flashlight": case "mushroom_lamp": case "sun_lens": case "magma_lantern": case "prism_spotlight": return g.flashlights.toggle(); // the directional lights (flashlights/)
      case "glow_stick": return this.throwGlowStick();
      case "pail": case "water_pail": case "lava_pail": return this.usePail(held);
      case "fuse_lighter": return g.say("Aim at a Blast Keg");
      case "pointer": return g.say("The needle points to your spawn point");
      case "wanderers_notebook": return g.emit("open-notebook"); // the Journal page of the Backrooms notebook (ui/Journal.svelte)
      case "hang_glider": return g.say(g.player.gliding ? "Sneak to fold the wing" : g.player.rigHang() ? "Wing up. It opens when you step off an edge." : "Wing down");
      default: return undefined;
    }
  }

  /** Command. Throws a glow stick. */
  throwGlowStick() {
    const g = this.g, p = g.player, d = p.dir, e = p.eye;
    g.projectiles.fire({pos: [e[0] + d[0] * 0.5, e[1] - 0.2, e[2] + d[2] * 0.5], vel: d.map(v => v * 14), gravity: 22, damage: 0, owner: "player", look: "glow", extra: {stick: true}});
    g.hand.swingNow(); g.sound("equip");
    if (p.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  }

  /** Command. The picture of a pail of water emptied or filled at a cell: a small splash (lava has none). */
  pailSplash(kind, x, y, z) {
    if (kind === "water" && this.g.settings.fxSplash) this.g.fx.water.splash(x + 0.5, y + 0.9, z + 0.5, PAIL_SPLASH);
  }

  /** Command. Pail: scoop a source or pour it out. */
  usePail(held) {
    const g = this.g, p = g.player;
    if (held.fluid) {
      const t = this.target;
      if (!t) return;
      const at = pourPail(held.fluid, t, (id, x, y, z) => this.canPlace(id, x, y, z)); // blockwork.js: waterlogs a slab, stair, fence or pane; else fills the cell
      if (!at) return;
      g.sim.set(at.x, at.y, at.z, at.id); g.sim.schedule(at.x, at.y, at.z, 0.1);
      if (at.id === blocks[t.id].wetId) g.sound("bucket_pour", at.x + 0.5, at.y + 0.5, at.z + 0.5);
      else { g.sound(held.fluid === "lava" ? "lava_bubble" : "bucket_pour", at.x + 0.5, at.y + 0.5, at.z + 0.5); this.pailSplash(held.fluid, at.x, at.y, at.z); }
      if (p.mode === "survival") g.inventory.slots[g.inventory.selected] = {id: ITEM.pail, n: 1};
      return;
    }
    const hit = g.world.raycast(p.eye, p.dir, REACH[p.mode], true);
    const scoop = hit && scoopPail(hit);
    if (!scoop) { this.refuse("Aim at a full block of water or lava"); return; }
    g.sim.set(scoop.x, scoop.y, scoop.z, scoop.leaves); // scooping a waterlogged block leaves the block
    g.sound("bucket_fill", scoop.x + 0.5, scoop.y + 0.5, scoop.z + 0.5);
    this.pailSplash(scoop.fluid, scoop.x, scoop.y, scoop.z);
    g.inventory.slots[g.inventory.selected] = {id: ITEM[`${scoop.fluid}_pail`], n: 1};
  }

  /** Command. Fires the reel hook at the aimed point. */
  fireHook() {
    const g = this.g, p = g.player, hit = g.world.raycast(p.eye, p.dir, HOOK_RANGE, false);
    if (!hit) { g.sound("hook_fire"); return; }
    this.hook = {x: p.eye[0] + p.dir[0] * hit.t, y: p.eye[1] + p.dir[1] * hit.t, z: p.eye[2] + p.dir[2] * hit.t, time: HOOK_TIME};
    g.sound("hook_fire"); g.sound("hook_hit", this.hook.x, this.hook.y, this.hook.z);
    this.wearHeld(1);
  }

  /** Command. Lets the hook go. */
  releaseHook() { this.hook = null; this.g.player.hookVel = null; if (this.hookLine) this.hookLine.visible = false; }

  /** Command. Pulls the player toward the hook point and draws the rope. */
  updateHook(dt) {
    const g = this.g, p = g.player, h = this.hook;
    if (!h) { p.hookVel = null; return; }
    h.time -= dt;
    const dx = h.x - p.body.x, dy = h.y - (p.body.y + 1), dz = h.z - p.body.z, dist = Math.hypot(dx, dy, dz);
    if (dist < HOOK_DONE || h.time <= 0 || g.input.wasPressed("jump") || g.input.wasPressed("attack")) {
      const keep = dist < HOOK_DONE ? [dx / dist * 4, Math.max(5, dy / dist * 4), dz / dist * 4] : null;
      this.releaseHook();
      if (keep) p.push(...keep);
      return;
    }
    p.hookVel = [dx / dist * HOOK_SPEED, dy / dist * HOOK_SPEED, dz / dist * HOOK_SPEED];
    const e = p.eye, a = this.hookLine.geometry.attributes.position;
    a.setXYZ(0, e[0] + p.dir[0] * 0.5 + Math.cos(p.yaw) * 0.3, e[1] - 0.35, e[2] + p.dir[2] * 0.5 - Math.sin(p.yaw) * 0.3); a.setXYZ(1, h.x, h.y, h.z); a.needsUpdate = true;
    this.hookLine.visible = true;
  }

  /* ---------------- zip lines ---------------- */

  /** Command. Zip handle: first click on a post remembers it, the second links the two; a click on a linked post rides it. */
  zipUse() {
    const g = this.g, t = this.target;
    if (!t || t.id !== ID.zip_post) { g.say("Aim at a Zip Post"); return; }
    const here = [t.x, t.y, t.z];
    const link = this.zipOf(here);
    if (link) { this.startRide(link, here); return; }
    if (!this.zipFrom) { this.zipFrom = here; g.say("Now aim at a second Zip Post"); return; }
    if (this.zipFrom.join() === here.join()) return;
    const z = {a: this.zipFrom, b: here};
    g.zips.push(z); this.addZipMesh(z); this.zipFrom = null;
    g.say("Zip line ready: click a post to ride it"); g.sound("bridge_build", t.x, t.y, t.z);
  }

  /** Query. The link that has a post at a position, or null. */
  zipOf(pos) { return this.g.zips.find(z => z.a.join() === pos.join() || z.b.join() === pos.join()) ?? null; }

  /** Command. Draws a zip line. */
  addZipMesh(z) {
    const a = new THREE.Vector3(z.a[0] + 0.5, z.a[1] + 1, z.a[2] + 0.5), b = new THREE.Vector3(z.b[0] + 0.5, z.b[1] + 1, z.b[2] + 0.5);
    const len = a.distanceTo(b);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), new THREE.MeshBasicMaterial({color: "#cbbf9a"}));
    mesh.position.copy(a.clone().add(b).multiplyScalar(0.5)); mesh.lookAt(b);
    this.zipGroup.add(mesh); this.zipMeshes.push({z, mesh});
  }

  /** Command. Drops zip lines whose post was removed. */
  zipCheck() {
    const g = this.g;
    for (const z of [...g.zips]) {
      if (g.world.getBlock(...z.a) === ID.zip_post && g.world.getBlock(...z.b) === ID.zip_post) continue;
      g.zips.splice(g.zips.indexOf(z), 1);
      const m = this.zipMeshes.find(e => e.z === z);
      if (m) { this.zipGroup.remove(m.mesh); m.mesh.geometry.dispose(); this.zipMeshes.splice(this.zipMeshes.indexOf(m), 1); }
      if (this.ride?.z === z) this.endRide(true);
    }
  }

  /** Command. Starts riding from a post to the other end. */
  startRide(z, from) {
    const g = this.g, fromA = z.a.join() === from.join(), a = fromA ? z.a : z.b, b = fromA ? z.b : z.a;
    const start = [a[0] + 0.5, a[1] + 1 - ZIP_HANG, a[2] + 0.5], end = [b[0] + 0.5, b[1] + 1 - ZIP_HANG, b[2] + 0.5];
    this.ride = {z, start, end, len: Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]), pos: 0, speed: ZIP_START};
    g.sound("zip_start", start[0], start[1], start[2]);
    g.player.locked = {x: start[0], y: start[1], z: start[2]};
  }

  /** Command. Moves the rider. */
  updateRide(dt) {
    const g = this.g, r = this.ride;
    if (!r) return;
    r.speed = Math.min(ZIP_TOP, r.speed + ZIP_ACCEL * dt);
    r.pos += r.speed * dt;
    if (r.pos >= r.len || g.input.wasPressed("jump")) { this.endRide(r.pos >= r.len); return; }
    const k = r.pos / r.len;
    g.player.locked = {x: r.start[0] + (r.end[0] - r.start[0]) * k, y: r.start[1] + (r.end[1] - r.start[1]) * k, z: r.start[2] + (r.end[2] - r.start[2]) * k};
  }

  /** Command. Lets go of the zip line, keeping some speed. */
  endRide(arrived) {
    const g = this.g, r = this.ride, p = g.player;
    if (!r) return;
    p.locked = null; this.ride = null;
    const d = [r.end[0] - r.start[0], r.end[1] - r.start[1], r.end[2] - r.start[2]], l = Math.hypot(...d) || 1;
    p.push(d[0] / l * r.speed * 0.5, arrived ? 2 : 4, d[2] / l * r.speed * 0.5);
    g.sound("zip_end", p.body.x, p.body.y, p.body.z);
  }

  /* ---------------- bridges ---------------- */

  /** Command. Queues a bridge of planks along the player's facing, starting beside the block they stand on. */
  startBridge(spec, plankId, consume) {
    const g = this.g, p = g.player;
    this.queueBridge(spec, plankId);
    if (consume && p.mode === "survival") g.inventory.takeOne(g.inventory.selected); else this.wearHeld(1);
  }

  /**
   * Command. Queues a bridge of glimmer planks `length` blocks long along the player's facing and plays the sound; costs nothing and wears nothing (the Bridge spell
   * pays in Mana: magic/cast.js).
   * @param {number} length
   */
  castBridge(length) { this.queueBridge({...BRIDGE.wand, length}, ID.glimmer_plank); }

  /** Command. Queues the planks of a bridge (see startBridge) and plays the sound; the caller pays for it. */
  queueBridge(spec, plankId) {
    const g = this.g, p = g.player;
    const facing = facingOfYaw(p.yaw), step = [[0, -1], [1, 0], [0, 1], [-1, 0]][facing], side = [-step[1], step[0]];
    const y = Math.floor(p.body.y + 0.05) - 1, sx = Math.floor(p.body.x), sz = Math.floor(p.body.z);
    const cells = [];
    for (let i = 1; i <= spec.length; i++) {
      for (let w = -(spec.width - 1) / 2; w <= (spec.width - 1) / 2; w++) cells.push([sx + step[0] * i + side[0] * w, y, sz + step[1] * i + side[1] * w, i]);
    }
    this.bridgeQueue.push({cells, plankId, next: 0, acc: 0, stopAt: Infinity});
    g.sound("bridge_build");
  }

  /** Command. Places queued bridge planks over time; a row that hits something solid ends the bridge. */
  updateBridge(dt) {
    const g = this.g;
    for (const q of [...this.bridgeQueue]) {
      q.acc += dt * BRIDGE_RATE;
      while (q.acc >= 1 && q.next < q.cells.length) {
        q.acc -= 1;
        const [x, y, z, row] = q.cells[q.next++];
        if (row >= q.stopAt) continue;
        const here = g.world.getBlock(x, y, z);
        if (here < 0) { q.stopAt = row; continue; }
        if (here !== 0 && !blocks[here].replaceable) { if (blocks[here].solid) q.stopAt = row; continue; }
        g.sim.set(x, y, z, q.plankId);
        if (q.next % 3 === 0) g.sound("place_wood", x + 0.5, y + 0.5, z + 0.5, {volume: 0.5, pitch: 1 + (row % 5) * 0.04});
        g.particles.burst([x + 0.5, y + 0.9, z + 0.5], q.plankId === ID.glimmer_plank ? [0.6, 0.9, 1] : [0.7, 0.55, 0.3], 2, 1, 0.06, 0.5, 2);
      }
      if (q.next >= q.cells.length) this.bridgeQueue.splice(this.bridgeQueue.indexOf(q), 1);
    }
  }

  /* ---------------- fuses ---------------- */

  /** Command. Lights a blast keg. */
  light(t) {
    const g = this.g;
    if (this.fuses.some(f => f.x === t.x && f.y === t.y && f.z === t.z)) return;
    this.fuses.push({x: t.x, y: t.y, z: t.z, t: FUSE_TIME});
    g.sound("fuse", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.wearHeld(1);
  }

  /** Command. Burns the fuses and blows the kegs up. */
  updateFuses(dt) {
    const g = this.g;
    for (const f of [...this.fuses]) {
      f.t -= dt;
      g.particles.add([f.x + 0.5, f.y + 1.05, f.z + 0.5], [(Math.random() - 0.5) * 0.6, 1.2, (Math.random() - 0.5) * 0.6], [1, 0.8, 0.3], 0.07, 0.4, -1);
      if (f.t > 0) continue;
      this.fuses.splice(this.fuses.indexOf(f), 1);
      const id = g.world.getBlock(f.x, f.y, f.z);
      if (id === ID.blast_keg) { g.sim.set(f.x, f.y, f.z, 0); g.explode(f.x + 0.5, f.y + 0.5, f.z + 0.5, blocks[ID.blast_keg].explosive, {owner: "player"}); }
    }
  }
}

