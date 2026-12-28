/**
 * The controller: owns the Game, the Renderer and the Sound, runs the frame loop, turns keys and pointer drags into game
 * actions, and mirrors the game into reactive `hud` state for the Svelte bars and dialogs.
 */
import {Game} from "../game/game.js";
import {draftChoice} from "../game/ai.js";
import {weaponById} from "../game/weapons/index.js";
import {Renderer} from "../view/render.js";
import {Sound} from "../view/audio.js";
import {createRegistry} from "../aviary/javascript/commands.js";
import {loadSettings, saveSettings} from "./store.js";
import {saveTextFile, loadTextFile, parseSaved, wrapSaved} from "./files.js";
import {DEMOS, DEFAULT_SETUP} from "./demos.js";
import {PUZZLES} from "../game/puzzles.js";

const HUD_EVERY = 3;              // frames between HUD refreshes (about 20 per second)
const AI_PICK_DELAY = 0.45;       // seconds between an AI's picks in the draft, so players can follow it
const BANNER_TIME = 1.6;          // seconds a banner stays
const RESULT_DELAY = 1.3;         // seconds between the last blast and the result dialog
const TOAST_TIME = 3.5;
const POWER_DRAG_PX = 2.2;        // world pixels of drag per power point (100 power = 220 px)
const FINE_STEP = 1;              // angle and power change of a plain arrow key
const COARSE_STEP = 5;            // ... with Shift
const STEER_KEYS = ["W", "S", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];  // keys that steer a guided shell while it flies
const REPLAY_SPEED = 0.6;         // replay plays a little slower than real time
const DOUBLE_CLICK_TIME = 500;    // ms: a second press this soon after the first belongs to a double click
const PAN_BUTTONS = [1, 2];       // middle and right mouse buttons pan the view

const params = new URLSearchParams(location.search);

/** Pure function. A short readable timer: seconds as "m:ss" or just seconds. @example clock(75) // "1:15" */
export const clock = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : String(Math.max(0, Math.ceil(s))));

/** Pure function. The empty HUD. */
function emptyHud() {
  return {
    phase: "idle", mode: "match", round: 0, rounds: 0, wind: 0, windMax: 1, timeLeft: 0, timer: 0, cur: 0, players: [], me: null, human: false,
    attract: false, replaying: false, canUndo: false, canRedo: false, canReplay: false, puzzle: null, draft: null, result: null, theme: "hills",
    status: "", busy: false,
  };
}

/**
 * Command. After a mouse click on a plain bar button or a menu row, takes the focus off it. Space is Fire: while a
 * button keeps the focus, Space would press that button again (and the kit's shortcuts leave Space alone on a focused
 * button). Keyboard users keep their focus: a keyboard-made click has `detail` 0. A menu's own trigger keeps it too, since
 * the menu closes when focus leaves.
 *
 * @param {MouseEvent} e
 */
function releaseFocus(e) {
  if (!e.detail || !e.target.closest?.("button.theme-control:not(.dd-trigger), .dd-menu")) return;
  setTimeout(() => { const now = document.activeElement; if (now?.matches?.("button")) now.blur(); }, 0);  // after the menu has given the focus back to its trigger; only a button: a field the click just focused (the palette's search) keeps it
}

export class Controller {
  settings = $state(loadSettings());
  hud = $state(emptyHud());
  dialog = $state(null);
  banner = $state(null);
  toast = $state(null);
  setup = $state(structuredClone(DEFAULT_SETUP));
  puzzleIndex = $state(0);
  paletteOpen = $state(false);
  weaponPick = $state(null);

  /** Command. Creates the controller; call `attach` once the canvas exists. */
  constructor() {
    this.game = null; this.renderer = null; this.sound = new Sound(); this.frame = 0; this.hudKey = ""; this.last = 0;
    this.speed = Number(params.get("speed") ?? 1); this.instant = params.get("fast") === "1";
    this.draftClock = 0; this.bannerTimer = 0; this.toastTimer = 0; this.resultTimer = -1; this.replay = null; this.afterSnap = null;
    this.keys = new Set(); this.drag = null; this.preAim = null; this.lastDown = -Infinity; this.attract = false; this.commands = createRegistry(); this.puzzleCfg = null;
    this.registerCommands();
    this.sound.setVolume(this.settings.volume, this.settings.muted);
  }

