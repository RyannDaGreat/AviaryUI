<!--
  PlayView: the game screen. A dot-matrix display above the playfield, side panels with the table's goals, scores and controls,
  and touch zones. The canvases sit outside any SplitPane (a pane resize must never clear the game).
  Props: table (normalised), settings, audio (or null), testing (no high scores), hud (bindable status for the app's bars),
  onaction (a key action the app handles: pause, mute), ongameover ({score}).
  Instance methods: start(), restart(), pause(), nudge(dx, dy), unlockAudio().
-->
<script>
  import {onMount, untrack} from "svelte";
  import {Game} from "../game/game.js";
  import {TableRenderer} from "../game/render.js";
  import {Dmd, formatScore} from "../game/dmd.js";
  import {Particles, fxBurst} from "../game/particles.js";
  import {Controls} from "../game/input.js";
  import {loadScores} from "../game/storage.js";
  import {mulberry32, clamp, DEG} from "../game/geom.js";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  let {table, settings, audio = null, testing = false, hud = $bindable({}), scoresVersion = 0, onaction = () => {}, ongameover = () => {}} = $props();

  const TILT_DEGREES = 17;              // how far the playfield leans back
  const TILT_DISTANCE_RATIO = 1.7;      // the viewer's distance over the field's height (CSS perspective)
  const DMD_ASPECT = 4;                 // display width over height (the dots are 128 x 32)
  const MAX_FRAME = 1 / 20;             // s; a stalled tab must not become one huge step
  const HUD_PERIOD = 0.1;               // s between status updates for the panels
  const SHAKE_DECAY = 6;                // 1/s
  const SHAKE_UNITS = 4;                // table units of one nudge's shake
  const ROLL_FULL_SPEED = 2600;         // u/s at which the rolling sound is loudest
  const MUSIC_UPDATE_PERIOD = 0.5;      // s between music intensity updates
  const KEY_HELP = [
    {keys: [["Z"], ["ArrowLeft"], ["Shift"]], label: "Left flipper"},
    {keys: [["/"], ["ArrowRight"]], label: "Right flipper"},
    {keys: [["Space"], ["ArrowDown"]], label: "Plunger: hold, release"},
    {keys: [["A"], ["D"], ["W"]], label: "Nudge left, right, up"},
    {keys: [["Enter"]], label: "Start game"},
    {keys: [["P"]], label: "Pause"},
    {keys: [["M"]], label: "Mute"},
  ];

  let stage = $state(), fieldCanvas = $state(), dmdCanvas = $state();
  let size = $state({w: 0, h: 0});
  let loadError = $state("");
  let paused = $state(false);
  let scores = $state([]);
  let padStatus = $state("");
  const sideways = $derived(settings.layout === "sideways");
  const touchOn = $derived(settings.touch === "on" || (settings.touch === "auto" && matchMedia("(pointer: coarse)").matches));

  let game, renderer, dmd, particles;
  let controls = $state.raw();
  let raf = 0, last = 0, hudClock = 0, musicClock = 0, shake = {x: 0, y: 0, amp: 0}, rng = mulberry32(3);

  /**
   * Pure function. The share of a field's height that stays visible when it leans back about its bottom edge, seen from a
   * distance of `ratio` times its height (the top edge moves away and down).
   * @example tiltFactor(0, 1.7) // 1
   * @example tiltFactor(17, 1.7) // 0.8147 (about)
   */
  const tiltFactor = (degrees, ratio) => (Math.cos(degrees * DEG) * ratio) / (ratio + Math.sin(degrees * DEG));

  /**
   * Pure function. Size of the playfield and display that fit a box, keeping the table's proportions. `lean` is the visible share of the field's height (tiltFactor, or 1).
   * @example fitStage(400, 900, 0.5, 1) // {fieldW: 355, fieldH: 711, dmdH: 88}
   */
  function fitStage(boxW, boxH, aspect, lean) {
    let fieldH = boxH / (aspect / DMD_ASPECT + lean);
    let fieldW = fieldH * aspect;
    if (fieldW > boxW) { fieldW = boxW; fieldH = fieldW / aspect; }
    return {fieldW: Math.floor(fieldW), fieldH: Math.floor(fieldH), dmdH: Math.floor(fieldW / DMD_ASPECT)};
  }
  const lean = $derived(settings.tilt ? tiltFactor(TILT_DEGREES, TILT_DISTANCE_RATIO) : 1);
  const fit = $derived(size.w > 0 ? fitStage(sideways ? size.h : size.w, sideways ? size.w : size.h, table.width / table.height, lean) : {fieldW: 0, fieldH: 0, dmdH: 0});
  const hiddenTop = $derived(Math.round(fit.fieldH * (1 - lean)));  // the leaned field leaves this much of its box empty at the top

  export function unlockAudio() { audio?.unlock(); }
  /** Command. Starts a new game (or restarts the running one). */
  export function start() { unlockAudio(); paused = false; game.start(); }
  export function restart() { start(); }
  /** Command. Pauses or resumes. */
  export function pause() { if (game.phase === "attract") return; paused = !paused; if (paused) audio?.music.stop(0.2); else audio?.music.play(table.music); }
  /** Command. A nudge from the app (keys come through the controls). */
  export function nudge(dx, dy) { game.nudge(dx, dy); }
  export function isPaused() { return paused; }

  /** Command. Builds a game, renderer and display for the current table. */
  function load() {
    cancelAnimationFrame(raf);
    audio?.music.stop(0.1);
    paused = false;
    try {
      game = new Game(table, {seed: Date.now() % 100000});
    } catch (error) { loadError = error.message; game = null; return; }
    loadError = "";
    renderer = new TableRenderer(game.world);
    particles = new Particles();
    scores = testing ? [] : loadScores(table.id);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  $effect(() => { table; untrack(load); });
  $effect(() => { scoresVersion; scores = testing ? [] : loadScores(table.id); });
  $effect(() => { dmd = dmdCanvas ? new Dmd(dmdCanvas) : null; });

  /** Command. Sizes a canvas to its CSS size times the device pixel ratio. */
  function sizeCanvas(canvas, cssW, cssH) {
    const dpr = devicePixelRatio || 1;
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return dpr;
  }

  /** Command. One animation frame: input, game, sounds, effects, drawing. */
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, MAX_FRAME);
    last = now;
    if (!game || !fieldCanvas || fit.fieldW === 0) return;
    controls.pollGamepad();
    if (!paused) {
      game.update(dt, controls.state());
      handleOutput();
      particles.update(dt);
      shake.amp = Math.max(0, shake.amp - SHAKE_DECAY * dt * shake.amp - dt);
      shake.x = (rng() - 0.5) * 2 * shake.amp * SHAKE_UNITS; shake.y = (rng() - 0.5) * 2 * shake.amp * SHAKE_UNITS;
      rollSound();
    }
    draw();
    hudClock += dt; musicClock += dt;
    if (hudClock > HUD_PERIOD) { hudClock = 0; updateHud(); }
    if (musicClock > MUSIC_UPDATE_PERIOD && audio) { musicClock = 0; if (game.phase !== "attract") audio.music.setIntensity(game.intensity()); }
  }

  /** Command. Plays what the game asked for. */
  function handleOutput() {
    for (const out of game.takeOutput()) {
      if (out.kind === "sfx") audio?.sfx(out.name, {pan: out.pan, volume: out.volume, rate: out.rate});
      else if (out.kind === "fx") { if (settings.particles) fxBurst(particles, out, table.theme, game.world.parts); }
      else if (out.kind === "shake") { shake.amp = Math.max(shake.amp, out.amount); }
      else if (out.kind === "music") {
        if (out.action === "play") audio?.music.play(table.music);
        else if (out.action === "stop") audio?.music.stop(0.8);
        else if (out.action === "mood") audio?.music.setMood(out.mood);
      } else if (out.kind === "stinger") audio?.music.stinger(out.name);
      else if (out.kind === "gameOver") ongameover({score: out.score});
    }
  }

  /** Command. Quiet rolling sound from the fastest free ball. */
  function rollSound() {
    if (!audio) return;
    let fastest = 0;
    for (const ball of game.world.balls) if (!ball.held) fastest = Math.max(fastest, Math.hypot(ball.vx, ball.vy));
    audio.roll(clamp(fastest / ROLL_FULL_SPEED, 0, 1), 0);
  }

  /** Command. Draws the playfield and the display. */
  function draw() {
    const dpr = sizeCanvas(fieldCanvas, fit.fieldW, fit.fieldH);
    const ctx = fieldCanvas.getContext("2d");
    const scale = fieldCanvas.width / table.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    renderer.draw(ctx, {lights: game.lights, time: game.clock, scale, particles, floaters: game.floaters, shake: [shake.x, shake.y], attract: game.phase === "attract", tilted: game.tilted});
    if (dmd) {
      sizeCanvas(dmdCanvas, fit.fieldW, fit.dmdH);
      dmd.draw(game, game.clock, {title: table.name, tagline: table.tagline, scores, color: table.theme.dmd, prompt: touchOn ? "TAP START" : "PRESS ENTER"});
    }
  }

  /** Command. Copies the numbers the side panels and the app's bars show. */
  function updateHud() {
    hud = {phase: game.phase, score: game.score, ball: game.ballNo, balls: game.totalBalls, mult: game.mult, combo: game.combo, extra: game.extra, saved: game.ballSaveLeft, multiball: game.multiball,
      modes: [...game.modes.values()].map(mode => ({title: mode.title, left: mode.left})), tilted: game.tilted, paused};
    padStatus = controls.gamepadStatus();
  }

  onMount(() => {
    controls = new Controls({onAction: action => {
      unlockAudio();
      if (!game) return;
      if (action === "start") { if (game.phase === "attract" || game.phase === "over") start(); }
      else if (action === "nudgeLeft") game.nudge(-1, 0);
      else if (action === "nudgeRight") game.nudge(1, 0);
      else if (action === "nudgeUp") game.nudge(0, -1);
      else onaction(action);
    }});
    controls.attach();
    const observer = new ResizeObserver(([entry]) => { size = {w: entry.contentRect.width, h: entry.contentRect.height}; });
    observer.observe(stage);
    return () => { cancelAnimationFrame(raf); controls.detach(); observer.disconnect(); audio?.music.stop(0.1); };
  });

  /** Command. A touch zone or button pressed or released. */
  const touch = (name, on) => (event) => { event.preventDefault(); unlockAudio(); controls.setTouch(name, on); };
