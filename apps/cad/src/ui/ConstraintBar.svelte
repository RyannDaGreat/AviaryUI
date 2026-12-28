<!--
  ConstraintBar: the third bar in sketch mode. The constraint commands (they act on the selection), construction
  and delete, and the solver's status: degrees of freedom left, or what is wrong.
-->
<script>
  import {ui} from "./ui.svelte.js";
  import {CONSTRAINTS} from "./tools.js";
  import {tip} from "./registry.svelte.js";

  let {onconstrain, onconstruction, ondelete} = $props();  // onconstrain(type)

  const status = $derived(ui.sketchStatus);
  const solverText = $derived(!status ? "Solving" : status.status !== "ok" ? status.status : status.empty ? "Empty sketch" : status.dof === 0 ? "Fully constrained" : `${status.dof} free`);
</script>

<div class="theme-toolbar" aria-label="Constraints">
  {#each CONSTRAINTS as constraint (constraint.type)}
    <button class="icon-button theme-control" type="button" aria-label={constraint.label} title={tip(constraint.label, `constraint-${constraint.type}`)}
      onclick={() => onconstrain(constraint.type)}><iconify-icon icon={constraint.icon}></iconify-icon></button>
  {/each}
  <button class="icon-button theme-control" type="button" aria-label="Construction" title={tip("Construction", "sketch-construction")} onclick={onconstruction}><iconify-icon icon="cad:construction"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete" title={tip("Delete", "sketch-delete")} onclick={ondelete}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout sq-6" class:solved={status?.status === "ok" && status.dof === 0 && !status.empty} class:bad={status && status.status !== "ok"} role="status" aria-label="Solver status">{solverText}</span>
</div>

<style>
  .solved { color: var(--accent); }
  .bad { color: var(--color-error); }
</style>
