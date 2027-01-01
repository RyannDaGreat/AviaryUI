/**
 * The gun runtime: firing (hitscan bullets with spread, falloff, piercing and headshots), magazines and reloads, camera recoil, aim down the
 * sights, spin-up, and the projectile guns (flare, grenade, rocket). Original designs; the numbers live in data.js. One magazine per gun kind
 * (inventory stacks only keep id, count and wear), saved with the world through `toJSON`.
 */
import * as THREE from "three";
import {items, ITEM} from "../items.js";
import {blocks} from "../blocks.js";
import {resolveShortcut} from "../shortcuts.js";
import {PORTAL_REACH_SLACK} from "../portals.js";
import {AMMO, GUNS, ammoOrder, coneDirection, currentSpread, pelletDamage, reloadAmount, reloadTime, viewAxes} from "./data.js";
import {MUZZLE, STAGGER, ARROW_LOOK, ARROW_AT_FEET, landingPoint, flyFrame, blowDamage, knockOf} from "./arrowflight.js"; // the flight and the blow, shared with the villagers' bows (actor/arrows.js)
import {aimPoint, ballisticAim, muzzleAt} from "../arsenal/sights.js";
import {heldPoint, shotLook} from "../arsenal/gunsmith.js";
import {playReload, stopReload} from "../sfx/gunwire.js";
import {reloadCost, shellIsFree, spentRound} from "../weapons/pouch.js";
import {SKINS, skinLook, wearsSkin} from "../weapons/skins.js";
import {Mastery, nextSkin} from "../weapons/mastery.js";
import {HitFeed, hitKind, screenPercent} from "../weapons/hitfeed.js";
import {passKind, wallScale, grazes, reflect, MAX_THIN_PASSES, RICOCHET_HARDNESS, RICOCHET_KEEP} from "../weapons/ballistics.js";
import {sweepMesh, streakLeg} from "../effects/blur.js";
import {Levels} from "../weapons/levels.js";
import {hitXp, HUSH_SOUND} from "../weapons/progress.js";
import {applyAmmoEffects, updateChilled} from "../weapons/ammofx.js";
import {withPerk, isFreeShot, addBossDrops} from "../weapons/legend.js";
import {KINDS} from "../mobs.js";
import {PLAYER} from "../player.js";

const DEG = Math.PI / 180;
/** Camera kick share of the gun's kick (decays fast, see game.js KICK_DECAY), and the share that stays as a raised aim (the player pulls it down). */
const KICK_CAMERA = 0.6, KICK_RISE = 0.25, KICK_SIDE = 0.6;
/** While aiming down the sights: spread multiplier (see data.js currentSpread `scoped`), kick multiplier, view narrowing for guns without a scope. */
const ADS_KICK = 0.7, ADS_ZOOM = 0.88, ADS_RATE = 10;
/** Spread bloom falls off at this rate per second (rapid fire widens the cone, a pause closes it). */
const BLOOM_DECAY = 4;
/** Fire rounds: seconds of burning, damage per tick, tick spacing. */
const BURN_TIME = 3, BURN_DAMAGE = 1.2, BURN_TICK = 0.5;
/** Seconds the hit marker shows. */
const HIT_MARK_TIME = 0.14;
/** Seconds for a minigun to spin up is `gun.spin`; below this share of the spin it does not fire. */
const SPIN_READY = 1;
/** Projectile body colours and sizes: [colour, x, y, z size in blocks]. */
const PROJECTILE_LOOK = {flare: [0xff5a3a, 0.1, 0.1, 0.1], grenade: [0x587a3a, 0.16, 0.16, 0.16], rocket: [0xd6dade, 0.14, 0.14, 0.5], plasma: [0x6af0ff, 0.22, 0.22, 0.22], arrow: ARROW_LOOK};
/** The look (combat.js LOOKS) another player sees for each kind of projectile launched here. */
const GHOST_LOOK = {flare: "glow", grenade: "shell", rocket: "shell", plasma: "glow", arrow: "glow"};
/** Pure function. @example blockIsGlass({key: "glass"}) // true */
export const blockIsGlass = def => /glass|window|pane/.test(def.key);

export {ricochetEnd} from "./impacts.js";

