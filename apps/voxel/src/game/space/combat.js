/**
 * Ship combat in the belt (the runtime; the rules are combatrules.js). While the player flies a ship in space this keeps the pirate outposts near it stocked with raiders, steps
 * the raiders (they hunt, shoot, break away), the bolts of both sides and the salvage canisters of wrecks, charges and mends the ship's shield and hull, and answers the guns
 * (left button while at the helm). Nothing here is saved: lairs come from the seed, a killed raider comes back after LAIR.respawn seconds, a ship's shield starts full at every landing.
 *
 * A ship that loses its hull is disabled, never destroyed: engines and guns are down for DEFENCE.limp.seconds, the raiders leave it alone, and it comes back mended in part.
 * Raiders keep off the safe water of every world and of the station (combatrules.js SAFE), and never come into a world's air.
 *
 * Main thread, no three.js (combatview.js draws it). `space` is the Space runtime (index.js): `g` the game, `flown` the ship at the helm, `clock` the belt time.
 */
import {lootFor} from "../loot.js";
import {ITEM} from "../items.js";
import {FIELD, fieldsAround, rockAt, oreFor} from "./asteroids.js";
import {len, sub, add, scale, bodyCentre} from "./belt.js";
import {STATION} from "./worlds.js";
import {GUNS, ROCKET, STATION_DEFENCE, stationMounts, nearestWithin, leadDir, DEFENCE, RAIDER, LAIR, lairsAround, waypoint, raiderAt, raiderStep, hunts, isSafe, boltStep, boltHits, blastDamage, hit, recharge, fullDefence, fireFrom, rocketFrom, shipCentre, lootSeeds} from "./combatrules.js";

/** Seconds between scans for lairs near the ship (lairs stand still: a scan only brings crews in and out of play). */
const SCAN_EVERY = 1;
/** Radar: raiders show within this many blocks; outposts show within LAIR.active. */
const RADAR_RAIDERS = 30000;
/** A salvage canister is picked up within this many blocks of the ship, drifts to a stop (damping per second) and drifts apart at up to this speed (blocks per second); it lasts this many seconds. */
const CANISTER = {reach: 150, damping: 1.5, drift: 120, life: 300};
/** Seconds between the "pack is full" notes of a canister that cannot be emptied. */
const FULL_NOTE = 6;
/** Blast: seconds it lasts, its size (blocks), per kind of blast. */
export const BLAST = {raider: {life: 1.1, size: 40}, hit: {life: 0.4, size: 10}, rocket: {life: 1.6, size: 160}, rock: {life: 1.2, size: 90}};
/** View shake (game.js shakeView) of a hit on the ship's hull, and of a hit on its shield. */
const SHAKE_HULL = 0.5, SHAKE_SHIELD = 0.25;
/** The hull share (of DEFENCE.hull) under which the pilot is warned once. */
const HULL_WARNING = 0.3;

export class Combat {
  /** @param {object} space - the Space runtime (index.js) */
  constructor(space) {
    this.space = space;
    this.reset();
  }

  /** Command. Forgets every fight (a world starts or stops; the ship is mended). */
  reset() {
    /** Raiders in play by id; ids of raiders killed (belt time of death); lairs near the ship; bolts; canisters; blasts for the view. */
    this.raiders = new Map(); this.dead = new Map(); this.lairs = []; this.rocks = new Map(); this.rocksGone = new Map(); this.fields = []; this.bolts = []; this.canisters = []; this.blasts = [];
    this.defence = fullDefence(); this.limp = 0; this.kills = 0; this.fireCool = 0; this.rocketCool = 0; this.stationGunCool = STATION_DEFENCE.guns.mounts.map(() => 0); this.stationRocketCool = STATION_DEFENCE.rockets.mounts.map(() => 0); this.scanClock = 0; this.volley = 0;
    this.prevCentre = null; this.warned = {shield: false, hull: false}; this.active = false;
  }