  // ---------------------------------------------------------------- lifecycle

  /**
   * Command. Connects to the canvas, starts the frame loop and the keyboard. Returns a cleanup function.
   *
   * @param {HTMLCanvasElement} canvas
   * @returns {() => void}
   */
  attach(canvas) {
    this.canvas = canvas; this.renderer = new Renderer(canvas, (e) => this.onEvent(e));
    let raf = 0;
    const loop = (ts) => { raf = requestAnimationFrame(loop); this.tick(ts / 1000); };
    raf = requestAnimationFrame(loop);
    const prime = () => { this.sound.prime(); };
    const down = (e) => this.keyDown(e), up = (e) => this.keyUp(e);
    addEventListener("pointerdown", prime); addEventListener("keydown", prime);
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", () => this.keys.clear());
    addEventListener("click", releaseFocus);
    const stopListening = this.commands.listen(() => this.context);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointerdown", prime); removeEventListener("keydown", prime); removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("click", releaseFocus); stopListening(); };
  }

  /** Command. Applies the saved or URL theme and family to the page. */
  applyTheme() { Object.assign(document.documentElement.dataset, {family: this.settings.family, theme: this.settings.theme}); }

  /** Command. Saves the settings and pushes them to the page and sound. */
  commitSettings() { saveSettings($state.snapshot(this.settings)); this.applyTheme(); this.sound.setVolume(this.settings.volume, this.settings.muted); }

  /** Command. Shows a short message in the corner. */
  say(text) { this.toast = text; this.toastTimer = TOAST_TIME; }

  // ---------------------------------------------------------------- games

  /**
   * Command. Starts a game from a config. `attract` runs it without a human (the start screen's background).
   *
   * @param {object} cfg
   * @param {{attract?: boolean}} [o]
   */
  newGame(cfg, o = {}) {
    this.attract = Boolean(o.attract); this.replay = null; this.afterSnap = null; this.resultTimer = -1; this.draftClock = 0; this.banner = null;
    const g = new Game(cfg, {instant: this.instant});
    g.start(); this.setGame(g);
  }

  /** Command. Makes `g` the game being played and drawn. */
  setGame(g) {
    this.game = g; this.hudKey = "";
    if (this.renderer) this.renderer.setGame(g);
    this.syncHud();
    if (g.phase === "draft" && !this.attract) this.dialog = "draft";
  }

  /** Command. Starts a demo by id. */
  startDemo(id) {
    const demo = DEMOS.find((d) => d.id === id);
    if (!demo) throw new Error("Unknown demo: " + id);
    this.closeDialog();
    if (id === "puzzles") { this.dialog = "puzzles"; return; }
    this.newGame(structuredClone(demo.cfg), {attract: id === "attract"});
  }

  /** Command. Starts the puzzle with this index. */
  startPuzzle(index) {
    const pz = PUZZLES[index];
    if (!pz) throw new Error("Unknown puzzle: " + index);
    this.puzzleIndex = index; this.closeDialog();
    this.newGame({mode: "puzzle", seed: pz.id, theme: pz.theme, timer: 0, draft: false, hp: 100, fuel: 120, wind: "normal", puzzle: pz, players: [{name: "You", color: "ice", ai: null}]});
  }

  /** Command. Starts a match from the New match dialog's settings. */
  startMatch() {
    this.closeDialog();
    const cfg = $state.snapshot(this.setup);
    this.newGame(cfg);
  }

  /** Command. Restarts the current round's setup from the same config (a fresh game with the same settings). */
  restart() {
    const g = this.game;
    if (!g) return;
    this.closeDialog();
    if (g.cfg.mode === "puzzle") this.startPuzzle(this.puzzleIndex);
    else this.newGame(structuredClone(g.cfg), {attract: this.attract});
  }

  /** Command. Goes to the start screen with the background match running. */
  toStart() { this.newGame(structuredClone(DEMOS.find((d) => d.id === "attract").cfg), {attract: true}); this.dialog = "start"; }

  // ---------------------------------------------------------------- dialogs

  /** Command. Opens a dialog by name (start, setup, draft, results, weapons, settings, help, puzzles). */
  openDialog(name) { this.dialog = name; }

  /** Command. Closes the open dialog. */
  closeDialog() { this.dialog = null; }