export class Guns {
  /**
   * @param {object} game
   * @param {import("./fx.js").GunFx} fx
   */
  constructor(game, fx) {
    this.g = game; this.fx = fx;
    this.mags = {}; this.skins = {}; this.mastery = new Mastery(game); this.lastKey = null; this.cooldown = 0; this.reload = null; this.bloom = 0; this.spin = 0; this.scope = 0; this.hit = 0; this.feed = new HitFeed(); this.emptyCd = 0;
    this.later = []; this.burning = []; this.projectiles = [];
    this.chilled = new Map(); // creature -> seconds of frost left (weapons/ammofx.js)
    this.shots = {}; // shots fired by gun kind (a thrifty gun's every Nth is free)
    addBossDrops(KINDS); // the bosses hand out the named guns (weapons/legend.js)
    this.heldKey = null; this.selected = {};
    this.levels = new Levels(game);
  }

  /** Query. The gun as it fires now: its design tuned by its level and the attachments in the pack (weapons/levels.js). */
  gunOf(key) { return this.levels.gunOf(key); }

  /** Query. The magazine of a gun kind: {ammo: kind key, n: rounds}. */
  mag(gunKey) { return this.mags[gunKey] ??= {ammo: GUNS[gunKey].ammo[0], n: 0, free: 0}; } // free: of the n rounds, how many cost the pack nothing (a pouch's saving)

  /** Query. Rounds of an ammo kind in the pack (infinite in creative mode). */
  reserve(kind) { return this.g.player.mode === "creative" ? Infinity : this.g.inventory.count(kind); }

  /** Query. Hud readout of the held gun (null when it is not one of ours). */
  ammoInfo(held) {
    const gun = this.gunOf(held.gun), mag = this.mag(held.gun);
    return {gun: `${gun.name} Lv ${gun.level}`, mil: true, ammo: AMMO[mag.ammo].name, mag: mag.n, magSize: gun.mag, count: this.g.player.mode === "creative" ? -1 : this.reserve(mag.ammo),
      reload: this.reload ? 1 - this.reload.left / this.reload.total : 0, hit: this.feed.marker(), scope: this.scope, zoom: gun.scoped ?? !!gun.zoom, spin: gun.spin ? this.spin : 0};
  }

  /** Query. View-field multiplier from the sights (1 when not aiming). */
  get zoom() {
    const gun = this.heldKey && this.gunOf(this.heldKey);
    return gun ? 1 - this.scope * (1 - (gun.zoom ?? ADS_ZOOM)) : 1;
  }

  /** Query. Whether the hand should be hidden (looking through a scope). */
  get hideHand() { const gun = this.heldKey && this.gunOf(this.heldKey); return (gun?.scoped ?? !!gun?.zoom) && this.scope > 0.8; }

  /** Query. Lights of projectiles for the dynamic light list: [x, y, z, level]. */
  lights() { return this.projectiles.filter(p => p.light).map(p => [p.pos[0], p.pos[1], p.pos[2], p.light]); }

  /** Command. Sneak + reload: picks the next ammo kind the pack has for this gun; the next reload loads it (once the magazine is empty). */
  cycleAmmo(gunKey, gun) {
    const have = gun.ammo.filter(k => this.reserve(k) > 0), now = this.selected[gunKey] ?? this.mag(gunKey).ammo;
    if (have.length === 0) { this.g.say("No ammo for this gun"); return; }
    const next = have[(have.indexOf(now) + 1) % have.length];
    this.selected[gunKey] = next;
    this.g.say(`Next load: ${AMMO[next].name}${this.mag(gunKey).n > 0 ? " (after this magazine)" : ""}`);
    this.g.sound("mil_cock");
  }

  /**
   * Command. One frame: timers, sights, spin-up, reload key, fire button, projectiles and fires.
   *
   * @param {number} dt
   * @param {object|null} held - held item definition (a gun of ours or anything else)
   */
  update(dt, held) {
    const g = this.g, input = g.input, gun = held?.mil ? this.gunOf(held.gun) : null;
    this.cooldown = Math.max(0, this.cooldown - dt); this.emptyCd = Math.max(0, this.emptyCd - dt);
    this.hit = Math.max(0, this.hit - dt); this.feed.update(dt);
    this.levels.update(dt);
    this.bloom *= Math.exp(-BLOOM_DECAY * dt);
    for (const job of [...this.later]) { job.t -= dt; if (job.t <= 0) { this.later.splice(this.later.indexOf(job), 1); job.fn(); } }
    this.updateBurning(dt); updateChilled(this, dt);
    this.updateProjectiles(dt);
    if (this.heldKey !== (gun ? held.gun : null)) this.cancelReload();
    this.heldKey = gun ? held.gun : null;
    if (wearsSkin(held)) this.lastKey = held.key; // the gun a skin kit paints (paintLast): any gun, not only the military ones
    const aiming = !!gun && input.isDown("use") && !g.player.dead;
    this.scope += ((aiming ? 1 : 0) - this.scope) * Math.min(1, dt * ADS_RATE);
    if (!gun || g.player.dead) { this.spin = Math.max(0, this.spin - dt); return; }
    if (this.reload) this.updateReload(dt, gun);
    const reloadKey = input.wasPressed("reload") || (input.wasPressed("sprint") && resolveShortcut("sprint", {container: !!g.openCrate, gun: true}) === "reload"); // R reloads with a gun in hand (shortcuts.js); Sprint is still held on R
    if (reloadKey) { if (g.player.sneaking) this.cycleAmmo(held.gun, gun); else this.startReload(held.gun, gun); }
    const trigger = gun.auto ? input.isDown("attack") : input.wasPressed("attack");
    if (gun.spin) this.spin = Math.max(0, Math.min(1, this.spin + (input.isDown("attack") ? dt / gun.spin : -dt / gun.spin * 0.5)));
    if (trigger && this.cooldown <= 0) this.fire(held, gun);
  }

