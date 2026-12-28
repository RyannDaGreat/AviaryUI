/**
 * One landing's crew at work. The plan (plan.js) says who steps out and why; each astronaut gets a list of steps (errands.js) and a start time. The
 * visit keeps its own clock from touchdown, so a player who walks up late finds each astronaut where it would be by then: the steps before are
 * skipped by their nominal time. Astronauts exist as creatures (gnomes in a suit, look.js) only while the player is within range: out of range the
 * visit is data and a clock. The creature manager does not move them (`held`, mobs.js skips it); `update` walks them (walk.js).
 *
 * The takeoff waits for `outside()`: any astronaut that is out of the ship as a creature. Each astronaut that gets back aboard is paid (wealth.js).
 */
import {steer, stand, pose, ARRIVED} from "./walk.js";
import {dress, rig, carry, lightSuit, undress, Pet, NO_HAT} from "./look.js";
import {SPOTS, PACE, outSteps, folkSteps, arrivalSteps, ACT_WORDS, GO_WORDS} from "./errands.js";
import {Props} from "./props.js";
import {tierOf} from "./wealth.js";
import {haulLine, nextLine} from "./plan.js";
import {hash3} from "../../noise.js";

/** The gnome's walking speed (mobs.js KINDS.gnome.speed), for the nominal times of steps that were skipped. */
const GNOME_SPEED = 2.2;
/** Seconds after touchdown that the first astronaut steps out, and between two of them (the hatch opens, one by one). */
const FIRST_OUT = 4, OUT_GAP = 5;
/** A walk that takes longer than this (seconds) is cut short: the gnome is put on its spot (a wall in the way; no pathfinding). */
const GO_TIMEOUT = 25;
/** Slack added to the nominal time of a walk (seconds), and the height of the cabin floor over the pad's top where an astronaut steps out. */
const WALK_SLACK = 0.5, CABIN_FLOOR = 1.02;
/** Seconds after touchdown that townspeople are asked to the pad (wavers and a passenger), and that a returning traveller steps out. */
const FOLK_AT = 8, ARRIVE_AT = 6;
/** Townspeople come from this far away (blocks): not those already at the pad, not those so far that the walk is long. */
const FOLK_NEAR = 14, FOLK_FAR = 36;
/** Townspeople who come to wave the ship off (a passenger is one more). */
const WAVERS = 2;
/** A townsperson's walk may take this long (seconds) before it is put on its spot: it walks farther than a crew member. */
const FOLK_TIMEOUT = 45;
/** The colour of the flag a returning traveller brings home. */
const SOUVENIR_COLOUR = "#7ad0ff";
/** A crew gnome greets the player this close (blocks), at most once in this many seconds. */
const HELLO_RANGE = 4.5, HELLO_EVERY = 30;
/** Coin glints at a sale: count, speed, size, life (seconds). */
const COIN_FX = {rgb: [1, 0.85, 0.3], n: 6, speed: 1, size: 0.07, life: 0.6, gravity: -1};
/** Brightness of drawn things at night and the day share on top (they have no lighting pass): the same as the ships'. */
const NIGHT_LIGHT = 0.3;
/** A rank-up is announced when the player is this near (blocks); a crate of unknown goods is this colour; a planted marker's colour when planted before the player came. */
const SAY_RANGE = 24, DEFAULT_CRATE = "#c8884a", PLANT_COLOUR = "#ff9a3a";

/**
 * Pure function. A ship-local point as a world point. The ship turns by `heading` (yaw, 0 faces north = -z), so local +x is to its right.
 * @param {{x: number, z: number}} pad - the ship's local origin (world) @param {number} heading @param {number[]} p - [x, z] local
 * @returns {number[]} [x, z] world
 * @example localToWorld({x: 10, z: 20}, 0, [1, 2]) // [11, 22]
 * @example localToWorld({x: 0, z: 0}, Math.PI / 2, [0, 1]).map(Math.round) // [1, 0]
 */
export const localToWorld = (pad, heading, [x, z]) => [pad.x + x * Math.cos(heading) + z * Math.sin(heading), pad.z - x * Math.sin(heading) + z * Math.cos(heading)];

/**
 * Pure function. A world point as a ship-local one (the inverse of localToWorld).
 * @example worldToLocal({x: 10, z: 20}, 0, [11, 22]) // [1, 2]
 */
export const worldToLocal = (pad, heading, [x, z]) => { const dx = x - pad.x, dz = z - pad.z; return [dx * Math.cos(heading) - dz * Math.sin(heading), dx * Math.sin(heading) + dz * Math.cos(heading)]; };