  /**
   * Query. True while a dialog covers the game: the game waits. Not for the attract match behind the start screen, and not for
   * the draft dialog: the draft is the game's own phase, and the computer players must keep picking while it is open.
   */
  get paused() { return this.dialog !== null && this.dialog !== "draft" && !(this.attract && this.dialog === "start"); }

  // ---------------------------------------------------------------- the frame loop

  /** Command. One animation frame: advance the game, draw, mirror to the HUD. */
  tick(now) {
    const dt = this.last ? Math.min(now - this.last, 0.1) : 0; this.last = now;
    const g = this.game;
    if (!g || !this.renderer) return;
    this.frame++;
    if (this.dialog === "draft" && g.phase !== "draft") this.dialog = null;  // the draft ended some other way than a pick through the dialog (a loaded game, a test)
    if (this.bannerTimer > 0 && (this.bannerTimer -= dt) <= 0) this.banner = null;
    if (this.toastTimer > 0 && (this.toastTimer -= dt) <= 0) this.toast = null;
    if (!this.paused) {
      const scale = this.replay ? REPLAY_SPEED : this.speed;
      g.input.drive = this.driveInput(); g.input.steer = this.steerInput();
      if (g.phase === "draft") this.stepDraft(g, dt);
      else g.update(dt * scale);
      if (this.replay && g.phase !== "busy") this.endReplay();
      if (g.phase === "roundEnd" || g.phase === "matchEnd") this.stepResult(g, dt);
    }
    this.renderer.frame(this.paused ? 0 : dt, {follow: this.settings.follow, hint: this.settings.hint && g.cfg.hint, shakeScale: this.settings.shake, aimUi: !this.replay});
    if (this.frame % HUD_EVERY === 0) this.syncHud();
  }

  /** Command. In the draft, a computer drafter picks after a short pause. */
  stepDraft(g, dt) {
    const who = g.drafter;
    if (who < 0 || !g.players[who].ai) { this.draftClock = 0; return; }
    this.draftClock += dt;
    if (this.draftClock < AI_PICK_DELAY * (this.instant ? 0 : 1)) return;
    this.draftClock = 0;
    const available = g.draft.pool.filter((id) => !g.players[who].arsenal.includes(id));
    g.draftPick(draftChoice(g, who, available, g.players[who].ai));
    if (g.phase !== "draft") { this.dialog = null; this.syncHud(); }
  }

  /** Command. After the last blast of a round, waits a moment, then opens the result dialog. */
  stepResult(g, dt) {
    if (this.attract) { if (g.phase === "roundEnd") g.nextRound(); return; }
    if (this.dialog === "results") return;
    if (this.resultTimer < 0) this.resultTimer = RESULT_DELAY;
    if ((this.resultTimer -= dt) <= 0) { this.resultTimer = -1; this.dialog = "results"; }
  }

  /** Query. -1, 0 or 1 from the held drive keys (A and D). */
  driveInput() { return (this.keys.has("D") ? 1 : 0) - (this.keys.has("A") ? 1 : 0); }

  /** Query. The direction a guided shell is steered to, from the held keys: x is -1, 0 or 1 (left / right), y is -1, 0 or 1 (up / down). */
  steerInput() {
    const k = this.keys, held = (...names) => names.some((n) => k.has(n));
    return {x: (held("D", "ArrowRight") ? 1 : 0) - (held("A", "ArrowLeft") ? 1 : 0), y: (held("S", "ArrowDown") ? 1 : 0) - (held("W", "ArrowUp") ? 1 : 0)};
  }

  // ---------------------------------------------------------------- the HUD mirror

  /** Query. What the commands registry may ask about the situation. */
  get context() {
    const h = this.hud;
    return {humanAim: h.phase === "aim" && h.human && !h.replaying && this.dialog === null, mode: h.mode, phase: h.phase, replaying: h.replaying, canUndo: h.canUndo, canRedo: h.canRedo, canReplay: h.canReplay, dialog: this.dialog};
  }

