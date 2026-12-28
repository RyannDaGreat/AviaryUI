/**
 * The people and tamed animals of the Dinosaur Valley, taken up at run time. The valley's plan (dinosaurs/site.js) cannot hold a battle card or a
 * saddle, so it gives a creature a `role` (mobs.js, set from the spawn point) and this class does the rest, once per creature:
 *  - "ranger": the creature becomes a trainer (RANGER, ranger.js); once you beat her she gives quests.
 *  - "stabled": a mount from the stable: it wears a saddle already, and is yours (kept and saved) once you ride it.
 * It also runs the Duel Pads (arena.js). Called each step by the Buddies runtime (buddies/runtime.js).
 */
import {giveItems} from "../buddies/battle.js";
import {showSaddle} from "../farm/look.js";
import {USES} from "../farm/uses.js";
import {DINO_NAMES} from "./creatures.js";
import {PadDuels} from "./arena.js";
import {RANGER, metBy, nextQuest, questKey} from "./ranger.js";

/** Seconds between looks at the creatures for a new role. */
const ROLE_GAP = 1;
/** How near (blocks) you must be to the ranger to hear her, and seconds between her lines. */
const TALK_RANGE = 6, TALK_GAP = 14;

export class ValleyFolk {
  /** @param {object} rt - the Buddies runtime */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.roleT = 0; this.talkT = 0; this.pads = new PadDuels(rt.g); }

  /** Command. One step: new roles, the ranger's talk, the pads. */
  update(dt) {
    this.pads.update(dt);
    this.roleT -= dt; this.talkT -= dt;
    if (this.roleT > 0) return;
    this.roleT = ROLE_GAP;
    for (const m of this.g.mobs.list) {
      if (!m.role || m.removed) continue;
      if (m.role === "ranger" && !m.trainer) this.rt.battles.add(m, RANGER);
      else if (m.role === "stabled") this.stable(m);
    }
    this.talk();
  }

  /** Command. A stabled mount: saddled once, and owned once it has been ridden. */
  stable(m) {
    if (!m.saddled) { m.saddled = true; showSaddle(m, true, USES[m.kind].ride); }
    if (m.ridden && !m.owned) this.g.farm.own(m);
  }

  /** Command. The ranger, when you stand near and have beaten her: a quest is done (its reward given) or asked again. */
  talk() {
    const g = this.g, rt = this.rt, p = g.player.body;
    if (this.talkT > 0 || rt.battles.fight || g.player.dead) return;
    const ranger = g.mobs.list.find(m => m.role === "ranger" && m.trainer && !m.removed && Math.hypot(m.body.x - p.x, m.body.z - p.z) <= TALK_RANGE);
    if (!ranger || !rt.battles.beaten(RANGER)) return;
    this.talkT = TALK_GAP;
    const q = nextQuest(rt.roster);
    if (!q) { g.say(`${RANGER.name}: That was every job I had. Thank you.`); return; }
    if (!metBy(q.need, rt.roster, DINO_NAMES)) { g.say(`${RANGER.name}: ${q.ask}`); return; }
    rt.roster.beaten[questKey(q)] = true;
    giveItems(g, q.reward);
    g.sound("buddy_caught", p.x, p.y + 1, p.z);
    g.say(`${RANGER.name}: ${q.thanks}`);
  }

  /** Command. Leaving the world. */
  clear() { this.pads.clear(); this.roleT = 0; this.talkT = 0; }
}