  /** Command. The ship is mended in full (a landing, a dock). */
  repair() { this.defence = fullDefence(); this.limp = 0; this.warned = {shield: false, hull: false}; }

  /** Query. The world seed the belt's lairs come from. */
  get seed() { return this.space.homeSeed ?? this.space.g.seed; }

  /** Query. What the instrument panel shows: shield and hull as shares 0..1, seconds adrift, and how many raiders are hunting the ship. */
  status() {
    const hunting = [...this.raiders.values()].filter(r => r.phase !== "patrol").length;
    return {shield: this.defence.shield / DEFENCE.shield, hull: this.defence.hull / DEFENCE.hull, limp: this.limp, hunting};
  }

  /** Query. Radar targets {id, name, colour, pos}: raiders in scanner range and every outpost in play. */
  radar() {
    const ship = this.space.piloted?.controller.space;
    if (!this.active || !ship) return [];
    return [
      ...this.lairs.map(l => ({id: `lair:${l.id}`, name: "Pirate outpost", colour: "#ff9a3a", pos: l.pos})),
      ...this.fields.map(f => ({id: `field:${f.id}`, name: "Asteroid field", colour: "#b8a8d8", pos: f.pos})),
      ...[...this.raiders.values()].filter(r => len(sub(r.pos, ship.pos)) < RADAR_RAIDERS).map(r => ({id: `raider:${r.id}`, name: "Raider", colour: "#ff4d4d", pos: r.pos})),
    ];
  }

  /** Command. One game step. */
  update(dt) {
    const sp = this.space, ship = sp.flown, c = ship?.controller;
    this.fireCool = Math.max(0, this.fireCool - dt); this.rocketCool = Math.max(0, this.rocketCool - dt);
    if (!ship || c.mode !== "space") { if (this.active) this.leaveSpace(); return; }
    this.active = true;
    const t = sp.clock, {pos, vel, quat} = c.space, centre = shipCentre(pos, quat), before = this.prevCentre ?? centre;
    this.prevCentre = centre;
    this.scanClock -= dt;
    if (this.scanClock <= 0) { this.scan(pos, t); this.scanFields(pos, t); this.scanClock = SCAN_EVERY; }
    const adrift = this.disabled;
    this.limp = Math.max(0, this.limp - dt);
    if (adrift && !this.disabled) this.recover();
    if (c.keys.fire && !this.disabled && this.fireCool <= 0) this.shoot(pos, quat, vel);
    if (c.keys.rocket && !this.disabled && this.rocketCool <= 0) this.launch(pos, quat, vel);
    const target = {pos: centre, vel}, state = {pos: centre, safe: isSafe(centre, t), disabled: this.disabled};
    this.stepRaiders(dt, t, target, state);
    this.stepStation(dt, t);
    this.stepBolts(dt, before, centre);
    this.stepCanisters(dt, before, centre);
    for (const b of this.blasts) b.age += dt;
    this.blasts = this.blasts.filter(b => b.age < BLAST[b.kind].life);
    const calm = ![...this.raiders.values()].some(r => r.phase !== "patrol");
    if (!this.disabled) this.defence = recharge(this.defence, dt, calm);
  }

  /** Query. Whether the ship is disabled (adrift after its hull went). */
  get disabled() { return this.limp > 0; }

  /** Command. The ship left space: the fight is over, the raiders go back to their outposts (they are made again at the next scan). */
  leaveSpace() {
    this.active = false; this.raiders.clear(); this.rocks.clear(); this.fields = []; this.bolts = []; this.lairs = []; this.prevCentre = null; this.scanClock = 0;
  }