  /** Command. Copies the parts of the game the interface shows into `hud`, when they changed. */
  syncHud() {
    const g = this.game;
    if (!g) return;
    const cur = g.tanks[g.cur], human = Boolean(cur && !cur.ai && !cur.dummy) && !this.attract;
    const me = cur ? {
      name: cur.name, color: cur.color, angle: Math.round(cur.angle * 10) / 10, power: Math.round(cur.power * 10) / 10, fuel: Math.round(cur.fuel), maxFuel: cur.maxFuel, sel: cur.sel, hp: Math.round(cur.hp), shield: Math.round(cur.shield),
      weapons: cur.weapons.map((w) => { const def = weaponById(w.id); return {id: w.id, name: def.name, icon: def.icon, left: Number.isFinite(w.left) ? w.left : null, group: def.group}; }),
    } : null;
    const next = {
      phase: g.phase, mode: g.cfg.mode, round: g.round, rounds: g.cfg.rounds, wind: Math.round(g.wind), windMax: 48, timeLeft: Math.ceil(g.turnLeft), timer: g.cfg.timer, cur: g.cur, human,
      attract: this.attract, replaying: Boolean(this.replay), canUndo: Boolean(g.lastShot) && g.cfg.mode !== "match" && g.phase === "aim" && !this.replay, canRedo: Boolean(this.afterSnap) && g.phase === "aim" && !this.replay,
      canReplay: Boolean(g.lastShot) && g.phase === "aim" && !this.replay, theme: g.theme, busy: g.phase === "busy",
      players: g.players.map((p, i) => { const t = g.tanks[i]; return {name: p.name, color: g.colorValue(p.color), score: Math.round(p.score), ai: p.ai, hp: t ? Math.round(t.hp) : 0, maxHp: t ? t.maxHp : 1, shield: t ? Math.round(t.shield) : 0, alive: t ? t.alive : true}; }),
      me, puzzle: g.puzzle ? {...g.puzzle, title: g.cfg.puzzle.title, text: g.cfg.puzzle.text, index: this.puzzleIndex, total: PUZZLES.length, targets: g.tanks.filter((t) => t.dummy).map((t) => t.alive)} : null,
      draft: g.draft ? {drafter: g.drafter, step: g.draft.step, total: g.draft.order.length, pool: g.draft.pool.slice(), unique: g.draft.unique, arsenals: g.players.map((p) => p.arsenal.slice())} : null,
      result: g.result, status: this.statusText(g, cur),
    };
    const key = JSON.stringify(next);
    if (key !== this.hudKey) { this.hudKey = key; Object.assign(this.hud, next); }
  }

  /** Query. One line about what is going on, for the HUD. */
  statusText(g, cur) {
    if (g.phase === "draft") return `${g.players[g.drafter]?.name ?? ""} picks a weapon`;
    if (g.phase === "aim" && cur?.ai && !this.attract) return `${cur.name} is aiming`;
    if (g.phase === "busy") return "Shot in flight";
    return "";
  }

  // ---------------------------------------------------------------- the player's actions

  /** Command. Fires the current weapon. */
  fire() { const g = this.game; if (g && this.hud.human && !this.replay && g.fire()) { this.afterSnap = null; this.syncHud(); } }

  /** Command. Changes the aim by the given amounts. */
  nudge(dAngle, dPower) {
    const g = this.game, t = g?.tanks[g.cur];
    if (!t || !this.hud.human) return;
    g.setAim(dAngle ? t.angle + dAngle : undefined, dPower ? t.power + dPower : undefined); this.syncHud();
  }

  /** Command. Sets the aim to exact values (the number fields). */
  setAim(angle, power) { const g = this.game; if (g && this.hud.human) { g.setAim(angle, power); this.syncHud(); } }

  /** Command. Picks a weapon slot (by index, or a step through the list that skips used ones). */
  selectWeapon(i) { const g = this.game; if (g && this.hud.human) { g.selectWeapon(i); this.syncHud(); } }

  /** Command. Moves the weapon choice by one step, skipping used-up weapons. */
  stepWeapon(delta) {
    const t = this.game?.tanks[this.game.cur];
    if (!t || !this.hud.human) return;
    const n = t.weapons.length;
    for (let k = 1; k <= n; k++) { const i = (t.sel + delta * k + n * k) % n; if (t.weapons[i].left > 0) { this.selectWeapon(i); return; } }
  }

  /** Command. Gives up the turn. */
  skip() { if (this.hud.human && this.game) { this.game.skipTurn(); this.syncHud(); } }

