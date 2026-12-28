<!--
  TrackPanel: the inspector's Mixer track tab. The selected mixer track: colour, name, mute and solo; an Add effect menu;
  volume and pan; then the effect chain as cards in signal order. Drag a card's handle to reorder (or use its up and down
  buttons). Choosing an effect in the mixer strip scrolls its card into view and highlights it. Props: menu (ParamMenu).
-->
<script>
  import {tick} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ColorSwatch from "./ColorSwatch.svelte";
  import ParamPanel from "./ParamPanel.svelte";
  import EffectCard from "./EffectCard.svelte";
  import {app, edit, selectedMixer, toggleSolo} from "../state/app.svelte.js";
  import {view} from "../state/views.svelte.js";
  import {MASTER} from "../model/project.js";
  import {addEffect, moveEffect} from "../state/mixerOps.js";
  import {EFFECTS, MIXER_SPECS} from "../model/specs.js";

  let {menu} = $props();

  const EFFECT_ITEMS = Object.entries(EFFECTS).map(([value, effect]) => ({value, label: effect.label, icon: effect.icon}));

  const track = $derived(selectedMixer());
  let list = $state();
  let drag = $state(null);  // {id, from, to}: the effect being dragged, its index and where it would land

  /** Command. Rename the track (one undo step); an empty name keeps the old one. */
  function rename(event) {
    const name = event.currentTarget.value.trim();
    if (!name) { event.currentTarget.value = track.name; return; }
    if (name !== track.name) edit(() => { track.name = name; });
  }

  $effect(() => {  // an effect was chosen elsewhere: bring its card into view
    const {trackId, effectId} = view.focus;
    view.focus.nonce;
    if (!track || trackId !== track.id) return;
    tick().then(() => list?.querySelector(`[data-effect="${effectId}"]`)?.scrollIntoView({block: "nearest"}));
  });

  /** Pure function. Index the dragged card would land on: how many other cards have their middle above the pointer. */
  function landing(y, draggedId) {
    return [...list.querySelectorAll(".card")].filter(card => card.dataset.effect !== draggedId).filter(card => {
      const box = card.getBoundingClientRect();
      return box.top + box.height / 2 < y;
    }).length;
  }

  /** Command. Press on a card's handle: follow the pointer until release, then move the effect. */
  function startReorder(event, effect, index) {
    if (event.button !== 0) return;
    event.preventDefault();
    drag = {id: effect.id, from: index, to: index};
    const move = moveEvent => { drag.to = landing(moveEvent.clientY, effect.id); };
    const end = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      const {to} = drag;
      drag = null;
      moveEffect(track.id, effect.id, to);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }

  /** Pure function. Position of an effect among the cards that are not being dragged (where the drop line goes). */
  const rank = effectId => track.effects.filter(each => each.id !== drag.id).findIndex(each => each.id === effectId);
</script>

{#if track}
  <div class="top">
    <div class="theme-toolbar" aria-label="Mixer track bar">
      <div class="bar-slot sq-1"><ColorSwatch value={track.color} label={`Colour of ${track.name}`} onchange={value => edit(() => { track.color = value; })} /></div>
      <label class="bar-field"><input aria-label="Track name" value={track.name} onchange={rename} /></label>
      <button class="theme-control sq-1" class:active={track.mute} type="button" aria-pressed={track.mute} aria-label={`Mute ${track.name}`} title="Mute" onclick={() => edit(() => { track.mute = !track.mute; })}>M</button>
      <button class="theme-control sq-1" class:active={track.solo} type="button" aria-pressed={track.solo} disabled={track.id === MASTER} aria-label={`Solo ${track.name}`} title={track.id === MASTER ? "The master is always heard" : "Solo (Alt-click: only this)"} onclick={event => toggleSolo(track, event)}>S</button>
    </div>
    <div class="theme-toolbar">
      <div class="bar-slot grow"><Dropdown items={EFFECT_ITEMS} value={null} ariaLabel="Add effect" onchange={type => addEffect(track.id, type)}>
        {#snippet trigger()}<iconify-icon icon="mdi:plus"></iconify-icon><span class="add">Add effect</span>{/snippet}
        {#snippet item(each)}<span class="choice"><iconify-icon icon={each.icon}></iconify-icon>{each.label}</span>{/snippet}
      </Dropdown></div>
    </div>
  </div>
  <ParamPanel specs={MIXER_SPECS} params={track} {menu} targetFor={spec => ({scope: "mixer", id: track.id, param: spec.key})} />
  <div class="list" bind:this={list} role="list" aria-label="Effects">
    {#each track.effects as effect, index (effect.id)}
      {#if drag && effect.id !== drag.id && rank(effect.id) === drag.to}<div class="drop" aria-hidden="true"></div>{/if}
      <div class="item" class:lifted={drag?.id === effect.id} role="listitem">
        <EffectCard {track} {effect} {index} count={track.effects.length} {menu} focused={view.focus.trackId === track.id && view.focus.effectId === effect.id} onhandle={event => startReorder(event, effect, index)} />
      </div>
    {/each}
    {#if drag && drag.to === track.effects.length - 1}<div class="drop" aria-hidden="true"></div>{/if}
    {#if !track.effects.length}<p class="hint">No effects on this track. Add one with Add effect.</p>{/if}
  </div>
{:else}
  <p class="hint">No mixer track selected. Click a strip in the mixer.</p>
{/if}

<style>
  .top:has(:global(:is(button, input):is(:hover, :focus), .dd-open)) { z-index: var(--raised-bar-layer); }  /* a raised control paints over the split handle at the pane edge (the handle is above the sticky header) */
  .top:has(:is(button, input):is(:hover, :focus), .dd-open) { z-index: var(--raised-bar-layer); }  /* a raised control paints over the split handle at the pane edge (the handle is above the sticky header) */
  .grow { flex: 1; min-width: var(--zero); }
  .add { text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); }
  .choice { display: flex; align-items: center; gap: var(--space-small); }
  .list { display: flex; flex-direction: column; }
  .item.lifted { opacity: var(--disabled-ink); }
  .drop { height: var(--line-width); background: var(--accent); position: relative; z-index: var(--sticky-layer); margin-top: calc(-1 * var(--line-width)); }
  .hint { margin: var(--zero); padding: var(--space-large); color: var(--muted); }
</style>
