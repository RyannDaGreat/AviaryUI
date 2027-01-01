// Frontier v9: a market command for a person who is gone is dropped, counted and logged (market18; not approved by the owner). A command waits in the worker's queue
// behind a day step, so the person it names can have died or left in that step. The sim does not run it and does not throw a plain error that the page shows as a
// crash: it logs one "command_dropped" event, counts it in w.droppedCommands, and throws PersonGone (frontier/persongone.js) so the caller knows who is gone.
import {PLAYER} from "./tabs.js";
import {log} from "./sim.js";
import {PersonGone} from "../persongone.js";

/**
 * The ids a market command names, by kind. Only the commands that OPEN something are dropped for a gone person. The closes are not: stall_close and shop_close of a dead person
 * already answer {closedByDeath: true} (the sim closed at its own record; the near side drops the goods at the body), and a tab of the dead is settled anywhere.
 */
const PEOPLE_OF = {
  stall_open: c => [c.person, c.stander],
  shop_open: c => [c.person],
  tab_ask: c => [c.debtor, c.creditor],
};

/**
 * Query (reads w). The ids a command names that are not alive in the command's town. The player is never gone. A command of another kind, or in a town that does not exist, has none (its own check throws).
 * @param {object} w @param {object} cmd @returns {number[]}
 * @example goneIn(w, {kind: "shop_open", town: 1, person: 639}) // [639] when person 639 died
 */
export function goneIn(w, cmd) {
  const t = w.towns[cmd.town];
  if (!PEOPLE_OF[cmd.kind] || !t) return [];
  return PEOPLE_OF[cmd.kind](cmd).filter(id => id !== undefined && id !== PLAYER && !(w.npcs[id]?.alive && w.npcs[id].town === t.id));
}

/**
 * Command. Drops a command that names a gone person: one town-log event "command_dropped" (no actors: the dead are not event actors), w.droppedCommands + 1, then throws PersonGone. Does nothing otherwise.
 * @param {object} w @param {object} cmd
 * @example refuseGone(w, {kind: "shop_open", town: 1, person: 639}) // throws PersonGone([639]); w.droppedCommands is 1
 */
export function refuseGone(w, cmd) {
  const gone = goneIn(w, cmd);
  if (!gone.length) return;
  w.droppedCommands = (w.droppedCommands ?? 0) + 1;
  const text = `${cmd.kind} dropped: person ${gone.join(", ")} is not alive in ${w.towns[cmd.town].name} (dropped commands so far: ${w.droppedCommands})`;
  log(w, "command_dropped", cmd.town, [], -1, text, {cmd: cmd.kind, gone});
  throw new PersonGone(gone, text);
}