/**
 * Pure function. The place an astronaut is at a point of its steps, as the last walk's target before step `i` (or the door inside).
 * @param {object[]} steps @param {number} i
 * @returns {number[]} ship-local [x, z]
 * @example whereAt([{go: [1, 1]}, {act: "wave"}], 1) // [1, 1]
 * @example whereAt([{act: "wave"}], 0) // SPOTS.inside
 */
export function whereAt(steps, i) {
  for (let k = i - 1; k >= 0; k--) if (steps[k].go) return steps[k].go;
  return SPOTS.inside;
}

/**
 * Pure function. How long a step takes by the clock: an act its time, a walk its distance at the crew's pace.
 * @param {object} step @param {number[]} from - where it starts (ship-local)
 * @returns {number} seconds
 * @example nominal({act: "wave", dur: 3}, [0, 0]) // 3
 */
export const nominal = (step, from) => step.act ? step.dur : Math.hypot(step.go[0] - from[0], step.go[1] - from[1]) / (GNOME_SPEED * PACE) + WALK_SLACK;

/**
 * Pure function. Where an astronaut is, by the clock alone: the step it is in and how many seconds into it, or null when its whole errand is over.
 * @param {object[]} steps @param {number} since - seconds since it stepped out
 * @returns {{i: number, into: number}|null}
 * @example locate([{act: "a", dur: 2}, {act: "b", dur: 3}], 2.5) // {i: 1, into: 0.5}
 * @example locate([{act: "a", dur: 2}], 5) // null
 */
export function locate(steps, since) {
  let rest = since;
  for (let i = 0; i < steps.length; i++) {
    const t = nominal(steps[i], whereAt(steps, i));
    if (rest < t) return {i, into: rest};
    rest -= t;
  }
  return null;
}

export class Visit {
  /**
   * @param {object} crew - the Crew (g, pad, heading, ledger, key)
   * @param {object} plan - plan.js visitPlan
   */
  constructor(crew, plan) {
    this.crew = crew; this.g = crew.g; this.plan = plan; this.elapsed = 0; this.props = null; this.light = 1; this.folk = []; this.folkDone = false; this.arrivalsDone = false;
    this.haul = haulLine(plan); this.nextStop = nextLine(plan);
    this.members = plan.crew.map((name, k) => {
      const key = `${crew.key}|${name}`, role = plan.roles[k];
      return {name, role, key, steps: outSteps(role), startAt: FIRST_OUT + OUT_GAP * k, mob: null, aboard: false, i: 0, into: 0, began: false, walkT: 0, pet: null, hex: plan.goods[0]?.colour ?? "#c8884a"};
    });
  }

  /** Query. Whether any astronaut (or a passenger on its way to the ramp) is out of the ship as a creature: the ship does not take off. */
  outside() { return this.members.some(m => m.mob) || this.folk.some(f => f.passenger); }

  /** Query. The member whose creature is `mob`, or undefined. */
  memberOf(mob) { return this.members.find(m => m.mob === mob); }

  /** Query. The townsperson (waver, passenger or returning traveller) whose creature is `mob`, or undefined. */
  folkOf(mob) { return this.folk.find(f => f.mob === mob); }

  /** Query. A world point of a ship-local point. @param {number[]} p @returns {number[]} */
  world(p) { return localToWorld(this.crew.pad, this.crew.heading, p); }

  /**
   * Command. One step: the clock; creatures are made for the astronauts that should be out and the player is near, and removed when the player is
   * not; each one walks its errand.
   * @param {number} dt @param {boolean} near - the player is within range of the pad @param {object} asm - the real ship (its door is where they step out)
   * @param {string} phase - the show's phase: townspeople are asked and travellers step out only while it is "park" (in "ignite" the visit only winds down)
   */
  update(dt, near, asm, phase) {
    this.elapsed += dt;
    for (const mb of this.members) {
      if (mb.aboard) continue;
      if (mb.mob?.removed) { mb.mob = null; mb.aboard = true; continue; } // hurt past saving: gone
      if (!near) { this.remove(mb); continue; }
      if (!mb.mob && this.elapsed >= mb.startAt) this.spawn(mb, asm);
    }
    this.updateFolk(near, asm, phase === "park");
    if (!this.members.some(m => m.mob) && !this.folk.length) return;
    this.light = NIGHT_LIGHT + (1 - NIGHT_LIGHT) * this.crew.day();
    this.props?.light(this.light);
    for (const mb of this.members) if (mb.mob) this.work(mb, dt);
    for (const f of [...this.folk]) if (f.mob) this.work(f, dt);
  }