  /* ---------------- firing ---------------- */

  /** Command. Pulls the trigger: a bullet (or pellets, or a projectile), recoil, flash, sound. */
  fire(held, gun) {
    const g = this.g, p = g.player, creative = p.mode === "creative", mag = this.mag(held.gun);
    if (this.reload) { if (gun.shell && mag.n > 0) this.cancelReload(); else return; }
    if (gun.spin && this.spin < SPIN_READY) { if (this.spin === 0 || this.cooldown === 0) g.sound("mil_spin", undefined, undefined, undefined, {volume: 0.5}); this.cooldown = 0.2; return; }
    if (mag.n <= 0) {
      if (this.emptyCd <= 0) { g.sound("gun_empty"); this.emptyCd = 0.3; if (this.reserve(mag.ammo) > 0 || this.nextKind(held.gun, gun)) this.startReload(held.gun, gun); }
      this.cooldown = 0.2;
      return;
    }
    this.shots[held.gun] = (this.shots[held.gun] ?? 0) + 1;
    const spent = spentRound(mag, isFreeShot(gun, this.shots[held.gun])); // true: a round paid from the pack left the gun, so a spent arrow may land
    if (!creative) g.interact.wearHeld(1);
    const ammo = withPerk(gun, AMMO[mag.ammo]), eye = p.eye, {right, up} = viewAxes(p.yaw, p.pitch);
    const scoped = this.scope > 0.7;
    this.cooldown = gun.cooldown;
    const speed = Math.hypot(p.body.vx, p.body.vz);
    const cone = currentSpread(gun, {speed, sneaking: p.sneaking, airborne: !p.body.onGround, bloom: this.bloom, scoped, ammoSpread: ammo.spread ?? 1});
    const muzzle = heldPoint(g, held, "muzzle")?.world ?? muzzleAt(eye, p.dir, {right, up}, MUZZLE, this.scope);
    // a projectile flies from the muzzle to the point under the crosshair, its drop worked out (hitscan bullets start at the eye)
    const aim = gun.proj ? ballisticAim(muzzle, aimPoint(g, eye, p.dir), gun.proj.speed, gun.proj.gravity) ?? p.dir : p.dir;
    const pellets = gun.proj ? 1 : ammo.pellets ?? gun.pellets;
    for (let k = 0; k < pellets; k++) {
      const dir = coneDirection(aim, right, up, cone, Math.random() * 2 - 1, Math.random() * 2 - 1);
      if (gun.proj) this.launch(gun, ammo, muzzle, dir, spent ? mag.ammo : null);
      else this.trace(eye, muzzle, dir, gun, ammo);
    }
    this.bloom += gun.bloom ?? 0;
    this.recoil(gun, scoped);
    this.muzzleEffects(held, gun, right, up);
    g.hand.swingNow();
    g.sound(gun.quiet ? HUSH_SOUND : gun.sfx);
    if (gun.sfx === "mil_shotgun") this.later.push({t: 0.45, fn: () => g.sound("mil_pump")});
    else if (gun.sfx === "mil_sniper") this.later.push({t: 0.7, fn: () => g.sound("mil_bolt")}); // the rifle's action is part of its shot (sfx/guns.js mech)
    if (mag.n === 0 && this.reserve(mag.ammo) > 0 && !gun.auto) this.later.push({t: 0.35, fn: () => { if (this.heldKey === held.gun && !this.reload) this.startReload(held.gun, gun); }});
  }

