<!--
  LevelsView: the start screen. The built-in demo campaign (Play all, or any single level to play or edit) and the
  workspace's own levels (the pack being edited). Cards are drawn with the real renderer.
-->
<script>
  import LevelCard from "./LevelCard.svelte";
  import {DEMOS, CAMPAIGN} from "../demos/index.js";

  /** workspace, art, records ({levelKey: best score}); callbacks: play(levels, index, label), edit(...) */
  let {workspace, art, records, titleOn, ontitle, onplaydemos, oneditdemo, onplaywork, oneditwork, onnew, onopen, onsavepack} = $props();

  const mine = $derived((void workspace.editor.version, workspace.levels()));
</script>

<div class="levels" role="region" aria-label="Levels">
  <div class="theme-toolbar framed">
    <button class="icon-button theme-control" class:active={titleOn} type="button" aria-label="Title tune" aria-pressed={titleOn} onclick={ontitle}><iconify-icon icon="mdi:music-note"></iconify-icon></button>
    <span class="bar-label">Demo campaign</span><span class="bar-text">{CAMPAIGN.name} · {DEMOS.length} levels</span>
    <div class="bar-fill"></div>
    <button class="theme-control bar-primary sq-4" type="button" onclick={() => onplaydemos(0, false)}><iconify-icon icon="mdi:play-box-multiple-outline"></iconify-icon>Play all</button>
  </div>
  <div class="cards">
    {#each DEMOS as demo, index (demo.id)}
      <LevelCard level={demo.level} {art} blurb={demo.blurb} difficulty={demo.difficulty} record={records[demo.id] ?? 0} onplay={() => onplaydemos(index, true)} onedit={() => oneditdemo(index)} />
    {/each}
  </div>

  <div class="theme-toolbar framed">
    <span class="bar-label">Your levels</span><span class="bar-text">{workspace.packName} · {mine.length} {mine.length === 1 ? "level" : "levels"}</span>
    <div class="bar-fill"></div>
    <button class="theme-control sq-3" type="button" onclick={onnew}><iconify-icon icon="mdi:file-plus-outline"></iconify-icon>New</button>
    <button class="theme-control sq-3" type="button" onclick={onopen}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Open</button>
    <button class="theme-control sq-4" type="button" onclick={onsavepack}><iconify-icon icon="mdi:content-save-outline"></iconify-icon>Save pack</button>
    <button class="theme-control bar-primary sq-4" type="button" onclick={() => onplaywork(0, false)}><iconify-icon icon="mdi:play-box-multiple-outline"></iconify-icon>Play all</button>
  </div>
  <div class="cards">
    {#each mine as level, index (workspace.tabs[index].id)}
      <LevelCard {level} {art} record={records[`mine:${level.name}`] ?? 0} onplay={() => onplaywork(index, true)} onedit={() => oneditwork(index)} />
    {/each}
  </div>
</div>

<style>
  .levels { height: var(--full); overflow-y: auto; background: var(--background); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(10 * var(--toolbar-step)), 1fr)); gap: var(--space-large); padding: var(--space-large); }
  .levels > .theme-toolbar { position: sticky; top: var(--zero); z-index: var(--sticky-layer); }
  .levels > .theme-toolbar + .cards { margin-top: calc(-1 * var(--line-width)); }
  .cards :global(.card) { box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--line); }  /* the card's one outer line */
</style>
