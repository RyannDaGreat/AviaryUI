/**
 * The built-in chat commands. `registerGameCommands(registry)` adds them; each one gets the game as its context.
 * Other features add their own commands the same way (see commands.js).
 */
import {CommandError} from "./commands.js";
import {items} from "./items.js";
import {spawnRobot} from "./space/cheesebot.js";
import {registerFleetCommands} from "./fleet/commands.js";
import {registerFrontCommands} from "./front/commands.js";
import {registerArenaCommands} from "./weapons/arena_commands.js";
import {registerSummonCommands} from "./summon/commands.js";

/** Time of day (0..1, 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight) by name. */
export const TIME_NAMES = {sunrise: 0, dawn: 0, morning: 0.05, day: 0.12, noon: 0.25, afternoon: 0.35, sunset: 0.46, dusk: 0.46, night: 0.62, midnight: 0.75};
/** Game modes by every name that picks them. */
const MODE_NAMES = {creative: "creative", c: "creative", 1: "creative", survival: "survival", s: "survival", 0: "survival", spectator: "spectator", sp: "spectator", 3: "spectator"};
/** Names of the modes, for messages and completion. */
const MODE_LIST = ["creative", "survival", "spectator"];
/** How many close matches an unknown item name shows. */
const ITEM_SUGGESTIONS = 6;

/**
 * Pure function. A number from command text.
 *
 * @param {string} text
 * @param {string} what - what the number is, for the error message
 * @returns {number}
 * @throws {CommandError} when the text is not a finite number
 *
 * @example parseNumber("2.5", "speed") // 2.5
 * @example parseNumber("-3", "x") // -3
 */
export function parseNumber(text, what) {
  const n = Number(text);
  if (text === "" || !Number.isFinite(n)) throw new CommandError(`"${text}" is not a number (${what}).`);
  return n;
}

/**
 * Pure function. A coordinate: a number, or `~` for the current value, or `~5` for the current value plus 5.
 *
 * @param {string} text
 * @param {number} current - the player's value on this axis
 * @returns {number}
 * @throws {CommandError} for anything else
 *
 * @example parseCoord("12.5", 80) // 12.5
 * @example parseCoord("~", 80) // 80
 * @example parseCoord("~-10", 80) // 70
 */
export function parseCoord(text, current) {
  if (!text.startsWith("~")) return parseNumber(text, "coordinate");
  return current + (text.length > 1 ? parseNumber(text.slice(1), "offset after ~") : 0);
}

/**
 * Pure function. A time of day from a name (noon, midnight, ...) or a number 0..1 (values outside wrap around the day).
 *
 * @param {string} text
 * @returns {number} 0 up to but not including 1
 * @throws {CommandError} for an unknown name
 *
 * @example parseTime("noon") // 0.25
 * @example parseTime("0.75") // 0.75
 * @example parseTime("1.25") // 0.25
 */
export function parseTime(text) {
  const named = TIME_NAMES[text.toLowerCase()];
  const t = named ?? (Number.isFinite(Number(text)) && text !== "" ? Number(text) : null);
  if (t === null) throw new CommandError(`Unknown time "${text}". Use ${Object.keys(TIME_NAMES).join(", ")} or a number from 0 to 1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight).`);
  return t >= 0 && t < 1 ? t : ((t % 1) + 1) % 1;
}

/**
 * Pure function. The item a name or key stands for: the key ("iron_pickaxe"), the display name ("Iron Pickaxe", any case, spaces ok),
 * or a prefix of a key that only one item has.
 *
 * @param {string} text
 * @param {Array<{key: string, name: string}>} [list] - items to search (default: every item)
 * @returns {object} the item definition
 * @throws {CommandError} when nothing or more than one item matches
 *
 * @example findItem("stone").key // "stone"
 * @example findItem("Iron Pickaxe").key // "iron_pickaxe"
 * @example findItem("grilled").key // "grilled_chop"
 */
export function findItem(text, list = items.slice(1)) {
  const key = text.trim().toLowerCase().replace(/\s+/g, "_");
  const exact = list.find(it => it.key === key || it.name.toLowerCase().replace(/\s+/g, "_") === key);
  if (exact) return exact;
  const prefixed = list.filter(it => it.key.startsWith(key));
  if (prefixed.length === 1) return prefixed[0];
  const near = prefixed.length ? prefixed : list.filter(it => it.key.includes(key));
  if (!near.length) throw new CommandError(`No item called "${text}".`);
  throw new CommandError(`"${text}" could be ${near.slice(0, ITEM_SUGGESTIONS).map(it => it.key).join(", ")}${near.length > ITEM_SUGGESTIONS ? ", ..." : ""}. Type more of the name.`);
}

