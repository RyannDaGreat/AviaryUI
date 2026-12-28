<!-- The Gate Dialer panel (gates/runtime.js): what the ring reads like, a row per destination with its three glyphs (a click dials it), the keypad of glyphs to key an address by hand, and Close when the gate is open. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import Glyph from "./Glyph.svelte";
  import {GLYPH_COUNT, ADDRESS_LENGTH} from "../game/gates/address.js";

  let {game, onclose} = $props();
  let modal;
  let tick = $state(0);
  /** The glyphs keyed so far (indices), up to ADDRESS_LENGTH. */
  let keyed = $state([]);
  onMount(() => modal.open());
  export const close = () => modal.close();

  const gates = game.gates;
  const view = $derived((void tick, gates.view()));
  const keys = Array.from({length: GLYPH_COUNT}, (_, i) => i);
  /** Command. Dials a row, or the keyed address, and closes the panel when the dialling started so the player can watch the ring. */
  function dial(go) { if (go()) modal.close(); else tick++; }
  /** Command. Keys one more glyph (it joins the address, up to its length). */
  const key = i => { if (keyed.length < ADDRESS_LENGTH && !keyed.includes(i)) keyed = [...keyed, i]; };
</script>

<Modal bind:this={modal} title="Gate Dialer" cancel="Done" {onclose}>
  <div class="plain-body">
    {#if view.problem}
      <p class="error-text">{view.problem}</p>
    {:else if view.open}
      <p>The gate is open{#if view.openTo}, to <strong>{view.openTo}</strong>{/if}.</p>
      <p><button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => { gates.close(); modal.close(); }}>Close the gate</button></p>
    {:else if view.dialing}
      <p>Dialling.</p>
    {:else}
      <p class="note">The ring is whole. Pick a destination, or key three glyphs.</p>
    {/if}

    {#if !view.problem && !view.open && !view.dialing}
      {#each view.rows as row (row.key)}
        <div class="trade-row">
          <span class="address">{#each row.address as g}<Glyph index={g} />{/each}</span>
          <span>{row.name}</span><span class="grow"></span>
          <span class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 2}} onclick={() => dial(() => gates.dial(row.key))}>Dial</button></span>
        </div>
      {:else}
        <p class="note">No other gate is known yet.</p>
      {/each}

      <p><strong>Key an address</strong></p>
      <div class="trade-row">
        <span class="address">{#each Array.from({length: ADDRESS_LENGTH}, (_, i) => i) as slot}<Glyph index={keyed[slot] ?? 0} lit={slot < keyed.length} />{/each}</span>
        <span class="grow"></span>
        <span class="joined-controls">
          <button class="theme-control" type="button" use:squares={{min: 2}} disabled={!keyed.length} onclick={() => { keyed = []; }}>Clear</button>
          <button class="theme-control" type="button" use:squares={{min: 2}} disabled={keyed.length !== ADDRESS_LENGTH} onclick={() => dial(() => gates.dialAddress(keyed))}>Dial</button>
        </span>
      </div>
      <div class="keypad">
        {#each keys as i}<button class="theme-control glyph-key" type="button" disabled={keyed.includes(i)} aria-label={`Glyph ${i + 1}`} onclick={() => key(i)}><Glyph index={i} /></button>{/each}
      </div>
    {/if}
  </div>
</Modal>

<style>
  .address { display: flex; gap: var(--space-small); align-items: center; }
  .keypad { display: grid; grid-template-columns: repeat(var(--keypad-columns), max-content); gap: var(--space-small); }
  .glyph-key { display: flex; align-items: center; justify-content: center; }
</style>