  /** Command. Camera kick and the aim rising: the kick decays, the rise stays until the player pulls down. */
  recoil(gun, scoped) {
    const g = this.g, p = g.player, k = gun.kick * DEG * (scoped ? ADS_KICK : 1);
    g.kick.pitch += k * KICK_CAMERA;
    g.kick.yaw += (Math.random() * 2 - 1) * gun.side * DEG * KICK_SIDE;
    p.pitch = Math.min(Math.PI / 2 - 0.02, p.pitch + k * KICK_RISE);
  }

  /** Command. Muzzle flash and smoke on the gun's muzzle, the spent case out of its port (arsenal/gunsmith.js), and the light of the shot. */
  muzzleEffects(held, gun, right, up) {
    const g = this.g;
    g.interact.muzzle = Math.max(g.interact.muzzle, 0.06);
    shotLook(g, this.fx, held, gun.flash, {right, up}, !gun.proj && !gun.shell);
  }

  /**
   * Command. Traces one bullet: stops at the first thing, or goes on through thin blocks and creatures for piercing ammo. Draws the tracer.
   *
   * @param {number[]} eye - where the aim ray starts
   * @param {number[]} muzzle - where the tracer starts
   * @param {number[]} dir - unit
   * @param {object} gun @param {object} ammo
   * @param {{range: number, keep: number, from: number[]}|null} [bounce] - set for the second shot of a ricochet: its range left, damage share and start (weapons/ballistics.js)
   */
  trace(eye, muzzle, dir, gun, ammo, bounce = null) {
    const g = this.g;
    let origin = bounce ? [...bounce.from] : [...eye], range = bounce ? bounce.range : gun.range, pierce = ammo.pierce, travelled = 0, thin = 0, pierced = 0, end = null, legStart = muzzle; // legStart: where the tracer being drawn starts (a portal splits it in two)
    const struck = new Set();
    for (let step = 0; step <= ammo.pierce + 1 + MAX_THIN_PASSES; step++) {
      const block = g.rayShot(origin, dir, range), reach = block ? block.t : range;
      const mobHit = g.mobs.rayHit(origin, dir, reach);
      const hit = mobHit && !struck.has(mobHit.mob.id) ? mobHit : null;
      const hop = g.portals.thread(origin, dir, Math.min(range, (hit ? hit.t : reach) + PORTAL_REACH_SLACK)); // the bullet goes into an open portal before it meets anything (portals.js)
      if (hop) {
        this.fx.tracer(legStart, origin.map((v, i) => v + dir[i] * hop.t), ammo.tracer);
        legStart = origin = hop.pos; dir = hop.dir; range -= hop.t; travelled += hop.t;
        if (range <= 0) break;
        step--; // a trip through a portal is not a step through armour
        continue;
      }
      if (hit) {
        const point = origin.map((v, i) => v + dir[i] * hit.t);
        this.hitMob(hit.mob, point, travelled + hit.t, eye, gun, ammo, wallScale(thin, pierced) * (bounce?.keep ?? 1));
        struck.add(hit.mob.id);
        if (pierce-- <= 0) { end = point; break; }
        origin = point.map((v, i) => v + dir[i] * 0.3); range -= hit.t + 0.3; travelled += hit.t + 0.3;
        continue;
      }
      if (block) {
        const point = origin.map((v, i) => v + dir[i] * block.t), def = blocks[block.id], kind = passKind({hardness: def.hardness, glass: blockIsGlass(def)}, ammo, pierce);
        this.hitBlock(block, point, dir);
        if (block.asm) g.hitAssembly(block, pelletDamage(gun, ammo, travelled + block.t) * wallScale(thin, pierced) * (bounce?.keep ?? 1), point, "player"); // a crewed vehicle or a hostile craft takes the hit (game.js hitAssembly)
        if (kind) {
          if (kind === "pierce") { pierce -= 1; pierced += 1; } else thin += 1;
          origin = point.map((v, i) => v + dir[i] * 0.7); range -= block.t + 0.7; travelled += block.t + 0.7;
          continue;
        }
        end = point;
        const normal = [block.nx, block.ny, block.nz];
        if (!bounce && def.hardness >= RICOCHET_HARDNESS && grazes(dir, normal)) { // a shallow shot off a hard wall flies on, weaker (weapons/ballistics.js)
          const out = reflect(dir, normal), len = Math.hypot(...out);
          this.fx.tracer(legStart, point, ammo.tracer); legStart = point;
          this.trace(eye, point, out.map(v => v / len), gun, ammo, {range: range - block.t, keep: RICOCHET_KEEP * wallScale(thin, pierced), from: point.map((v, i) => v + normal[i] * 0.05)});
          return;
        }
        break;
      }
      end = origin.map((v, i) => v + dir[i] * range); break;
    }
    end ??= origin.map((v, i) => v + dir[i] * range);
    this.fx.tracer(legStart, end, ammo.tracer);
    this.fx.impacts.scare(end);
  }

