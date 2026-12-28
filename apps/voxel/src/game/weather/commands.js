/**
 * The /weather chat command: show the weather at the player, force a kind for the whole world, bring a storm front, make a rainbow.
 */
import {CommandError} from "../commands.js";
import {KINDS, KIND_WORDS} from "./model.js";
import {STORM_WORDS} from "./stormrun.js";

/** Words of the command besides the weather kinds. */
const EXTRA_WORDS = ["auto", "front", "rainbow", "status", ...STORM_WORDS];

/**
 * Command. Registers the /weather chat command.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerWeatherCommands(registry) {
  registry.register({name: "weather", usage: `/weather [${[...KIND_WORDS, ...EXTRA_WORDS].join("|")}]`,
    help: "Show the weather here, or force one for the whole world: clear, cloudy, drizzle, rain, heavy, storm, snow, blizzard, fog, sand. supercell and tornado bring a severe storm toward you, but only where severe storms form: stand in Clover Flats or Tawny Plains with room round you. Each world has only the weather of its own climate: /weather shows what this one has. auto lets the weather map run again, front brings a storm front over the horizon, rainbow makes a rainbow.",
    run: (game, args) => {
      const w = game.weather, word = args[0] ?? "status";
      if (!w.active) return "Weather is off (Settings), or this world has its own sky.";
      if (word === "status") return w.status();
      if (word === "front") { w.set("auto"); w.addFront(); return "A storm front is coming over the horizon."; }
      if (STORM_WORDS.includes(word)) {
        try { w.go(word); } catch (e) { throw new CommandError(e.message); } // stage() says why there is no room; the command shows it
        return word === "tornado" ? "A tornado is coming down out of a storm ahead of you. It pulls, lifts and throws you, creatures and loose items, and it breaks no block. It dies out at the edge of storm country." : "A severe thunderstorm is coming in.";
      }
      if (word === "rainbow") { w.forceRainbow(); return "A rainbow will show when the sun is up and the sky is not too cloudy."; }
      if (word !== "auto" && !KIND_WORDS.includes(word)) throw new CommandError(`Unknown weather "${word}". Use ${[...KIND_WORDS, ...EXTRA_WORDS].join(", ")}.`);
      if (w.kinds && word !== "auto" && !w.kinds.includes(word)) throw new CommandError(`This world has no "${word}". It has ${w.kinds.join(", ")}.`);
      w.set(word);
      return word === "auto" ? "The weather follows the weather map again." : `${KINDS[word]} everywhere.`;
    },
    complete: (game, index) => index === 0 ? [...(game.weather.kinds ?? KIND_WORDS), ...EXTRA_WORDS] : []});
}
