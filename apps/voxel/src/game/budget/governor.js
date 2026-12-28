/**
 * The memory governor: keeps what the page holds (the ledger, ledger.js) under a budget (limits.js) by stepping down through the tiers (tiers.js) before the limit, and tells the player
 * what it did. It owns no memory itself: it reads the ledger once a second, decides a tier, and asks the owners to hold less (applySettings for the picture and view, the world for workers and
 * mesh copies, the planner and assembly workers, the audio bank). A device with no budget (a desktop with the Memory budget on Auto) is never touched: the governor does nothing there.
 *
 * A session the OS killed (crashguard.js boot mark) starts at a safer tier and says so once. When the last tier is full and the page is still over its budget, the governor saves a copy
 * (autosave.js), says so and stops asking for new land (world.pausedUntil) instead of going on until the tab dies.
 */
import {Ledger, ledgerLine} from "./ledger.js";
import {declareSources} from "./sources.js";
import {MIB, SOFT_FRACTION, budgetBytes, phoneClass} from "./limits.js";
import {TIERS, LAST_TIER, PHONE_FLOOR_TIER, effective, nextState, maxPixelRatio} from "./tiers.js";
import {beginRun, markRun} from "../crashguard.js";

/** Seconds between two looks at the ledger. */
const LOOK_EVERY_S = 1;
/** Seconds between two writes of the boot mark while playing (the pressure in it decides whether a kill in the background counts). */
const MARK_EVERY_S = 10;

/**
 * Pure function. The caps that differ between two tiers, as plain words for the readout and the notice.
 *
 * @param {object} tier - a TIERS entry
 * @returns {string[]}
 *
 * @example degradedWords(TIERS[0]) // []
 * @example degradedWords(TIERS[2]) // ["2 world workers", "no shadows, rays or reflections", "no volumetric clouds", "less rain and snow"]
 * @example degradedWords(TIERS[3]).includes("view 3 columns") // true
 */
export function degradedWords(tier) {
  const full = TIERS[0], words = [];
  if (tier.workers < full.workers) words.push(`${tier.workers} world worker${tier.workers === 1 ? "" : "s"}`);
  if (tier.graphics < full.graphics || tier.shadows < full.shadows) words.push("no shadows, rays or reflections");
  if (!tier.clouds) words.push("no volumetric clouds");
  if (tier.pixelRatio < full.pixelRatio) words.push(`picture at most ${tier.pixelRatio} pixels per point`);
  if (tier.view < full.view) words.push(`view ${tier.view} columns`);
  if (tier.far < full.far) words.push(`far view ${tier.far} blocks`);
  if (!tier.particles) words.push("no particles");
  if (tier.weather < full.weather) words.push(tier.weather === 0 ? "no rain or snow" : "less rain and snow");
  return words;
}

export class MemoryGovernor {
  /**
   * @param {import("../game.js").Game} game
   * @param {{storage?: Storage, env?: object}} [options] - the boot mark's storage (tests pass a stand-in) and the device fields phoneClass reads
   */
  constructor(game, {storage = localStorage, env = null} = {}) {
    this.game = game;
    this.storage = storage;
    this.phone = phoneClass(env ?? {userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints, coarse: matchMedia("(pointer: coarse)").matches, hover: matchMedia("(any-hover: hover)").matches});
    this.ledger = new Ledger();
    declareSources(this.ledger, game);
    const base = this.phone ? PHONE_FLOOR_TIER : 0, boot = beginRun(storage, base, LAST_TIER);
    /** The lowest tier this run goes down to: the device's, or higher after a killed run. */
    this.floor = boot.floor;
    /** Whether the last run was killed (the player is told once, when the first world is up: `bootNotice`). */
    this.killedBefore = boot.killed;
    this.state = {tier: this.floor, over: 0, under: 0, since: 0, full: 0, refusing: false};
    this.timer = 0; this.markTimer = 0;
    this.last = null; this.contextLost = false;
    this.cache = {settings: null, tier: -1, result: null};
    this.refusedBefore = false;
    this.listen();
  }

  /** Query. The caps of the tier now. */
  get caps() { return TIERS[this.state.tier]; }

  /** Query. The tier now. */
  get tier() { return this.state.tier; }

  /** Query. The budget in bytes now (Settings "Memory budget", or the device's own; Infinity for none). */
  get budget() { return budgetBytes(this.game.settings.memoryBudgetMiB ?? 0, this.phone); }

  /** Query. The largest pixel ratio the drawing buffer may have: the tier's cap, and what the budget leaves for the buffer on this screen (tiers.js maxPixelRatio). */
  pixelRatioLimit() {
    const g = this.game, budget = this.budget;
    return Math.min(this.caps.pixelRatio, maxPixelRatio(budget, g.canvas.clientWidth || innerWidth, g.canvas.clientHeight || innerHeight));
  }

  /** Query. The player's settings with the tier's caps applied (cached until the settings or the tier change). */
  effective(settings) {
    const c = this.cache;
    if (c.settings !== settings || c.tier !== this.state.tier) this.cache = {settings, tier: this.state.tier, result: effective(settings, this.caps)};
    return this.cache.result;
  }

  /** Query (calls every reader of the ledger). The ledger now with the budget and the tier. */
  snapshot() {
    const snap = this.ledger.snapshot(), budget = this.budget;
    return {...snap, budget, tier: this.state.tier, tierName: this.caps.name, pressure: Number.isFinite(budget) ? snap.total / budget : 0, refusing: this.state.refusing, contextLost: this.contextLost, killedBefore: this.killedBefore};
  }