  /** Command. Replays the last shot from the position it was fired. */
  replayLast() {
    const g = this.game;
    if (!g?.lastShot || this.replay) return;
    const copy = Game.restore(g.lastShot.snap, {instant: false, replay: false});
    copy.keepReplay = false;
    copy.replaySteer = g.lastShot.steerLog ?? [];  // a guided shell (Kite) flies the keys the player held the first time
    const t = copy.tanks[copy.cur]; t.ai = null; copy.selectWeapon(t.weapons.findIndex((w) => w.id === g.lastShot.weapon));
    this.replay = {original: g}; this.game = copy; this.renderer.setGame(copy);
    copy.fire();
    this.say("Replay: Esc to stop"); this.syncHud();
  }

  /** Command. Ends a replay and returns to the real game. */
  endReplay() {
    if (!this.replay) return;
    const {original} = this.replay;
    this.replay = null; this.game = original; this.renderer.setGame(original); this.syncHud();
  }

  /** Command. Sandbox and puzzles: takes the last shot back. */
  undoShot() {
    const g = this.game;
    if (!g?.lastShot || g.cfg.mode === "match") return;
    this.afterSnap = {snap: g.snapshot(), lastShot: g.lastShot};  // lastShot is not part of a snapshot, so it travels beside it
    const back = Game.restore(g.lastShot.snap, {instant: this.instant});
    back.lastShot = null; this.setGame(back);
  }

  /** Command. Redoes an undone shot. */
  redoShot() {
    if (!this.afterSnap) return;
    const {snap, lastShot} = this.afterSnap; this.afterSnap = null;
    const again = Game.restore(snap, {instant: this.instant});
    again.lastShot = lastShot; this.setGame(again);
  }

  /** Command. Puzzles: sets the aim and weapon to the puzzle's known answer. */
  showSolution() {
    const g = this.game, sol = g?.cfg.puzzle?.solution;
    if (!sol) return;
    const t = g.tanks[g.cur];
    g.selectWeapon(t.weapons.findIndex((w) => w.id === sol.weapon)); g.setAim(sol.angle, sol.power);
    this.say("Answer set. Press Fire."); this.syncHud();
  }

  // ---------------------------------------------------------------- files

  /** Command. Saves the match (or sandbox) to a file. */
  async saveMatch() {
    const g = this.game;
    if (!g || g.phase === "busy") { this.say("Wait for the shot to end, then save."); return; }
    const result = await saveTextFile("match.penguin.json", wrapSaved("match", g.snapshot()));
    if (result !== "cancelled") this.say(result === "saved" ? "Match saved." : "Match downloaded.");
  }

  /** Command. Loads a match from a file. Reports a bad file instead of failing silently. */
  async loadMatch() {
    const file = await loadTextFile();
    if (!file) return;
    try {
      const snap = parseSaved(file.text, "match");
      let g;
      try { g = Game.restore(snap); } catch (error) { console.error(error); throw new Error("That match file is damaged or from another version."); }
      this.attract = false; this.replay = null; this.afterSnap = null; this.closeDialog();
      const puzzle = PUZZLES.findIndex((p) => p.id === snap.cfg?.puzzle?.id);
      if (puzzle >= 0) this.puzzleIndex = puzzle;  // so the puzzle bar, Retry and the puzzle list name the loaded puzzle
      this.setGame(g); this.say(`Loaded ${file.name}.`);
    } catch (error) { console.error(error); this.say("Could not load: " + error.message); }
  }

  /** Command. Saves the New match settings to a file. */
  async saveSetup() {
    const result = await saveTextFile("setup.penguin.json", wrapSaved("setup", $state.snapshot(this.setup)));
    if (result !== "cancelled") this.say(result === "saved" ? "Setup saved." : "Setup downloaded.");
  }

  /** Command. Loads the New match settings from a file. */
  async loadSetup() {
    const file = await loadTextFile();
    if (!file) return;
    try { this.setup = {...structuredClone(DEFAULT_SETUP), ...parseSaved(file.text, "setup")}; this.say(`Loaded ${file.name}.`); }
    catch (error) { console.error(error); this.say("Could not load: " + error.message); }
  }

  // ---------------------------------------------------------------- events, sound

