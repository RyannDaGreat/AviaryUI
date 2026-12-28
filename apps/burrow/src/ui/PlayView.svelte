<!--
  PlayView: the game canvas (kept outside any split pane), the 2D overlay for damage numbers, and the docked panels. Owns the engine for the running game.
-->
<script>
  import {onMount, untrack} from "svelte";
  import {app, live, hud, refreshHud, toast} from "./app.svelte.js";
  import {settings} from "./settings.svelte.js";
  import {Engine} from "./engine.js";
  import StatusBar from "./StatusBar.svelte";
  import PanelHost from "./PanelHost.svelte";
  import BossBar from "./BossBar.svelte";
  import EventBar from "./EventBar.svelte";
  import DeathOverlay from "./DeathOverlay.svelte";

  const HUD_REFRESH_SECONDS = 0.1;
  let canvas, overlay, engine, hudClock = 0, last = 0, frameHandle;

  const blocked = () => app.panel !== null || app.paused || !!document.querySelector("dialog[open]");

  /** Command. Panels and pause react to UI keys from the input layer. */
  function onAction(name) {
    if (name === "pause") { if (app.panel) { app.panel = null; app.chest = null; app.npc = null; } else app.paused = !app.paused; return; }
    if (name === "creative") { if (live.game?.creative) app.panel = app.panel === "creative" ? null : "creative"; return; }
    const map = {inventory: "inventory", crafting: "crafting", map: "map"};
    if (map[name]) app.panel = app.panel === map[name] ? null : map[name];
    if (name === "debug") settings.quality.showFps = !settings.quality.showFps;
    if (name === "screenshot") engine.requestScreenshot();
  }

  onMount(() => {
    engine = new Engine({canvas, overlay, getSettings: () => settings, isBlocked: blocked, onAction, onError: e => { console.error(e); toast(`Screenshot failed: ${e.message}`); }});
    live.engine = engine;
    const tick = now => {
      frameHandle = requestAnimationFrame(tick);
      const dt = (now - last) / 1000; last = now; hudClock += dt;
      if (live.game && hudClock >= HUD_REFRESH_SECONDS) { hudClock = 0; refreshHud(live.game, engine.fps); }
    };
    frameHandle = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frameHandle); engine.stop(); live.engine = null; };
  });

  /** Command. When a new game starts: hand it to the engine and wire its events to the UI. */
  $effect(() => {
    app.gameRev;
    untrack(() => {
      const game = live.game;
      if (!engine || !game) return;
      engine.stop();
      engine.setGame(game);
      engine.start();
      game.on("openChest", ({idx}) => { const items = game.world.chests.get(idx)?.items; if (!items) throw new Error(`chest ${idx} has no contents`); live.chestItems = items; app.chest = {idx}; app.panel = "chest"; });
      game.on("openCrafting", () => { app.panel = "crafting"; });
      game.on("talk", ({npc}) => { app.npc = npc; app.panel = "talk"; });
      game.on("message", ({text, color}) => toast(text, color));
      game.on("readSign", ({text}) => toast(text || "The sign is blank"));
      game.on("picked", () => { app.rev++; });
      refreshHud(game, 0);
    });
  });
</script>

<div class="play">
  <div class="view">
    <canvas class="game-surface game-canvas" bind:this={canvas} aria-label="Game view" tabindex="-1"></canvas>
    <canvas class="game-surface game-overlay" bind:this={overlay} aria-hidden="true"></canvas>
    <BossBar />
    <EventBar />
    <DeathOverlay />
    {#if settings.quality.showFps}<div class="debug" role="status">{hud.fps} fps · {hud.position.x}, {hud.position.y}</div>{/if}
    {#if app.paused}<div class="paused" role="status">Paused. Press Esc to continue.</div>{/if}
    <PanelHost />
    <div class="toasts" aria-live="polite">{#each app.toasts as t (t.id)}<div class="toast">{t.text}</div>{/each}</div>
  </div>
  <StatusBar />
</div>

<style>
  .play { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; }
  .view { flex: 1; min-height: var(--zero); position: relative; background: var(--canvas); overflow: hidden; margin-top: calc(-1 * var(--line-width)); }
  .game-canvas, .game-overlay { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; }
  .game-overlay { pointer-events: none; }
  .debug, .paused { position: absolute; left: var(--space-large); top: var(--space-large); padding: var(--space-small) var(--space-medium); background: var(--panel); border: var(--line-width) solid var(--line); font-size: var(--font-size-small); }
  .paused { left: 50%; transform: translateX(-50%); }
  .toasts { position: absolute; left: var(--space-large); bottom: var(--space-large); display: flex; flex-direction: column; gap: var(--space-small); width: var(--toast-width); pointer-events: none; }
  .toast { padding: var(--space-small) var(--space-medium); background: var(--panel); border: var(--line-width) solid var(--strong-line); font-size: var(--font-size-small); }
</style>