  /**
   * Command. The townspeople: a traveller who left on an earlier landing steps out (once), then townspeople are asked to the pad (once): a few wave the
   * ship off, one boards when the plan has a passenger. Out of range they all go back to being villagers.
   * @param {boolean} near @param {object} asm @param {boolean} starting - phase park
   */
  updateFolk(near, asm, starting) {
    if (!near) { for (const f of [...this.folk]) this.release(f); this.folkDone = false; return; }
    for (const f of [...this.folk]) if (f.mob.removed) this.folk.splice(this.folk.indexOf(f), 1); // hurt past saving: gone
    if (!starting) return;
    if (!this.arrivalsDone && this.elapsed >= ARRIVE_AT) { this.arrivalsDone = true; for (const t of this.crew.travellers.splice(0)) this.arrive(t, asm); }
    if (!this.folkDone && this.elapsed >= FOLK_AT) { this.folkDone = true; this.adopt(); }
  }

  /** Command. Asks the nearest village gnomes (not at the pad, not too far, not at a stall) to the pad: the first boards if there is a passenger. */
  adopt() {
    const p = this.crew.pad, dist = m => Math.hypot(m.body.x - p.x, m.body.z - p.z);
    const free = this.g.mobs.list.filter(m => m.kind === "gnome" && !m.removed && !m.held && !m.crew && !m.puppet && !m.ridden && !m.shop && dist(m) > FOLK_NEAR && dist(m) < FOLK_FAR).sort((a, b) => dist(a) - dist(b));
    free.slice(0, WAVERS + (this.plan.passenger ? 1 : 0)).forEach((m, k) => {
      const passenger = this.plan.passenger && k === 0;
      this.folk.push({folk: true, name: m.gnomeName ?? "A villager", mob: m, steps: folkSteps(this.plan.passenger ? k - 1 : k, passenger), passenger, job: m.job, i: 0, into: 0, began: false, walkT: 0});
      m.held = true; m.job = null;
    });
  }

  /** Command. A traveller of an earlier landing steps out of the door with a flag from the trip. @param {{name: string, spawnKey: string|null, home: number[], from: string}} t @param {object} asm */
  arrive(t, asm) {
    const g = this.g, [x, z] = this.world(SPOTS.inside), y = asm.toWorld([SPOTS.inside[0], CABIN_FLOOR, SPOTS.inside[1]])[1];
    const m = g.mobs.spawn("gnome", x, y, z, {home: t.home, spawnKey: t.spawnKey ?? undefined});
    m.gnomeName = t.name; m.held = true; m.job = null;
    if (t.spawnKey) g.mobs.deadSpawnKeys.delete(t.spawnKey);
    rig(m.model); carry(m.model, "flag", SOUVENIR_COLOUR);
    this.folk.push({folk: true, arrival: t, name: t.name, mob: m, steps: arrivalSteps(), passenger: false, job: undefined, i: 0, into: 0, began: false, walkT: 0});
  }

  /** Command. A townsperson goes back to being a villager (its own mind again, its flag put down). */
  release(f) {
    this.folk.splice(this.folk.indexOf(f), 1);
    const m = f.mob;
    if (!m || m.removed) return;
    m.held = false; m.job = f.job;
    if (f.arrival) { carry(m.model, null); undress(m.model); } // only a returning traveller was given a flag (rig); a waver is a plain gnome
  }

  /** Command. Makes the creature of an astronaut where the clock says it is (or marks it aboard when its errand is over by now). */
  spawn(mb, asm) {
    const where = locate(mb.steps, this.elapsed - mb.startAt);
    if (!where) { mb.aboard = true; return; }
    const g = this.g, pad = this.crew.pad, rec = this.crew.ledger.get(mb.key), tier = tierOf(rec.trips);
    const [x, z] = this.world(whereAt(mb.steps, where.i));
    const y = where.i === 0 ? asm.toWorld([SPOTS.inside[0], CABIN_FLOOR, SPOTS.inside[1]])[1] : pad.y + 1;
    const m = g.mobs.spawn("gnome", x, y, z, {tunic: tier.suit, home: [x, z], hat: NO_HAT});
    m.crew = mb; m.job = null; m.gnomeName = mb.name; m.held = true;
    dress(m.model, tier);
    mb.mob = m; mb.i = where.i; mb.into = where.into; mb.began = false; mb.walkT = 0; mb.tier = tier.index;
    if (tier.pet) mb.pet = new Pet(g.renderer.scene);
    this.ensureProps();
    this.restoreCarry(mb, where.i);
  }

  /** Pure function. The colour of the crate of goods number `good` (haulers carry the ship's goods in turn). */
  goodColour(good = 0) { return this.plan.goods[good % this.plan.goods.length]?.colour ?? DEFAULT_CRATE; }