  /** Command. A bullet lands on a creature: damage with falloff, headshot bonus, knockback, stagger, blood, sounds, fire. `keep` is the share of damage left after walls and bounces (weapons/ballistics.js). */
  hitMob(mob, point, distance, from, gun, ammo, keep = 1) {
    const g = this.g, hit = blowDamage(gun, ammo, distance, point, mob.body), head = hit.head;
    const damage = hit.damage * keep;
    mob.hitHead = head; // read by the armour of a soldier (front/plates.js): a head hit goes past the plate
    g.damageMob(mob, damage, from, knockOf(damage));
    mob.hitHead = false;
    this.levels.gain(gun.key, hitXp(damage, gun.dmg, {head, killed: mob.health <= 0}));
    mob.cooldown = Math.max(mob.cooldown, STAGGER);
    g.particles.burst(point, mob.def?.blood ?? [0.85, 0.16, 0.12], head ? 9 : 5, 2.6, 0.07, 0.5, 8);
    g.sound("impact_flesh", point[0], point[1], point[2], {volume: 0.6});
    g.sound("hit_marker", undefined, undefined, undefined, {volume: head ? 0.7 : 0.4, pitch: head ? 1.4 : 1});
    this.hit = HIT_MARK_TIME;
    this.mastery.record(gun.key, {head, killed: mob.health <= 0, distance});
    g.military?.arena.onHit(mob, {head, distance, killed: mob.health <= 0});
    this.feed.add(hitKind(mob.health <= 0, head), damage, g.settings.damageNumbers ? screenPercent(new THREE.Vector3(...point).project(g.renderer.camera).toArray()) : null);
    if (ammo.fire) this.ignite(mob, ammo.burn ?? BURN_TIME);
    applyAmmoEffects(this, mob, point, damage, ammo);
    if (gun.perk?.heal && mob.health <= 0 && !g.player.dead) g.player.health = Math.min(PLAYER.maxHealth, g.player.health + gun.perk.heal); // a killing blow heals (weapons/legend.js)
  }

  /** Command. Sets a creature alight, or keeps it burning: a stream of fire rounds (the flamethrower) must not stack a new fire on every hit. */
  ignite(mob, seconds) {
    const fire = this.burning.find(f => f.mob === mob);
    if (fire) fire.left = Math.max(fire.left, seconds);
    else this.burning.push({mob, left: seconds, tick: 0});
  }

  /** Command. A bullet lands on a block: glass breaks, anything else gets the impact of its material (impacts.js: chips, dust, sparks, a hole, sounds, a ricochet). */
  hitBlock(block, point, dir) {
    if (blockIsGlass(blocks[block.id])) { this.g.interact.breakAt(block.x, block.y, block.z, false); return; }
    this.fx.impacts.land(block, point, dir);
  }

  /** Command. Fire rounds: burning creatures take damage every tick with flame specks until it runs out. */
  updateBurning(dt) {
    for (const f of [...this.burning]) {
      f.left -= dt; f.tick -= dt;
      if (f.mob.health <= 0 || f.left <= 0) { this.burning.splice(this.burning.indexOf(f), 1); continue; }
      const b = f.mob.body;
      this.g.particles.add([b.x + (Math.random() - 0.5) * b.w, b.y + Math.random() * b.h, b.z + (Math.random() - 0.5) * b.w], [0, 1.4, 0], [1, 0.5 + Math.random() * 0.3, 0.1], 0.08, 0.5, -1);
      if (f.tick <= 0) { f.tick = BURN_TICK; this.g.damageMob(f.mob, BURN_DAMAGE, [b.x, b.y, b.z], 0); }
    }
  }

  /* ---------------- reloading ---------------- */

  /** Query. The next ammo kind of a gun that the pack has, preferring the one selected, or null. */
  nextKind(gunKey, gun) {
    const mag = this.mag(gunKey);
    if (mag.n > 0) return this.reserve(mag.ammo) > 0 ? mag.ammo : null; // a half full magazine keeps its kind
    return ammoOrder(gun, this.selected[gunKey] ?? mag.ammo).find(k => this.reserve(k) > 0) ?? null;
  }