  /** Command. Brings the rocks of the asteroid fields near the ship into play, and takes the rocks of far fields out. A rock that was shot apart is back after FIELD.respawn seconds. */
  scanFields(pos, t) {
    this.fields = fieldsAround(pos, this.seed).filter(f => len(sub(f.pos, pos)) < FIELD.active);
    const ids = new Set(this.fields.map(f => f.id));
    for (const [id, r] of this.rocks) if (!ids.has(r.field)) this.rocks.delete(id);
    for (const field of this.fields) for (let n = 0; n < field.count; n++) {
      const rock = rockAt(field, n, this.seed);
      if (this.rocks.has(rock.id)) continue;
      const broke = this.rocksGone.get(rock.id);
      if (broke !== undefined) { if (t - broke < FIELD.respawn) continue; this.rocksGone.delete(rock.id); }
      this.rocks.set(rock.id, rock);
    }
  }

  /** Command. Brings the crews of the lairs near the ship into play, and takes the crews of far lairs out. A killed raider is back after LAIR.respawn seconds. */
  scan(pos, t) {
    this.lairs = lairsAround(pos, this.seed).filter(l => len(sub(l.pos, pos)) < LAIR.active);
    const ids = new Set(this.lairs.map(l => l.id));
    for (const [id, r] of this.raiders) if (!ids.has(r.lair)) this.raiders.delete(id);
    for (const lair of this.lairs) for (let slot = 0; slot < lair.crew; slot++) {
      const id = `${lair.id}#${slot}`;
      if (this.raiders.has(id)) continue;
      const died = this.dead.get(id);
      if (died !== undefined) { if (t - died < LAIR.respawn) continue; this.dead.delete(id); }
      this.raiders.set(id, raiderAt(lair, slot, t));
    }
  }

  /** Command. The ship fires one bolt (the guns take turns), with its own velocity added. */
  shoot(pos, quat, vel) {
    const f = fireFrom(pos, quat), m = f.muzzles[this.volley++ % f.muzzles.length];
    this.bolts.push({pos: m, vel: add(vel, scale(f.nose, GUNS.speed)), life: GUNS.life, damage: GUNS.damage, mine: true});
    this.fireCool = GUNS.every;
    this.space.g.sound("gun_zap", undefined, undefined, undefined, {volume: 0.3});
  }

  /** Command. The ship launches a rocket from its mount, with its own velocity added. It goes off near a raider or at the end of its life (explode). */
  launch(pos, quat, vel) {
    const f = rocketFrom(pos, quat);
    this.bolts.push({pos: f.muzzle, vel: add(vel, scale(f.nose, ROCKET.speed)), life: ROCKET.life, damage: ROCKET.damage, mine: true, rocket: true});
    this.rocketCool = ROCKET.every;
    this.space.g.sound("explosion_small", undefined, undefined, undefined, {volume: 0.4});
  }

  /** Command. A rocket goes off at `at`: every raider inside the blast takes damage by its distance from the middle (combatrules.js blastDamage). */
  explode(at, damage) {
    this.blasts.push({pos: at, age: 0, kind: "rocket"});
    this.space.g.sound("explosion", undefined, undefined, undefined, {volume: 0.7});
    for (const r of [...this.raiders.values()]) {
      const d = blastDamage(len(sub(r.pos, at)), damage, ROCKET.splash);
      if (d > 0) this.hitRaider(r, d, r.pos);
    }
    for (const rock of [...this.rocks.values()]) { // a rock takes the blast by the distance of its near side
      const d = blastDamage(Math.max(0, len(sub(rock.pos, at)) - rock.radius), damage, ROCKET.splash);
      if (d > 0) this.hitRock(rock, d, rock.pos);
    }
  }

