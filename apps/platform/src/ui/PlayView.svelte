<!--
  PlayView: plays a list of levels (one level, or a campaign in order) in a canvas. Pausing and clearing a level open
  shared dialogs. The Runner does the game loop, sound and input; this view carries a campaign from level to level and
  reports best scores.
-->
<script>
  import {onMount, untrack} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {Runner} from "../game/runner.js";
  import {playJingle} from "../game/music.js";
  import {STEP_HZ} from "../game/constants.js";

  /**
   * levels: the levels to play in order; keys: a record key for each; start: first index; campaign: carry on to the next
   * level after a clear; spawn: tile to start on (play from here); exitLabel: where Back goes; onexit(); onrecord(key, score)
   */
  let {art, levels, keys, start = 0, campaign = false, spawn = null, exitLabel = "Back", onexit, onrecord} = $props();

  let index = $state(untrack(() => start));
  let canvas, host, runner, pauseModal, clearModal;
  let phase = $state("idle");
  let result = $state(null);  // {stats, deaths, steps, best} of the level just cleared
  let totals = $state({score: 0, gems: 0, gemsTotal: 0, coins: 0, enemies: 0, deaths: 0, steps: 0});
  let finished = $state(false);  // the last level of a campaign is cleared

  const level = $derived(levels[index]);
  const last = $derived(!campaign || index === levels.length - 1);
  const HINTS = [["Move", "← →  A D"], ["Jump", "Space  Z  K"], ["Run / throw", "Shift  X  J"], ["Duck", "↓  S"], ["Pause", "Esc  P"], ["Restart", "R"]];

  /** Command. Starts the current level, carrying the penguin's size and charm along in a campaign. */
  function begin(carry = {}) {
    result = null;
    runner.start(level, {spawn: index === start ? spawn : null, ...carry});
  }

  /** Command. The runner's phase changed: open or close the dialogs. */
  function onphase(next, info) {
    phase = next;
    if (next === "paused") pauseModal.open();
    else if (pauseModal?.isOpen()) pauseModal.close();
    if (next === "clear") clear(info);
  }

  /** Command. Level cleared: tally, record, and show the result dialog. */
  function clear({stats, deaths, game}) {
    const best = onrecord?.(keys[index], stats.score) ?? false;
    result = {stats: {...stats}, deaths, steps: game.step, best, big: game.player.big, power: game.player.power};
    totals = {score: totals.score + stats.score, gems: totals.gems + stats.gems, gemsTotal: totals.gemsTotal + stats.gemsTotal, coins: totals.coins + stats.coins, enemies: totals.enemies + stats.enemies, deaths: totals.deaths + deaths, steps: totals.steps + game.step};
    finished = last;
    if (finished && campaign) playJingle("campaign");
    clearModal.open();
  }

  /** Command. Next level of the campaign, carrying size and charm. */
  function next() {
    clearModal.close();
    index += 1;
    begin({big: result.big, power: result.power});
  }

  /** Command. Plays the level again from the start. */
  function again() {
    clearModal.close();
    if (campaign && finished) { index = start; totals = {score: 0, gems: 0, gemsTotal: 0, coins: 0, enemies: 0, deaths: 0, steps: 0}; finished = false; }
    begin();
  }

  /** Query. Seconds as m:ss. @example clock(125 * 60) // "2:05" */
  const clock = steps => `${Math.floor(steps / STEP_HZ / 60)}:${String(Math.floor(steps / STEP_HZ) % 60).padStart(2, "0")}`;

  onMount(() => {
    runner = new Runner(canvas, art, {onphase});
    const resize = () => runner.resize(host.clientWidth, host.clientHeight);
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    begin();
    if (new URLSearchParams(location.search).get("dialog") === "clear") clear({stats: runner.game.stats, deaths: 0, game: runner.game});  // for the browser checks: shows the result dialog at once
    window.__runner = runner;  // read by the browser checks (tests drive the keyboard and read the game state)
    return () => { observer.disconnect(); runner.stop(); delete window.__runner; };
  });