  /** Query. The Memory line: the total against the budget and each category, then what was lowered. */
  line() {
    const snap = this.last ?? this.snapshot(), words = degradedWords(this.caps);
    return ledgerLine(snap, snap.budget, snap.tierName) + (words.length ? `. Lowered: ${words.join(", ")}` : "");
  }

  /**
   * Command. Once per frame: looks at the ledger every LOOK_EVERY_S, steps the tier and applies a change. Does nothing without a budget.
   * @param {number} dt - the frame's real time, seconds
   */
  update(dt) {
    this.timer += dt; this.markTimer += dt;
    if (this.timer < LOOK_EVERY_S) return;
    const elapsed = this.timer; this.timer = 0;
    if (!Number.isFinite(this.budget)) return;
    const snap = this.last = this.snapshot(), was = this.state.tier;
    this.state = nextState(this.state, snap.pressure, elapsed, this.floor, {soft: SOFT_FRACTION});
    if (this.state.tier !== was) this.changed(was, snap);
    if (this.state.refusing !== this.refusedBefore) this.refuse(this.state.refusing);
    if (this.markTimer >= MARK_EVERY_S) { this.markTimer = 0; markRun(this.storage, document.visibilityState === "hidden" ? "hidden" : "running", this.state.tier, snap.pressure); }
  }

  /** Command. The tier changed: applies it everywhere and tells the player and the console, in words. */
  changed(was, snap) {
    const now = this.state.tier, down = now > was, words = degradedWords(this.caps), fresh = words.filter(w => !degradedWords(TIERS[was]).includes(w));
    console.info(`Memory governor: tier ${TIERS[was].name} -> ${TIERS[now].name} at ${(snap.pressure * 100).toFixed(0)} % of the budget (${(snap.total / MIB).toFixed(0)} MiB of ${(snap.budget / MIB).toFixed(0)}). Lowered: ${words.join(", ") || "nothing"}.`);
    this.apply();
    if (down) this.game.say(`Memory is getting full, so the game lowered ${fresh.join(", ") || "its caches"}. Settings, Memory shows what changed.`);
    else this.game.say("Memory is free again: the picture is back.");
  }

  /** Command. Asks every owner to hold what the tier allows. Safe to call again. */
  apply() {
    const g = this.game, c = this.caps;
    g.applySettings();
    g.audio.setSampleIdle(c.audioIdleSeconds);
    g.assemblies?.mesher.trim(c.assemblyWorkers);
    if (g.world) {
      g.world.governorCap = c.workers; g.world.keepRing = c.keepRing; g.world.scout.setIdle(c.plannerIdleMs);
      g.world.evictLayers(c.keepRing);
    }
  }

  /** Command. A world just started: gives it the tier's caps and, once, tells the player their last run was killed. */
  worldStarted() {
    this.state = {...this.state, tier: this.floor, over: 0, under: 0, since: 0, full: 0, refusing: false}; this.refusedBefore = false; // a new world has none of the old one's memory: start from the floor, climb again if it needs to
    this.apply();
    if (this.killedBefore) {
      this.killedBefore = false;
      this.game.say(`The browser closed the game last time, most likely because it ran out of memory. It starts lighter now (${degradedWords(this.caps).join(", ") || "smaller caches"}). Settings, Memory shows what changed.`);
    }
  }

  /** Command. At the last tier and still over the budget: saves a copy, says so, and stops asking for new land (or starts again when it is below). */
  refuse(on) {
    this.refusedBefore = on;
    const w = this.game.world;
    if (w) w.pausedUntil = on ? Infinity : 0;
    if (!on) { this.game.say("Memory is free again: new land loads again."); return; }
    this.game.autosave?.now("memory");
    this.game.say("Memory is full. New land stops loading and a copy of the world was saved. Leave a world or reload the page to free memory.");
  }

  /** Command. The browser took the graphics context (lost) or gave it back (restored): both are memory pressure, so one tier down at once; the world is saved. */
  contextEvent(kind) {
    this.contextLost = kind === "lost";
    if (kind === "lost") {
      console.warn("Memory governor: the browser took the graphics context away; saving and stepping down one tier.");
      this.game.autosave?.now("context lost");
      this.game.say("The browser took back the graphics memory. A copy was saved; the picture comes back in a moment.");
      const was = this.state.tier;
      this.floor = Math.min(LAST_TIER, Math.max(this.floor, was + 1)); this.state = {...this.state, tier: this.floor, over: 0, since: 0};
      this.apply();
    } else {
      this.game.say("The graphics are back.");
      this.game.resize();
    }
  }

  /** Command. Wires what the page can tell: the boot mark follows hidden, visible and pagehide; the renderer reports the GL context. */
  listen() {
    const mark = state => markRun(this.storage, state, this.state.tier, this.last?.pressure ?? 0);
    document.addEventListener("visibilitychange", () => { mark(document.visibilityState === "hidden" ? "hidden" : "running"); if (document.visibilityState === "hidden") this.game.autosave?.now("hidden"); });
    addEventListener("pagehide", () => mark("closed"));
    addEventListener("pageshow", () => mark("running")); // back from the back/forward cache
    this.game.renderer.onContext = kind => this.contextEvent(kind);
  }
}
