<!--
  Crevasse: a glacier of snow tiles hides crevasses. Probe with the left button (the first probe is always safe),
  plant flag poles with the right button, chord a number with the middle button or both buttons. The logic is
  crevasse.js, the art crevasseArt.js; best times and options live in the virtual disk's /Games/scores.ini.

  Launch args (os.launch("crevasse", {...})): layout — rows of "*" (crevasse) and "." for a fixed glacier (tests,
  demos); seed — a seeded random glacier.
-->
<script>
  import {untrack} from "svelte";
  import {LEVELS, newField, probe, cycleMark, chord, minesLeft, cellLook, neighbours, levelOf, fitCustom, fieldFromRows, FLAG} from "./crevasse.js";
  import {TILE, tileRows, tilePalette, faceRows, FACE_PALETTE, FACE_PALETTE_MONO} from "./crevasseArt.js";
  import {parseSprite, spriteCanvas, tokenColor} from "./pixels.js";
  import {readSection, writeSection} from "./scores.js";
  import {openDialog, showScores} from "./dialogs.js";
  import {freshSeed, seededRandom} from "./random.js";
  import {playEffect} from "./sound.js";
  import Counter from "./Counter.svelte";
  import PixelArt from "./PixelArt.svelte";

  let {os, win} = $props();

  // Period layout metrics in screen pixels (also used to size the window to the glacier).
  const M = {bevel: 3, pad: 6, panelH: 37, gap: 6, boardBevel: 3, panelEdge: 2, panelInset: 5, face: 26};
  const SECTION = "Crevasse";
  const MAX_SECONDS = 999;  // the timer has three digits
  const TICK_MS = 200;
  const MIN_COLS = 8;  // narrower than this, the two counters and the face button do not fit in the panel
  const LEVEL_NAMES = {beginner: "Beginner", intermediate: "Intermediate", expert: "Expert"};

  const saved = untrack(() => readSection(os, SECTION));
  const args = untrack(() => win.args);
  let marks = $state(saved.marks !== "0");
  const initial = initialSize();
  let size = $state(initial);
  let random = seededRandom(args.seed ?? freshSeed());
  let field = $state(args.layout ? fieldFromRows(args.layout) : newField(initial.cols, initial.rows, initial.mines));
  let started = 0;          // performance.now() of the first probe
  let seconds = $state(0);
  let held = $state({left: false, right: false, middle: false});
  let hover = $state(-1);   // cell under the pointer while a button is held
  let chordDone = false;    // a chord fired; ignore the release of the other button
  let canvas = $state();
  let root = $state();

  /** Query. The glacier size to start with: the layout's, or the saved level's. */
  function initialSize() {
    if (args.layout) return {cols: args.layout[0].length, rows: args.layout.length, mines: [...args.layout.join("")].filter(c => c === "*").length};
    if (LEVELS[saved.level]) return {...LEVELS[saved.level]};
    const [cols, rows, mines] = (saved.custom ?? "").split(",").map(Number);
    return saved.level === "custom" && cols ? {cols, rows, mines} : {...LEVELS.beginner};
  }

  const level = $derived(levelOf(size));
  const over = $derived(field.phase === "won" || field.phase === "lost");
  const chording = $derived(held.middle || (held.left && held.right));
  const pressed = $derived(over ? new Set() : pressedCells(field, hover, chording, held.left));
  const mood = $derived(field.phase === "lost" ? "dizzy" : field.phase === "won" ? "cool" : (held.left || held.middle) && hover >= 0 ? "surprised" : "normal");
  const mono = $derived(os.skin === "pebble");

  /**
   * Pure function. The cells drawn pressed in: the one under the pointer while the left button is down, or its
   * whole block when chording.
   *
   * Examples:
   *   pressedCells(newField(3, 3, 1), 4, false, true) // Set {4}
   *   pressedCells(newField(3, 3, 1), 0, true, true).size // 4
   */
  function pressedCells(f, cell, chordMode, left) {
    if (cell < 0) return new Set();
    if (chordMode) return new Set([cell, ...neighbours(cell, f.cols, f.rows)]);
    return left ? new Set([cell]) : new Set();
  }

  /** Command. Sizes the window to the glacier. */
  function fitWindow() {
    os.patch(win, {
      w: M.bevel + 2 * M.pad + 2 * M.boardBevel + field.cols * TILE,
      h: M.bevel + 2 * M.pad + M.panelH + M.gap + 2 * M.boardBevel + field.rows * TILE,
    });
  }

  /** Command. A new game on the current size. */
  function newGame() {
    field = newField(size.cols, size.rows, size.mines);
    seconds = 0; started = 0; hover = -1;
    fitWindow();
  }

  /** Command. Switches to a level (or a custom size), saves it as the default and starts a new game. */
  function setSize(next) {
    size = next;
    const name = levelOf(next);
    writeSection(os, SECTION, name === "custom" ? {level: name, custom: `${next.cols},${next.rows},${next.mines}`} : {level: name});
    newGame();
  }

  /** Command. Asks for a custom size; the largest glacier is what fits on the screen. */
  async function custom() {
    const answer = await openDialog(os, win, {title: "Custom Field", load: () => import("./CustomField.svelte"), args: {...size}});
    if (!answer) return;
    const area = os.workArea, chrome = win.chrome;
    const fixedW = M.bevel + 2 * M.pad + 2 * M.boardBevel + chrome.w, fixedH = M.bevel + 2 * M.pad + M.panelH + M.gap + 2 * M.boardBevel + chrome.h;
    setSize(fitCustom(answer, {minCols: MIN_COLS, maxCols: Math.floor((area.w - fixedW) / TILE), maxRows: Math.floor((area.h - fixedH) / TILE)}));
  }

  /** Command. Applies a move's result: starts or stops the timer, plays the sounds, records a best time. */
  function act(next) {
    const before = field.phase;
    field = next;
    if (before === "ready" && next.phase !== "ready") { started = performance.now(); seconds = 1; }
    if (before !== "lost" && next.phase === "lost") playEffect(os, "crack");
    if (before !== "won" && next.phase === "won") { playEffect(os, "win"); recordTime(); }
  }

  /** Command. A won game on a standard level: if it beat the best time, ask a name and save it. */
  async function recordTime() {
    if (!LEVELS[level]) return;
    const scores = readSection(os, SECTION);
    const best = Number((scores[level] ?? "").split(",")[0]) || Infinity;
    if (seconds >= best) return;
    const name = await openDialog(os, win, {title: "Best Time", load: () => import("./NameDialog.svelte"),
      args: {message: `You have the fastest time for ${LEVEL_NAMES[level].toLowerCase()} level.\nPlease type your name.`, name: scores.name ?? "Anonymous"}});
    if (name === null) return;
    writeSection(os, SECTION, {[level]: `${seconds},${name}`, name});
    showBest();
  }

  /** Command. The Best Times box, with a button to reset them. */
  async function showBest() {
    const scores = readSection(os, SECTION);
    const rows = Object.keys(LEVELS).map(key => {
      const [time, ...name] = (scores[key] ?? "").split(",");
      return [`${LEVEL_NAMES[key]}:`, `${time || MAX_SECONDS} seconds`, time ? name.join(",") : "Anonymous"];
    });
    const button = await showScores(os, win, {title: "Fastest Penguins", rows, buttons: ["OK", "Reset Scores"]});
    if (button === 1) { writeSection(os, SECTION, Object.fromEntries(Object.keys(LEVELS).map(key => [key, ""]))); showBest(); }
  }

  /** Command. Turns ? marks on or off and saves the option. */
  function toggleMarks() {
    marks = !marks;
    writeSection(os, SECTION, {marks: marks ? "1" : "0"});
  }

  $effect(() => {
    os.setMenus(win, [
      {label: "&Game", items: [
        {label: "&New", shortcut: "F2", action: newGame},
        {sep: true},
        ...Object.entries(LEVEL_NAMES).map(([key, label]) => ({label: `&${label}`, radio: true, checked: level === key, action: () => setSize({...LEVELS[key]})})),
        {label: "&Custom...", radio: true, checked: level === "custom", action: custom},
        {sep: true},
        {label: "&Marks (?)", checked: marks, action: toggleMarks},
        {sep: true},
        {label: "Best &Times...", action: showBest},
        {sep: true},
        {label: "E&xit", action: () => os.close(win.id)},
      ]},
      {label: "&Help", items: [{label: "&About Crevasse", action: () => os.alert({title: "About Crevasse", owner: win,
        message: "Crevasse\nFind every crevasse in the glacier without falling in.\n\nNumbers tell how many crevasses touch a tile.\nRight-click plants a flag pole; click a number with both buttons to clear around it."})}]},
    ]);
  });

  $effect(() => { untrack(fitWindow); });
  $effect(() => { root?.focus({preventScroll: true}); });

  $effect(() => {  // the timer runs while playing
    if (field.phase !== "playing") return;
    const timer = setInterval(() => { seconds = Math.min(MAX_SECONDS, 1 + Math.floor((performance.now() - started) / 1000)); }, TICK_MS);
    return () => clearInterval(timer);
  });

  // ---- drawing --------------------------------------------------------------------------------------------------

  /** Query. The tile canvases for the running skin's colours, one per cell look. */
  function buildTiles(element, monoTiles) {
    const palette = tilePalette({face: tokenColor(element, "--r-face"), light: tokenColor(element, "--r-light"), shadow: tokenColor(element, "--r-shadow")}, monoTiles);
    const looks = ["hidden", "pressed", "flag", "question", "question-pressed", "crevasse", "hit", "wrong", ...Array.from({length: 9}, (_, n) => `open${n}`)];
    return Object.fromEntries(looks.map(look => [look, spriteCanvas(parseSprite(tileRows(look, monoTiles), palette), {mono: monoTiles})]));
  }

  let tiles = $state.raw(null);
  $effect(() => {  // rebuild the tiles when the skin or its colours change
    os.skin; JSON.stringify(os.settings.colors); os.settings.scheme;
    if (canvas) tiles = buildTiles(canvas, mono);
  });

  $effect(() => {  // draw the glacier
    if (!canvas || !tiles) return;
    const ctx = canvas.getContext("2d");
    for (let i = 0; i < field.cols * field.rows; i++) {
      ctx.drawImage(tiles[cellLook(field, i, pressed.has(i))], (i % field.cols) * TILE, Math.floor(i / field.cols) * TILE);
    }
  });

  if (import.meta.env.DEV) {  // dev-only test hook: puppeteer reads the glacier to click safe tiles
    globalThis.__games ??= {};
    globalThis.__games.crevasse = {get field() { return $state.snapshot(field); }, get seconds() { return seconds; }};
  }

  // ---- mouse ----------------------------------------------------------------------------------------------------

  /** Query. The cell under a mouse event, or -1 outside the glacier. */
  function cellAt(event) {
    const box = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - box.left) / box.width * field.cols), y = Math.floor((event.clientY - box.top) / box.height * field.rows);
    return x >= 0 && y >= 0 && x < field.cols && y < field.rows ? y * field.cols + x : -1;
  }

  /** Command. A button goes down on the glacier: right plants or cycles a mark at once, the others press tiles. */
  function mousedown(event) {
    if (over) return;
    event.preventDefault();
    root?.focus({preventScroll: true});
    const cell = cellAt(event);
    const name = ["left", "middle", "right"][event.button];
    if (!name) return;
    held = {...held, [name]: true};
    hover = cell;
    if (name === "right" && !held.left && cell >= 0) act(cycleMark(field, cell, marks));
  }

  /** Command. Pointer moves while a button is held: the pressed tile follows it. */
  function mousemove(event) {
    if (held.left || held.middle || held.right) hover = cellAt(event);
  }

  /** Command. A button comes up (anywhere): probes or chords the tile under the pointer. */
  function mouseup(event) {
    const name = ["left", "middle", "right"][event.button];
    if (!name || !held[name]) return;
    const cell = hover;
    if (chording && !chordDone) {
      if (cell >= 0) act(chord(field, cell));
      chordDone = true;
    } else if (name === "left" && !chordDone && cell >= 0) {
      act(probe(field, cell, random));
    }
    held = {...held, [name]: false};
    if (!held.left && !held.middle && !held.right) { chordDone = false; hover = -1; }
  }
