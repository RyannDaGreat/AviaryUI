/**
 * Trainer battles (agents/plans/buddyballs.md, Phase 4). A trainer is a creature (creatures.js TRAINER_LOOKS) with a `trainer` card given by
 * `Battles.add`: who they are, their Buddies, their lines, the reward. Walk within START_RANGE of a trainer you have not beaten and they call you
 * out: a ring of light marks the arena around you both, and their first Buddy comes out. Their Buddy is a Buddy like yours (`m.buddy` set, with
 * `m.owner` = the trainer), so it moves and fights by the same rules (ai.js), and blows from people do nothing to it (`friend`).
 *
 * Win when every Buddy of theirs has fainted; lose when you leave the ring or none of your Buddies can fight for LOSE_WAIT seconds. Losing costs
 * nothing: the trainer waits a moment and calls you out again. A boss Buddy (a gym leader's) is drawn BOSS.scale times larger, has more health,
 * and changes at PHASES of its health: it fights harder and the gym's hazard starts (the card's `hazard(phase, battle)`).
 */
import {KINDS} from "../mobs.js";
import {ITEM} from "../items.js";
import {hdist} from "../animals.js";
import {buddyMaxHealth} from "./rules.js";

/** A trainer calls you out this close (blocks). */
const START_RANGE = 8;
/** Seconds a trainer waits before calling out again a player who had no Buddy ready. */
const NO_BUDDY_WAIT = 8;
/** The ring: radius beyond half the distance between you and the trainer, and the least radius (blocks). Leaving it by LEAVE_MARGIN loses. */
const RING_MARGIN = 5, RING_MIN = 7, LEAVE_MARGIN = 2;
/** Specks of the ring drawn per step, how long each lives (seconds) and their size. */
const RING_SPECKS = 6, RING_LIFE = 0.5, RING_SIZE = 0.09;
/** Seconds before a trainer's first Buddy comes out, and between one fainting and the next coming out. */
const FIRST_DELAY = 0.8, NEXT_DELAY = 1.5;
/** Seconds with no Buddy of yours able to fight before the battle is lost; seconds a trainer waits after a battle before calling you again. */
const LOSE_WAIT = 4, REMATCH_WAIT = 6;
/** Seconds a trainer raises an arm when sending out a Buddy or winning. */
const CHEER_TIME = 1.2;
/** A boss Buddy: drawn this many times larger, with this many times the health. */
export const BOSS = {scale: 2.5, health: 3};
/** Health shares at which a boss Buddy changes phase, and how much harder it hits in each phase after the first. */
export const PHASES = [2 / 3, 1 / 3], PHASE_RAGE = [1, 1.3, 1.6];
/** Where a trainer's Buddy appears: this far from the trainer toward you (blocks). */
const SEND_AHEAD = 2;

/**
 * Pure function. The ring of a battle: its centre halfway between you and the trainer, and a radius that holds you both with room to fight.
 * @param {{x: number, z: number}} you
 * @param {{x: number, z: number}} trainer
 * @returns {{x: number, z: number, r: number}}
 * @example ringFor({x: 0, z: 0}, {x: 6, z: 0}) // {x: 3, z: 0, r: 8}
 * @example ringFor({x: 0, z: 0}, {x: 0, z: 1}).r // 7 (RING_MIN)
 */
export function ringFor(you, trainer) {
  const d = Math.hypot(trainer.x - you.x, trainer.z - you.z);
  return {x: (you.x + trainer.x) / 2, z: (you.z + trainer.z) / 2, r: Math.max(RING_MIN, d / 2 + RING_MARGIN)};
}


/**
 * Command. Puts items in the player's pack; what does not fit drops at the player's feet. Unknown item keys throw (ITEM lookup).
 * @param {object} g - the game @param {[string, number][]} gifts - [item key, count]
 */
export function giveItems(g, gifts) {
  for (const [key, n] of gifts) {
    if (ITEM[key] === undefined) throw new Error(`giveItems: unknown item "${key}"`);
    const left = g.inventory.add(ITEM[key], n);
    if (left) g.drops.spawn({id: ITEM[key], n: left}, [g.player.body.x, g.player.body.y + 1, g.player.body.z]);
  }
}

/**
 * Pure function. The boss phase for a health share: 0 above the first threshold, then 1, 2...
 * @example phaseOf(1) // 0
 * @example phaseOf(0.5) // 1
 * @example phaseOf(0.2) // 2
 */
export const phaseOf = share => PHASES.filter(t => share <= t).length;

export class Battles {
  /** @param {object} rt - the Buddies runtime */
  constructor(rt) {
    this.rt = rt; this.g = rt.g;
    this.trainers = [];
    this.fight = null; // {trainer, card, ring, index, rival, wait, lost, phase}
    this.ticker = null; // a gym hazard's step (set by a card's `hazard`, cleared when the battle ends)
  }

