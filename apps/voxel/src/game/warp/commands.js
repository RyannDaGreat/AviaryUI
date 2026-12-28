/**
 * The warp chat commands: `/warp [place or player]` (search and go), `/bring <player>`, `/accept`, `/stay`, `/bringme <auto|ask|off>`.
 * `/places` and `/tp <player>` stay as they were; `/warp` finds both kinds of target with one search (rank.js), the same one the Warp dialog uses.
 */
import {CommandError} from "../commands.js";
import {placeKindsIn} from "../places.js";
import {LeaveOnline} from "../vignettes/runtime.js";
import {rankTargets} from "./rank.js";
import {BRING_POLICIES} from "./bring.js";
import {demoTargets} from "./demos.js";
import {DEMO_GROUPS} from "../demos.js";

/** How many matches an unclear search lists. */
const CHOICES_SHOWN = 8;
/** The word that ends a /warp line to confirm leaving online play for a place in another world. */
const LEAVE_WORD = "!";

/**
 * Pure function. Decides what a search text names: one target, or a short list to choose from.
 *
 * @param {{label: string, id: string}[]} targets - every place and player, in menu order
 * @param {string} text
 * @returns {{target: object}|{choices: object[]}} `choices` is empty when nothing matches
 *
 * @example resolveWarp([{id: "a", label: "Dock"}, {id: "b", label: "Dockyard"}], "dock").target.id // "a"  (the name is exactly the text)
 * @example resolveWarp([{id: "a", label: "Dock"}, {id: "b", label: "Big pier"}], "pier").target.id // "b"  (the only match)
 * @example resolveWarp([{id: "x:a", label: "Old tower"}, {id: "x:b", label: "Tall tower"}], "tower").choices.length // 2
 * @example resolveWarp([{id: "a", label: "Dock"}], "tower").choices // []
 */
export function resolveWarp(targets, text) {
  const t = text.trim().toLowerCase();
  const exact = targets.filter(x => x.id.toLowerCase() === t || x.label.toLowerCase() === t);
  if (exact.length === 1) return {target: exact[0]};
  const ranked = rankTargets(targets, t);
  return ranked.length === 1 ? {target: ranked[0]} : {choices: ranked};
}

/**
 * Query. Every target `/warp` can name in this game: the places of the world, the demos, and the other players when online (id `player:<name>`).
 *
 * @returns {{id: string, label: string, group?: string, blurb?: string, player?: object}[]}
 */
export function warpTargets(game) {
  const players = game.net.active ? game.net.players().filter(p => !p.self).map(p => ({id: `player:${p.name}`, label: p.name, group: "Players", blurb: "A player online.", player: p})) : [];
  const places = placeKindsIn(game.world.terrain);
  return [...players, ...places, ...demoTargets(DEMO_GROUPS, places)];
}

/**
 * Command. Goes to a place of the registry (a visit that reports a place in another world instead of failing), or next to a player.
 * Says the result in the chat line and the HUD. Never silent: a failure is said and rethrown.
 *
 * @param {object} game @param {{id: string, label: string, player?: object}} target @param {boolean} [leaveOnline] - the player agreed to leave online play for a place in another world
 * @returns {Promise<void>}
 */
export async function goTo(game, target, leaveOnline = false) {
  const tell = text => { game.say(text); game.chat.post(text, {kind: "info"}); };
  if (target.demo) { game.emit("warp-demo", target.demo); tell(`Starting the ${target.demo.name} demo.`); return; } // App starts it (playDemo)
  if (target.player) { game.net.teleportTo(target.player); tell(`Teleported to ${target.player.name}.`); return; }
  try { tell(await game.vignettes.visit(target.id, {bestTime: true, leaveOnline})); }
  catch (err) {
    if (!(err instanceof LeaveOnline)) { tell(err.message); throw err; }
    tell(`${err.message} Type /warp ${target.id} ${LEAVE_WORD} to go.`);
  }
}

/** Pure function. The line that lists choices. @example choiceText([{id: "a", label: "A"}]) // "Which one? A (a)" */
const choiceText = choices => `Which one? ${choices.slice(0, CHOICES_SHOWN).map(c => `${c.label} (${c.id})`).join(", ")}${choices.length > CHOICES_SHOWN ? `, and ${choices.length - CHOICES_SHOWN} more` : ""}. Type more of the name, or the id in brackets.`;

/** Query. The other player with that name, or a command error. */
function findPlayer(game, name) {
  if (!game.net.active) throw new CommandError("You are not online. Choose Play online on the title screen.");
  const player = game.net.playerByName(name);
  if (!player) throw new CommandError(`No player called "${name}" is online. /players lists who is.`);
  return player;
}

/**
 * Command. Registers the warp commands.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerWarpCommands(registry) {
  registry.register({name: "warp", usage: "/warp <place or player>", help: "Go to any place in the world or to a player online, found by searching: /warp cinder, /warp glowworm, /warp Moss. With no words it opens the Warp dialog (J).",
    run: (game, args) => {
      if (!args.length) { game.emit("open-warp"); return "Opening the Warp dialog."; }
      const leave = args.at(-1) === LEAVE_WORD, words = leave ? args.slice(0, -1) : args;
      const found = resolveWarp(warpTargets(game), words.join(" "));
      if (found.choices) {
        if (!found.choices.length) throw new CommandError(`Nothing is called "${words.join(" ")}". Press J to search the list.`);
        return choiceText(found.choices);
      }
      goTo(game, found.target, leave); // runs on; goTo says the result and rethrows a failure
      return `Going to ${found.target.label}...`;
    },
    complete: (game, index) => index === 0 ? warpTargets(game).map(t => t.player ? t.label : t.id) : []});
  registry.register({name: "bring", usage: "/bring <player>", help: "Ask a player online to come to where you stand. They move after 3 seconds unless they say /stay (or they set /bringme ask or off).",
    run: (game, args) => {
      if (!args.length) throw new CommandError("Use: /bring <player>");
      return game.net.bring.request(findPlayer(game, args.join(" "))); // a name can hold spaces ("Penguin 57 2")
    },
    complete: (game, index) => index === 0 && game.net.active ? game.net.players().filter(p => !p.self).map(p => p.name) : []});
  registry.register({name: "accept", usage: "/accept", help: "Say yes to a player who wants to bring you to them.", run: game => game.net.bring.accept()});
  registry.register({name: "stay", usage: "/stay", help: "Say no to a player who is bringing you to them: you stay where you are.", run: game => game.net.bring.stay()});
  registry.register({name: "bringme", usage: "/bringme [auto|ask|off]", help: "Who may bring you: auto (the default, you move 3 seconds after they ask), ask (you must /accept) or off. With no word it shows the setting.",
    run: (game, args) => {
      if (args.length > 1) throw new CommandError("Use: /bringme [auto|ask|off]");
      return args.length ? game.net.bring.setPolicy(args[0]) : `Bring setting: ${game.net.bring.policy}.`;
    },
    complete: (game, index) => index === 0 ? BRING_POLICIES : []});
  const places = registry.get("places"), listPlaces = places.run;
  places.run = (game, args) => args.length ? registry.get("warp").run(game, args) : listPlaces(game, args); // a name goes through the one search, so a place in another world asks before leaving online play
}
