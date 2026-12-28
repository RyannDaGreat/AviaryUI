/**
 * The Studio: the one object that owns the layout, the history, the physics run, the replay, the camera mode and the
 * audio, and the reactive state the Svelte components read. Components call its methods; they hold no logic of their own.
 */
import {emptyDoc, docOf, compile, History, uid, moveItem, rotateItem, itemCenter, validateDoc, tileCount} from "./doc.js";
import {Sim, loadPhysics} from "./sim.js";
import {View} from "./view.js";
import {Sfx} from "./audio.js";
import {Player} from "./player.js";
import {Recorder, centroidOf} from "./recorder.js";
import {PLAYER, DEFAULT_SPACING, SPEEDS, REPLAY_HZ} from "./constants.js";
import {rayTiles} from "./pick.js";
import {TOOL_BY_ID} from "./tools.js";
import {TOOL_PARAMS} from "./generators.js";
import {DEMOS} from "./demos.js";
import {PICTURES, pixelsFromRGBA} from "./pictures.js";
import {saveFile, openFile, LAYOUT_TYPE, PNG_TYPE, WEBM_TYPE} from "./files.js";
import {loadSettings, saveSettings} from "./settings.js";
import * as gestures from "./gestures.js";
import {buildCommands} from "./commands.js";

const TOAST_MS = 3600;