  /**
   * Command. Makes the props of the visit (on the first astronaut out): the cargo stack with a crate for each trip of the haulers, then the
   * effects of every step the crew has already done by the clock (crates gone from the stack, goods on the site, markers planted).
   */
  ensureProps() {
    if (this.props) return;
    const p = this.crew.pad, haulers = this.members.filter(m => m.steps.some(s => s.take));
    this.props = new Props(this.g, {x: p.x, y: p.y + 1, z: p.z}, this.crew.heading, this.plan.reason);
    this.props.load(haulers.flatMap(m => m.steps.filter(s => s.take).map(s => this.goodColour(s.good))));
    for (const mb of this.members) {
      const at = locate(mb.steps, this.elapsed - mb.startAt), done = mb.steps.slice(0, at ? at.i : mb.steps.length);
      for (const s of done) this.replay(s);
    }
  }

  /** Command. Applies what a finished step left behind to the props (no sound, no creature): used for steps done before the player came. */
  replay(step) {
    if (step.take) this.props.takeCrate();
    if (step.drop !== undefined) this.props.addLot(this.goodColour(step.drop));
    if (step.plant) this.props.plant(step.plant, step.plant === "flag" ? SPOTS.flag : SPOTS.survey, PLANT_COLOUR);
  }

  /** Command. An astronaut that is made mid-errand holds what it would hold there. @param {object} mb @param {number} i - its step */
  restoreCarry(mb, i) {
    let held = null;
    for (const s of mb.steps.slice(0, i)) if (s.carry !== undefined) held = s.carry;
    if (held) carry(mb.mob.model, held, this.goodColour(mb.steps.slice(0, i).findLast(s => s.good !== undefined)?.good));
  }

  /** Command. Removes an astronaut's creature, its suit and its pet. */
  remove(mb) {
    const m = mb.mob;
    if (!m) return;
    undress(m.model);
    this.g.mobs.remove(m);
    mb.pet?.dispose(); mb.pet = null; mb.mob = null;
  }

  /** Command. One astronaut for one step: the greeting, the walk or the act, the drawing and the pose. */
  work(mb, dt) {
    const g = this.g, m = mb.mob, b = m.body, step = mb.steps[mb.i];
    m.held = true; // the creature manager skips a held mob (mobs.js update): this module is its only mind (a bolt or the gauntlet can clear it, so each frame)
    m.age += dt; m.flash = Math.max(0, m.flash - dt); m.talkCooldown = Math.max(0, m.talkCooldown - dt);
    const p = g.player.body, near = Math.hypot(p.x - b.x, p.z - b.z);
    if (m.talkCooldown <= 0 && near < HELLO_RANGE) { m.talkCooldown = HELLO_EVERY; g.sound("mob_gnome_hello", b.x, b.y + 1, b.z); g.say(`${mb.name} says hello`); }
    let acting = "walk";
    if (step.go) this.walk(mb, step, dt);
    else { acting = step.act; this.act(mb, step, dt); }
    if (!m.removed) {
      g.mobs.animate(m, dt);
      pose(m, acting, mb.into, !!m.model.carrying && m.model.carrying.startsWith("crate"));
      lightSuit(m.model, this.light);
      mb.pet?.update(dt, b, m.yaw, m.speedNow, this.light);
    }
  }

  /** Command. A walk step: toward its spot; arrived (or given up: an astronaut is put on its spot, a villager is let go) it ends, and the last step of the way in takes the astronaut aboard. */
  walk(mb, step, dt) {
    const [x, z] = this.world(step.go), m = mb.mob;
    mb.walkT += dt;
    const left = steer(this.g.world, m, x, z, PACE, dt);
    if (left > ARRIVED && mb.walkT < (mb.folk ? FOLK_TIMEOUT : GO_TIMEOUT)) return;
    if (left > ARRIVED && mb.folk) { this.release(mb); return; } // a villager stuck behind trees or a wall (no pathfinding) goes back to its day: no pop onto the pad
    if (left > ARRIVED) { m.body.x = x; m.body.z = z; m.body.vx = m.body.vz = 0; } // stuck at a wall: put on its spot
    if (step.board) this.board(mb); else this.next(mb);
  }

