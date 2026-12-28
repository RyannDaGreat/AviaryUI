<!--
  Theatre: the featured game of a collection, playing live above the filtered library. A small bar (title, pause, mute, restart, open the full view).
-->
<script>
  import {squares} from "../aviary/bar/squares.js";
  import {untrack} from "svelte";
  import Player from "./Player.svelte";
  import {library, setPref, recordPlay} from "../lib/state.svelte.js";
  import {go} from "../lib/router.svelte.js";
  import {watchSaves} from "../lib/saves.js";

  let {game} = $props();
  let paused = $state(false), player;

  $effect(() => { void game.id; paused = false; untrack(() => recordPlay(game)); });
  $effect(() => watchSaves(game.id));
</script>

<section class="theatre" aria-label={`Now playing: ${game.title}`}>
  <div class="theme-toolbar" aria-label="Theatre controls">
    <span class="bar-label joined-control" use:squares={{min: 3}}>Now playing</span>
    <span class="bar-text title">{game.title}</span>
    <span class="bar-text byline">{game.authors.join(", ")} · {game.year}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-pressed={paused} aria-label={paused ? "Resume" : "Pause"} onclick={() => paused = !paused}><iconify-icon icon={paused ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-pressed={library.prefs.muted} aria-label={library.prefs.muted ? "Unmute" : "Mute"} onclick={() => setPref("muted", !library.prefs.muted)}><iconify-icon icon={library.prefs.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Restart" onclick={() => player.restart()}><iconify-icon icon="mdi:restart"></iconify-icon></button>
    <button class="theme-control sq-4" type="button" onclick={() => go("play", game.id)}><iconify-icon icon="mdi:arrow-expand-all"></iconify-icon>Full view</button>
  </div>
  <div class="stage"><Player bind:this={player} {game} scale={library.prefs.scale} volume={library.prefs.volume} muted={library.prefs.muted} {paused} /></div>
</section>

<style>
  .theatre { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .stage { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .title { color: var(--text); font-family: var(--font-label); font-size: var(--font-size-normal); }
</style>