</script>

<div class="play" class:sideways>
  <aside class="side left" aria-label="Table information">
    <div class="prop-head">{table.name}</div>
    <p class="blurb">{table.tagline}</p>
    {#if table.help.length}
      <div class="prop-head">Goals</div>
      <ul class="goals">{#each table.help as line}<li>{line}</li>{/each}</ul>
    {/if}
    <div class="prop-head">High scores</div>
    {#if testing}<p class="blurb muted">Test play does not save scores.</p>
    {:else if scores.length === 0}<p class="blurb muted">No scores yet.</p>
    {:else}
      <ol class="scores">{#each scores as entry}<li><span>{entry.name}</span><span>{formatScore(entry.score)}</span></li>{/each}</ol>
    {/if}
  </aside>

  <div class="stage" bind:this={stage}>
    {#if loadError}
      <div class="error" role="alert"><strong>This table cannot be played.</strong><pre>{loadError}</pre></div>
    {/if}
    <div class="rot" style:width="{fit.fieldW}px" style:height="{fit.fieldH + fit.dmdH - hiddenTop}px" style:transform={sideways ? "rotate(-90deg)" : "none"}>
      <canvas class="dmd" bind:this={dmdCanvas} style:width="{fit.fieldW}px" style:height="{fit.dmdH}px" aria-label="Display"></canvas>
      <div class="field" style:width="{fit.fieldW}px" style:height="{fit.fieldH}px" style:margin-top="-{hiddenTop}px" style:transform={settings.tilt ? `perspective(${Math.round(fit.fieldH * TILT_DISTANCE_RATIO)}px) rotateX(${TILT_DEGREES}deg)` : "none"}>
        <canvas bind:this={fieldCanvas} style:width="{fit.fieldW}px" style:height="{fit.fieldH}px" aria-label="Playfield"></canvas>
      </div>
      {#if touchOn}
        <div class="zones">
          <button class="zone" type="button" aria-label="Left flipper" onpointerdown={touch("left", true)} onpointerup={touch("left", false)} onpointercancel={touch("left", false)} onpointerleave={touch("left", false)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
          <button class="zone" type="button" aria-label="Right flipper" onpointerdown={touch("right", true)} onpointerup={touch("right", false)} onpointercancel={touch("right", false)} onpointerleave={touch("right", false)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
        </div>
        <div class="touch-actions">
          <button class="theme-control icon-button" type="button" aria-label="Plunger" onpointerdown={touch("plunger", true)} onpointerup={touch("plunger", false)} onpointercancel={touch("plunger", false)}><iconify-icon icon="mdi:arrow-up-bold-circle-outline"></iconify-icon></button>
          <button class="theme-control icon-button" type="button" aria-label="Nudge left" onclick={() => game.nudge(-1, 0)}><iconify-icon icon="mdi:arrow-left-bold-outline"></iconify-icon></button>
          <button class="theme-control icon-button" type="button" aria-label="Nudge up" onclick={() => game.nudge(0, -1)}><iconify-icon icon="mdi:arrow-up-bold-outline"></iconify-icon></button>
          <button class="theme-control icon-button" type="button" aria-label="Nudge right" onclick={() => game.nudge(1, 0)}><iconify-icon icon="mdi:arrow-right-bold-outline"></iconify-icon></button>
        </div>
      {/if}
    </div>
    {#if hud.phase === "attract" && !loadError}
      <div class="overlay"><button class="theme-control bar-primary start" type="button" onclick={start}><iconify-icon icon="mdi:play"></iconify-icon>Start game</button></div>
    {/if}
    {#if paused}<div class="overlay paused" role="status">Paused</div>{/if}
  </div>

  <aside class="side right" aria-label="Controls">
    <div class="prop-head">Controls</div>
    {#each KEY_HELP as row}<div class="prop-row"><span>{row.label}</span><KeyCombo keys={row.keys[0]} aliases={row.keys.slice(1)} /></div>{/each}
    <div class="prop-head">Gamepad</div>
    <p class="blurb muted">{padStatus || controls?.gamepadStatus?.() || ""}</p>
  </aside>
</div>

<style>
  /* Stacking inside the stage, lowest first: the flipper zones, the touch buttons, then the Start and Paused overlays (the Start button must stay tappable above the zones). */
  .play { --zone-layer: 2; --touch-button-layer: 3; --overlay-layer: 4; flex: 1; min-width: var(--zero); display: flex; background: var(--canvas); }
  .side { width: var(--side-panel-width); flex: none; background: var(--panel); overflow-y: auto; border-right: var(--line-width) solid var(--line); }
  .side.right { border-right: var(--zero); border-left: var(--line-width) solid var(--line); }
  .blurb { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--text); font-size: var(--font-size-small); line-height: 1.5; }
  .goals { margin: var(--zero); padding: var(--space-small) var(--text-inset) var(--space-small) calc(var(--text-inset) + var(--space-large)); font-size: var(--font-size-small); line-height: 1.5; }
  .goals li + li { margin-top: var(--space-small); }
  .scores { margin: var(--zero); padding: var(--zero); list-style: none; }
  .scores li { display: flex; justify-content: space-between; height: var(--row-height); align-items: center; padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); font-family: var(--font-code); font-size: var(--font-size-small); }
  .stage { flex: 1; min-width: var(--zero); position: relative; display: flex; align-items: center; justify-content: center; padding: var(--stage-gap); overflow: hidden; background: radial-gradient(ellipse at 50% 30%, var(--stage-bg-1), var(--stage-bg-2) 75%); }
  .rot { position: relative; flex: none; display: flex; flex-direction: column; }
  .dmd { display: block; flex: none; border: var(--line-width) solid var(--strong-line); background: #070504; }
  .field { position: relative; flex: none; transform-origin: 50% 100%; }
  .field canvas { display: block; }
  .overlay { position: absolute; z-index: var(--overlay-layer); left: var(--zero); right: var(--zero); bottom: calc(2 * var(--toolbar-height)); display: flex; justify-content: center; pointer-events: none; }
  .overlay button { pointer-events: auto; width: calc(5 * var(--toolbar-step) + var(--line-width)); height: var(--toolbar-height); justify-content: center; }
  .overlay.paused { bottom: var(--zero); top: var(--zero); align-items: center; background: color-mix(in srgb, var(--canvas) 70%, transparent); font-size: var(--font-size-normal); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .error { position: absolute; inset: var(--space-large); z-index: var(--overlay-layer); padding: var(--space-large); background: var(--panel); border: var(--line-width) solid var(--color-error); overflow: auto; }
  .error pre { white-space: pre-wrap; font-family: var(--font-code); font-size: var(--font-size-small); }
  .zones { position: absolute; left: var(--zero); right: var(--zero); bottom: var(--zero); top: 45%; display: flex; z-index: var(--zone-layer); }
  .zone { flex: 1; background: transparent; border: var(--zero); color: var(--muted); display: flex; align-items: flex-end; justify-content: center; padding-bottom: var(--space-large); touch-action: none; }
  .zone:active { background: color-mix(in srgb, var(--accent) 12%, transparent); }
  .touch-actions { position: absolute; right: var(--space-small); top: 30%; z-index: var(--touch-button-layer); display: flex; flex-direction: column; gap: var(--space-small); }
  .touch-actions button { touch-action: none; }
  .play.sideways .side { display: none; }  /* a table lying down needs the whole width */
  /* Window widths (px) below which the side panels give way to the table; media queries cannot read tokens. */
  @media (max-width: 1100px) { .side.right { display: none; } }
  @media (max-width: 760px) { .side { display: none; } .stage { padding: var(--space-small); } }
</style>
