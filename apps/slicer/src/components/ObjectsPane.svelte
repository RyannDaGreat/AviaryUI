<!--
  Objects pane (Prepare view): the models on the plate, and the transform of the selected one
  (position, rotation, scale, size). Every number is a single-stroke cell; one undo step per burst of typing.
-->
<script>
  import {Euler, Quaternion} from "three";
  import {store} from "../store/store.svelte.js";
  import {worldBounds, dropToBed} from "../lib/placement.js";
  import {openModelDialog, editSelected} from "../lib/actions.js";

  const DEG = Math.PI / 180;
  const PERCENT = 100;
  const AXES = ["X", "Y", "Z"];
  const model = $derived(store.selectedModel);
  const bounds = $derived(model ? worldBounds(model) : null);
  const euler = $derived(model ? new Euler().setFromQuaternion(new Quaternion(...model.quat), "XYZ") : null);
  let lockScale = $state(true);

  /** Pure function. Number formatted for a cell: at most 2 decimals, no trailing zeros. @example shown(12.3456) // "12.35" */
  const shown = value => String(Math.round(value * 100) / 100);

  /** Command. Position cell edit: X and Y move the centre, Z lifts the lowest point. */
  function setPosition(axis, value) {
    editSelected(m => axis < 2 ? {...m, pos: m.pos.map((p, i) => i === axis ? value : p)} : {...m, pos: [m.pos[0], m.pos[1], m.pos[2] + value - worldBounds(m).min[2]]}, `pos${axis}`);
  }
  /** Command. Rotation cell edit (degrees, XYZ Euler of the model), then drop to the bed. */
  function setRotation(axis, degrees) {
    editSelected(m => {
      const e = new Euler().setFromQuaternion(new Quaternion(...m.quat), "XYZ");
      e[["x", "y", "z"][axis]] = degrees * DEG;
      const q = new Quaternion().setFromEuler(e);
      return dropToBed({...m, quat: [q.x, q.y, q.z, q.w]});
    }, `rot${axis}`);
  }
  /** Command. Scale cell edit (percent); all axes together while the lock is on. Zero and negative scales are not allowed: they would flip or collapse the mesh. */
  function setScale(axis, percent) {
    if (!(percent > 0)) return;
    editSelected(m => dropToBed({...m, scale: m.scale.map((s, i) => lockScale || i === axis ? percent / PERCENT : s)}), `scale${axis}`);
  }

  /** Command. Applies a cell's text on change; invalid text restores the stored value. */
  function commit(event, apply, current) {
    const value = Number.parseFloat(event.currentTarget.value);
    if (Number.isFinite(value)) apply(value); else event.currentTarget.value = shown(current);
  }
</script>

{#snippet triple(label, unit, values, apply, readonly = false)}
  <div class="row triple">
    <span class="row-label">{label}</span>
    {#each AXES as axis, i}
      <label class="cell" class:readonly><span class="axis">{axis}</span>
        <input type="number" step="any" aria-label={`${label} ${axis}`} {readonly} tabindex={readonly ? -1 : 0} value={shown(values[i])} onchange={event => commit(event, v => apply(i, v), values[i])} />
      </label>
    {/each}
    <span class="unit">{unit}</span>
  </div>
{/snippet}

<section class="pane" aria-label="Objects">
  <div class="theme-toolbar" aria-label="Objects bar">
    <span class="bar-label">Objects</span><span class="bar-text">{store.models.length}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Add model" title="Add model (Ctrl+O)" onclick={openModelDialog}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Duplicate" title="Duplicate (Ctrl+D)" disabled={!model} onclick={() => store.duplicateSelected()}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Delete" title="Delete (Del)" disabled={!model} onclick={() => store.deleteSelected()}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  </div>
  <div class="list" role="listbox" aria-label="Models on the plate">
    {#each store.models as each (each.id)}
      {@const warnings = store.modelWarnings(each)}
      {@const size = worldBounds(each)}
      <button class="item" class:selected={each.id === store.selected} role="option" aria-selected={each.id === store.selected} type="button" onclick={() => store.selected = each.id}>
        <span class="name">{each.name}</span>
        {#if warnings.length}<iconify-icon class="warn" icon="mdi:alert" title={warnings.join(". ")} role="img" aria-label={warnings.join(". ")}></iconify-icon>{/if}
        <span class="dims">{shown(size.max[0] - size.min[0])} × {shown(size.max[1] - size.min[1])} × {shown(size.max[2] - size.min[2])}</span>
      </button>
    {:else}
      <p class="empty">No models yet. Drop a file on the plate, or use Open model.</p>
    {/each}
  </div>
  <div class="theme-toolbar" aria-label="Transform bar">
    <span class="bar-label">Transform</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" class:active={lockScale} type="button" aria-pressed={lockScale} aria-label="Scale all axes together" title="Uniform scale" onclick={() => lockScale = !lockScale}><iconify-icon icon={lockScale ? "mdi:link-variant" : "mdi:link-variant-off"}></iconify-icon></button>
  </div>
  <div class="inspector" class:idle={!model}>
    {#if model}
      {@render triple("Position", "mm", [model.pos[0], model.pos[1], bounds.min[2]], setPosition)}
      {@render triple("Rotation", "°", [euler.x / DEG, euler.y / DEG, euler.z / DEG], setRotation)}
      {@render triple("Scale", "%", model.scale.map(s => s * PERCENT), setScale)}
      {@render triple("Size", "mm", bounds.max.map((hi, i) => hi - bounds.min[i]), () => {}, true)}
    {:else}
      <p class="empty">Select a model to move, turn or scale it.</p>
    {/if}
  </div>
</section>

<style>
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); overflow: clip; }
  .list { flex: 1; min-height: var(--zero); overflow-y: auto; border-bottom: var(--line-width) solid var(--line); }
  .item { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--row-height); padding: var(--zero) var(--text-inset); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: transparent; text-align: left; cursor: pointer; }
  .item:hover { background: var(--hover); }
  .item.selected { background: var(--selection); box-shadow: inset var(--line-width) var(--zero) var(--accent); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dims { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); white-space: nowrap; }
  .warn { color: var(--color-error); transform: none; }
  .empty { margin: var(--zero); padding: var(--space-large) var(--text-inset); color: var(--muted); }
  .inspector { flex: none; height: calc(4 * var(--row-height) + var(--line-width)); background: var(--panel); }  /* four rows reserved, so selecting never moves the list */
  .row { display: grid; grid-template-columns: calc(2 * var(--toolbar-step) + var(--line-width)) repeat(3, 1fr) var(--unit-width); height: var(--row-height); border-bottom: var(--line-width) solid var(--line); }
  .row-label { display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .cell { display: flex; align-items: center; border-left: var(--line-width) solid var(--line); min-width: var(--zero); }
  .cell:focus-within { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .axis { padding-left: var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .cell input { flex: 1; min-width: var(--zero); width: var(--zero); height: var(--full); border: var(--zero); background: transparent; padding: var(--zero) var(--text-inset); font-family: var(--font-code); text-align: right; outline: none; appearance: textfield; -moz-appearance: textfield; }
  .cell input::-webkit-inner-spin-button, .cell input::-webkit-outer-spin-button { appearance: none; margin: var(--zero); }
  .readonly input { color: var(--muted); }
  .unit { display: flex; align-items: center; justify-content: center; border-left: var(--line-width) solid var(--line); color: var(--muted); font-size: var(--font-size-small); }
  .inspector.idle { display: flex; }
</style>
