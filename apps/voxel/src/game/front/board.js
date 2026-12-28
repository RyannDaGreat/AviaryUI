/**
 * The mission board and the score card of the Front, plain DOM over the canvas like the mission panel (hud.js).
 *  - The board (`/front`): the four difficulty levels (difficulty.js) and the six-plus missions with their state, best score and rank, and a Go button for each (a warp to its start line).
 *  - The score card: shown when a mission ends, for CARD_SECONDS: soldiers down, time against par, deaths, score and the rank letter.
 * The rows are made by pure functions (`boardRows`, `cardLines`) so the numbers are tested without a page.
 */
import {MISSIONS} from "./route.js";
import {LEVELS} from "./difficulty.js";
import {parSeconds, clock} from "./score.js";
import {GUN_UNLOCKS} from "./armory.js";
import {ITEM, items} from "../items.js";

/** Seconds of game time a score card stays on screen. */
export const CARD_SECONDS = 14;

/** The acts of the campaign: a heading above the mission with this index (route.js order). */
export const ACTS = [{first: 0, name: "Act I: The Landing"}, {first: 6, name: "Act II: The Jungle Front"}, {first: 11, name: "Act III: The Long Road"}, {first: 17, name: "Act IV: The Last Camps"}];

/**
 * Pure function. The rows of the board from a campaign state: each with its act heading (on the first mission of an act), how far its steps have come (`step` of `steps`: all of them when the mission
 * is done) and the Armory gun it unlocks.
 * @param {{done?: string[], steps?: object, scores?: object}} state
 * @returns {{index: number, id: string, name: string, done: boolean, best: {score: number, rank: string}|null, heading: string|null, step: number, steps: number, unlock: {gun: string, credits: number}|null}[]}
 * @example boardRows({done: ["landing"], scores: {landing: {score: 1800, rank: "A"}}})[0].best.rank // "A"
 * @example boardRows({})[1].done // false
 * @example boardRows({steps: {harrow: 2}})[1].step // 2
 * @example boardRows({done: ["landing"]})[0].step // 3 (a finished mission shows every step)
 * @example boardRows({})[17].unlock // {gun: "suppressed_sniper", credits: 150}
 */
export const boardRows = state => MISSIONS.map((m, index) => {
  const done = !!state.done?.includes(m.id), unlock = GUN_UNLOCKS.find(([id]) => id === m.id);
  return {index, id: m.id, name: m.name, done, best: state.scores?.[m.id] ?? null, heading: ACTS.find(a => a.first === index)?.name ?? null,
    step: done ? m.steps.length : Math.min(m.steps.length, state.steps?.[m.id] ?? 0), steps: m.steps.length, unlock: unlock ? {gun: unlock[1], credits: unlock[2]} : null};
});

/**
 * Pure function. The totals under the board's rows: missions done, steps done of all steps, and the best score added up.
 * @param {ReturnType<typeof boardRows>} rows
 * @example boardTotals(boardRows({done: ["landing"]})) // {done: 1, missions: 20, steps: 3, allSteps: 80, score: 0}
 */
export const boardTotals = rows => ({done: rows.filter(r => r.done).length, missions: rows.length, steps: rows.reduce((t, r) => t + r.step, 0), allSteps: rows.reduce((t, r) => t + r.steps, 0), score: rows.reduce((t, r) => t + (r.best?.score ?? 0), 0)});

/**
 * Pure function. The text of a row's progress: a bar of its steps and the count.
 * @example progressText({step: 2, steps: 4}) // "[##..] 2 of 4 steps"
 * @example progressText({step: 4, steps: 4}) // "[####] 4 of 4 steps"
 */
export const progressText = r => `[${"#".repeat(r.step)}${".".repeat(r.steps - r.step)}] ${r.step} of ${r.steps} steps`;

/**
 * Pure function. The Armory line of a row that unlocks a gun, or null.
 * @example unlockText({done: false, unlock: {gun: "suppressed_sniper", credits: 150}}) // "Armory: Suppressed Sniper, 150 credits (on sale after this mission)"
 * @example unlockText({done: true, unlock: {gun: "suppressed_sniper", credits: 150}}) // "Armory: Suppressed Sniper, 150 credits (on sale now)"
 */
export const unlockText = r => r.unlock && `Armory: ${items[ITEM[r.unlock.gun]].name}, ${r.unlock.credits} credits (${r.done ? "on sale now" : "on sale after this mission"})`;

/**
 * Pure function. The lines of a score card.
 * @param {object} mission @param {{down: number, total: number, seconds: number, deaths: number, score: number, rank: string, level: string}} r
 * @returns {string[]}
 * @example cardLines({id: "x", name: "Test", x0: 0, x1: 300}, {down: 20, total: 25, seconds: 130, deaths: 1, score: 1500, rank: "B", level: "Soldier"})[3] // "Deaths 1"
 */
