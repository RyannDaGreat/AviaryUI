/**
 * The Frontier sim's own Web Worker (simclient.js starts it): the pre-sim to DEMO.years runs here, off the main thread, a year at a time
 * with a progress message after each, then the sim steps whole days and runs player commands when the runtime asks. Every state message
 * carries the snapshot, the residents of every town and the events since the last message.
 *
 * Messages in:  {kind: "start", iteration, seed, years, options}  |  {kind: "step", days}  |  {kind: "command", id, cmd}  |  {kind: "person", id, person}
 * Messages out: {kind: "progress", year, years}  |  {kind: "state", snap, people, events, lives?, presimMs?} (lives: the first state only, each person's last events from the whole history, thoughts.js addLives)  |  {kind: "result", id, value}  |  {kind: "error", text}
 * "person" answers with a result whose value is personView(sim.person(person)): the full record with story (iterations that have sim.person, v7 on).
 */
import {createDemoSim} from "./demosim.js";
import {hideTreasury} from "./age.js";
import {personView} from "../adapter.js";
import {QUERIES} from "./queries.js";
import {addLives} from "./lives.js";
import {PersonGone} from "../persongone.js";

/** Events handed over with the first state: the newest of the pre-sim's history (it holds tens of thousands; the event log shows the latest). */
const FIRST_EVENTS = 200;
/** Kinds of event that tell a camp's story: handed over from the whole history with the first state, so a bandit can be asked how its camp came to be even when that was decades ago. */
const CAMP_EVENTS = new Set(["camp_formed", "camp_moved", "camp_cleared", "raid"]);

let sim = null, sent = 0;

/** Query. The message of the sim's current state: snapshot, residents per town, events since the last message. */
function state(extra = {}) {
  const sent0 = sent === 0, snap = hideTreasury(sim.snapshot()), count = sim.eventCount(), from = sent === 0 ? Math.max(0, count - FIRST_EVENTS) : sent;
  const older = sent === 0 ? sim.events(0).flatMap((e, index) => (index < from && CAMP_EVENTS.has(e.kind) ? [{...e, index}] : [])) : [];
  const events = [...older, ...sim.events(from).map((e, i) => ({...e, index: from + i}))];
  sent = count;
  if (typeof sim.person === "function") snap.camps = snap.camps.map(c => ({...c, members: c.members?.map(m => ({...m, story: sim.person(m.id).story}))})); // iterations that name their bandits: each one's own events come along (camps.js banditLine)
  const lives = sent0 ? addLives(new Map(), sim.events(0)) : undefined; // what each person lived through: the main thread keeps it up from the events that follow
  return {kind: "state", lives, snap, people: Object.fromEntries(snap.towns.map(t => [t.id, sim.people(t.id).map(p => personView(p, sim.world?.npcs[p.id]))])), events, capabilities: sim.capabilities ?? [], ...extra};
}

self.onmessage = ({data}) => {
  try {
    if (data.kind === "start") {
      const t0 = performance.now();
      sim = createDemoSim(data.iteration, data.seed, data.options, data.demo); // throws for an unknown iteration; applies the iteration's demo switches (demosim.js)
      const perYear = sim.snapshot().daysPerYear;
      for (let year = 1; year <= data.years; year++) { sim.step(perYear); self.postMessage({kind: "progress", year, years: data.years}); }
      self.postMessage(state({presimMs: performance.now() - t0}));
    } else if (data.kind === "step") {
      sim.step(data.days);
      self.postMessage(state());
    } else if (data.kind === "command") {
      const value = sim.command(data.cmd); // throws for a bad command: the client rejects its promise with the text
      self.postMessage({kind: "result", id: data.id, value});
      self.postMessage(state());
    } else if (data.kind === "query") { // a question about the history (queries.js); changes nothing, so no state message follows
      if (!QUERIES[data.name]) throw new Error(`frontier sim worker: no query "${data.name}"`);
      self.postMessage({kind: "result", id: data.id, value: QUERIES[data.name](sim, data.args)});
    } else if (data.kind === "person") {
      if (typeof sim.person !== "function") throw new Error("frontier sim worker: this iteration has no sim.person");
      self.postMessage({kind: "result", id: data.id, value: personView(sim.person(data.person), sim.world?.npcs[data.person])});
    } else throw new Error(`frontier sim worker: unknown message "${data.kind}"`);
  } catch (e) {
    self.postMessage({kind: "error", id: data.id, text: String(e?.stack ?? e), gone: e instanceof PersonGone ? e.gone : undefined}); // gone: the ids of a dropped command (persongone.js); the client rejects with PersonGone
  }
};
