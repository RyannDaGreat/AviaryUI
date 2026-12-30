/**
 * The farmers of the live Frontier on the rig, the part that is not a person: what stands in the world for the fields near the player (the rack rail outside each gate with the hoe, the scythe and the seed bag
 * of each farmer on its peg or where the farmer's plan has it, and each farmer's stack of sheaves) and what a blow of a tool does (the puff). A farmer's day itself is a plan of the rig (farmround.js,
 * farmplans.js); life.js plays it and calls `note` for every farmer it poses, and workview.js calls `event` when the plan's events fall. Drawn amounts are a pure function of the sim's goods plus what is in a hand:
 * a stack holds what is cut and not yet carried to the town's grain pile (farmplans.js stackCountAt: what it held when the stretch began, plus the sheaves laid, less the ones lifted off), and nothing is drawn twice: the pile is drawn from the stock.
 *
 * Glossary: note = the record of one posed farmer (their tools' states and the sheaves they have still to lay), kept for STALE_SECONDS; count = the sheaves on a farmer's stack.
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {stateAt} from "./rigplan.js";
import {planStats} from "./planstats.js";
import {pegOf, stackSlot, stacked, toolId, TOOL_PEGS, HEAD, PUFF, stackCountAt} from "./farmplans.js";
import {fieldFarmers} from "./fieldpaint.js";

/** Seconds a note may go without a call before it is stale: nobody near the field poses the farmer, so the tools hang on their pegs and the stack shows what it held at the last note of the day (nothing, when there is none). */
const STALE_SECONDS = 4;
/** Blocks from a town beyond which its racks and stacks are not drawn (as goodsshow.js SHOW_NEAR). */
const SHOW_NEAR = 80;

export class FarmCrew {
  /** @param {import("./workview.js").WorkView} view */
  constructor(view) { this.view = view; this.tools = new Map(); this.stacks = new Map(); this.stats = new Map(); } // stats: "day|lot|turn|base" -> planstats.js counters of that stretch's plan (made, carried, fetchSeconds, walkSeconds, seconds), for headless measuring

  /**
   * Command. Records one posed farmer for the stage: where each of their tools is now, and the sheaves they have still to lay on their stack.
   * @param {object} w - their place now (life.js roundPlace): `rig` = {plan, t, mode: "farm"}, the plan carrying `who` and `after` (farmround.js)
   */
  note(w) {
    if (w.rig?.mode !== "farm") return;
    const {plan, t} = w.rig, now = this.view.now, objects = stateAt(plan, t).objects, {lot, turn} = plan.who;
    for (const [id, o] of Object.entries(objects)) if (id.startsWith("farm:")) this.tools.set(id, {held: o.held, place: o.place, last: now});
    this.stats.set(`${plan.day}|${lot.x0},${lot.z0}|${turn}|${plan.base}`, planStats(plan, t));
    this.stacks.set(`${lot.x0},${lot.z0}:${turn}`, {count: stackCountAt(plan, t), day: plan.day, last: now});
  }

  /** Query. A note, or null when it is missing or stale. @param {Map<string, {last: number}>} book @param {string} key */
  fresh(book, key) { const n = book.get(key); return n && this.view.now - n.last <= STALE_SECONDS ? n : null; }

  /**
   * Command. An event of a posed farmer's plan fell on this frame (rigstage.js apply): a blow of a tool puffs the soil, the seed or the stalks where the head is.
   * @param {{type: string, step: object}} ev @param {{body: {y: number}}} mob
   */
  event(e, ev, mob) {
    if (ev.type !== "hit") return;
    const {st, tool, tag} = ev.step, h = HEAD[tool], {rgb, count, speed, size, life, gravity} = PUFF[tag];
    const x = st.x + Math.cos(st.yaw) * h.side - Math.sin(st.yaw) * h.ahead, z = st.z - Math.sin(st.yaw) * h.side - Math.cos(st.yaw) * h.ahead;
    this.view.g.particles.burst([x, mob.body.y + 0.1, z], rgb, count, speed, size, life, gravity);
  }

  /** Command. Draws what stands in the world for the fields of the towns near the player: the rails, the tools on them (or where a plan has them), and the stacks of sheaves. */
  draw() {
    const v = this.view, rt = v.rt, stage = rt.rig, b = v.g.player.body, snap = rt.state.snap;
    for (const town of rt.plan.towns) {
      if (Math.hypot(b.x - town.cx, b.z - town.cz) > SHOW_NEAR + town.reach) continue;
      const farmers = fieldFarmers(town, rt.state.people[town.id] ?? []);
      town.lots.filter(l => l.kind === "workplace:farmer").forEach((lot, i) => {
        for (let turn = 0; turn < farmers.get(i); turn++) {
          const rack = pegOf(lot, turn, TOOL_PEGS[0]).rack;
          stage.lay(`rail:farm:${lot.x0},${lot.z0}:${turn}`, "rail", {pos: rack.rail.pos, rot: [0, rack.rail.yaw, 0]});
          for (const tool of TOOL_PEGS) {
            const id = toolId(lot, turn, tool), note = this.fresh(this.tools, id);
            if (!note?.held) stage.lay(id, tool, note?.place ?? pegOf(lot, turn, tool).place);
          }
          const noted = this.stacks.get(`${lot.x0},${lot.z0}:${turn}`), count = stacked(lot, turn, farmers.get(i), noted?.day === snap.day ? noted.count : 0); // the stack holds what is cut and not yet carried; sheaves past the clear ground are not drawn (farmplans.js stackPlaces)
          stage.pile(`stack:${lot.x0},${lot.z0}:${turn}`, "sheaf", count, n => stackSlot(lot, turn, farmers.get(i), n).place);
        }
      });
    }
  }
}