/** Query. A CSS colour expression (it may use the theme's custom properties) resolved to an "rgb(...)" string. */
function resolveColor(expression) {
  const probe = Object.assign(document.createElement("span"), {});
  probe.style.color = expression;
  document.body.append(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return resolved;
}
const QUIET_SECONDS = 1.5;  // simulated seconds with nothing moving before a run counts as finished
const WAVE_WINDOW = 0.8;  // simulated seconds of recent falls that define the "wave" the follow camera tracks
const IMAGE_COLUMNS = 64;  // a loaded picture is resampled to at most this many columns; no control changes it yet (flagged in the limits audit)
const NUDGE_FALLBACK = 0.25;  // arrow-key nudge when snapping is off
const TURN_STEP = Math.PI / 12;  // Q and E turn a selection by 15 degrees
const DUPLICATE_OFFSET = 1.5;
const VIDEO_FPS = 60;
const THROW_COLORS = [0xe5484d, 0xf5c518, 0x3e63dd, 0x46a758, 0xf76b15];

export class Studio {
  items = $state.raw([]);
  selection = $state.raw(new Set());
  tool = $state("select");
  options = $state({palette: "rainbow", pattern: "gradient", size: 1, spacing: DEFAULT_SPACING, snap: 0.5, picture: "penguin", p1: 0, p2: 0});
  customPictures = $state.raw([]);
  mode = $state("build");       // build | play | replay
  phase = $state("edit");       // edit | armed | running | done
  paused = $state(false);
  speed = $state(1);
  cam = $state("free");         // free | follow | top
  fallen = $state(0);
  total = $state(0);
  chain = $state(0);
  replay = $state({t: 0, duration: 0, playing: false});
  canUndo = $state(false);
  canRedo = $state(false);
  hasRecording = $state(false);
  recording = $state(false);
  locked = $state(false);       // pointer lock held (first person)
  ready = $state(false);
  toast = $state({text: "", id: 0});
  settings = $state(loadSettings());
  settingsOpen = $state(false);
  helpOpen = $state(false);
  paletteOpen = $state(false);
  hint = $state(TOOL_BY_ID.select.hint);
  lastFile = $state("");

  history = new History([]);
  commands = buildCommands(this, {arrowStep: gestures.arrowStep});
  view = null; sfx = new Sfx(); player = new Player(); sim = null; scene = compile(emptyDoc()); recorder = null;
  drag = null; hover = null; physicsReady = false; ghostDirty = false;
  recentFalls = []; wavePoint = null; quiet = 0; lastFrame = 0; frameId = 0;
  orbitSaved = null; replayFrame = 0; videoRecorder = null; selectionShown = true;

  /** Command. Starts everything: the 3D view on `canvas`, physics, the frame loop. */
  async attach(canvas, holder) {
    this.view = new View(canvas, holder);
    this.applyTheme();
    this.sfx.setVolume(this.settings.volume);  // the saved volume, before the first sound
    this.view.setQuality(this.settings);
    this.rebuild();
    this.view.frame(this.scene.bounds);
    await loadPhysics();
    this.physicsReady = true;
    this.ready = true;
    this.lastFrame = performance.now();
    this.frameId = requestAnimationFrame(this.#tick);
  }

  /** Command. Stops the loop and frees the view and any run. */
  detach() {
    cancelAnimationFrame(this.frameId);
    this.#disposeSim();
    this.view?.dispose();
  }

  // ---- theme and settings -------------------------------------------------------------------------------------

  /** Command. Applies the colour mode and family to the page and the 3D scene. */
  applyTheme() {
    Object.assign(document.documentElement.dataset, {theme: this.settings.mode, family: this.settings.family});
    requestAnimationFrame(() => {  // the stylesheet for the new family applies on the next frame
      const resolve = expression => resolveColor(expression);
      this.view?.setTheme({
        sky: resolve("color-mix(in srgb, var(--accent) 20%, var(--background))"),
        horizon: resolve("color-mix(in srgb, var(--accent) 8%, var(--panel))"),
        ground: resolve("var(--panel)"), line: resolve("var(--strong-line)"), dark: this.settings.mode === "dark"});
    });
  }

  /** Command. Changes one setting, saves them all, and applies what needs applying now. */
  set(name, value) {
    this.settings[name] = value;
    saveSettings(this.settings);
    if (name === "mode" || name === "family") this.applyTheme();
    if (name === "shadows" || name === "scale") this.view.setQuality(this.settings);
    if (name === "volume") this.sfx.setVolume(value);
  }

  say(text) { this.toast = {text, id: this.toast.id + 1}; const id = this.toast.id; setTimeout(() => { if (this.toast.id === id) this.toast = {text: "", id}; }, TOAST_MS); }

  // ---- the document -------------------------------------------------------------------------------------------

  /** Command. Recompiles the layout and redraws it. Only valid while editing. */
  rebuild() {
    this.scene = compile(docOf(this.items));
    this.view.loadScene(this.scene);
    this.total = this.scene.n;
    this.fallen = 0; this.chain = 0;
    this.refreshSelection();
  }

  /** Command. Makes `items` the layout, recorded in the undo history unless `record` is false. */
  commit(items, record = true) {
    this.items = items;
    if (record) { this.history.push(items); this.recorder = null; this.hasRecording = false; }
    this.canUndo = this.history.canUndo; this.canRedo = this.history.canRedo;
    this.rebuild();
  }

  /** Command. Replaces the whole layout (a demo or a loaded file); selection cleared, history restarts from here. */
  replaceAll(items) {
    this.reset();
    this.history = new History(items);
    this.selection = new Set();
    this.recorder = null; this.hasRecording = false;
    this.items = items;
    this.canUndo = false; this.canRedo = false;
    this.rebuild();
  }

  undo() { if (this.phase !== "edit" || !this.history.canUndo) return; this.#restore(this.history.undo()); }
  redo() { if (this.phase !== "edit" || !this.history.canRedo) return; this.#restore(this.history.redo()); }
  #restore(items) {
    this.items = items;
    this.recorder = null; this.hasRecording = false;
    this.canUndo = this.history.canUndo; this.canRedo = this.history.canRedo;
    const ids = new Set(items.map(i => i.id));
    this.selection = new Set([...this.selection].filter(id => ids.has(id)));
    this.rebuild();
  }

  /** Command. Adds freshly built items (no ids yet) and selects them. */
  addItems(fresh) {
    const items = fresh.map(item => ({...item, id: uid()}));
    this.selection = new Set(items.map(i => i.id));
    this.commit([...this.items, ...items]);
  }

  /** Command. Selects items by id and shows the selection in the view. */
  select(ids) { this.selection = new Set(ids); this.refreshSelection(); }

  /** Command. Highlights the selected items' tiles and boxes them. */
  refreshSelection() {
    const tiles = new Set(), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const grow = (x, y, z, pad) => { [x, y, z].forEach((v, a) => { min[a] = Math.min(min[a], v - (a === 1 ? 0 : pad)); max[a] = Math.max(max[a], v + (a === 1 ? pad * 2 : pad)); }); };
    for (const item of this.items) {
      if (!this.selection.has(item.id)) continue;
      const range = this.scene.ranges[item.id];
      if (range) for (let i = range[0]; i < range[0] + range[1]; i++) tiles.add(i);
      if (item.type === "dominoes") { item.dominoes.forEach(t => grow(t[0], t[1], t[2], 0.5)); item.statics.forEach(s => grow(s[0], s[1], s[2], Math.max(s[3], s[5]) / 2)); }
      else grow(item.x, item.y ?? 0, item.z, 1);
    }
    const show = this.phase === "edit" && this.mode === "build" && (tiles.size || this.selection.size);
    this.view.setSelection(show ? tiles : new Set(), show ? {min, max} : null);
  }

  get selectedItems() { return this.items.filter(i => this.selection.has(i.id)); }

  /** Command. Applies `change(item)` to every selected item as one undo step. */
  editSelected(change) {
    if (!this.selection.size || this.phase !== "edit") return;
    this.commit(this.items.map(item => this.selection.has(item.id) ? change(item) : item));
  }

  deleteSelected() { if (this.selection.size && this.phase === "edit") { const gone = this.selection; this.selection = new Set(); this.commit(this.items.filter(i => !gone.has(i.id))); } }
  nudge(dx, dy, dz) { this.editSelected(item => moveItem(item, dx, dy, dz)); }

  /** Command. Turns the selection about its own centre. */
  turn(angle) {
    const sel = this.selectedItems;
    if (!sel.length) return;
    const centres = sel.map(itemCenter), cx = centres.reduce((a, c) => a + c[0], 0) / sel.length, cz = centres.reduce((a, c) => a + c[1], 0) / sel.length;
    this.editSelected(item => rotateItem(item, angle, cx, cz));
  }
  turnStep(sign) { this.turn(sign * TURN_STEP); }

  duplicate() {
    const sel = this.selectedItems;
    if (!sel.length || this.phase !== "edit") return;
    const copies = sel.map(item => ({...moveItem(item, DUPLICATE_OFFSET, 0, DUPLICATE_OFFSET), id: uid()}));
    this.selection = new Set(copies.map(c => c.id));
    this.commit([...this.items, ...copies]);
  }

  selectAll() { this.select(this.items.map(i => i.id)); }
  get snapStep() { return this.options.snap || NUDGE_FALLBACK; }

  // ---- tools --------------------------------------------------------------------------------------------------

  /** Command. Switches tool; the two numbers take that tool's defaults. */
  setTool(id) {
    if (this.phase !== "edit") return;
    this.tool = id;
    const params = TOOL_PARAMS[id] ?? {};
    this.options.p1 = params.p1?.value ?? 0;
    this.options.p2 = params.p2?.value ?? 0;
    this.drag = null;
    this.view.setGhost(null);
    this.view.setMarker(null);
    this.hint = TOOL_BY_ID[id].hint;
  }

  /** Query. The two numbers' labels and defaults for the current tool. */
  get params() { return TOOL_PARAMS[this.tool] ?? {}; }

  get pictures() { return [...PICTURES, ...this.customPictures]; }

  /** Command. Asks for an image file and turns it into a picture for the wall tool. */
  async loadPicture() {
    const file = await openFile([".png", ".jpg", ".jpeg", ".webp", ".gif"], "image/*");
    if (!file) return;
    const bitmap = await createImageBitmap(file), canvas = Object.assign(document.createElement("canvas"), {width: bitmap.width, height: bitmap.height});
    const g = canvas.getContext("2d");
    g.drawImage(bitmap, 0, 0);
    const {cols, rows, colors} = pixelsFromRGBA(g.getImageData(0, 0, bitmap.width, bitmap.height).data, bitmap.width, bitmap.height, IMAGE_COLUMNS);
    const picture = {id: `custom-${this.customPictures.length}`, name: file.name.replace(/\.[^.]+$/, ""), cols, rows, colors};
    this.customPictures = [...this.customPictures, picture];
    this.options.picture = picture.id;
    this.setTool("wall");
    this.say(`Picture "${picture.name}" is ${cols} by ${rows} tiles.`);
  }

  /** Query. The chosen picture's pixel data for the wall generator. */
  get pixels() { return this.pictures.find(p => p.id === this.options.picture) ?? PICTURES[0]; }

  /** Query. The generator options for the current settings. */
  get buildOptions() {
    const {palette, pattern, size, spacing, p1, p2} = this.options;
    return {k: size, spacing, palette, pattern, p1, p2, pixels: this.pixels};
  }

  // ---- running ------------------------------------------------------------------------------------------------

  #makeSim() {
    this.sim = new Sim(this.scene, {quality: this.settings.quality, gravity: this.settings.gravity, friction: this.settings.friction});
    this.recorder = new Recorder(this.sim.poses);
    this.recorder.movers = this.scene.movers;
    this.quiet = 0; this.recentFalls = []; this.wavePoint = null;
    this.phase = "armed";
  }

  #disposeSim() { this.sim?.dispose(); this.sim = null; }

  /** Command. The Start button: start, pause, resume or run again, by the current phase. */
  start() {
    if (this.mode === "replay") { this.replay.playing = !this.replay.playing; if (this.replay.playing && this.replay.t >= this.replay.duration) this.replay.t = 0; return; }
    if (!this.physicsReady) return;
    if (this.phase === "done") this.reset();
    if (this.phase === "edit") {
      if (!this.scene.n && !this.scene.movers.length) { this.say("Place some tiles first."); return; }
      this.#makeSim();
    }
    if (this.phase === "armed") {
      this.#arm();
      this.sfx.ensure();
      return;
    }
    if (this.phase === "running") this.paused = !this.paused;
  }

  /** Command. Releases held props; with none, pushes the first tile. Then the run is live. */
  #arm() {
    if (!this.sim.release()) this.sim.kickLead();
    this.phase = "running";
    this.paused = false;
    this.hasRecording = false;
    this.hint = "Running. Click a tile to push it.";
  }

  /** Command. Puts the layout back as built: drops the run, keeps the recording for replay. */
  reset() {
    if (this.mode === "replay") { this.replay.t = 0; this.replay.playing = false; this.replayFrame = -1; return; }
    const hadRun = this.sim !== null;
    this.#disposeSim();
    this.phase = "edit"; this.paused = false; this.quiet = 0;
    if (hadRun) {
      this.rebuild();
      this.hasRecording = !!this.recorder && this.recorder.length > 1;
      if (this.mode === "play") this.#makeSim();
    }
    this.hint = TOOL_BY_ID[this.tool].hint;
  }

  /** Command. Pushes tile `i` along `dir` (unit, horizontal part used) as a click or a flick. Starts or resumes the run. */
  pushTile(i, dir, speed) {
    if (!this.sim) return;
    const length = Math.hypot(dir[0], dir[2]) || 1;
    if (this.phase === "armed") this.#arm();
    this.sim.push(i, [dir[0] / length, 0.15, dir[2] / length], speed);
    if (this.phase === "done") { this.phase = "running"; this.quiet = 0; }
    this.paused = false;
    this.sfx.ensure();
  }

  /** Command. Throws a ball from the camera. */
  throwBall() {
    if (!this.sim) return;
    if (this.phase === "armed") this.#arm();
    const {x, y, z} = this.player.pose, dir = this.mode === "play" ? this.player.direction : this.view.cameraDirection();
    const origin = this.mode === "play" ? [x + dir[0] * 0.8, y + dir[1] * 0.8 - 0.1, z + dir[2] * 0.8] : this.view.camera.position.toArray();
    this.sim.addBall(origin, dir.map(v => v * PLAYER.throwSpeed), PLAYER.ballRadius, THROW_COLORS[Math.floor(Math.random() * THROW_COLORS.length)]);
    this.view.addMovers(this.scene.movers, this.scene.n);
    if (this.phase === "done") { this.phase = "running"; this.quiet = 0; }
    this.paused = false;
    this.sfx.ensure().then(() => this.sfx.thud(0.8));
  }

  /** Command. Pushes the tile under the first-person crosshair. `speed` picks a push or a flick. */
  pushLooked(speed) {
    if (!this.sim) return;
    const {x, y, z} = this.player.pose, dir = this.player.direction, hit = rayTiles([x, y, z], dir, this.sim.poses, this.scene.scale, this.scene.n);
    if (hit && hit.t <= PLAYER.reach) this.pushTile(hit.i, dir, speed);
  }

  setSpeed(value) { this.speed = value; }
  stepSpeed(delta) { const at = SPEEDS.findIndex(s => s.value === this.speed), next = Math.max(0, Math.min(SPEEDS.length - 1, at - delta)); this.speed = SPEEDS[next].value; }

  // ---- modes and cameras --------------------------------------------------------------------------------------

  /** Command. Switches between building, first-person play and replay. */
  setMode(mode) {
    if (mode === this.mode) return;
    if (mode === "replay" && !(this.recorder && this.recorder.length > 1)) { this.say("Run a layout first, then replay it here."); return; }
    if (this.mode === "play") { this.#leavePlay(); }
    if (this.mode === "replay") this.#leaveReplay();
    this.mode = mode;
    if (mode === "play") this.#enterPlay();
    if (mode === "replay") this.#enterReplay();
    if (mode === "build") this.view.setMode(this.cam === "follow" ? "follow" : "orbit");
    this.hint = mode === "build" ? TOOL_BY_ID[this.tool].hint : "";
  }

  #enterPlay() {
    if (!this.physicsReady) { this.mode = "build"; return; }
    if (this.phase === "edit") this.#makeSim();
    this.orbitSaved = {position: this.view.camera.position.toArray(), target: this.view.controls.target.toArray()};
    this.view.setMode("first");
    this.view.setGhost(null); this.view.setMarker(null);
    const first = this.scene.poses;
    if (this.scene.n) {
      const yaw = 2 * Math.atan2(first[4], first[6]), back = 6;
      this.player = new Player(first[0] - Math.sin(yaw) * back, first[2] - Math.cos(yaw) * back, yaw);
    } else this.player = new Player();
    this.sfx.ensure();
  }

  #leavePlay() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.locked = false;
    this.view.setMode("orbit");
    if (this.orbitSaved) this.view.lookFrom(this.orbitSaved.position, this.orbitSaved.target);
    if (this.phase === "armed") { this.#disposeSim(); this.phase = "edit"; this.rebuild(); }
  }

  #enterReplay() {
    this.view.loadScene(this.scene);
    this.view.addMovers(this.recorder.movers, this.scene.n);
    this.replay = {t: 0, duration: this.recorder.duration, playing: true};
    this.replayFrame = -1;
    this.view.setMode(this.cam === "follow" ? "follow" : "orbit");
    this.sfx.ensure();
  }

  #leaveReplay() {
    this.replay.playing = false;
    if (this.sim) this.view.applyAll(this.sim.poses);
    else { this.view.loadScene(this.scene); this.refreshSelection(); }
  }

  /** Command. Sets the camera: free orbit, follow the falling wave, or straight down. */
  setCamera(value) {
    if (value === "overview") { this.view.frame(this.scene.bounds); this.cam = "free"; this.view.setMode("orbit"); return; }
    this.cam = value;
    if (this.mode !== "play") this.view.setMode(value === "follow" ? "follow" : "orbit");
    if (value === "top") this.view.topDown();
  }

  /** Query. Where the follow camera should look: the centre of the tiles that fell most recently. */
  #waveCentre(poses) { return centroidOf(this.recentFalls.map(f => f.i), poses); }

  // ---- the frame loop -----------------------------------------------------------------------------------------

  #tick = now => {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;
    if (this.mode === "replay") this.#stepReplay(dt);
    else if (this.sim && this.phase === "running" && !this.paused) this.#stepSim(dt);
    if (this.mode === "play") this.#stepPlayer(dt);
    if (this.cam === "follow" && this.mode !== "play") { this.wavePoint = this.#waveCentre(this.mode === "replay" ? this.recorder.render : this.sim?.poses ?? this.scene.poses) ?? this.wavePoint; this.view.follow(this.wavePoint, dt); }
    if (this.ghostDirty) { this.ghostDirty = false; gestures.refreshGhost(this); }
    const editing = this.phase === "edit" && this.mode === "build";
    if (editing !== this.selectionShown) { this.selectionShown = editing; this.refreshSelection(); }  // the highlight only shows while editing
    this.view.render();
    this.frameId = requestAnimationFrame(this.#tick);
  };

  #stepSim(dt) {
    const sim = this.sim;
    sim.advance(dt, this.speed);
    const dirty = sim.takeDirty();
    this.view.applyPoses(sim.poses, dirty);
    this.recorder.capture(sim.time, sim.poses, dirty, {falls: sim.falls, rings: sim.rings, fallen: sim.fallenCount, chain: sim.chainTime});
    if (sim.falls.length) this.sfx.clicks(sim.falls.length, dt);
    sim.rings.forEach(strength => this.sfx.bell(strength));
    for (const i of sim.falls) this.recentFalls.push({i, t: sim.time});
    while (this.recentFalls.length && sim.time - this.recentFalls[0].t > WAVE_WINDOW) this.recentFalls.shift();
    if (sim.rings.length) this.say("Ding!");
    this.fallen = sim.fallenCount; this.chain = sim.chainTime;
    this.quiet = sim.awake === 0 ? this.quiet + dt * this.speed : 0;
    if (this.quiet > QUIET_SECONDS && sim.started) {
      this.phase = "done";
      this.hint = "Finished. Reset to edit, Again to rerun, or open Replay.";
      this.hasRecording = this.recorder.length > 1;
      this.say(`Finished: ${sim.fallenCount.toLocaleString()} of ${this.scene.n.toLocaleString()} tiles fell in ${sim.chainTime.toFixed(1)} s.`);
    }
  }

  #stepReplay(dt) {
    const r = this.replay, rec = this.recorder;
    if (r.playing) { r.t = Math.min(r.duration, r.t + dt * this.speed); if (r.t >= r.duration) r.playing = false; }
    const {poses, dirty, frame} = rec.sample(r.t);
    if (dirty === null) this.view.applyAll(poses); else if (dirty.length || frame !== this.replayFrame) this.view.applyPoses(poses, dirty);
    if (frame !== this.replayFrame) {
      const from = this.replayFrame, forward = from >= 0 && frame > from && frame - from < REPLAY_HZ;
      if (forward) {
        const falls = rec.fallsBetween(from, frame);
        if (falls.length) this.sfx.clicks(falls.length, dt);
        rec.ringsBetween(from, frame).forEach(s => this.sfx.bell(s));
      }
      this.recentFalls = rec.fallsBetween(Math.max(0, frame - Math.round(WAVE_WINDOW * REPLAY_HZ)), frame).map(i => ({i}));
      const {fallen, chain} = rec.statsAt(frame);
      this.fallen = fallen; this.chain = chain;
      this.replayFrame = frame;
    }
  }

  /** Command. Scrubs the replay to a time. */
  seek(t) { this.replay.t = t; }

  #stepPlayer(dt) {
    const p = this.player;
    p.update(dt, (x, y, z) => this.sim ? this.sim.groundHeight(x, y, z) : 0);
    this.view.setFirstPerson(p.pose);
  }

  // ---- input --------------------------------------------------------------------------------------------------

  pointerDown(e) { gestures.pointerDown(this, e); }
  pointerMove(e) { gestures.pointerMove(this, e); }
  pointerUp(e) { gestures.pointerUp(this, e); }
  pointerLeave() { gestures.pointerLeave(this); }
  keyDown(e) { gestures.keyDown(this, e); }
  keyUp(e) { this.player.keys.delete(e.key.toLowerCase()); }

  // ---- files, demos, exports ----------------------------------------------------------------------------------

  /** Command. Loads a built-in demo and frames it. */
  loadDemo(id) {
    const demo = DEMOS.find(d => d.id === id);
    if (!demo) throw new Error(`There is no demo called "${id}".`);
    if (this.mode === "replay") this.setMode("build");
    this.replaceAll(demo.build());
    this.view.frame(this.scene.bounds, demo.camera.position.map((v, i) => v - demo.camera.target[i]));
    this.cam = "free"; this.view.setMode(this.mode === "play" ? "first" : "orbit");
    this.lastFile = demo.name;
    this.say(`${demo.name}: ${this.scene.n.toLocaleString()} tiles. Press Start.`);
  }

  /** Command. Saves the layout as a JSON file. */
  async saveLayout() {
    const blob = new Blob([JSON.stringify(docOf(this.items))], {type: "application/json"});
    const name = `${(this.lastFile || "layout").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.dominoes.json`;
    if (await saveFile(name, blob, LAYOUT_TYPE)) this.say(`Saved ${name}.`);
  }

  /** Command. Opens a layout file. A bad file shows its reason; nothing changes. */
  async openLayout() {
    const file = await openFile([".json"], "application/json");
    if (!file) return;
    let doc;
    try { doc = validateDoc(JSON.parse(await file.text())); } catch (error) { this.say(`Could not open ${file.name}: ${error.message}`); return; }  // reported to the user in the toast; a wrong file is a user mistake, not a bug
    this.replaceAll(doc.items);
    this.view.frame(this.scene.bounds);
    this.lastFile = file.name.replace(/\.dominoes\.json$|\.json$/, "");
    this.say(`Opened ${file.name}: ${this.scene.n.toLocaleString()} tiles.`);
  }

  /** Command. Saves a PNG of the 3D view. */
  async screenshot() {
    if (await saveFile("dominoes.png", await this.view.capturePng(), PNG_TYPE)) this.say("Saved dominoes.png.");
  }

  /** Command. Starts or stops recording the view and its sound to a WebM video. */
  async toggleVideo() {
    if (this.videoRecorder) { this.videoRecorder.stop(); return; }
    if (typeof MediaRecorder === "undefined") { this.say("This browser cannot record video."); return; }
    await this.sfx.ensure();
    const stream = this.view.canvas.captureStream(VIDEO_FPS);
    this.sfx.recording.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(m => MediaRecorder.isTypeSupported(m));
    const recorder = new MediaRecorder(stream, {mimeType: mime}), chunks = [];
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = async () => {
      this.videoRecorder = null; this.recording = false;
      if (await saveFile("dominoes.webm", new Blob(chunks, {type: "video/webm"}), WEBM_TYPE)) this.say("Saved dominoes.webm.");
    };
    recorder.start();
    this.videoRecorder = recorder;
    this.recording = true;
    this.say("Recording. Press the record button again to stop.");
  }

  get layoutTiles() { return this.items.reduce((n, item) => n + tileCount(item), 0); }
}