  /** Command. A shot struck a rock: its hull takes the damage; at zero it breaks and leaves a canister of Asteroid Ore (picked up like salvage). */
  hitRock(rock, damage, at) {
    rock.hull -= damage;
    if (rock.hull > 0) { this.blasts.push({pos: at, age: 0, kind: "hit"}); this.space.g.sound("hit_marker", undefined, undefined, undefined, {volume: 0.4}); return; }
    this.rocks.delete(rock.id); this.rocksGone.set(rock.id, this.space.clock);
    this.blasts.push({pos: rock.pos, age: 0, kind: "rock"});
    this.canisters.push({pos: [...rock.pos], vel: [0, 0, 0], age: 0, cargo: [{id: ITEM.mt_ore, n: oreFor(rock.radius)}], note: 0});
    this.space.g.sound("explosion", undefined, undefined, undefined, {volume: 0.5});
    this.space.g.say("Asteroid cracked open. Fly through the ore to pick it up");
  }

  /**
   * Command. The station's turrets and rocket batteries (combatrules.js STATION_DEFENCE): each mount that is loaded shoots at the raider nearest the station's middle, if one is in
   * range, aimed ahead of where it flies. Their bolts are the ship's side (`mine`: they meet raiders), marked `station`.
   */
  stepStation(dt, t) {
    const D = STATION_DEFENCE, centre = bodyCentre(STATION, t), target = nearestWithin(centre, [...this.raiders.values()], D.range);
    for (const cool of [this.stationGunCool, this.stationRocketCool]) for (let i = 0; i < cool.length; i++) cool[i] = Math.max(0, cool[i] - dt);
    if (!target) return;
    const fire = (cool, mounts, speed, life, damage, rocket) => stationMounts(centre, STATION.size, mounts).forEach((from, i) => {
      if (cool[i] > 0) return;
      const dir = leadDir(from, target.pos, target.vel, speed);
      this.bolts.push({pos: from, vel: scale(dir, speed), life, damage, mine: true, station: true, rocket});
      cool[i] = rocket ? D.rockets.every : D.guns.every;
    });
    fire(this.stationGunCool, D.guns.mounts, D.guns.speed, D.guns.life, D.guns.damage, false);
    fire(this.stationRocketCool, D.rockets.mounts, ROCKET.speed, ROCKET.life, ROCKET.damage, true);
  }

  /** Command. Steps every raider; a shot becomes a bolt. */
  stepRaiders(dt, t, target, state) {
    for (const [id, r] of this.raiders) {
      const lair = this.lairs.find(l => l.id === r.lair), home = waypoint(lair, r.slot, t);
      const {raider, shot} = raiderStep(r, hunts(r, state) ? target : null, home, dt);
      raider.prev = r.pos; this.raiders.set(id, raider);
      if (shot) this.bolts.push({pos: shot.pos, vel: shot.vel, life: shot.life, damage: shot.damage, mine: false});
    }
  }

  /** Command. Steps the bolts: the ship's bolts meet raiders, the raiders' bolts meet the ship (`before` and `centre` are the ship's hit sphere's centre last step and now). */
  stepBolts(dt, before, centre) {
    const keep = [];
    for (const b of this.bolts) {
      const next = boltStep(b, dt);
      if (next.life <= 0) { if (b.rocket) this.explode(next.pos, b.damage); continue; } // a rocket that found nothing goes off at the end of its life
      if (b.mine) {
        const reach = b.rocket ? ROCKET.fuse : RAIDER.radius;
        const target = [...this.raiders.values()].find(r => boltHits(b.pos, next.pos, r.prev ?? r.pos, r.pos, reach));
        if (target) { if (b.rocket) this.explode(next.pos, b.damage); else this.hitRaider(target, b.damage, next.pos); continue; }
        const rock = [...this.rocks.values()].find(k => boltHits(b.pos, next.pos, k.pos, k.pos, k.radius + (b.rocket ? ROCKET.fuse : 0)));
        if (rock) { if (b.rocket) this.explode(next.pos, b.damage); else this.hitRock(rock, b.damage, next.pos); continue; }
      } else if (!this.disabled && boltHits(b.pos, next.pos, before, centre, DEFENCE.radius)) { this.hitShip(b.damage, next.pos); continue; }
      keep.push(next);
    }
    this.bolts = keep;
  }