  /**
   * Command. Makes a creature a trainer.
   * @param {object} m - a trainer creature (creatures.js)
   * @param {{id: string, name: string, party: {kind: string, level: number, boss?: boolean}[], lines: {hello: string, next: string, win: string, lose: string},
   *   reward: [string, number][], badge?: string, ring: number[], hazard?: function(number, Battles), won?: function(Battles)}} card - `id` keeps the
   *   win in the roster (saved); `hazard(phase)` starts a boss phase's hazard (phase 0: stop it; it may set `battles.ticker`); `won` runs after a win
   */
  add(m, card) {
    for (const p of card.party) if (!KINDS[p.kind]) throw new Error(`battle: trainer ${card.id} has an unknown Buddy kind "${p.kind}"`);
    for (const [key] of card.reward) if (ITEM[key] === undefined) throw new Error(`battle: trainer ${card.id} gives an unknown item "${key}"`);
    m.trainer = card; m.mat = [m.body.x, m.body.z]; m.friend = true; m.rematch = 0;
    this.trainers.push(m);
  }

  /** Query. Whether a trainer has been beaten (the roster keeps it, so it is saved). */
  beaten(card) { return !!this.rt.roster.beaten[card.id]; }

  /** Command. One step: start a battle when you come near a trainer, or run the one going on. */
  update(dt) {
    const g = this.g, p = g.player.body;
    this.trainers = this.trainers.filter(t => !t.removed);
    for (const t of this.trainers) { t.rematch -= dt; t.cheer -= dt; }
    if (!this.fight) {
      if (g.player.dead) return;
      const t = this.trainers.find(t => t.rematch <= 0 && !this.beaten(t.trainer) && hdist(t.body, p) < START_RANGE);
      if (!t) return;
      if (Object.values(this.rt.roster.records).some(r => !r.faint)) this.start(t);
      else { t.rematch = NO_BUDDY_WAIT; g.say(`${t.trainer.name}: Catch a Buddy first, then come and battle me!`); } // no battle without a Buddy to send out
      return;
    }
    this.step(dt);
  }

  /** Command. A trainer calls you out. */
  start(t) {
    const g = this.g, card = t.trainer;
    this.fight = {trainer: t, card, ring: ringFor(g.player.body, t.body), index: 0, rival: null, wait: FIRST_DELAY, lost: 0, phase: 0};
    t.watching = g.player.body;
    g.say(`${card.name}: ${card.lines.hello}`);
    g.sound("buddy_out", t.body.x, t.body.y + 1, t.body.z, {volume: 0.6});
    if (!this.rt.active) this.rt.showHint("Send out a Buddy to battle. Leave the ring of light to give up.");
  }

  /** Command. One step of the battle going on. */
  step(dt) {
    const f = this.fight, g = this.g, p = g.player.body, rt = this.rt;
    if (g.player.dead) return this.end(false, "");
    if (Math.hypot(p.x - f.ring.x, p.z - f.ring.z) > f.ring.r + LEAVE_MARGIN) return this.end(false, "You left the ring.");
    this.drawRing(f);
    this.ticker?.(dt, f);
    if (f.rival?.removed) f.rival = null;
    if (!f.rival) {
      f.wait -= dt;
      if (f.index >= f.card.party.length) return this.end(true);
      if (f.wait <= 0) this.sendOut(f, f.card.party[f.index]);
    }
    const mine = rt.active?.mob ?? null;
    if (f.rival) {
      f.rival.buddyTarget = mine;
      if (mine) rt.order = f.rival;
      if (f.rival.boss) this.phases(f);
    }
    const ready = Object.values(rt.roster.records).some(r => !r.faint);
    f.lost = !mine && !ready ? f.lost + dt : 0;
    if (f.lost > LOSE_WAIT) this.end(false, "All your Buddies are resting.");
  }

