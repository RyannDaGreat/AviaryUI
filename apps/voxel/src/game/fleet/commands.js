/**
 * Chat commands of the fleet: `/mission` starts an air mission, `/bail` jumps out of your plane with a parachute, `/squadron` launches wingmen from the carrier's deck and gives them orders, `/squad` recruits the deck crew on foot and gives
 * them orders, `/raids` turns the raiders on or off. The orders are read by the wingmen's brains (ai.js) and the marines' (marines.js); this file only parses and reports.
 */
import {CommandError} from "../commands.js";
import {AIR_MISSIONS, MissionError} from "./missions.js";
import {LIVERIES, PLAYER_LIVERY} from "./livery.js";
import {saveSettings} from "../settings.js";
import {squad, ORDERS as SQUAD_ORDERS, recruitAll, squadSize, isFoe} from "./marines.js";

/** The squadron orders, with what each does (also the completion list). */
const ORDERS = {
  cover: "stay with you and shoot raiders that come near",
  follow: "fly in formation off your wing",
  attack: "hunt the nearest raider anywhere",
  hold: "circle where you are, at your height",
  recall: "fly back to the carrier and land",
};
/** Blocks: how far `/squad recruit` and `/squad dismiss` reach, how far `/squad attack` looks along your view, and how far round you it looks for the nearest hostile when nothing is in view. */
const RECRUIT_RADIUS = 30, TARGET_REACH = 150, TARGET_AROUND = 60;
/** Wingmen launched by `/squadron launch` when no number is given. */
const DEFAULT_LAUNCH = 2;

/** Query. The hostile creature under the crosshair, or null. */
function lookedAt(game) {
  const hit = game.mobs.rayHit(game.player.eye, game.player.dir, TARGET_REACH);
  return hit && isFoe(hit.mob) ? hit.mob : null;
}

/**
 * Command. Registers `/squadron` and `/raids`.
 *
 * @param {import("../commands.js").CommandRegistry} registry
 */
export function registerFleetCommands(registry) {
  const orderHelp = Object.entries(ORDERS).map(([k, v]) => `${k}: ${v}`).join("; ");
  registry.register({name: "squadron", usage: "/squadron <launch [n]|cover|follow|attack|hold|recall>", help: `Command your wingmen. launch: send planes off the carrier's deck. ${orderHelp}.`,
    run: (game, args) => {
      if (!game.fleet) throw new CommandError("There is no fleet in this world.");
      const word = args[0];
      if (word === "launch") {
        const wanted = args[1] === undefined ? DEFAULT_LAUNCH : Number(args[1]);
        if (!Number.isInteger(wanted) || wanted < 1) throw new CommandError("Use: /squadron launch [number of planes]");
        const made = game.fleet.launch(wanted);
        if (!made) throw new CommandError("No plane is waiting on a carrier deck near you.");
        return `${made} plane${made === 1 ? "" : "s"} launched. Order: cover.`;
      }
      if (!(word in ORDERS)) throw new CommandError("Use: /squadron <launch [n]|cover|follow|attack|hold|recall>");
      game.fleet.order(word);
      return `Squadron: ${word} (${ORDERS[word]}).`;
    },
    complete: (game, index, prefix, args) => index === 0 ? ["launch", ...Object.keys(ORDERS)] : []});
  registry.register({name: "squad", usage: "/squad <recruit|dismiss|follow|hold|attack|cover>", help: `Command your marines. recruit / dismiss: every marine within ${RECRUIT_RADIUS} blocks (or right click one). ${Object.entries(SQUAD_ORDERS).map(([k, v]) => `${k}: ${v}`).join("; ")}.`,
    run: (game, args) => {
      const word = args[0], p = game.player;
      if (word === "recruit" || word === "dismiss") {
        const n = recruitAll(game.mobs, [p.body.x, p.body.y, p.body.z], RECRUIT_RADIUS, word === "recruit");
        if (!n) throw new CommandError(`No marine to ${word} within ${RECRUIT_RADIUS} blocks.`);
        return `${n} marine${n === 1 ? "" : "s"} ${word === "recruit" ? "recruited" : "dismissed"}. Squad: ${squadSize(game.mobs)}.`;
      }
      if (!(word in SQUAD_ORDERS)) throw new CommandError("Use: /squad <recruit|dismiss|follow|hold|attack|cover>");
      if (!squadSize(game.mobs)) throw new CommandError("Your squad is empty. Right click a marine on a carrier deck, or /squad recruit.");
      squad.order = word;
      if (word === "attack") squad.target = lookedAt(game) ?? game.mobs.grid.nearest(p.body.x, p.body.z, TARGET_AROUND, isFoe) ?? null;
      return `Squad: ${word} (${SQUAD_ORDERS[word]})${word === "attack" ? squad.target ? `: ${squad.target.def.name}.` : ": nothing hostile in view yet." : "."}`;
    },
    complete: (game, index) => index === 0 ? ["recruit", "dismiss", ...Object.keys(SQUAD_ORDERS)] : []});
  registry.register({name: "mission", usage: `/mission <${[...Object.keys(AIR_MISSIONS), "stop"].join("|")}>`, help: "Start an air mission near a carrier: " + Object.entries(AIR_MISSIONS).map(([k, m]) => `${k}: ${m.brief.toLowerCase()}`).join("; ") + ". stop ends it.",
    run: (game, args) => {
      const word = args[0];
      if (!game.fleet || !(word in AIR_MISSIONS || word === "stop")) throw new CommandError(`Use: /mission <${[...Object.keys(AIR_MISSIONS), "stop"].join("|")}>`);
      try {
        if (word === "stop") { game.fleet.missions.stop(); return "Mission ended."; }
        game.fleet.missions.start(word);
        return `Mission: ${AIR_MISSIONS[word].name}.`;
      } catch (e) { if (e instanceof MissionError) throw new CommandError(e.message); throw e; }
    },
    complete: (game, index) => index === 0 ? [...Object.keys(AIR_MISSIONS), "stop"] : []});
  registry.register({name: "bail", usage: "/bail", help: "Jump out of the plane you fly and open a parachute (the same as holding jump for a moment).",
    run: game => {
      const asm = game.fleet?.piloted;
      if (!asm) throw new CommandError("You are not flying a plane.");
      game.fleet.chute.bail(asm);
      return "You bail out.";
    }});
  registry.register({name: "livery", usage: `/livery <${["none", ...Object.keys(LIVERIES)].join("|")}>`, help: "Paint the friendly planes you launch from now on: a camouflage of blotches over the body and wings. none keeps the plain slate.",
    run: (game, args) => {
      const name = (args[0] ?? "").toLowerCase();
      if (name !== "none" && !LIVERIES[name]) throw new CommandError(`Usage: /livery <${["none", ...Object.keys(LIVERIES)].join("|")}>`);
      PLAYER_LIVERY.name = game.settings.planeLivery = name;
      saveSettings(game.settings);
      return name === "none" ? "New planes keep the plain slate." : `New planes you launch are painted ${name}.`;
    },
    complete: (game, index) => index === 0 ? ["none", ...Object.keys(LIVERIES)] : []});
  registry.register({name: "raids", usage: "/raids <on|off>", help: "Raiders attack when you fly near the carrier. Turn them off to look around in peace.",
    run: (game, args) => {
      if (!game.fleet || !["on", "off"].includes(args[0])) throw new CommandError("Use: /raids <on|off>");
      game.fleet.raids = args[0] === "on";
      game.fleet.raidsLocked = args[0] === "off";
      return `Raids ${args[0]}.`;
    },
    complete: (game, index) => index === 0 ? ["on", "off"] : []});
}
