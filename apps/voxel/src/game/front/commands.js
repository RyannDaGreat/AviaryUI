/**
 * The `/front` chat command: `/front` opens the mission board, `/front level <recruit|soldier|veteran|elite>` sets the difficulty, `/front go <mission id>` warps to a mission's start line,
 * `/front stats` prints the best scores. It works on the running campaign (the Front Age's runtime, or the shared world's Front part near the site) and, far from the site, on the saved state.
 */
import {CommandError} from "../commands.js";
import {MISSIONS} from "./route.js";
import {LEVELS} from "./difficulty.js";
import {boardRows, boardTotals, progressText, openBoard} from "./board.js";
import {FrontRuntime} from "./runtime.js";
import {blankState} from "./coop.js";

/** Query. The campaign the player is in: {rt} while a runtime runs, else {saved} (the shared world's Front part keeps its state while you are far away). */
function campaignOf(g) {
  const rt = g.ages?.run instanceof FrontRuntime ? g.ages.run : g.vast?.front?.rt;
  return rt ? {rt} : {saved: g.vast?.front?.toJSON() ?? blankState()};
}

/** Command. The board's three hooks for a game: the state, the level setter, the warp. @param {object} g */
function boardApi(g) {
  return {
    state: () => { const c = campaignOf(g); return c.rt ? {...c.rt.toJSON(), level: c.rt.level} : {...c.saved, level: c.saved.level ?? "soldier"}; },
    setLevel: id => { const c = campaignOf(g); if (c.rt) c.rt.setLevel(id); else g.vast.front.setSavedLevel(id); },
    go: id => g.vignettes.visit(`front:${id}`, {bestTime: true}).then(text => g.say?.(text)),
  };
}

/** Command. Registers `/front`. @param {import("../commands.js").CommandRegistry} registry */
export function registerFrontCommands(registry) {
  const ids = MISSIONS.map(m => m.id);
  registry.register({name: "front", usage: "/front [level <name>|go <mission>|stats]", help: "The Front's mission board: pick a mission and a difficulty, and see your best scores.",
    run: (g, args) => {
      const api = boardApi(g), [word, arg] = args;
      if (!word) { import("../../aviary/javascript/escape.js").then(m => openBoard(g, api, m.escapeLayer)); return undefined; } // loaded here: the module needs a browser window
      if (word === "level") {
        if (!LEVELS.some(l => l.id === arg)) throw new CommandError(`Use: /front level <${LEVELS.map(l => l.id).join("|")}>`);
        api.setLevel(arg); return `Difficulty: ${LEVELS.find(l => l.id === arg).name}.`;
      }
      if (word === "go") {
        if (!ids.includes(arg)) throw new CommandError(`Use: /front go <${ids.join("|")}>`);
        api.go(arg); return undefined;
      }
      if (word === "stats") { const rows = boardRows(api.state()), t = boardTotals(rows); return [...rows.map(r => `${r.index + 1}. ${r.name}: ${r.best ? `${r.best.score} (${r.best.rank})` : r.done ? "done" : r.step ? progressText(r) : "-"}`), `Missions done ${t.done} of ${t.missions}, steps ${t.steps} of ${t.allSteps}`]; }
      throw new CommandError("Use: /front [level <name>|go <mission>|stats]");
    },
    complete: (g, index, prefix, args) => index === 0 ? ["level", "go", "stats"] : index === 1 ? (args[0] === "level" ? LEVELS.map(l => l.id) : args[0] === "go" ? ids : []) : []});
}
