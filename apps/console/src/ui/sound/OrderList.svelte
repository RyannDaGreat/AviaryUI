<!--
  OrderList: the song column of the tracker. Song select, name, tempo and length; the order list (which pattern plays at
  each position: click to edit that pattern; the loop marker shows where the song returns after its end; the playing
  position is tinted); and the bars that add, remove, move and re-point entries and set the loop.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import NumberField from "./NumberField.svelte";
  import {app, getCart} from "../../state.svelte.js";
  import {SONG_COUNT, PATTERN_COUNT} from "../../machine/spec.js";
  import {musicPrefs as prefs} from "./prefs.svelte.js";
  import {editMusic} from "./music.js";
  import {songSeconds, clock} from "./tracker.js";

  let {playOrder = -1} = $props();  // the order position the song plays now, -1 when it is not playing
  const MAX_BPM = 255;  // the chip's tempo range (a T effect holds the tempo in one byte)

  const song = $derived((void app.rev.music, void app.cartRev, {...getCart().songs[app.selectedSong]}));
  const songItems = $derived((void app.rev.music, void app.cartRev, getCart().songs.map((entry, id) => ({value: id, label: `${id} ${entry.name}`}))));
  const selected = $derived(Math.min(prefs.order, Math.max(0, song.order.length - 1)));
  let list = $state();

  $effect(() => {  // keep the selected entry in view
    void selected;
    list?.querySelector(".entry.selected")?.scrollIntoView({block: "nearest"});
  });

  /** Command. Selects an order entry and shows its pattern. */
  function choose(index) {
    prefs.order = index;
    const pattern = getCart().songs[app.selectedSong].order[index];
    if (pattern !== undefined) app.selectedPattern = pattern;
  }

  /** Command. Changes the selected song (one undo step) and keeps the selection on a real entry. */
  function change(label, mutate) {
    editMusic(label, cart => mutate(cart.songs[app.selectedSong]));
    const order = getCart().songs[app.selectedSong].order;
    choose(Math.min(prefs.order, Math.max(0, order.length - 1)));
  }

  /** Command. Inserts an entry after the selected one, playing the pattern on show. */
  function add() {
    const at = song.order.length ? selected + 1 : 0;
    change("add order entry", entry => { entry.order.splice(at, 0, app.selectedPattern); if (entry.loop >= at && entry.order.length > 1) entry.loop++; });
    choose(at);
  }

  /** Command. Removes the selected entry. */
  function remove() {
    change("remove order entry", entry => { entry.order.splice(selected, 1); if (entry.loop > selected || entry.loop >= entry.order.length) entry.loop = Math.max(0, entry.loop - 1); });
  }

  /** Command. Moves the selected entry up or down; the loop marker stays on its entry. */
  function move(by) {
    const to = selected + by;
    if (to < 0 || to >= song.order.length) return;
    change("move order entry", entry => {
      [entry.order[selected], entry.order[to]] = [entry.order[to], entry.order[selected]];
      if (entry.loop === selected) entry.loop = to; else if (entry.loop === to) entry.loop = selected;
    });
    choose(to);
  }

  /** Command. Points the selected entry at another pattern (wraps round the 64). */
  function repoint(by) {
    if (!song.order.length) return;
    change("order pattern", entry => { entry.order[selected] = (((entry.order[selected] + by) % PATTERN_COUNT) + PATTERN_COUNT) % PATTERN_COUNT; });
  }

  /** Pure function. Two-digit number. @example pad2(5) // "05" */
  const pad2 = value => String(value).padStart(2, "0");
</script>

<div class="order-column">
  <div class="theme-toolbar framed" aria-label="Song bar">
    <div class="bar-slot sq-4"><Dropdown items={songItems} value={app.selectedSong} ariaLabel="Song" onchange={value => { app.selectedSong = value; prefs.order = 0; choose(0); }} /></div>
  </div>
  <div class="theme-toolbar framed" aria-label="Song name bar">
    <label class="bar-field" title="Song name"><input type="text" value={song.name} aria-label="Song name" spellcheck="false"
      onchange={event => { const name = event.currentTarget.value; if (name !== song.name) editMusic("song name", cart => { cart.songs[app.selectedSong].name = name; }); }} /></label>
  </div>
  <div class="theme-toolbar framed" aria-label="Tempo bar">
    <NumberField label="Bpm" title="Tempo (beats per minute)" value={song.bpm} min={1} max={MAX_BPM} squares={2} onchange={value => change("tempo", entry => { entry.bpm = value; })} />
    <span class="joined-control bar-readout sq-2" title="Song length">{clock(songSeconds(song))}</span>
  </div>
  <div class="list" bind:this={list} role="listbox" aria-label="Order list">
    {#each song.order as pattern, index}
      <button type="button" role="option" class={["entry", {selected: index === selected, playing: index === playOrder}]} aria-selected={index === selected} onclick={() => choose(index)}>
        <span class="index">{pad2(index)}</span><span class="pattern">P{pad2(pattern)}</span>
        <span class="mark">{#if index === song.loop}<iconify-icon icon="mdi:repeat" title="Loop returns here"></iconify-icon>{/if}</span>
      </button>
    {:else}
      <p class="empty">Add the pattern on show with +.</p>
    {/each}
  </div>
  <div class="theme-toolbar framed" aria-label="Order bar">
    <button class="icon-button theme-control" type="button" aria-label="Add entry" onclick={add}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Remove entry" disabled={!song.order.length} onclick={remove}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Move up" disabled={selected < 1} onclick={() => move(-1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Move down" disabled={selected >= song.order.length - 1} onclick={() => move(1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
  </div>
  <div class="theme-toolbar framed" aria-label="Entry bar">
    <button class={["icon-button theme-control", {active: song.order.length && song.loop === selected}]} type="button" aria-pressed={song.order.length > 0 && song.loop === selected} aria-label="Loop here"
      disabled={!song.order.length} onclick={() => change("loop", entry => { entry.loop = selected; })}><iconify-icon icon="mdi:repeat"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Previous pattern" disabled={!song.order.length} onclick={() => repoint(-1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
    <span class="joined-control bar-readout sq-1" title="Entry's pattern">{song.order.length ? pad2(song.order[selected]) : "–"}</span>
    <button class="icon-button theme-control" type="button" aria-label="Next pattern" disabled={!song.order.length} onclick={() => repoint(1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
  </div>
</div>

<style>
  .order-column { position: relative; flex: none; width: var(--sound-side-width); display: flex; flex-direction: column; background: var(--canvas); }
  .order-column > * + * { margin-top: calc(-1 * var(--line-width)); }  /* stacked parts share one line */
  .list { flex: 1; min-height: var(--zero); overflow: auto; scrollbar-width: thin; border: var(--line-width) solid var(--line); background: var(--canvas); }
  .entry { display: flex; align-items: center; gap: var(--space-medium); width: var(--full); height: var(--tracker-row); padding: var(--zero) var(--text-inset); border: var(--zero);
    background: none; color: var(--text); font-family: var(--font-code); font-size: var(--font-size-small); text-align: left; cursor: pointer; }
  .entry:hover { background: var(--hover); }
  .entry.playing { background: var(--tracker-play); }
  .entry.selected { background: var(--selection); color: var(--accent); }  /* accent ink: the themes' selection and hover fills are too close to tell apart */
  .entry.selected .index { color: var(--accent); }
  .index { color: var(--muted); }
  .mark { margin-left: auto; display: flex; color: var(--accent); }
  .empty { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
