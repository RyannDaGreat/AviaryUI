<!--
  Toboggan: a penguin belly-slides down an endless snowy slope. Steer with the arrow keys or the mouse, dodge trees,
  rocks, ice holes and drifts, catch fish, pass between gate flags, jump the ramps, and keep ahead of the hungry walrus
  that comes out after WALRUS metres. The logic is toboggan.js, the art tobogganArt.js; the best runs live in the
  virtual disk's /Games/scores.ini.

  Launch args: seed (a fixed slope), walrusAt (metres before the walrus comes; tests and demos).
-->
<script>
  import {untrack} from "svelte";
  import {newRun, step, metres, score, objectsIn, jumpHeight, penguinLook, burpFlight, ENDING, GATE_W, CELL} from "./toboggan.js";
  import {SPRITES, PALETTE, penguinFrames, textRows, TURN_FRAMES} from "./tobogganArt.js";
  import {parseSprite, spriteCanvas, mirrorRows, outlineRows, fillRect, linePixels} from "./pixels.js";
  import {freshSeed, hash2} from "./random.js";
  import {playEffect} from "./sound.js";
  import {readSection, writeSection, replaceSection} from "./scores.js";
  import {showScores} from "./dialogs.js";

  let {os, win} = $props();

  const PX = 2;                 // screen pixels per art pixel: the chunky period look
  const MAX_DT = 0.05;          // s: longest step (a stalled frame must not teleport the penguin)
  const CAMERA_Y = 0.3;         // the penguin rides this far down the view, so the slope ahead shows
  const SPECK = 8;              // px grid of the snow's sparkle texture
  const SECTION = "Toboggan";
  const BEST_KEPT = 5;          // runs listed in Best Runs (what fits the box)
  const KEYS = {ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down"};
  const SNOW = "#f6f9ff", TRACK = "#bcd2ec", SPECK_COLOR = "#d6e4f4", INK = "#1c3c78", BANNER = ["#e02828", "#ffffff"];

  const args = untrack(() => win.args);
  const FRAMES = {slide: penguinFrames(false), tuck: penguinFrames(true)};
  let state = $state.raw(newRun(args.seed ?? freshSeed(), args.walrusAt));
  let paused = $state(false);
  let turbo = $state(false);
  let held = {left: false, right: false, up: false, down: false};
  let aim = null;               // pointer position on the canvas, in canvas pixels, while mouse steering
  let viewW = $state(0), viewH = $state(0);
  let canvas = $state(), root = $state();
  let recorded = false;         // this run's score is saved
  let newBest = $state(false);

  const cw = $derived(Math.max(1, Math.ceil(viewW / PX))), ch = $derived(Math.max(1, Math.ceil(viewH / PX)));
  const mono = $derived(os.skin === "pebble");
  const focused = $derived(os.focusedId === win.id);
  const running = $derived(!paused && !win.minimized && focused && state.phase !== "ready" && !(state.phase === "over" && state.ending.t > ENDING.over + 1));
  const showOver = $derived(state.phase === "over" && state.ending.t > ENDING.over);

  /** Command. The first steering key or click sets the waiting penguin off (the loop sleeps until then). */
  function start() {
    if (state.phase === "ready") state = step(state, {...held, aim: aim ? toWorld(aim) : null}, 0);
  }

  /** Command. A fresh run on a new slope. */
  function newGame() {
    state = newRun(freshSeed(), args.walrusAt);
    paused = false; recorded = false; newBest = false;
    root?.focus({preventScroll: true});
  }

  /** Command. Pauses or resumes. */
  function togglePause() {
    if (state.phase === "over") return;
    paused = !paused;
  }

  $effect(() => { if (!focused || win.minimized) untrack(() => { if (state.phase === "sliding") paused = true; held = {left: false, right: false, up: false, down: false}; }); });

  $effect(() => {
    os.setMenus(win, [
      {label: "&Game", items: [
        {label: "&New Run", shortcut: "F2", action: newGame},
        {sep: true},
        {label: "&Pause", shortcut: "P", checked: paused, action: togglePause},
        {label: "&Turbo", shortcut: "F", checked: turbo, action: () => { turbo = !turbo; }},
        {sep: true},
        {label: "&Best Runs...", action: showBest},
        {sep: true},
        {label: "E&xit", action: () => os.close(win.id)},
      ]},
      {label: "&Help", items: [
        {label: "&How to Play", action: () => os.alert({title: "How to Play", owner: win, message:
          "Slide down the slope as far as you can.\n\n← → steer (or point with the mouse)\n↓ point straight downhill    ↑ brake\nF turbo    Space or P pause    F2 new run\n\nFish: 25 points. Gates (between the flags): 50.\nRamps launch you over everything.\nTrees, rocks and ice holes stop you cold.\nAnd keep moving: something big is hungry."})},
        {label: "&About Toboggan", action: () => os.alert({title: "About Toboggan", owner: win, message: "Toboggan\nA penguin, a hill, and a walrus who skipped lunch."})},
      ]},
    ]);
  });

  // ---- the loop -------------------------------------------------------------------------------------------------

  $effect(() => {  // runs only while playing; stops when paused, minimized, unfocused or closed
    if (!running) return;
    let frame = 0, last = performance.now();
    const tick = now => {
      const dt = Math.max(0, Math.min(MAX_DT, (now - last) / 1000));  // a frame time can precede the loop's start
      last = now;
      untrack(advance.bind(null, dt));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  /** Command. One step of the game: input in, sounds out, the run's score saved when the walrus wins. */
  function advance(dt) {
    const input = {...held, turbo, aim: aim && state.phase !== "over" ? toWorld(aim) : null};
    const was = state.phase;
    state = step(state, input, dt);
    for (const event of state.events) playEffect(os, event);
    if (was !== "over" && state.phase === "over") recordRun();
  }

  /** Query. Canvas pixels to world pixels, through the camera. */
  function toWorld(point) {
    const cam = camera();
    return {x: point.x + cam.x, y: point.y + cam.y};
  }

  /** Query. The world position of the view's top-left corner: the camera follows the penguin (or the ending). */
  function camera() {
    const at = state.ending ?? state.p;
    return {x: Math.round(at.x - cw / 2), y: Math.round(at.y - ch * CAMERA_Y)};
  }

  /** Command. Saves the finished run among the best ones. */
  function recordRun() {
    if (recorded) return;
    recorded = true;
    const runs = bestRuns();
    const mine = {score: score(state), metres: metres(state), fish: state.fish, date: os.now.toLocaleDateString()};
    newBest = !runs.length || mine.score > runs[0].score;
    const kept = [...runs, mine].sort((a, b) => b.score - a.score).slice(0, BEST_KEPT);
    replaceSection(os, SECTION, Object.fromEntries(kept.map((r, i) => [`run${i + 1}`, `${r.score},${r.metres},${r.fish},${r.date}`])));
  }

  /** Query. The saved best runs, best first. */
  function bestRuns() {
    return Object.values(readSection(os, SECTION)).filter(Boolean).map(text => {
      const [s, m, f, ...date] = text.split(",");
      return {score: Number(s), metres: Number(m), fish: Number(f), date: date.join(",")};
    }).sort((a, b) => b.score - a.score);
  }

  /** Command. The Best Runs box, with a button to clear it. */
  async function showBest() {
    const runs = bestRuns();
    const rows = runs.length ? runs.map((r, i) => [`${i + 1}.`, `${r.score} points`, `${r.metres} m`, `${r.fish} fish`, r.date]) : [["No runs yet.", "", "", "", ""]];
    const was = paused;
    paused = true;
    const button = await showScores(os, win, {title: "Best Runs", rows, buttons: ["OK", "Reset Scores"]});
    if (button === 1) { replaceSection(os, SECTION, {}); showBest(); return; }
    paused = was;
  }

  // ---- drawing --------------------------------------------------------------------------------------------------

  const cache = new Map();

  /** Query. A sprite canvas by name (cached per one-bit mode and mirroring). */
  function sprite(name, rows, flip = false) {
    const key = `${name}:${mono}:${flip}`;
    const art = flip ? mirrorRows(rows) : rows;  // Pebble outlines every sprite, or pale ones would vanish into the white
    if (!cache.has(key)) cache.set(key, spriteCanvas(parseSprite(mono ? outlineRows(art, "K") : art, PALETTE), {mono}));
    return cache.get(key);
  }

  /** Command. Draws a sprite with its base centre at a world point. lift raises it off the snow (jumps). */
  function put(ctx, cam, image, x, y, lift = 0) {
    ctx.drawImage(image, Math.round(x - cam.x - image.width / 2), Math.round(y - cam.y - image.height - lift));
  }

  /** Command. Draws pixel-font text centred on a world point, ink with a white outline. */
  function putText(ctx, cam, text, x, y, ink) {
    const rows = textRows(text), w = rows[0].length, left = Math.round(x - cam.x - w / 2), top = Math.round(y - cam.y);
    for (const [color, offsets] of [["#ffffff", [[-1, 0], [1, 0], [0, -1], [0, 1]]], [ink, [[0, 0]]]]) {
      ctx.fillStyle = color;
      for (const [ox, oy] of offsets) rows.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === "#") ctx.fillRect(left + rx + ox, top + ry + oy, 1, 1); }));
    }
  }

  /** Command. The penguin as it looks now. */
  function drawPenguin(ctx, cam) {
    const p = state.p, look = penguinLook(p, turbo);
    if (look === "crash") return put(ctx, cam, sprite("crash", SPRITES.crash), p.x, p.y + 4);
    if (look === "swim") return put(ctx, cam, sprite("swim", SPRITES.swim), p.x, p.y + 4);
    const index = Math.min(TURN_FRAMES - 1, Math.round(Math.abs(p.angle) / (Math.PI / 2) * (TURN_FRAMES - 1)));
    const set = look === "tuck" ? "tuck" : "slide", lift = jumpHeight(p);
    if (lift > 0) {  // the shadow stays on the snow
      ctx.fillStyle = mono ? "#000000" : "#c4d4e8";
      ctx.fillRect(Math.round(p.x - cam.x - 5), Math.round(p.y - cam.y - 2), 10, 3);
    }
    put(ctx, cam, sprite(`${set}${index}`, FRAMES[set][index], p.angle < 0), p.x, p.y + 10, lift);
  }

  /** Command. The walrus's ending: chomping, the burp, and the penguin flying into a snowbank. */
  function drawEnding(ctx, cam) {
    const e = state.ending, t = e.t;
    if (t < ENDING.burp) {
      const chew = Math.floor(t / 0.22) % 2 === 0;
      put(ctx, cam, chew ? sprite("walrusChomp", SPRITES.walrusChomp) : sprite("walrusChew", SPRITES.walrusChew), e.x, e.y);
      return;
    }
    const burping = t < ENDING.land + 0.4;
    put(ctx, cam, burping ? sprite("walrusBurp", SPRITES.walrusBurp) : sprite("walrus", SPRITES.walrus), e.x, e.y);
    if (burping) putText(ctx, cam, "BURP!", e.x - 2, e.y - 32, mono ? "#000000" : INK);
    const fly = burpFlight(e, t);
    if (t < ENDING.land) put(ctx, cam, sprite("crash", SPRITES.crash), fly.x, fly.y - 8, fly.h);
    else put(ctx, cam, sprite("stuck", SPRITES.stuck, Math.floor(t / 0.18) % 2 === 0), fly.x, fly.y);
  }

  /** Command. Draws the whole view. */
  function draw() {
    if (!canvas) return;
    const ctx = canvas.getContext("2d"), cam = camera();
    ctx.fillStyle = mono ? "#ffffff" : SNOW;
    ctx.fillRect(0, 0, cw, ch);
    for (let gy = Math.floor(cam.y / SPECK); gy <= Math.floor((cam.y + ch) / SPECK); gy++)  // sparkles in the snow
      for (let gx = Math.floor(cam.x / SPECK); gx <= Math.floor((cam.x + cw) / SPECK); gx++) {
        const h = hash2(gx, gy, state.seed);
        if (h > (mono ? 0.03 : 0.08)) continue;
        ctx.fillStyle = mono ? "#000000" : h < 0.01 ? "#ffffff" : SPECK_COLOR;
        ctx.fillRect(gx * SPECK + Math.floor(h * 97) % SPECK - cam.x, gy * SPECK + Math.floor(h * 991) % SPECK - cam.y, 1, 1);
      }
    state.track.forEach(([x, y], i) => {  // the belly groove: a 4-pixel brush along the track's points
      const [px, py] = state.track[i - 1] ?? [x, y];
      if (Math.abs(x - px) + Math.abs(y - py) > CELL) return;  // a new run's first point: no groove from the last one
      for (const [lx, ly] of linePixels(px, py, x, y)) fillRect(ctx, lx - cam.x - 2, ly - cam.y - 1, 4, 2, mono ? "#a0a0a0" : TRACK, mono);
    });
    if (cam.y < CELL) {  // the start banner across the top of the run
      for (let i = 0; i < 10; i++) fillRect(ctx, -40 + i * 8 - cam.x, -40 - cam.y, 8, 6, BANNER[i % 2], mono);
      put(ctx, cam, sprite("flagRed", SPRITES.flagRed), -42, -24);
      put(ctx, cam, sprite("flagBlue", SPRITES.flagBlue, true), 42, -24);
    }
    const objects = objectsIn(cam.x - CELL / 4, cam.y - CELL / 4, cam.x + cw + CELL / 4, cam.y + ch + CELL / 2, state.seed);
    let penguinDrawn = state.phase === "over";
    for (const o of objects) {
      if (!penguinDrawn && o.y > state.p.y) { drawPenguin(ctx, cam); penguinDrawn = true; }
      if (o.kind === "fish" && state.used[o.id]) continue;
      if (o.kind === "gate") {
        put(ctx, cam, sprite("flagRed", SPRITES.flagRed), o.x - GATE_W / 2 + 2, o.y);
        put(ctx, cam, sprite("flagBlue", SPRITES.flagBlue, true), o.x + GATE_W / 2 - 2, o.y);
      } else put(ctx, cam, sprite(o.kind, SPRITES[o.kind]), o.x, o.y);
    }
    if (!penguinDrawn) drawPenguin(ctx, cam);
    if (state.walrus) put(ctx, cam, state.walrus.frame < 1 ? sprite("walrus", SPRITES.walrus) : sprite("walrusRun", SPRITES.walrusRun), state.walrus.x, state.walrus.y);
    if (state.ending) drawEnding(ctx, cam);
    for (const f of state.floats) putText(ctx, cam, f.text, f.x, f.y - f.age * 14, mono ? "#000000" : INK);
  }

  $effect(() => { state; cw; ch; mono; turbo; untrack(draw); });
  $effect(() => { root?.focus({preventScroll: true}); });

  if (import.meta.env.DEV) {  // dev-only test hook
    globalThis.__games ??= {};
    globalThis.__games.toboggan = {get state() { return state; }, get paused() { return paused; }, get running() { return running; }};
  }

  // ---- input ----------------------------------------------------------------------------------------------------

  /** Command. Arrow keys steer while held; Space pauses (P, F and F2 are menu shortcuts). */
  function keydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === " ") { event.preventDefault(); event.stopPropagation(); togglePause(); return; }
    const key = KEYS[event.key];
    if (!key) return;
    event.preventDefault();
    held = {...held, [key]: true};
    aim = null;  // the keys take over from the mouse
    if (paused && state.phase === "sliding") paused = false;
    start();
  }

  /** Command. A steering key comes up. */
  function keyup(event) {
    const key = KEYS[event.key];
    if (key) held = {...held, [key]: false};
  }

  /** Query. A pointer event's position in canvas pixels. */
  function canvasPoint(event) {
    const box = canvas.getBoundingClientRect();
    return {x: (event.clientX - box.left) / box.width * cw, y: (event.clientY - box.top) / box.height * ch};
  }

  /** Command. The pointer steers: the penguin turns toward it. */
  function pointermove(event) {
    if (state.phase === "sliding" || aim) aim = canvasPoint(event);
  }

  /** Command. A click starts the run, or resumes a paused one, and hands steering to the mouse. */
  function pointerdown(event) {
    if (event.button !== 0) return;
    root?.focus({preventScroll: true});
    if (paused) { paused = false; return; }
    if (state.phase !== "over") aim = canvasPoint(event);
    start();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (arrow keys steer the penguin; the menus are the rest of the keyboard interface) -->
<div class="toboggan" bind:this={root} tabindex="-1" onkeydown={keydown} onkeyup={keyup}
  onblur={() => { held = {left: false, right: false, up: false, down: false}; }} style="--px:{PX}">
  <div class="view" bind:clientWidth={viewW} bind:clientHeight={viewH}>
    <canvas bind:this={canvas} width={cw} height={ch} style="width:{cw * PX}px;height:{ch * PX}px"
      onpointermove={pointermove} onpointerdown={pointerdown} onpointerleave={() => { aim = null; }}></canvas>
    {#if state.phase === "ready"}
      <div class="message r-raised">
        <b>Toboggan</b>
        <span>Press ↓ or click to start sliding.</span>
        <span>← → steer &nbsp; ↑ brake &nbsp; F turbo &nbsp; Space pause</span>
      </div>
    {:else if showOver}
      <div class="message r-raised">
        <b>The walrus got you!</b>
        <span>{metres(state)} m, {state.fish} fish, {score(state)} points{newBest ? " — a new best run!" : "."}</span>
        <button type="button" class="r-btn default" onclick={newGame}>New Run</button>
      </div>
    {:else if paused}
      <div class="message r-raised">
        <b>Paused</b>
        <span>Press Space or click to go on.</span>
      </div>
    {/if}
  </div>
  <div class="r-statusbar">
    <span class="r-status">Distance: {metres(state)} m</span>
    <span class="r-status">Time: {Math.floor(state.t / 60)}:{String(Math.floor(state.t % 60)).padStart(2, "0")}</span>
    <span class="r-status">Fish: {state.fish}</span>
    <span class="r-status">Score: {score(state)}</span>
    {#if turbo}<span class="r-status turbo">Turbo</span>{/if}
  </div>
</div>

<style>
  .toboggan { --gap: 6px; --pad: 10px; --message-w: 240px; display: flex; flex-direction: column; height: 100%; background: var(--r-face); outline: none; }
  .view { position: relative; flex: 1; min-height: 0; overflow: hidden; background: #f6f9ff; }
  canvas { display: block; image-rendering: pixelated; cursor: crosshair; }
  .message {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: var(--message-w);
    display: flex; flex-direction: column; align-items: center; gap: var(--gap); padding: var(--pad); text-align: center;
  }
  .message b { font-size: 1.2em; }
  .r-statusbar { padding: 2px; }
  .r-status { flex: 1 1 0; }
  .turbo { flex: 0 0 auto; font-weight: var(--r-font-bold); }
  :global([data-skin="pebble"]) .view { background: #ffffff; }
  :global([data-skin="pebble"]) .message { box-shadow: inset 0 0 0 1px #000000, 2px 2px #000000; background: #ffffff; }
</style>