  /** Command. The trainer sends out a Buddy from their party. */
  sendOut(f, entry) {
    const g = this.g, t = f.trainer, def = KINDS[entry.kind];
    const toYou = Math.atan2(g.player.body.x - t.body.x, g.player.body.z - t.body.z);
    const x = t.body.x + Math.sin(toYou) * SEND_AHEAD, z = t.body.z + Math.cos(toYou) * SEND_AHEAD;
    const max = buddyMaxHealth(def.health, entry.level) * (entry.boss ? BOSS.health : 1);
    const m = g.mobs.spawn(entry.kind, x, t.body.y + (def.fly ? 1 : 0), z);
    m.buddy = {kind: entry.kind, name: def.name, variant: {...m.variant}, level: entry.level, xp: 0, health: max, max, faint: false, stay: false};
    m.owner = t; m.friend = true; m.health = max; m.yaw = toYou + Math.PI;
    if (entry.boss) {
      m.boss = true; m.rage = PHASE_RAGE[0];
      m.model.group.scale.setScalar(BOSS.scale); m.body.w *= BOSS.scale; m.body.h *= BOSS.scale;
    }
    f.rival = m; f.phase = 0;
    t.cheer = CHEER_TIME;
    g.particles.burst([x, t.body.y + 0.6, z], f.card.ring, 30, 3, 0.1, 0.5, 0);
    g.sound("buddy_out", x, t.body.y, z);
    g.say(`${f.card.name} sends out ${def.name} (level ${entry.level})${entry.boss ? "!" : ""}`);
  }

  /** Command. A boss Buddy changes phase at PHASES of its health: it hits harder and the gym's hazard starts. */
  phases(f) {
    const m = f.rival, phase = phaseOf(m.health / m.buddy.max);
    if (phase <= f.phase) return;
    f.phase = phase; m.rage = PHASE_RAGE[phase];
    const b = m.body;
    this.g.particles.burst([b.x, b.y + b.h / 2, b.z], f.card.ring, 60, 5, 0.14, 0.9, -1);
    this.g.sound("buddy_level", b.x, b.y + b.h, b.z);
    this.g.say(`${m.buddy.name} ${phase === 1 ? "is getting angry!" : "fights with everything it has!"}`);
    f.card.hazard?.(phase, this);
  }

  /** Command. A trainer's Buddy fainted (the runtime's faint hook sends it here): it goes back, the next one follows. */
  fainted(m) {
    const f = this.fight, g = this.g, b = m.body;
    g.particles.burst([b.x, b.y + b.h / 2, b.z], [0.7, 0.7, 0.75], 20, 1.8, 0.12, 0.8, -0.5);
    g.sound("buddy_faint", b.x, b.y, b.z);
    g.mobs.remove(m);
    if (!f || f.rival !== m) return;
    const mine = this.rt.active?.mob;
    if (mine) this.rt.gainXp(mine, m);
    f.rival = null; f.index++; f.wait = NEXT_DELAY;
    if (f.index < f.card.party.length) g.say(`${m.buddy.name} fainted. ${f.card.name}: ${f.card.lines.next}`);
  }

  /** Command. The battle ends: rewards on a win, a rematch later either way the trainer was not beaten. */
  end(won, why) {
    const f = this.fight, g = this.g, t = f.trainer, rt = this.rt;
    this.fight = null;
    if (f.rival && !f.rival.removed) g.mobs.remove(f.rival);
    f.card.hazard?.(0, this); // the gym's hazard stops
    this.ticker = null;
    t.watching = null; t.rematch = REMATCH_WAIT;
    if (!won) { g.say(`${why} ${f.card.name}: ${f.card.lines.lose}`.trim()); return; }
    rt.roster.beaten[f.card.id] = true;
    t.cheer = CHEER_TIME;
    const gifts = [...f.card.reward, ...(f.card.badge ? [[f.card.badge, 1]] : [])];
    giveItems(g, gifts);
    g.sound("buddy_caught", g.player.body.x, g.player.body.y + 1, g.player.body.z);
    g.say(`${f.card.name}: ${f.card.lines.win}`);
    f.card.won?.(this);
  }

  /** Command. Specks along the ring, in the trainer's colour. */
  drawRing(f) {
    const g = this.g, y = g.player.body.y + 0.1;
    for (let i = 0; i < RING_SPECKS; i++) {
      const a = Math.random() * Math.PI * 2;
      g.particles.add([f.ring.x + Math.sin(a) * f.ring.r, y, f.ring.z + Math.cos(a) * f.ring.r], [0, 0.6, 0], f.card.ring, RING_SIZE, RING_LIFE, 0);
    }
  }

  /** Query. What the HUD shows of the battle going on, or null. */
  hud() {
    const f = this.fight;
    if (!f) return null;
    const r = f.rival?.buddy;
    return {trainer: f.card.name, left: f.card.party.length - f.index, of: f.card.party.length, boss: !!f.rival?.boss,
      rival: r ? {name: r.name, level: r.level, health: Math.max(0, f.rival.health), max: r.max} : null};
  }

  /** Command. Leaving the world: the battle stops (its Buddy goes), trainers are forgotten. */
  clear() {
    if (this.fight?.rival && !this.fight.rival.removed) this.g.mobs.remove(this.fight.rival);
    if (this.fight) this.fight.card.hazard?.(0, this);
    this.fight = null; this.trainers = []; this.ticker = null;
  }
}