/**
 * Pure function. The game mode a name picks.
 *
 * @param {string} text
 * @returns {"creative"|"survival"|"spectator"}
 * @throws {CommandError} for an unknown mode
 *
 * @example parseMode("c") // "creative"
 * @example parseMode("Survival") // "survival"
 * @example parseMode("sp") // "spectator"
 */
export function parseMode(text) {
  const mode = MODE_NAMES[text.toLowerCase()];
  if (!mode) throw new CommandError(`Unknown game mode "${text}". The modes are ${MODE_LIST.join(", ")}.`);
  return mode;
}

/** Command. Switches the mode and says so. */
function setMode(game, mode) {
  if (game.player.mode === mode) return `You are already in ${mode} mode.`;
  game.setMode(mode);
  return `Game mode is now ${mode}.`;
}

/** Pure function. Rounds for display. @example show(12.3456) // "12.35" */
const show = v => String(Math.round(v * 100) / 100);

/**
 * Command. Registers every built-in command.
 *
 * @param {import("./commands.js").CommandRegistry} registry
 */
export function registerGameCommands(registry) {
  registerFleetCommands(registry);
  registerFrontCommands(registry);
  registerArenaCommands(registry);
  registerSummonCommands(registry);
  const argCount = (args, min, max, usage) => {
    if (args.length < min || args.length > max) throw new CommandError(`Use: ${usage}`);
  };
  registry.register({name: "help", aliases: ["?"], usage: "/help [command]", help: "List the commands, or explain one.",
    run: (game, args) => {
      argCount(args, 0, 1, "/help [command]");
      if (args.length) {
        const c = registry.get(args[0].replace(/^\//, "").toLowerCase());
        if (!c) throw new CommandError(`Unknown command ${args[0]}.`);
        return [`${c.usage ?? `/${c.name}`}: ${c.help}`, ...(c.aliases?.length ? [`Also: ${c.aliases.map(a => `/${a}`).join(", ")}`] : [])];
      }
      return [`Commands: ${registry.names().map(n => `/${n}`).join(" ")}`, "/help <command> explains one. Press Tab to complete a command name."];
    },
    complete: (game, index) => index === 0 ? registry.names() : []});
  registry.register({name: "creative", usage: "/creative", help: "Switch to creative mode (flying, every item).", run: game => setMode(game, "creative")});
  registry.register({name: "survival", usage: "/survival", help: "Switch to survival mode (health, hunger).", run: game => setMode(game, "survival")});
  registry.register({name: "spectator", usage: "/spectator", help: "Switch to spectator mode (fly through blocks, touch nothing; the wheel sets the speed).", run: game => setMode(game, "spectator")});
  registry.register({name: "gamemode", aliases: ["gm"], usage: "/gamemode <creative|survival|spectator>", help: "Pick the game mode.",
    run: (game, args) => { argCount(args, 1, 1, "/gamemode <creative|survival|spectator>"); return setMode(game, parseMode(args[0])); },
    complete: (game, index) => index === 0 ? MODE_LIST : []});
  registry.register({name: "time", usage: "/time [set <day|noon|sunset|night|midnight|sunrise|0..1>]", help: "Show the time of day, or set it.",
    run: (game, args) => {
      if (!args.length || args[0] === "query") return `The time is ${show(game.timeOfDay)} (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight).`;
      if (args[0] !== "set") throw new CommandError("Use: /time set <day|noon|sunset|night|midnight|sunrise|0..1>");
      if (game.net.timeLocked) throw new CommandError(game.net.guest ? "In someone else's world only the host can set the time." : "Online, the time follows the clock for everyone, so it cannot be set.");
      argCount(args, 2, 2, "/time set <day|noon|sunset|night|midnight|sunrise|0..1>");
      game.timeOfDay = parseTime(args[1]);
      return `Time set to ${show(game.timeOfDay)}.`;
    },
    complete: (game, index, prefix, args) => index === 0 ? ["set", "query"] : index === 1 && args[0] === "set" ? Object.keys(TIME_NAMES) : []});
  registry.register({name: "perform", usage: "/perform [song]", help: "A gnome sings or plays a song a few blocks in front of you at once, whatever the hour (song: town/plaza-dance ...). Without a song they are taken in turn.",
    run: (game, args) => {
      argCount(args, 0, 1, "/perform [song]");
      const perf = game.performers.force(args[0]);
      return `${perf.mob.gnomeName} will perform ${perf.sidecar.title}.`;
    },
    complete: (game, index) => index === 0 ? game.performers.songs.map(s => s.key) : []});
  registry.register({name: "tp", aliases: ["teleport"], usage: "/tp <x> <y> <z>", help: "Teleport. A ~ means your own position: /tp ~ ~20 ~ goes 20 blocks up.",
    run: (game, args) => {
      argCount(args, 3, 3, "/tp <x> <y> <z>");
      const b = game.player.body;
      const [x, y, z] = [parseCoord(args[0], b.x), parseCoord(args[1], b.y), parseCoord(args[2], b.z)];
      game.player.teleport(x, y, z);
      return `Teleported to ${show(x)} ${show(y)} ${show(z)}.`;
    },
    complete: (game, index) => index < 3 ? ["~"] : []});
  registry.register({name: "give", usage: "/give <item> [count]", help: "Put items in your pack. Names like iron_pickaxe or \"Iron Pickaxe\" both work.",
    run: (game, args) => {
      argCount(args, 1, 2, "/give <item> [count]");
      const item = findItem(args[0]);
      const count = args.length > 1 ? parseNumber(args[1], "count") : 1;
      if (!Number.isInteger(count) || count < 1) throw new CommandError(`The count must be a whole number of 1 or more, not ${args[1]}.`);
      const left = game.inventory.add(item.id, count);
      if (left === count) throw new CommandError("Your pack is full.");
      return left ? `Gave ${count - left} ${item.name} (the pack is full, ${left} did not fit).` : `Gave ${count} ${item.name}.`;
    },
    complete: (game, index) => index === 0 ? items.slice(1).map(it => it.key) : []});
  registry.register({name: "perf", usage: "/perf", help: "Step the debug readout: off, debug line, debug line with the performance panel (same as F3).",
    run: game => { game.perf.cycle(); return ["Debug readout off.", "Debug line on.", "Performance panel on."][game.perf.level]; }});
  registry.register({name: "photo", usage: "/photo", help: "Photo mode (same as F2): the interface hides, you fly as a spectator, the background blurs, Enter saves a picture. Run it again to leave.",
    run: game => { game.photo.toggle(); return game.photo.on ? "Photo mode on." : "Photo mode off."; }});
  registry.register({name: "perfreport", usage: "/perfreport [save]", help: "Copy a performance report (settings, place, every timing, graphics card) to the clipboard, or with `save` download it as a text file. Takes a second to measure.",
    run: (game, args) => { argCount(args, 0, 1, "/perfreport [save]"); if (args[0] && args[0] !== "save") throw new CommandError(`Unknown option "${args[0]}". Use /perfreport or /perfreport save.`); if (args[0] === "save") { game.savePerfReport(); return "Saving the report ..."; } game.copyPerfReport(); return "Copying the report ..."; },
    complete: (game, index) => index === 0 ? ["save"] : []});
  registry.register({name: "seed", usage: "/seed", help: "Show the world seed.", run: game => `Seed: ${game.seed}`});
  registry.register({name: "kill", usage: "/kill", help: "Kill yourself. You wake at your spawn point.",
    run: game => {
      const p = game.player;
      if (p.dead) throw new CommandError("You are already dead.");
      p.health = 0; p.dead = true;
      game.playerEvent("die");
    }});
  registry.register({name: "spawn", usage: "/spawn", help: "Go back to your spawn point.",
    run: game => { game.player.teleport(...game.player.spawn); return "Back at your spawn point."; }});
  registry.register({name: "fly", usage: "/fly", help: "Turn flying on or off (creative mode).",
    run: game => {
      const p = game.player;
      if (p.mode !== "creative") throw new CommandError("Flying needs creative mode. Use /creative first.");
      p.flying = !p.flying;
      return p.flying ? "Flying on." : "Flying off.";
    }});
  registry.register({name: "flare", usage: "/flare [seconds|off]", help: "On the Moon: start the warning of a solar flare in a few seconds (5 if you give no number), to try the radiation meter and cover. /flare off puts your flare clock back on the Moon's.",
    run: (game, args) => { argCount(args, 0, 1, "/flare [seconds|off]"); return game.space.radiation.command(args[0]); }});
  registry.register({name: "duststorm", usage: "/duststorm [seconds|off]", help: "On the Moon: blow a dust storm for two minutes (or the seconds you give), to try the haze, the soft view and the dirt on your visor. /duststorm off puts the Moon's clock back in charge.",
    run: (game, args) => { argCount(args, 0, 1, "/duststorm [seconds|off]"); return game.space.dust.command(args[0]); }});
  registry.register({name: "cheeserobot", usage: "/cheeserobot", help: "On the Moon: stand a Coin-Op Cheese Robot, powered down, six blocks ahead of you. A Brass Coin wakes it (it chases you with a bat); Moon Cheese calms it.",
    run: game => { argCount([], 0, 0, "/cheeserobot"); return spawnRobot(game); }});
  registry.register({name: "speed", usage: "/speed [multiplier]", help: "Show or set how fast you move (1 is normal, 2 is double). It resets in a new world.",
    run: (game, args) => {
      argCount(args, 0, 1, "/speed [multiplier]");
      if (!args.length) return `Your speed is ${show(game.player.speedScale)}x.`;
      const n = parseNumber(args[0], "speed");
      game.player.speedScale = n;
      return `Your speed is now ${show(n)}x.`;
    }});
}
