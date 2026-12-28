<!--
  PlacesDialog: the saved places. Rename in place (Enter or leaving the field), move up and down, remove, open. Every
  change is one undo step. Places are saved with the star on the weather plate or the Save command.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {app, openPlace, removePlace, renamePlace, reorderPlaces, setStatus} from "../lib/store.svelte.js";
  import {placeKey, placeLabel} from "../lib/forecast.js";

  let modal;

  /** Command. Opens the dialog. */
  export const open = () => modal.open();

  /** Command. Renames a place from its field; an empty name is refused and the old name returns. */
  function rename(place, input) {
    if (!input.value.trim()) {
      input.value = place.name;
      setStatus("warn", "A place needs a name");
      return;
    }
    if (input.value.trim() !== place.name) renamePlace(place, input.value);
  }

  /** Command. Moves a place one step up (-1) or down (1). */
  function move(index, step) {
    const keys = app.places.map(placeKey);
    [keys[index], keys[index + step]] = [keys[index + step], keys[index]];
    reorderPlaces(keys);
  }

  /** Command. Opens a place's forecast and closes the dialog. */
  function show(place) {
    modal.close();
    openPlace(place);
  }
</script>

<Modal bind:this={modal} title="Saved places" cancel="Close">
  {#if app.places.length}
    <ul class="places">
      {#each app.places as place, index (placeKey(place))}
        <li class="place">
          <input class="name" value={place.name} aria-label="Name of {placeLabel(place)}" onchange={event => rename(place, event.currentTarget)} />
          <span class="where">{placeLabel({...place, name: ""})}</span>
          <span class="tools joined-controls">
            <button class="icon-button theme-control" type="button" aria-label="Show forecast" onclick={() => show(place)}><iconify-icon icon="mdi:weather-partly-cloudy"></iconify-icon></button>
            <button class="icon-button theme-control" type="button" aria-label="Move up" disabled={index === 0} onclick={() => move(index, -1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
            <button class="icon-button theme-control" type="button" aria-label="Move down" disabled={index === app.places.length - 1} onclick={() => move(index, 1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
            <button class="icon-button theme-control" type="button" aria-label="Remove" onclick={() => removePlace(place)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
          </span>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">No saved places yet. Press the star on the weather plate to save the place you are looking at.</p>
  {/if}
</Modal>

<style>
  .places { list-style: none; margin: var(--zero); padding: var(--zero); border-top: var(--line-width) solid var(--line); }
  .place { display: grid; grid-template-columns: calc(5 * var(--toolbar-step)) minmax(var(--zero), 1fr) auto; align-items: center; height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  .name { height: var(--full); border: var(--zero); background: transparent; color: var(--text); padding: var(--zero) var(--text-inset) var(--zero) var(--zero); outline: none; min-width: var(--zero); }
  .name:focus { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .where { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: var(--zero) var(--text-inset); }
  .tools { display: flex; height: var(--full); }
  .tools :global(button) { height: var(--full); }
  .empty { margin: var(--zero); color: var(--muted); }
</style>
