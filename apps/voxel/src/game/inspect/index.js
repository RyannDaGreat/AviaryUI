/**
 * Inspect: right click an empty hand on a block, a creature or a spot and the game says a short line about it. See registry.js for how to add
 * narration (one call per thing) and the text files for the lines that exist. Import this file once; it loads every text file.
 */
import "./text_nature.js";
import "./text_build.js";
import "./text_places.js";
import "./text_vignettes.js";
import "./text_wild.js";
import "../testlab/inspect.js"; // the test facility
import "../vast/inspect.js"; // Undermere at full scale, the silo city, the starship (before the deep: its `where` rules are more specific than a layer)
import "../deep/inspect.js"; // the depth layers, the old mine levels and the shafts
import "../work/inspect.js"; // the plowland, the ox and the Beehive
import "../waters/inspect.js"; // the sea looks: colour, swell and temperature of the water
import "../leisure/inspect.js"; // the bowling lane, the pin deck and the ball rack
import "../airport/inspect.js"; // the civil airport

export {Inspect} from "./runtime.js";
export {block, plan, mob, where, prop} from "./registry.js";

/**
 * Command. Adds `/look` to a chat command registry: inspects what the crosshair is on, whatever you are holding.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerInspectCommands(registry) {
  registry.register({name: "look", usage: "/look", help: "Look closer at the block or creature under the crosshair, even with something in your hand.",
    run: game => {
      const aim = game.interact;
      if (aim.mobTarget && game.inspect.useMob(aim.mobTarget.mob)) return;
      if (aim.target && game.inspect.use(aim.target)) return;
      return "There is nothing to say about that.";
    }});
}