</script>

<svelte:window onmouseup={mouseup} onmousemove={mousemove} />

<div class="crevasse" bind:this={root} tabindex="-1"
  style="--bevel:{M.bevel}px;--pad:{M.pad}px;--panel-h:{M.panelH}px;--gap:{M.gap}px;--board-bevel:{M.boardBevel}px;--panel-edge:{M.panelEdge}px;--panel-inset:{M.panelInset}px;--face:{M.face}px">
  <div class="panel">
    <Counter value={minesLeft(field)} label="Crevasses left" />
    <button type="button" class="face" aria-label="New game" data-tip="New game" onclick={newGame}>
      <span class="face-art"><PixelArt rows={faceRows(mood)} palette={mono ? FACE_PALETTE_MONO : FACE_PALETTE} /></span>
    </button>
    <Counter value={seconds} label="Seconds" />
  </div>
  <div class="board">
    <canvas bind:this={canvas} width={field.cols * TILE} height={field.rows * TILE}
      onmousedown={mousedown} oncontextmenu={event => event.preventDefault()}></canvas>
  </div>
</div>

<style>
  .crevasse {
    display: flex; flex-direction: column; gap: var(--gap); flex: none;
    padding: calc(var(--bevel) + var(--pad)) var(--pad) var(--pad) calc(var(--bevel) + var(--pad));
    background: var(--r-face); box-shadow: inset var(--bevel) var(--bevel) var(--r-light); outline: none;
  }
  .panel {
    height: var(--panel-h); display: flex; align-items: center; justify-content: space-between; padding: 0 var(--panel-inset);
    box-shadow: inset var(--panel-edge) var(--panel-edge) var(--r-shadow), inset calc(-1 * var(--panel-edge)) calc(-1 * var(--panel-edge)) var(--r-light);
  }
  .face {
    width: var(--face); height: var(--face); padding: 0; border: 0; display: grid; place-items: center;
    background: var(--r-face); box-shadow: 0 0 0 1px var(--r-shadow), var(--r-bevel-out);
  }
  .face:active { box-shadow: 0 0 0 1px var(--r-shadow), inset 1px 1px var(--r-shadow); }
  .face:active .face-art { transform: translate(1px, 1px); }
  .board {
    padding: var(--board-bevel); line-height: 0;
    box-shadow: inset var(--board-bevel) var(--board-bevel) var(--r-shadow), inset calc(-1 * var(--board-bevel)) calc(-1 * var(--board-bevel)) var(--r-light);
  }
  canvas { display: block; image-rendering: pixelated; }

  /* Pebble: one-bit look, black outlines instead of bevels, as the classic-Mac-style games were drawn */
  :global([data-skin="pebble"]) .crevasse { box-shadow: none; background: #ffffff; }
  :global([data-skin="pebble"]) .panel { box-shadow: inset 0 0 0 1px #000000; }
  :global([data-skin="pebble"]) .board { box-shadow: inset 0 0 0 1px #000000, inset 0 0 0 var(--board-bevel) #ffffff; }
  :global([data-skin="pebble"]) .face { background: #ffffff; border-radius: 4px; box-shadow: inset 0 0 0 1px #000000, 1px 1px #000000; }
  :global([data-skin="pebble"]) .face:active { background: #000000; }
  :global([data-skin="pebble"]) .face:active .face-art { filter: invert(1); transform: none; }

  /* Floe XB: the 2000s edition rounded the face button and softened its edge */
  :global([data-skin="floexb"]) .face { border-radius: 3px; }
</style>
