/**
 * The `/summon` chat command: `/summon <kind> [count] [formation] [team]`, and `/summon search <words>` to look a kind up. The kind list is built from the registries (entries.js), so it
 * holds every creature, vehicle, aircraft, ship and boat of the game. The group appears at the crosshair spot (summoner in runtime.js).
 */
import {CommandError} from "../commands.js";
import {ENTRIES, ENTRY_BY_ID, CATEGORIES} from "./entries.js";
import {findEntries, norm} from "./search.js";
import {FORMATIONS} from "./formations.js";
import {TEAMS} from "./teams.js";

/** How many matches `/summon search` and an unknown kind list: the chat panel shows about this many lines before older ones scroll away. */
const MATCH_LINES = 8;
const USAGE = "/summon <kind> [count] [formation] [team]";

/**
 * Pure function. Reads the words after the kind: a whole number is the count, a formation name is the formation, a team name is the team, in any order.
 *
 * @param {string[]} words
 * @returns {{count: number, formation: string|undefined, team: string|undefined}}
 * @throws {CommandError} for a word that is none of those, or a count given twice
 *
 * @example parseExtras(["100", "grid", "friendly"]) // {count: 100, formation: "grid", team: "friendly"}
 * @example parseExtras(["ring", "5"]) // {count: 5, formation: "ring", team: undefined}
 * @example parseExtras([]) // {count: 1, formation: undefined, team: undefined}
 */
export function parseExtras(words) {
  const out = {count: undefined, formation: undefined, team: undefined};
  for (const w of words) {
    const word = w.toLowerCase();
    if (/^\d+$/.test(w)) { if (out.count !== undefined) throw new CommandError(`The count is given twice (${out.count} and ${w}). Use: ${USAGE}`); out.count = Number(w); }
    else if (FORMATIONS.includes(word)) out.formation = word;
    else if (TEAMS.includes(word)) out.team = word;
    else throw new CommandError(`"${w}" is not a count, a formation (${FORMATIONS.join(", ")}) or a team (${TEAMS.join(", ")}). Use: ${USAGE}`);
  }
  return {...out, count: out.count ?? 1};
}

/**
 * Pure function. The entry a typed word means: an exact id or name, or the only entry it is the start of.
 *
 * @param {string} text
 * @returns {object} the entry
 * @throws {CommandError} when nothing or more than one entry fits, with the closest matches
 *
 * @example findEntry("tank").id // "tank"
 * @example findEntry("Police Car").id // "police_car"
 * @example findEntry("zom").id // "zombie"  (the only kind that starts so)
 * @example findEntry("tnak") // throws: No kind called "tnak". Did you mean: tank
 */
export function findEntry(text) {
  const q = norm(text);
  if (ENTRY_BY_ID.has(q)) return ENTRY_BY_ID.get(q);
  const found = findEntries(ENTRIES, text);
  const exact = found.filter(e => norm(e.name) === q);
  if (exact.length === 1) return exact[0];
  const prefixed = found.filter(e => e.id.startsWith(q));
  if (prefixed.length === 1) return prefixed[0];
  if (!found.length) throw new CommandError(`No kind called "${text}". /summon search <words> looks one up.`);
  throw new CommandError(`${prefixed.length > 1 ? `"${text}" could be` : `No kind called "${text}". Did you mean:`} ${found.slice(0, MATCH_LINES).map(e => e.id).join(", ")}${found.length > MATCH_LINES ? ", ..." : ""}`);
}

/**
 * Command. Registers `/summon`.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerSummonCommands(registry) {
  const byCategory = CATEGORIES.map(c => `${c.plural.toLowerCase()} ${ENTRIES.filter(e => e.category === c.id).length}`).join(", ");
  registry.register({name: "summon", usage: USAGE,
    help: `Make a creature, vehicle, aircraft, ship or boat where you look: /summon tank 100 grid friendly. Formations: ${FORMATIONS.join(", ")}. Teams: ${TEAMS.join(", ")} (default enemy: a crewed vehicle or a creature that comes for you). `
      + `${ENTRIES.length} kinds (${byCategory}); /summon search <words> finds one, and Tab completes a name. Spawn eggs (the Spawn tab of the creative menu) do the same by right click.`,
    run: (game, args) => {
      if (!args.length) throw new CommandError(`Use: ${USAGE}. /summon search <words> looks a kind up.`);
      if (args[0].toLowerCase() === "search") {
        const found = findEntries(ENTRIES, args.slice(1).join(" "));
        if (!found.length) return `Nothing matches "${args.slice(1).join(" ")}".`;
        return [`${found.length} match${found.length > 1 ? "es" : ""}:`, ...found.slice(0, MATCH_LINES).map(e => `${e.id} (${e.name}, ${e.category})`), ...(found.length > MATCH_LINES ? [`... and ${found.length - MATCH_LINES} more: type more of the name.`] : [])];
      }
      const entry = findEntry(args[0]), {count, formation, team} = parseExtras(args.slice(1));
      return game.summon.summon(entry, {count, formation: formation ?? (count > 1 ? "grid" : "line"), team: team ?? "enemy"});
    },
    complete: (game, index) => index === 0 ? ["search", ...ENTRIES.map(e => e.id)] : [...FORMATIONS, ...TEAMS]});
}