  /** Command. A bolt struck a raider: its hull takes the damage; at zero it is wrecked and leaves canisters of salvage. */
  hitRaider(r, damage, at) {
    r.hull -= damage;
    if (r.hull > 0) { this.blasts.push({pos: at, age: 0, kind: "hit"}); this.space.g.sound("hit_marker", undefined, undefined, undefined, {volume: 0.5}); return; }
    this.raiders.delete(r.id); this.dead.set(r.id, this.space.clock);
    this.blasts.push({pos: r.pos, age: 0, kind: "raider"});
    const g = this.space.g, seeds = lootSeeds(r.id, this.seed, this.kills++);
    for (const [n, s] of seeds.entries()) {
      const a = (n + 1) * 2.399, drift = [Math.cos(a), Math.sin(a * 0.7), Math.sin(a)];
      this.canisters.push({pos: [...r.pos], vel: scale(drift, CANISTER.drift), age: 0, cargo: lootFor(this.seed, s, 0, this.kills, "pirate_haul").filter(Boolean), note: 0});
    }
    g.sound("explosion", undefined, undefined, undefined, {volume: 0.6});
    g.say("Raider destroyed. Fly through its salvage to pick it up");
  }

  /** Command. A raider's bolt struck the ship: shield first, then hull; a ship with no hull left is disabled. */
  hitShip(damage, at) {
    const g = this.space.g, was = this.defence;
    this.defence = hit(was, damage);
    this.blasts.push({pos: at, age: 0, kind: "hit"});
    g.sound("explosion_small", undefined, undefined, undefined, {volume: 0.5});
    const hull = this.defence.hull < was.hull;
    g.shakeView(hull ? SHAKE_HULL : SHAKE_SHIELD);
    if (hull) g.hurtFlash = Math.max(g.hurtFlash, 0.3);
    if (this.defence.shield === 0 && !this.warned.shield) { this.warned.shield = true; g.say("Shields down"); }
    if (this.defence.hull <= HULL_WARNING * DEFENCE.hull && !this.warned.hull && this.defence.hull > 0) { this.warned.hull = true; g.say("Hull is failing"); }
    if (this.defence.hull <= 0) this.disable();
  }

  /** Command. The hull is gone: the ship drifts with its engines and guns off while the raiders leave it. */
  disable() {
    this.limp = DEFENCE.limp.seconds; this.fireCool = 0;
    this.space.g.say("Ship disabled. Engines and guns are down. The raiders let you drift");
  }

  /** Command. The limp is over: a little shield and hull are back. */
  recover() {
    this.defence = {shield: DEFENCE.limp.shield, hull: DEFENCE.limp.hull, since: 0};
    this.warned = {shield: false, hull: false};
    this.space.g.say("Systems are back. Get to a port or fight on");
  }

  /** Command. Salvage canisters drift to a stop and are picked up by the ship flying through them; the contents go into the pack. */
  stepCanisters(dt, before, centre) {
    const g = this.space.g, keep = [];
    for (const can of this.canisters) {
      can.age += dt; can.note = Math.max(0, can.note - dt);
      if (can.age > CANISTER.life) continue;
      can.vel = scale(can.vel, Math.exp(-CANISTER.damping * dt)); can.pos = add(can.pos, scale(can.vel, dt));
      if (can.note <= 0 && boltHits(before, centre, can.pos, can.pos, CANISTER.reach)) {
        const stacks = can.cargo.filter(s => (s.n = g.inventory.add(s.id, s.n, s.dur)) > 0);
        if (stacks.length < can.cargo.length) g.sound("pickup", undefined, undefined, undefined, {volume: 0.6});
        can.cargo = stacks;
        if (!stacks.length) { g.say("Salvage taken aboard"); continue; }
        g.say("Your pack is full. The rest stays in the canister"); can.note = FULL_NOTE;
      }
      keep.push(can);
    }
    this.canisters = keep;
  }
}
