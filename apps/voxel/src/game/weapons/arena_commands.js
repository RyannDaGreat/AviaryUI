/**
 * The `/arena` chat command: `/arena <range|gungame|tdm|waves> [pit|duel]` starts a match, `/arena join` enters one another player started, `/arena leave` leaves, `/arena go [pit|duel]` just visits.
 */
import {CommandError} from "../commands.js";
import {MODES, SITES} from "./arena.js";

/** The text of `/arena` alone. */
const USAGE = `Use: /arena <${Object.keys(MODES).join("|")}> [${Object.keys(SITES).join("|")}], /arena join, /arena leave, /arena go [${Object.keys(SITES).join("|")}]`;

/**
 * Pure function. The one line that explains each mode.
 * @example modeLines()[0] // "range: Shooting Range. Hit the dummies. Farther and headshots score more. 60 seconds."
 */
export const modeLines = () => Object.entries(MODES).map(([key, m]) => `${key}: ${m.name}. ${m.text}`);

/** Command. Registers `/arena`. @param {import("../commands.js").CommandRegistry} registry */
export function registerArenaCommands(registry) {
  registry.register({name: "arena", usage: "/arena <mode> [site] | join | leave | go [site]", help: "Shooting Arena: range, gun game, team deathmatch and wave survival, alone or with other players online.",
    run: (g, args) => {
      const [word, site = "pit"] = args, arena = g.military.arena, report = p => p.catch(e => g.say(e.message));
      if (!word) return [USAGE, ...modeLines()].join("\n");
      if (!SITES[site]) throw new CommandError(USAGE);
      if (word === "join") { report(arena.join()); return undefined; }
      if (word === "leave") { if (!arena.match) throw new CommandError("You are not in a match."); arena.leave(); return undefined; }
      if (word === "go") { report(arena.goTo(site)); return undefined; }
      if (!MODES[word]) throw new CommandError(USAGE);
      report(arena.begin(word, site));
      return undefined;
    }});
}
