/**
 * The Frontier's debug panel, hidden until the corner button or F8 opens it: pause and time speed, a jump of N years, an inspector for one
 * town (stock, prices, jobs, bounties) and the live feed of the sim's events. Plain DOM over the canvas, left side. It only reads the
 * runtime's state and calls its `setSpeed` and `jump`; the sim stays the one source of truth.
 * Every number here is invented, not approved by owner.
 */
import {calendar, SPEEDS} from "./calendar.js";

/** Seconds between refreshes of the open panel (the text is rebuilt from the latest state). */
const REFRESH_SECONDS = 0.5;
/** Event lines the feed shows (the runtime keeps all of them; the feed only shows the newest so the panel stays readable). */
const FEED_LINES = 24;
/** Left and top offsets (pixels) under the top bar, the panel's layer over the canvas, and its width in characters. */
const LEFT_PX = 8, TOP_PX = 56, LAYER = 6, WIDTH_CH = 54;
/** Years the jump box starts with. */
const DEFAULT_JUMP_YEARS = 10;
const BOX_CSS = "background:var(--surface, rgba(16,18,24,0.92));border:1px solid var(--line, #5a6070);color:var(--text, #e8e8e8);font:inherit;padding:2px 8px;";

/** Command. Makes an element with a style string and text. */
const el = (tag, css = "", text = "") => Object.assign(document.createElement(tag), {textContent: text, style: css});

/**
 * Pure function. The inspector's text for one town: facts, jobs, stock with prices, bounties.
 * @param {object} t - snapshot town
 * @returns {string}
 * @example inspectText({name: "A", stage: "town", pop: 40, treasury: 100.4, jobs: {farmer: 8}, stock: {grain: 50.2}, price: {grain: 0.98}, bounties: [{text: "Builders wanted", reward: 20}]})
 *   // "A, town, 40 people, treasury 100\njobs: farmer 8\ngrain 50 at 0.98\nbounty: Builders wanted (20 coin)"
 */
export function inspectText(t) {
  const jobs = Object.entries(t.jobs).map(([j, n]) => `${j} ${n}`).join(", ") || "none";
  const stock = Object.keys(t.stock).map(g => `${g} ${Math.floor(t.stock[g])} at ${t.price[g].toFixed(2)}`);
  const bounties = t.bounties.map(b => `bounty: ${b.text} (${Math.round(b.reward)} coin)`);
  return [`${t.name}, ${t.stage}, ${t.pop} people, treasury ${Math.round(t.treasury)}`, `jobs: ${jobs}`, ...stock, ...bounties].join("\n");
}

/**
 * Pure function. One feed line for an event.
 * @param {{day: number, text: string}} e @param {number} daysPerYear
 * @returns {string}
 * @example eventLine({day: 1199, text: "Greta Holt of Swanstrand died (old age)"}, 12) // "Y99 d12  Greta Holt of Swanstrand died (old age)"
 */
export function eventLine(e, daysPerYear) {
  const c = calendar(e.day, daysPerYear);
  return `Y${c.year} d${c.dayOfYear}  ${e.text}`;
}

export class FrontierPanel {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.rt = rt; this.clock = 0; this.town = 0; this.open = false;
    const host = rt.g.canvas.parentElement ?? document.body;
    this.root = el("div", `position:absolute;left:${LEFT_PX}px;top:${TOP_PX}px;z-index:${LAYER};display:none;flex-direction:column;gap:4px;width:${WIDTH_CH}ch;max-width:min(60vw, calc(100vw - ${2 * LEFT_PX}px));font-size:var(--font-size-small, 13px);`);
    const speeds = el("div", "display:flex;gap:4px;flex-wrap:wrap;");
    this.buttons = new Map();
    for (const s of [0, ...SPEEDS]) {
      const b = el("button", BOX_CSS + "cursor:pointer;", s === 0 ? "Pause" : `x${s}`);
      b.type = "button"; b.onclick = () => rt.setSpeed(s);
      this.buttons.set(s, b); speeds.appendChild(b);
    }
    const jump = el("div", "display:flex;gap:4px;align-items:center;");
    this.years = Object.assign(el("input", BOX_CSS + "width:8ch;"), {type: "number", value: DEFAULT_JUMP_YEARS, min: 0});
    const go = el("button", BOX_CSS + "cursor:pointer;", "Jump years"); go.type = "button";
    go.onclick = () => rt.jump(Number(this.years.value));
    jump.append(this.years, go);
    this.select = el("select", BOX_CSS);
    this.select.onchange = () => { this.town = Number(this.select.value); this.refresh(); };
    this.inspect = el("div", BOX_CSS + "white-space:pre;overflow:auto;max-height:22vh;");
    this.feed = el("div", BOX_CSS + "white-space:pre-wrap;overflow:auto;max-height:22vh;");
    this.root.append(speeds, jump, this.select, this.inspect, this.feed);
    host.appendChild(this.root);
    this.onKey = e => { if (e.key === "F8") { e.preventDefault(); this.toggle(); } };
    window.addEventListener("keydown", this.onKey);
  }

  /** Command. Opens or closes the panel. */
  toggle() { this.open = !this.open; this.root.style.display = this.open ? "flex" : "none"; if (this.open) this.refresh(); }

  /** Command. Rebuilds the panel's text from the runtime's latest state. */
  refresh() {
    const snap = this.rt.state?.snap;
    if (!snap) return;
    if (this.select.options.length !== snap.towns.length) {
      this.select.replaceChildren(...snap.towns.map(t => Object.assign(el("option", "", t.name), {value: t.id})));
      this.select.value = this.town;
    }
    for (const [s, b] of this.buttons) b.style.outline = s === this.rt.speed ? "2px solid var(--accent, #c8a96a)" : "none";
    this.inspect.textContent = inspectText(snap.towns[this.town]);
    this.feed.textContent = this.rt.events.slice(-FEED_LINES).reverse().map(e => eventLine(e, snap.daysPerYear)).join("\n");
  }

  /** Command. Refreshes the open panel at most every REFRESH_SECONDS. @param {number} dt */
  update(dt) {
    if (!this.open) return;
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = REFRESH_SECONDS;
    this.refresh();
  }

  /** Command. Removes the panel and its key listener. */
  dispose() { window.removeEventListener("keydown", this.onKey); this.root.remove(); }
}
