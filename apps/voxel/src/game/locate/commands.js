/**
 * The locator's chat commands: `/locate <words>` (guide to the nearest one, searched like Warp), `/locate off`, `/marker [name]`, `/markers`.
 * With no words `/locate` opens the Find dialog (O).
 */
import {CommandError} from "../commands.js";

/** The words that end a guide. */
const STOP_WORDS = ["off", "stop", "clear", "cancel"];

/**
 * Command. Registers the locator commands.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerLocateCommands(registry) {
  registry.register({name: "locate", aliases: ["find"], usage: "/locate <place, biome or creature>", help: "Guide me on foot to the nearest one: /locate castle, /locate desert, /locate arcade. A marker shows on the screen and the compass points at it. /locate off ends it. With no words it opens the Find dialog (O).",
    run: (game, args) => {
      if (!args.length) { game.emit("open-locate"); return "Opening the Find dialog."; }
      if (args.length === 1 && STOP_WORDS.includes(args[0].toLowerCase())) { game.locator.clear(); return "The guide is off. The compass points at your spawn point."; }
      try { return game.locator.guideTo(args.join(" ")); } catch (err) { throw new CommandError(err.message); }
    },
    complete: (game, index) => index === 0 ? [...STOP_WORDS, ...game.locator.targets().map(t => t.label.toLowerCase())] : []});
  registry.register({name: "marker", aliases: ["mark"], usage: "/marker [name]", help: "Drop a marker of your own where you stand. /locate <its name> guides you back to it, /markers lists them, /marker remove <name> deletes one.",
    run: (game, args) => {
      if (args[0]?.toLowerCase() === "remove") {
        const name = args.slice(1).join(" ").toLowerCase(), found = game.locator.markers.find(m => m.name.toLowerCase() === name);
        if (!found) throw new CommandError(`No marker called "${args.slice(1).join(" ")}". /markers lists them.`);
        game.locator.removeMarker(found.id);
        return `Removed ${found.name}.`;
      }
      const m = game.locator.mark(args.join(" "));
      return `Marker dropped: ${m.name}. /locate ${m.name} guides you back.`;
    }});
  registry.register({name: "markers", usage: "/markers", help: "List your markers.",
    run: game => game.locator.markers.length ? game.locator.markers.map(m => `${m.name}: ${Math.round(m.x)} ${Math.round(m.y)} ${Math.round(m.z)}`) : "No markers yet. /marker drops one."});
}