  /** Command. An act step: stands facing its mark and does it; effects at its start and its end. */
  act(mb, step, dt) {
    if (step.free) { this.release(mb); return; } // a returning traveller has waved: it is a villager again
    const g = this.g, m = mb.mob, [fx, fz] = this.world(step.face ?? SPOTS.site.at);
    stand(g.world, m, fx, fz, dt);
    if (!mb.began) { mb.began = true; if (step.carry === "scanner") carry(m.model, "scanner"); g.sound(SOUND[step.act] ?? "ui_open", m.body.x, m.body.y + 1, m.body.z, {volume: 0.5}); }
    mb.into += dt;
    if (step.sale && mb.into > step.dur * 0.6 && !mb.sold) { mb.sold = true; this.coins(m.body); g.sound("coin_clink", m.body.x, m.body.y + 1, m.body.z); }
    if (mb.into < step.dur) return;
    this.finish(mb, step);
    this.next(mb);
  }

  /** Command. What an act leaves behind when it ends: what is carried now, goods on the site, a crate gone from the stack, a marker in the ground. */
  finish(mb, step) {
    const m = mb.mob, g = this.g;
    if (step.carry !== undefined && step.carry !== "scanner") carry(m.model, step.carry, this.goodColour(step.good));
    if (step.take) this.props.takeCrate();
    if (step.drop !== undefined) { this.props.addLot(this.goodColour(step.drop)); g.sound("crate_thump", m.body.x, m.body.y, m.body.z, {volume: 0.6}); }
    if (step.plant) {
      this.props.plant(step.plant, step.plant === "flag" ? SPOTS.flag : SPOTS.survey, tierOf(this.crew.ledger.get(mb.key).trips).trim);
      g.sound("leaf_rustle", m.body.x, m.body.y, m.body.z, {volume: 0.5});
    }
  }

  /** Command. Goes to the next step. */
  next(mb) { mb.i++; mb.into = 0; mb.began = false; mb.walkT = 0; mb.sold = false; }

  /** Command. An astronaut steps in at the door: it is paid for the trip, and the creature goes (aboard). */
  board(mb) {
    if (mb.folk) return this.boardFolk(mb);
    const g = this.g, luck = (hash3(this.plan.n, mb.name.length, mb.name.charCodeAt(0), 11) % 1000) / 1000;
    const {paid, rankUp, rec} = this.crew.ledger.pay(mb.key, this.plan.reason, luck), at = mb.mob.body;
    const near = Math.hypot(g.player.body.x - at.x, g.player.body.z - at.z) < SAY_RANGE;
    this.remove(mb); mb.aboard = true;
    if (near && rankUp) g.say(`${mb.name} is now a ${tierOf(rec.trips).title}`);
    if (tierOf(rec.trips).hut && !rec.hut) this.crew.buildHut(mb.key, mb.name, near);
    return paid;
  }

  /** Command. A passenger steps in at the door: its creature goes, and the village does not make another in its place until it is back (next landing). */
  boardFolk(f) {
    const g = this.g, m = f.mob, near = Math.hypot(g.player.body.x - m.body.x, g.player.body.z - m.body.z) < SAY_RANGE;
    this.crew.travellers.push({name: f.name, spawnKey: m.spawnKey, home: m.home, from: this.plan.to.word});
    if (m.spawnKey) g.mobs.deadSpawnKeys.add(m.spawnKey);
    this.folk.splice(this.folk.indexOf(f), 1);
    g.mobs.remove(m); f.mob = null;
    if (near) g.say(`${f.name} boards the ship for ${this.plan.to.word}`);
  }

  /** Command. Coin glints over the site. @param {{x: number, y: number, z: number}} at */
  coins(at) {
    const fx = COIN_FX, g = this.g;
    for (let i = 0; i < fx.n; i++) g.particles.add([at.x, at.y + 1.4, at.z], [(Math.random() - 0.5) * fx.speed, 1 + Math.random(), (Math.random() - 0.5) * fx.speed], fx.rgb, fx.size, fx.life, fx.gravity);
  }

  /** Command. The visit is over (the engines start, or the world goes): creatures, pets and props are removed. */
  end() {
    for (const mb of this.members) this.remove(mb);
    for (const f of [...this.folk]) this.release(f);
    this.props?.dispose(); this.props = null;
  }

  /**
   * Query. The words of what an astronaut is doing now, for its card.
   * @param {object} mb @returns {string}
   */
  doing(mb) {
    const step = mb.steps[mb.i];
    if (!step) return "going aboard";
    return step.act ? ACT_WORDS[step.act] : GO_WORDS[step.why] ?? GO_WORDS.spot;
  }
}

/** The sound an act makes when it starts (a key of the sound set); acts without one use a quiet click. */
const SOUND = {fetch: "pickup_stack", unload: "crate_thump", trade: "coin_clink", count: "coin_clink", plant: "leaf_rustle", sample: "leaf_rustle"};