  /** Command. Starts a reload: a magazine swap, or shell by shell. */
  startReload(gunKey, gun) {
    const g = this.g, mag = this.mag(gunKey);
    if (this.reload) return;
    const kind = this.nextKind(gunKey, gun);
    if (!kind) { if (mag.n < gun.mag) g.say(`No ${items[ITEM[mag.ammo]].name}`); return; }
    const n = reloadAmount(gun.mag, mag.n, this.reserve(kind));
    if (n <= 0) return;
    const total = reloadTime(gun, n);
    this.reload = {gunKey, kind, left: total, total, n, shells: gun.shell ? n : 0, shellAt: gun.reload};
    g.hand.reloadNow(total, {period: gun.shell ? gun.reload : null, empty: mag.n === 0}); // shell by shell: the off hand feeds one per period (arsenal/rig.js)
    if (gun.shell) g.sound("mil_cock");
    else this.reloadSfx = playReload(g.audio, gun.sfx, total, mag.n === 0); // timed to the reload pose (sfx/gunwire.js)
  }

  /** Command. Advances a reload: shells go in one by one; a magazine goes in at the end. */
  updateReload(dt, gun) {
    const g = this.g, r = this.reload, mag = this.mag(r.gunKey);
    r.left -= dt;
    if (gun.shell) {
      r.shellAt -= dt;
      while (r.shellAt <= 0 && r.shells > 0) {
        r.shellAt += gun.reload; r.shells -= 1;
        if (mag.n > 0 && mag.ammo !== r.kind) { mag.n = 0; mag.free = 0; }
        mag.ammo = r.kind; mag.n += 1; r.fed = (r.fed ?? 0) + 1;
        if (g.player.mode === "creative") mag.free += 1;
        else if (shellIsFree(r.fed, g.inventory.count("ammo_pouch") > 0)) mag.free += 1;
        else g.inventory.remove(r.kind, 1);
        g.sound("mil_shell_in");
      }
    } else if (r.left <= 0) {
      if (mag.ammo !== r.kind) { mag.n = 0; mag.free = 0; }
      mag.ammo = r.kind; mag.n += r.n;
      if (g.player.mode === "creative") mag.free += r.n;
      else { const cost = reloadCost(r.n, g.inventory.count("ammo_pouch") > 0); g.inventory.remove(r.kind, cost); mag.free += r.n - cost; }
      if (!this.reloadSfx?.length) g.sound("mil_mag_in"); // a gun without a reload script
      this.reloadSfx = null;
    }
    if (r.left <= 0) { this.reload = null; if (gun.shell) g.sound("mil_pump"); }
  }

  /** Command. Stops a reload (the gun was put away, or the trigger interrupted a shell reload). Shells already in stay in. */
  cancelReload() {
    if (!this.reload) return;
    this.reload = null;
    stopReload(this.g.audio, this.reloadSfx);
    this.reloadSfx = null;
    this.g.hand.reload = 0;
  }

  /* ---------------- projectile guns ---------------- */