export const cardLines = (mission, r) => [
  `MISSION COMPLETE: ${mission.name.toUpperCase()}`,
  `Soldiers down ${r.down} of ${r.total}`,
  `Time ${clock(r.seconds)} (par ${clock(parSeconds(mission))})`,
  `Deaths ${r.deaths}`,
  `Score ${r.score} on ${r.level}`,
  `RANK ${r.rank}`,
];

const BOX = "position:absolute;z-index:6;font:inherit;color:var(--text, #e8e8e8);background:var(--surface, rgba(16,18,24,0.92));border:1px solid var(--line, #5a6070);padding:var(--space-3, 12px);line-height:1.4;font-size:var(--font-size-small, 13px);";

/** Command. Shows a score card (the caller removes it after CARD_SECONDS of game time). @param {object} g - the game @param {object} mission @param {object} result - see cardLines @returns {() => void} removes the card */
export function showCard(g, mission, result) {
  const el = document.createElement("div");
  el.className = "front-card";
  el.style.cssText = `${BOX}left:50%;top:20%;transform:translateX(-50%);pointer-events:none;white-space:pre;text-align:center;`;
  el.textContent = cardLines(mission, result).join("\n");
  (g.canvas.parentElement ?? document.body).appendChild(el);
  return () => el.remove();
}

/**
 * Command. Opens the mission board; closes on Escape or the Close button. Mutates the game's UI state (the pointer is given back while it is open).
 * @param {object} g - the game
 * @param {{state: () => object, setLevel: (id: string) => void, go: (id: string) => void}} api - the campaign state (read again at each redraw), the level setter and the warp
 * @param {Function} escapeLayer - aviary/javascript/escape.js `escapeLayer` (passed in: that module needs a browser window when it loads, and the rows here are tested in node)
 * @returns {() => void} closes the board
 */
export function openBoard(g, api, escapeLayer) {
  const el = document.createElement("div");
  el.className = "front-board";
  el.style.cssText = `${BOX}left:50%;top:50%;transform:translate(-50%,-50%);min-width:min(520px,90vw);max-height:80vh;overflow:auto;pointer-events:auto;`;
  const button = (label, on, active = false) => {
    const b = document.createElement("button");
    b.textContent = label; b.onclick = on;
    b.style.cssText = `font:inherit;cursor:pointer;margin:2px;padding:2px 8px;color:inherit;background:${active ? "var(--accent, #4a6a8a)" : "transparent"};border:1px solid var(--line, #5a6070);`;
    return b;
  };
  let leaveLayer = null;
  const close = () => { el.remove(); leaveLayer?.(); g.setUiOpen(false); };
  const draw = () => {
    const state = api.state();
    el.replaceChildren();
    const title = document.createElement("div"); title.textContent = "THE FRONT: MISSION BOARD"; title.style.fontWeight = "bold"; el.append(title);
    const levels = document.createElement("div"); levels.append("Difficulty ");
    for (const l of LEVELS) levels.append(button(l.name, () => { api.setLevel(l.id); draw(); }, l.id === state.level));
    const blurb = document.createElement("div"); blurb.textContent = LEVELS.find(l => l.id === state.level)?.blurb ?? ""; blurb.style.opacity = "0.8";
    el.append(levels, blurb, document.createElement("hr"));
    const rows = boardRows(state), totals = boardTotals(rows);
    const sum = document.createElement("div"); sum.className = "front-board-totals";
    sum.textContent = `Missions done ${totals.done} of ${totals.missions}. Steps ${totals.steps} of ${totals.allSteps}.${totals.score ? ` Best scores added up: ${totals.score}.` : ""}`;
    el.append(sum);
    for (const r of rows) {
      if (r.heading) { const h = document.createElement("div"); h.textContent = r.heading.toUpperCase(); h.style.cssText = "font-weight:bold;margin-top:var(--space-2, 8px);"; el.append(h); }
      const row = document.createElement("div");
      row.className = "front-board-row";
      row.append(button("Go", () => { close(); api.go(r.id); }));
      row.append(` ${r.index + 1}. ${r.name}${r.done ? "  [done]" : ""}${r.best ? `  best ${r.best.score} (${r.best.rank})` : ""}  ${progressText(r)}`);
      const gun = unlockText(r);
      if (gun) { const d = document.createElement("div"); d.textContent = gun; d.style.cssText = "opacity:0.75;margin-left:var(--space-4, 24px);"; row.append(d); }
      el.append(row);
    }
    el.append(document.createElement("hr"), button("Close", close));
  };
  draw();
  g.setUiOpen(true);
  leaveLayer = escapeLayer(close, "front mission board"); // Escape closes it (aviary/javascript/escape.js)
  (g.canvas.parentElement ?? document.body).appendChild(el);
  return close;
}
