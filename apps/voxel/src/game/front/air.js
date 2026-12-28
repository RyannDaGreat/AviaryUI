/**
 * Air support of the Regiment: from the compound on, an enemy gunship (the fleet's helicopter with a raider's brain, fleet/ai.js) hunts the player on foot. It hovers close, turns its door
 * gun on you and keeps at it until it is shot down; a new one comes after a pause. Reuses the flight code of the carrier's planes (fleet/plane.js, fleet/ai.js): it is a plane assembly
 * with the enemy team, so the player's guns, the carrier's fighters and the missiles all treat it as the foe they already know.
 */
import {buildPlane} from "../fleet/plane.js";
import {PlaneBrain, bearing} from "../fleet/ai.js";
import {ITEM} from "../items.js";
import {isTargetable} from "../targeting.js";

/** How many gunships each mission keeps over the player (route.js order): none until the compound, one there, two at the Citadel; Act III (the next six) keeps one or two over the convoy and the viaduct, two over the plains and four over Ironhold; Act IV keeps three over the prison camp and the airfield and four over the night raid. */
export const GUNSHIPS = [0, 0, 0, 0, 1, 2, 1, 2, 2, 2, 3, 1, 2, 2, 2, 2, 4, 3, 3, 4];
/** Seconds before the first one arrives after you enter a mission, and the pause after one is shot down. */
const FIRST_DELAY = 25, REPLACE_DELAY = 50;
/** A gunship is made this far (blocks) east of the player over the corridor and this high over his feet; it is removed when it falls this far behind. */
const SPAWN_AHEAD = 230, SPAWN_HEIGHT = 32, LOSE_RANGE = 700;
/** Seconds between looks (the work is a list scan). */
const PERIOD = 1;
/** What a downed gunship drops: medkits, rounds for the heavy guns. */
const SALVAGE = [["medkit", 2], ["rnd_heavy", 12]];

/**
 * Pure function. How many gunships a mission wants over the player.
 * @param {number} mission - mission index @returns {number}
 * @example wantedGunships(3) // 0
 * @example wantedGunships(5) // 2
 */
export const wantedGunships = mission => GUNSHIPS[mission] ?? 0;

export class AirSupport {
  /** @param {object} game */
  constructor(game) { this.g = game; this.ships = []; this.clock = FIRST_DELAY; this.look = PERIOD; }

  /** Command. A mission starts: the first gunship comes after FIRST_DELAY. */
  reset() { this.clock = FIRST_DELAY; }

  /** Command. One frame: counts the living gunships, drops the lost ones, makes a new one when fewer than the mission wants. @param {number} dt @param {number} mission */
  update(dt, mission) {
    this.look -= dt; this.clock -= dt;
    if (this.look > 0) return;
    this.look = PERIOD;
    const g = this.g, b = g.player.body;
    const alive = [];
    for (const s of this.ships) {
      if (s.dead || s.controller.dying) { if (!s.salvaged) this.salvage(s); continue; }
      if (Math.hypot(s.pos[0] - b.x, s.pos[2] - b.z) > LOSE_RANGE) { g.assemblies.remove(s); continue; }
      alive.push(s);
    }
    this.ships = alive;
    if (!isTargetable(g.player) || this.ships.length >= wantedGunships(mission) || this.clock > 0) return;
    this.clock = REPLACE_DELAY;
    this.ships.push(this.make(b));
    g.say("Gunship inbound");
  }

  /** Command. Makes a gunship east of the player over the road and hands it to a raider's brain. @returns {object} the assembly */
  make(b) {
    const g = this.g, x = b.x + SPAWN_AHEAD, z = b.z + (Math.random() - 0.5) * 40, y = b.y + SPAWN_HEIGHT;
    const asm = buildPlane({x, y, z, yaw: bearing([x, y, z], [b.x, b.y, b.z]).yaw, state: {type: "helicopter", team: "enemy"}});
    asm.owner = "fleet"; asm.name = "Pale Gunship"; // owned by the fleet: not saved, made again by the mission
    const c = asm.controller;
    c.landed = false; c.throttle = 0.7;
    c.brain = new PlaneBrain({role: "raider", anchor: [b.x, 0, b.z]});
    g.assemblies.add(asm);
    return asm;
  }

  /** Command. A downed gunship leaves its salvage where it fell (once). */
  salvage(asm) {
    asm.salvaged = true;
    const g = this.g;
    for (const [key, n] of SALVAGE) g.drops.spawn({id: ITEM[key], n}, [asm.pos[0], asm.pos[1], asm.pos[2]]);
    g.say("Gunship down");
  }

  /** Command. The world stops: the gunships go with it. */
  clear() { for (const s of this.ships) this.g.assemblies.remove(s); this.ships = []; }
}