</script>

<div class="play">
  <div class="theme-toolbar" aria-label="Play bar">
    <button class="icon-button theme-control" type="button" aria-label={exitLabel} onclick={onexit}><iconify-icon icon="mdi:arrow-left"></iconify-icon></button>
    <span class="bar-label">{level.name}</span>
    {#if campaign}<span class="bar-readout">{index + 1} / {levels.length}</span>{/if}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Restart" onclick={() => runner.restart()}><iconify-icon icon="mdi:restart"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Pause" aria-pressed={phase === "paused"} disabled={phase === "clear"} onclick={() => runner.pause(true)}><iconify-icon icon="mdi:pause"></iconify-icon></button>
  </div>
  <div class="stage" bind:this={host}><canvas bind:this={canvas} aria-label="Game"></canvas></div>
</div>

<Modal bind:this={pauseModal} title="Paused" class="fit" cancel={null} onclose={() => { if (runner?.phase === "paused") runner.pause(false); }}>
  <table class="facts"><tbody>{#each HINTS as [action, combo]}<tr><th scope="row">{action}</th><td>{combo}</td></tr>{/each}</tbody></table>
  {#snippet start()}<button class="theme-control" type="button" use:squares={{min: 2}} title={exitLabel} onclick={onexit}>Quit</button>{/snippet}
  {#snippet actions()}
    <button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => { pauseModal.close(); runner.restart(); }}>Restart</button>
    <button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={() => pauseModal.close()}>Resume</button>
  {/snippet}
</Modal>

<Modal bind:this={clearModal} title={finished && campaign ? "Campaign complete" : "Level clear"} class="fit" cancel={null} onclose={() => { if (phase === "clear") onexit(); }}>
  {#if result}
    <table class="facts"><tbody>
      <tr><th scope="row">{finished && campaign ? "Total score" : "Score"}</th><td>{(finished && campaign ? totals.score : result.stats.score).toLocaleString()}{result.best && !(finished && campaign) ? "  · new best" : ""}</td></tr>
      <tr><th scope="row">Star gems</th><td>{finished && campaign ? totals.gems : result.stats.gems} / {finished && campaign ? totals.gemsTotal : result.stats.gemsTotal}</td></tr>
      <tr><th scope="row">Coins</th><td>{finished && campaign ? totals.coins : result.stats.coins}</td></tr>
      <tr><th scope="row">Enemies</th><td>{finished && campaign ? totals.enemies : result.stats.enemies}</td></tr>
      <tr><th scope="row">Time</th><td>{clock(finished && campaign ? totals.steps : result.steps)}</td></tr>
      <tr><th scope="row">Falls and hits</th><td>{finished && campaign ? totals.deaths : result.deaths}</td></tr>
    </tbody></table>
  {/if}
  {#snippet start()}<button class="theme-control" type="button" use:squares={{min: 2}} title={exitLabel} onclick={() => { phase = "idle"; clearModal.close(); onexit(); }}>Quit</button>{/snippet}
  {#snippet actions()}
    <button class="theme-control" class:primary={last} type="button" use:squares={{min: 2}} onclick={again}>{finished && campaign ? "Play again" : "Replay"}</button>
    {#if !last}<button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={next}>Next level</button>{/if}
  {/snippet}
</Modal>

<style>
  .play { display: flex; flex-direction: column; height: var(--full); background: var(--canvas); }
  .stage { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); overflow: hidden; }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); display: block; image-rendering: pixelated; }
  .facts { border-collapse: collapse; min-width: calc(12 * var(--toolbar-step)); }
  .facts :is(th, td) { height: var(--row-height); padding: var(--zero) var(--text-inset); text-align: left; border-bottom: var(--line-width) solid var(--line); }
  .facts th { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; font-weight: normal; letter-spacing: var(--letter-spacing); }
  .facts td { font-family: var(--font-code); text-align: right; }
</style>
