/**
 * The prisoners of Operation Lifeline (route.js "lifeline", step kind `rescue`). A prisoner is a creature (`fr_hostage`, not hostile) that stands in its cage until the player right clicks it
 * (mobs.js calls the kind's `def.interact`), then follows the player and runs for the extraction line; behind the line it is safe and stands still. The Pale Regiment's soldiers shoot a prisoner who
 * is free like any Vanguard unit (soldiers.js), never one in a cage. The `Rescue` object makes the prisoners when the player comes near a cage, counts them and refills the camp when too many are lost.
 */
import {entry, steer, drive} from "../bestiary/kit.js";
import {person, walkPose} from "../bestiary/outlaws.js";
import {ALLY_ROWS, kindOf} from "./loadouts.js";
import {centreZ} from "./route.js";
import {LIFELINE, cageSpots, rescueState} from "./act4.js";
import {SWITCH_ENTRIES} from "./gateswitch.js";

const ROW = ALLY_ROWS.find(r => r.id === "hostage");
export const HOSTAGE_KIND = kindOf(ROW);
const FLAG_REACH = 1; // a prisoner counts as over the line this close before it: the flag's pole is a solid block that stops one running straight at it
/** A free prisoner keeps this many blocks from the player (it runs when farther), and the cages are made when the player is within MAKE_RANGE blocks of them. Seconds between looks. */
const STAY_NEAR = 4, MAKE_RANGE = 90, LOOK_EVERY = 0.4;
const SOUNDS = {hurt: "bst_person_hurt", die: "bst_person_die"};
/** The prisoner's look: an orange jumpsuit. */
const LOOK = {skin: "#e0b48c", shirt: "#c8641e", pants: "#a04e18", boots: "#2a221a", belt: "#6a3a14"};

/** Module state read by every prisoner's brain: the world x of the extraction line. Set by Rescue. */
export const line = {x: Infinity};

/**
 * Command. The player's right click on a prisoner: frees it (it follows from now on). Mutates the creature's state.
 * @param {object} mobs @param {object} m @returns {boolean} true: the click was used
 */
function free(mobs, m) {
  m.bst ??= {};
  if (m.bst.freed) { mobs.hooks.say(m.bst.safe ? `${m.def.name} is safe` : `${m.def.name} follows you`); return true; }
  m.bst.freed = true;
  mobs.hooks.say(`${m.def.name} is free. Take him to the extraction flag.`);
  return true;
}

const hostage = entry(HOSTAGE_KIND, {
  def: {name: ROW.name, note: ROW.note, size: [0.6, 1.8], health: ROW.health, speed: ROW.speed, cap: 12, danger: 0, hostile: false, leash: 0, keepNear: 400, blood: [0.75, 0.2, 0.2], drops: [], snd: {idle: SOUNDS.hurt, ...SOUNDS}, interact: free},
  model: () => person(LOOK),
  ai(a) {
    const {m, dist, ctx} = a, b = m.body, st = m.bst;
    m.mission = true; // mobs.js: a mission's creature stays until the mission ends
    if (st.freed && b.x >= line.x - FLAG_REACH) st.safe = true;
    const pastLine = ctx.player.x >= line.x; // the player waits beyond the flag: keep running to it, even when close
    const run = st.freed && !st.safe && (dist > STAY_NEAR || pastLine);
    if (run) steer(a, a.toP, ROW.speed); else steer(a, 0, 0, {face: false});
    m.state = run ? "walk" : "idle";
    return drive(a);
  },
  anim(m, pose) { walkPose(pose.set, pose.swing, false); },
});

export const HOSTAGE_ENTRIES = {[HOSTAGE_KIND]: hostage, ...SWITCH_ENTRIES}; // the gate switches (gateswitch.js) are made like the prisoners

export class Rescue {
  /** @param {object} g - the game @param {{gen: object, origin: number[]}} site */
  constructor(g, site) {
    this.g = g; this.site = site; this.clock = 0;
    this.slots = cageSpots().map(() => ({mob: null, lost: false}));
    line.x = LIFELINE.extract + site.origin[0];
  }

  /** Query. The world [x, y, z] of cage i's middle (feet on the cage's floor). @param {number} i */
  cageAt(i) {
    const [x, dz] = cageSpots()[i], z = Math.round(centreZ(x)) + dz, [ox, oz] = this.site.origin;
    return [x + ox + 0.5, this.site.gen.groundAt(x, z) + 1, z + oz + 0.5];
  }

  /** Query. How each prisoner stands: "caged" (not made yet, or in its cage), "freed", "safe" or "lost". @returns {string[]} */
  states() {
    return this.slots.map(({mob, lost}) => lost ? "lost" : !mob ? "caged" : mob.bst?.safe ? "safe" : mob.bst?.freed ? "freed" : "caged");
  }

  /** Query. How the rescue stands (act4.js rescueState). */
  state() { return rescueState(this.states()); }

  /** Command. Makes the prisoner of cage i. Mutates the creature list. @param {number} i */
  make(i) {
    const [x, y, z] = this.cageAt(i), m = this.g.mobs.spawn(HOSTAGE_KIND, x, y, z, {home: [x, z]});
    m.mission = true;
    this.slots[i] = {mob: m, lost: false};
  }

  /** Command. One frame: every LOOK_EVERY seconds makes the prisoners whose cage the player is near, marks the ones that died, and refills the camp when too many are lost. @param {number} dt */
  update(dt) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = LOOK_EVERY;
    const b = this.g.player.body;
    this.slots.forEach((s, i) => {
      if (s.mob && (s.mob.removed || s.mob.health <= 0) && !s.mob.bst?.safe) { s.lost = true; s.mob = null; }
      if (!s.mob && !s.lost) { const [x, , z] = this.cageAt(i); if (Math.hypot(x - b.x, z - b.z) < MAKE_RANGE) this.make(i); }
    });
    if (this.state().failed) {
      this.slots.forEach((s, i) => { if (s.lost) this.slots[i] = {mob: null, lost: false}; });
      this.g.say("Too many prisoners were lost. The camp holds fresh prisoners.");
    }
  }

  /** Command. Removes every prisoner (the mission ended or restarts). */
  clear() { for (const s of this.slots) if (s.mob && !s.mob.removed) this.g.mobs.remove(s.mob); this.slots = this.slots.map(() => ({mob: null, lost: false})); line.x = Infinity; }
}