  /** Command. Plays the sound for a game event and shows banners. */
  onEvent(e) {
    const s = this.sound, x = e.x;
    switch (e.t) {
      case "fire":
        s.play(weaponById(e.weapon).sfx, {x});
        if (e.weapon === "kite" && this.hud.human && !this.replay) this.say("Steer the Kite: arrow keys or W, A, S, D");
        break;
      case "boom": s.play(BOOM_SOUNDS[e.kind] ?? "boom", {x, size: Math.min(1, e.r / 80)}); if (["fire", "tar", "lava"].includes(e.kind)) s.play("ignite", {x}); break;
      case "kill": s.play("kill", {x}); break;
      case "rubber": s.play("boing", {x}); break;
      case "status": s.play({frozen: "freeze", glued: "goo", pied: "splat"}[e.name], {x}); break;
      case "charge": s.play("charge", {x, size: e.time}); break;
      case "dip": this.say("Lucky Dip: " + weaponById(e.weapon).name); break;
      case "teleport": s.play("teleport", {x}); break;
      case "heal": s.play("heal", {x}); break;
      case "shieldHit": s.play("clang", {x}); break;
      case "reflect": s.play("clang", {x}); break;
      case "stick": s.play("thunk", {x}); break;
      case "thud": s.play("thud", {x, size: Math.min(1, e.n / 4000)}); break;
      case "crumble": s.play("crumble"); break;
      case "split": s.play("pop", {x}); break;
      case "sfx": s.play(e.name, {x}); break;
      case "land": if (e.fall > 20) s.play("thunk", {x}); break;
      case "splash": s.play("splat", {x}); break;
      case "spawn": s.play("chime", {x}); break;
      case "pick": s.play("click"); break;
      case "timeout": this.say("Out of time"); break;
      case "round": if (this.game.cfg.mode === "match") this.showBanner(`Round ${e.round}`, this.attract ? "" : `of ${this.game.cfg.rounds}`); break;  // a sandbox or a puzzle has no rounds
      case "turn": this.onTurn(e); break;
      case "roundEnd": case "matchEnd":
        if (e.solved) { this.settings.solved = {...this.settings.solved, [this.game.cfg.puzzle.id]: true}; this.commitSettings(); }
        if (!this.attract) s.play(e.winner === undefined || this.game.players[e.winner]?.ai ? "lose" : "win"); break;
      default: break;
    }
  }

  /** Command. A new turn: a banner with the player's name and a soft tick. */
  onTurn(e) {
    const g = this.game, t = g.tanks[e.tank];
    if (!t || this.attract || g.cfg.mode === "sandbox") return;
    this.sound.play("turn");
    this.showBanner(t.name, t.ai ? "AI turn" : "Your turn", t.color);
  }

  /** Command. Shows a banner over the stage for a moment. */
  showBanner(text, sub = "", color = null) { this.banner = {text, sub, color}; this.bannerTimer = BANNER_TIME; }

  // ---------------------------------------------------------------- keyboard and pointer