  /** Command. Fires a flare, a grenade or a rocket from the muzzle. */
  launch(gun, ammo, muzzle, dir, key = null) {
    const g = this.g, spec = gun.proj, [color, sx, sy, sz] = PROJECTILE_LOOK[spec.kind];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({color}));
    this.fx.group.add(mesh);
    const p = {kind: spec.kind, spec, gun, pos: [...muzzle], vel: dir.map(v => v * spec.speed), age: 0, mesh, light: spec.light ?? 0, stuck: false, fuse: spec.fuse ?? 0, ammo, key};
    mesh.position.set(...p.pos);
    this.projectiles.push(p);
    g.net?.online?.shared?.fx.shot({look: GHOST_LOOK[spec.kind], pos: p.pos, vel: p.vel, gravity: spec.gravity}); // the others see it fly (net/sync.js)
    void g;
  }

  /** Command. Moves projectiles: gravity, hits on blocks and creatures, bounce, fuse, blast. */
  updateProjectiles(dt) {
    const g = this.g;
    for (const p of [...this.projectiles]) {
      p.age += dt;
      p.sweepFrom = [...p.pos]; p.bounceAt = null; // where it was last frame, and where it bounced this frame (projectileStrike): the streak is the longer leg
      if (p.stuck) { if (p.age > p.spec.life) this.removeProjectile(p); continue; }
      const done = flyFrame(p, dt, {rayShot: (o, d, l) => g.rayShot(o, d, l), rayHit: (o, d, l) => g.mobs.rayHit(o, d, l), carry: (q, d, l, reach) => g.portals.carryShot(q, d, l, reach)}, { // through an open portal (portals.js)
        onMob: (q, mob, dir) => q.kind !== "flare" ? this.projectileStrike(q, null, mob.mob) : (g.damageMob(mob.mob, q.gun.dmg, q.pos.map((v, i) => v - dir[i] * mob.t), 2), this.ignite(mob.mob, BURN_TIME * 2), true), // a flare hurts from where it was, and sets alight
        onBlock: (q, block) => this.projectileStrike(q, block, null),
      });
      if (done && !p.stuck) { this.removeProjectile(p); continue; }
      if (p.kind === "grenade") { p.fuse -= dt; if (p.fuse <= 0) { this.detonate(p); continue; } }
      if (p.age > (p.spec.life ?? 30)) { if (p.kind === "arrow") this.landArrow(p, p.pos); this.removeProjectile(p); continue; }
      p.mesh.position.set(...p.pos);
      const streaks = sweepMesh(p.mesh, streakLeg(p.sweepFrom, p.bounceAt, p.pos), p.pos, PROJECTILE_LOOK[p.kind][3], g.settings.fxStreaks && !p.stuck);
      if (p.kind === "arrow") {
        if (!p.stuck && !streaks) p.mesh.lookAt(p.pos[0] + p.vel[0], p.pos[1] + p.vel[1], p.pos[2] + p.vel[2]);
        if (p.ammo.fire) g.particles.add(p.pos, [(Math.random() - 0.5) * 0.4, 0.3, (Math.random() - 0.5) * 0.4], [1, 0.5 + Math.random() * 0.3, 0.15], 0.07, 0.35, -0.5);
      } else if (p.kind === "rocket") {
        if (!streaks) p.mesh.lookAt(p.pos[0] + p.vel[0], p.pos[1] + p.vel[1], p.pos[2] + p.vel[2]);
        g.particles.add(p.pos, [(Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6 - 0.3, (Math.random() - 0.5) * 0.6], Math.random() < 0.5 ? [1, 0.7, 0.2] : [0.6, 0.6, 0.62], 0.12, 0.5, -0.5);
      } else if (p.kind === "plasma") g.particles.add(p.pos, [(Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5], [0.3, 0.9 + Math.random() * 0.1, 1], 0.1, 0.35, 0);
      else if (p.kind === "flare") g.particles.add(p.pos, [(Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8], [1, 0.45 + Math.random() * 0.25, 0.2], 0.08, 0.4, -0.5);
    }
  }

  /**
   * Command. A projectile reaches a block or a creature. Returns true when it is finished.
   * Flare: sticks to a block and burns on. Grenade: bounces off. Rocket and plasma: blow up.
   */
  projectileStrike(p, block, mob) {
    if (p.kind === "arrow") return this.arrowStrike(p, block, mob);
    if (p.kind === "rocket" || p.kind === "plasma") { this.detonate(p); return false; }
    if (p.kind === "flare") { if (block) { p.stuck = true; p.age = 0; p.vel = [0, 0, 0]; } return false; }
    // grenade: reflect the velocity off the surface (or off a creature), losing some speed
    const n = block ? [block.nx, block.ny, block.nz] : p.vel.map(v => -v / (Math.hypot(...p.vel) || 1));
    const along = p.vel[0] * n[0] + p.vel[1] * n[1] + p.vel[2] * n[2];
    p.vel = p.vel.map((v, i) => (v - 2 * along * n[i]) * p.spec.bounce);
    p.pos = p.pos.map((v, i) => v + n[i] * 0.08);
    p.bounceAt = [...p.pos]; // a bounce splits the frame's flight in two legs; the longer one is drawn (streakLeg)
    if (mob) this.g.sound("impact_flesh", p.pos[0], p.pos[1], p.pos[2], {volume: 0.4});
    else this.g.sound("mil_metal_hit", p.pos[0], p.pos[1], p.pos[2], {volume: 0.4});
    return false;
  }

  /**
   * Command. An arrow reaches a creature (it hits like a bullet: damage, effects of its kind, experience) or a block (a blast arrow bursts, any other sticks in it).
   * Returns true when it is finished.
   */
  arrowStrike(p, block, mob) {
    if (mob) { this.hitMob(mob, p.pos, p.age * p.spec.speed, p.sweepFrom, p.gun, p.ammo); if (!p.ammo.blast) this.landArrow(p, [mob.body.x, mob.body.y + ARROW_AT_FEET, mob.body.z]); return true; }
    if (p.ammo.blast) { this.g.explode(p.pos[0], p.pos[1], p.pos[2], p.ammo.blast, {owner: "player", damage: p.gun.dmg}); return true; }
    this.g.sound("mil_metal_hit", p.pos[0], p.pos[1], p.pos[2], {volume: 0.3, pitch: 1.6});
    this.landArrow(p, landingPoint(p.pos, block)); // it stuck in the wall: it lies at the wall's face
    return true;
  }

  /**
   * Command. A spent arrow becomes a real item lying where it came down (a drop that can be picked up again), in survival only (creative has no pack to lose it from). A blast arrow is gone in its burst.
   * (Before, it stuck 25 s and vanished, or the creature ate it: not approved by the owner.)
   *
   * @param {{key?: string}} p - the arrow in flight; `key` is the arrow item
   * @param {number[]} at - [x, y, z]
   */
  landArrow(p, at) {
    if (p.key && this.g.player.mode === "survival") this.g.drop(p.key, 1, at[0], at[1], at[2]);
  }

  /** Command. A rocket or grenade blows up: block sphere and damage (combat.js `explodeAt`). */
  detonate(p) {
    this.removeProjectile(p);
    this.g.explode(p.pos[0], p.pos[1], p.pos[2], p.spec.blast, {owner: "player", damage: p.gun.dmg});
    this.levels.gain(p.gun.key, hitXp(p.gun.dmg, p.gun.dmg)); // a blast earns one shot's worth (what it hit is not counted)
  }

  /** Command. Removes a projectile and its mesh. */
  removeProjectile(p) {
    this.fx.group.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
    const i = this.projectiles.indexOf(p);
    if (i >= 0) this.projectiles.splice(i, 1);
  }

  /** Command. Clears everything that flies or burns (leaving a world). */
  clear() {
    for (const p of [...this.projectiles]) this.removeProjectile(p);
    this.burning = []; this.chilled.clear(); this.later = []; this.reload = null; this.scope = 0; this.spin = 0; this.bloom = 0; this.cooldown = 0;
  }

  /** Query. Saved state: the magazines and the gun levels. */
  toJSON() { return {mags: this.mags, xp: this.levels.toJSON(), skins: this.skins, mastery: this.mastery.toJSON()}; }

  /** Query. The camo look (weapons/skins.js `skinLook`) of the held gun's skin for the hand model, or null. @param {object|null} held - held item definition */
  handSkin(held) { return wearsSkin(held) ? skinLook(this.skins[held.key], held.key) : null; }

  /** Command. Shift + inspect: steps the held gun through the skins it earned by mastery, then back to none. @returns {boolean} whether the gun had any */
  cycleMastered(gunKey) {
    const earned = this.mastery.earned(gunKey);
    if (!earned.length) return false;
    const next = nextSkin(earned, this.skins[gunKey]);
    if (next) this.skins[gunKey] = next; else delete this.skins[gunKey];
    this.g.say(`${GUNS[gunKey].name}: ${next ? `${SKINS[next].name} skin` : "no skin"}`);
    return true;
  }

  /** Command. Right click with a skin kit: paints the gun held last and uses the kit up. @returns {boolean} true (the click is used) */
  paintLast(kit) {
    const g = this.g;
    if (!this.lastKey) { g.say("Hold a gun first, then use the kit"); return true; }
    this.skins[this.lastKey] = kit.skinKit;
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    g.sound("pickup", undefined, undefined, undefined, {volume: 0.5});
    g.say(`${items[ITEM[this.lastKey]].name}: ${SKINS[kit.skinKit].name} skin`);
    return true;
  }

  /** Command. Restores the magazines (unknown gun kinds are dropped, a gun removed in a later version). */
  fromJSON(spec) {
    this.levels.fromJSON(spec?.xp);
    this.mastery.fromJSON(spec?.mastery, key => !!GUNS[key]);
    this.skins = Object.fromEntries(Object.entries(spec?.skins ?? {}).filter(([key, name]) => wearsSkin(items[ITEM[key]]) && SKINS[name]));
    this.mags = {};
    for (const [key, m] of Object.entries(spec?.mags ?? {})) if (GUNS[key] && AMMO[m.ammo]) this.mags[key] = {ammo: m.ammo, n: m.n, free: m.free ?? m.n}; // a save from before `free` counts every loaded round as free: no arrow can be made from it
  }
}
