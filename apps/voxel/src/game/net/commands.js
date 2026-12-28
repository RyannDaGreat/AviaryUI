/**
 * Chat commands for online play: /players, /msg, and /tp <player>; /place also takes "player" (the nearest other player online). They are
 * registered once and explain themselves when you are not online.
 */
import {CommandError} from "../commands.js";

/** Names of the two portals, by slot (portalgun/gun.js). */
const SLOTS = ["red", "blue"];

/**
 * Pure function. The text of the player list for /players: name, distance and place.
 *
 * @param {Array<{name: string, self: boolean, x?: number, y?: number, z?: number, distance: number|null}>} players
 * @returns {string}
 *
 * @example playerList([{name: "Pip", self: true, x: 10, y: 60, z: 5, distance: 0}, {name: "Moss", self: false, x: 130.4, y: 61, z: -40, distance: 120.2}]) // "Online (2): Pip (you), Moss 120 blocks away at 130 61 -40"
 * @example playerList([{name: "Pip", self: true, distance: 0}, {name: "Moss", self: false, distance: null}]) // "Online (2): Pip (you), Moss (position not known yet)"
 */
export const playerList = players => `Online (${players.length}): ${players.map(p => p.self ? `${p.name} (you)` : p.distance === null ? `${p.name} (position not known yet)` : `${p.name} ${Math.round(p.distance)} blocks away at ${Math.round(p.x)} ${Math.round(p.y)} ${Math.round(p.z)}`).join(", ")}`;

/**
 * Pure function. Splits "/msg" arguments into the target name and the message.
 *
 * @example splitMessage(["Moss", "hello", "there"]) // {name: "Moss", text: "hello there"}
 * @example splitMessage(["Moss"]) // {name: "Moss", text: ""}
 */
export const splitMessage = args => ({name: args[0] ?? "", text: args.slice(1).join(" ")});

/** Query. Throws a command error unless the player is online. */
function needOnline(net) {
  if (!net.active) throw new CommandError("You are not online. Choose Play online on the title screen.");
}

/** Query. The other player with that name, or a command error. */
function findPlayer(net, name) {
  const player = net.playerByName(name);
  if (!player) throw new CommandError(`No player called "${name}" is online. /players lists who is.`);
  return player;
}

/**
 * Query. A command that must exist already (the online commands wrap it); throws with its name when it does not.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 * @param {string} name
 */
function needCommand(registry, name) {
  const command = registry.get(name);
  if (!command) throw new Error(`The /${name} command is not registered yet; the online commands wrap it, so it must be registered before the Net is created.`);
  return command;
}

/**
 * Pure function. Whether /tp arguments are coordinates (three numbers or ~ forms) rather than a player's name.
 *
 * @example isCoordinates(["10", "~", "-4.5"]) // true
 * @example isCoordinates(["Penguin", "57", "2"]) // false
 * @example isCoordinates(["Moss"]) // false
 */
export const isCoordinates = args => args.length === 3 && args.every(a => /^~?-?\d*\.?\d*$/.test(a));

/**
 * Command. Registers the online commands, and lets /tp take a player's name and /place take "player".
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerNetCommands(registry) {
  const names = game => game.net.players().filter(p => !p.self).map(p => p.name);
  registry.register({name: "players", aliases: ["list"], usage: "/players", help: "List the players online, with distance and place.",
    run: game => game.net.active ? playerList(game.net.players()) : "Only you. Choose Play online on the title screen to meet others."});
  registry.register({name: "msg", aliases: ["w", "tell"], usage: "/msg <player> <text>", help: "Send a private message to one player.",
    run: (game, args) => {
      const net = game.net; needOnline(net);
      const {name, text} = splitMessage(args);
      if (!name || !text) throw new CommandError("Usage: /msg <player> <text>");
      const to = findPlayer(net, name);
      game.chat.post(`to ${to.name}: ${text}`, {kind: "echo"});
      net.online.whisper(net.online.peers.get(to.id), text);
    },
    complete: (game, index) => index === 0 ? names(game) : []});
  registry.register({name: "portalsend", usage: "/portalsend <player> [red|blue]", help: "Send a player out of one of your open portals (blue unless you say red): they come out of it, a step from the opening.",
    run: (game, args) => {
      const net = game.net; needOnline(net);
      const slot = SLOTS.indexOf((args[1] ?? "blue").toLowerCase());
      if (!args[0] || slot < 0) throw new CommandError("Usage: /portalsend <player> [red|blue]");
      if (!game.portals.list[slot]) throw new CommandError(`Your ${SLOTS[slot]} portal is not open. Shoot it with the Portal Gun first.`);
      const player = findPlayer(net, args[0]);
      game.portalGun.sendPlayer(player.id, slot);
      return `Sent ${player.name} out of the ${SLOTS[slot]} portal.`;
    },
    complete: (game, index) => index === 0 ? names(game) : index === 1 ? SLOTS : []});
  registry.register({name: "duel", usage: "/duel <player> or /duel stop", help: "Offer a Buddy duel to a player online, or take their offer: your Buddies fight each other until one faints. Your Buddy must be out. /duel stop ends it.",
    run: (game, args) => {
      const net = game.net; needOnline(net);
      const buddies = net.online.shared.buddies;
      if (args[0] === "stop") return buddies.stop();
      if (!args.length) throw new CommandError("Usage: /duel <player>");
      return buddies.command(findPlayer(net, args.join(" ")));
    },
    complete: (game, index) => index === 0 ? ["stop", ...names(game)] : []});
  registry.register({name: "reconnect", usage: "/reconnect", help: "Join the room again from scratch after a dropped connection: you meet every player anew, and the changes made while apart are swapped. Nothing you have is lost.",
    run: game => { needOnline(game.net); game.net.retry(); return "Reconnecting."; }});
  const tp = needCommand(registry, "tp");
  const {run, complete} = tp;
  tp.usage = "/tp <x> <y> <z> or /tp <player>";
  tp.help = "Teleport to a place, or next to a player online. A ~ means your own position: /tp ~ ~20 ~ goes 20 blocks up.";
  tp.run = (game, args) => {
    if (!args.length || isCoordinates(args)) return run(game, args);
    const net = game.net; needOnline(net);
    const player = findPlayer(net, args.join(" ")); // a name can hold spaces ("Penguin 57 2")
    net.teleportTo(player);
    return `Teleported to ${player.name}.`;
  };
  tp.complete = (game, index, prefix, args) => index === 0 && game.net.active ? [...names(game), "~"] : complete(game, index, prefix, args);
  const place = needCommand(registry, "places"), placeRun = place.run, placeComplete = place.complete;
  place.help = `${place.help} Online, /places player goes to the nearest other player.`;
  place.run = (game, args) => {
    if (args[0] !== "player") return placeRun(game, args);
    const net = game.net; needOnline(net);
    const others = net.players().filter(p => !p.self && p.distance !== null).sort((a, b) => a.distance - b.distance);
    if (!others.length) throw new CommandError("No other player is online with a known position yet.");
    net.teleportTo(others[0]);
    return `Another player: ${others[0].name}, ${Math.round(others[0].distance)} blocks away. The nearest other player online.`;
  };
  place.complete = (game, index, prefix, args) => index === 0 ? [...placeComplete(game, index, prefix, args), "player"] : placeComplete(game, index, prefix, args);
}