  /** Command. Tracks held drive keys. Everything else goes through the command registry. */
  keyDown(e) {
    if (e.target?.closest?.("input, textarea, select, dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (key === "A" || key === "D") { this.keys.add(key); if (this.hud.human && !this.paused) e.preventDefault(); }
    if (STEER_KEYS.includes(key) && this.hud.phase === "busy" && !this.paused) { this.keys.add(key); e.preventDefault(); }  // while a shell is in flight the arrow keys and W / S steer a guided shell
    if (key === "Escape" && this.replay) this.endReplay();
  }

  /** Command. Releases a drive key. */
  keyUp(e) { const key = e.key.length === 1 ? e.key.toUpperCase() : e.key; this.keys.delete(key); }

  /** Command. A press on the stage: starts aiming (primary button) or panning (middle/right button). */
  pointerDown(e) {
    this.sound.prime();
    if (PAN_BUTTONS.includes(e.button) || (e.shiftKey && this.renderer.cam.zoom > 1)) { this.drag = {pan: true, x: e.clientX, y: e.clientY}; this.canvas.setPointerCapture(e.pointerId); return; }
    if (e.button !== 0 || !this.hud.human || this.hud.phase !== "aim" || this.paused) return;
    const t = this.game.tanks[this.game.cur];
    if (e.timeStamp - this.lastDown > DOUBLE_CLICK_TIME) this.preAim = {tank: this.game.cur, angle: t.angle, power: t.power};  // a double click resets the view and gives this aim back (a pointer event carries no click count, so the time says which click this is)
    this.lastDown = e.timeStamp;
    this.drag = {aim: true}; this.canvas.setPointerCapture(e.pointerId); this.pointerMove(e);
  }

  /** Command. Double click on the stage: back to the whole-world view, and the aim the first click changed comes back. */
  doubleClick() {
    this.renderer.resetView();
    const g = this.game, pre = this.preAim;
    if (pre && this.hud.human && g.phase === "aim" && g.cur === pre.tank) { g.setAim(pre.angle, pre.power); this.syncHud(); }
  }

  /** Command. Drag: sets angle and power from the pointer's position relative to the barrel, or pans. */
  pointerMove(e) {
    if (!this.drag) return;
    if (this.drag.pan) { this.renderer.panBy(e.clientX - this.drag.x, e.clientY - this.drag.y); this.drag.x = e.clientX; this.drag.y = e.clientY; return; }
    const g = this.game, t = g.tanks[g.cur], p = this.renderer.toWorld(e.clientX, e.clientY);
    const dx = p.x - t.x, dy = t.y - 13 - p.y, dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    let angle = Math.atan2(dy, dx) * 180 / Math.PI;
    if (angle < 0) angle = dx >= 0 ? 0 : 180;  // below the barrel: swing to the nearer horizontal
    g.setAim(angle, dist / POWER_DRAG_PX); this.syncHud();
  }

  /** Command. Ends a drag. */
  pointerUp(e) { if (this.drag) { this.canvas.releasePointerCapture?.(e.pointerId); this.drag = null; } }

  /** Command. Wheel zoom about the pointer. */
  wheel(e) { e.preventDefault(); this.renderer.wheel(e.clientX, e.clientY, e.deltaY); }

  // ---------------------------------------------------------------- commands (keys, palette, shortcut bar)

  /** Command. Registers every command once: its key, palette row and shortcut hint come from this list. */
  registerCommands() {
    const aim = (c) => c.humanAim;
    const digits = Array.from({length: 9}, (_, i) => ({id: "weapon-" + (i + 1), label: `Weapon ${i + 1}`, group: "Aim", keys: [String(i + 1)], hint: false, palette: false, when: aim, run: () => this.selectWeapon(i)}));
    this.commands.register(
      {id: "fire", label: "Fire", group: "Aim", icon: "mdi:rocket-launch", keys: ["Space"], aliases: [["Enter"]], when: aim, run: () => this.fire()},
      {id: "angle-left", label: "Aim left", group: "Aim", icon: "mdi:rotate-left", keys: ["ArrowLeft"], hint: "Angle", when: aim, run: () => this.nudge(FINE_STEP, 0)},
      {id: "angle-right", label: "Aim right", group: "Aim", icon: "mdi:rotate-right", keys: ["ArrowRight"], hint: false, when: aim, run: () => this.nudge(-FINE_STEP, 0)},
      {id: "angle-left-big", label: "Aim left, big step", group: "Aim", keys: ["Shift", "ArrowLeft"], hint: false, palette: false, when: aim, run: () => this.nudge(COARSE_STEP, 0)},
      {id: "angle-right-big", label: "Aim right, big step", group: "Aim", keys: ["Shift", "ArrowRight"], hint: false, palette: false, when: aim, run: () => this.nudge(-COARSE_STEP, 0)},
      {id: "power-up", label: "More power", group: "Aim", icon: "mdi:arrow-up-bold", keys: ["ArrowUp"], hint: "Power", when: aim, run: () => this.nudge(0, FINE_STEP)},
      {id: "power-down", label: "Less power", group: "Aim", icon: "mdi:arrow-down-bold", keys: ["ArrowDown"], hint: false, when: aim, run: () => this.nudge(0, -FINE_STEP)},
      {id: "power-up-big", label: "More power, big step", group: "Aim", keys: ["Shift", "ArrowUp"], hint: false, palette: false, when: aim, run: () => this.nudge(0, COARSE_STEP)},
      {id: "power-down-big", label: "Less power, big step", group: "Aim", keys: ["Shift", "ArrowDown"], hint: false, palette: false, when: aim, run: () => this.nudge(0, -COARSE_STEP)},
      {id: "drive", label: "Drive", group: "Aim", keys: ["A"], native: true, hint: "Drive", when: aim},
      {id: "weapon-next", label: "Next weapon", group: "Aim", icon: "mdi:chevron-right", keys: ["E"], hint: "Weapon", when: aim, run: () => this.stepWeapon(1)},
      {id: "weapon-prev", label: "Previous weapon", group: "Aim", icon: "mdi:chevron-left", keys: ["Q"], hint: false, when: aim, run: () => this.stepWeapon(-1)},
      ...digits,
      {id: "skip", label: "Pass turn", group: "Aim", icon: "mdi:skip-next", keys: ["P"], hint: "Pass", when: aim, run: () => this.skip()},
      {id: "hint", label: "Trajectory hint", group: "View", icon: "mdi:chart-bell-curve", keys: ["T"], hint: "Hint", state: () => this.settings.hint, run: () => { if (this.game?.cfg.hint === false) { this.say("Hints are off in this match."); return; } this.settings.hint = !this.settings.hint; this.commitSettings(); }},
      {id: "follow", label: "Follow the shot", group: "View", icon: "mdi:camera-control", keys: ["F"], hint: false, state: () => this.settings.follow, run: () => { this.settings.follow = !this.settings.follow; this.commitSettings(); }},
      {id: "reset-view", label: "Reset view", group: "View", icon: "mdi:fit-to-screen", keys: ["0"], hint: false, run: () => this.renderer.resetView()},
      {id: "zoom", label: "Zoom", keys: ["Wheel"], native: true, group: "View"},
      {id: "mute", label: "Sound", group: "View", icon: "mdi:volume-high", keys: ["M"], hint: false, state: (c) => !this.settings.muted, run: () => { this.settings.muted = !this.settings.muted; this.commitSettings(); }},
      {id: "theme", label: "Toggle light / dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], hint: false, state: () => (this.settings.theme === "dark" ? "Dark" : "Light"), run: () => { this.settings.theme = this.settings.theme === "dark" ? "light" : "dark"; this.commitSettings(); }},
      {id: "replay", label: "Replay last shot", group: "Match", icon: "mdi:replay", keys: ["R"], hint: "Replay", enabled: (c) => c.canReplay, run: () => this.replayLast()},
      {id: "undo", label: "Undo shot", group: "Match", icon: "mdi:undo", keys: ["Mod", "Z"], hint: false, enabled: (c) => c.canUndo, run: () => this.undoShot()},
      {id: "redo", label: "Redo shot", group: "Match", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], hint: false, enabled: (c) => c.canRedo, run: () => this.redoShot()},
      {id: "new-match", label: "New match", group: "Match", icon: "mdi:plus-box", keys: ["N"], hint: false, run: () => this.openDialog("setup")},
      {id: "save", label: "Save match", group: "Match", icon: "mdi:content-save", keys: ["Mod", "S"], hint: false, run: () => this.saveMatch()},
      {id: "load", label: "Load match", group: "Match", icon: "mdi:folder-open", keys: ["Mod", "O"], hint: false, run: () => this.loadMatch()},
      {id: "restart", label: "Restart", group: "Match", icon: "mdi:restart", run: () => this.restart()},
      {id: "weapons", label: "Weapon list", group: "Match", icon: "mdi:bomb", keys: ["B"], hint: false, run: () => this.openDialog("weapons")},
      {id: "settings", label: "Settings", group: "View", icon: "mdi:cog", run: () => this.openDialog("settings")},
      {id: "help", label: "Help", group: "View", icon: "mdi:help-circle-outline", keys: ["H"], aliases: [["?"]], hint: false, run: () => this.openDialog("help")},
      ...DEMOS.filter((d) => !d.hidden).map((d) => ({id: "demo-" + d.id, label: d.label, group: "Demos", icon: d.icon, run: () => this.startDemo(d.id)})),
    );
  }
}

/** Which sound a blast kind makes (anything else is the plain boom). */
const BOOM_SOUNDS = {pop: "pop", zap: "crack", plasma: "zap", dirt: "thud", splat: "splat", confetti: "pop", snow: "pop", warp: "teleport", smoke: "thud", tar: "ignite", lava: "sizzle", acid: "sizzle", ice: "freeze", water: "splash", goo: "squelch", cream: "splat", wind: "gust", rock: "boom", rubber: "boing"};

