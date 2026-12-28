<!-- The craft plan window: how the pack gets to an item through a chain of crafts. It lists the ways (when there are several), the steps in order,
     what is used and what is left over, and where each craft happens. Nothing is consumed until a button in the footer is pressed:
     "Craft all" runs every step, "Step by step" runs one craft per press. Cancel (focused first, so Enter alone does nothing) closes it. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import ItemIcon from "./ItemIcon.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {ITEM} from "../game/items.js";
  import {itemtip} from "./itemtip.svelte.js";
  import {planView, closePlan, packChanged} from "./planview.svelte.js";
  import {plansOf, packProblem, runStep, runSteps, itemName, amountText, amountsText, stepsText, stationsText, chipOf} from "../game/craftplanrun.js";
  import {stationLabel} from "../game/describe.js";

  let {game, sheet} = $props();
  let modal;
  let tick = $state(0);              // goes up after every craft: the plans are searched again on the new pack
  let chosen = $state(0);            // index of the plan picked in the list of ways
  let frozen = $state.raw(null);     // the plan being walked step by step (it stays as it was when the walk began)
  let done = $state(0);              // steps of the frozen plan already crafted
  let stopped = $state("");          // why a run ended early

  const key = $derived(planView.key);
  const plans = $derived((void tick, plansOf(game, key)));
  const plan = $derived(frozen ?? plans[Math.min(chosen, plans.length - 1)] ?? null);
  const remaining = $derived(plan ? plan.steps.slice(done) : []);
  const problem = $derived.by(() => {
    if (!plan) return "";
    if (plan.missing.length) return `Stand near a ${plan.missing.map(stationLabel).join(" and a ")} first`;
    return packProblem(game.inventory, {steps: remaining});
  });
  const ready = $derived(!!plan && !problem);

  // the modal focuses its last footer button (the main action); Cancel first instead, so a stray Enter consumes nothing
  onMount(() => { modal.open(); document.querySelector("dialog.craft-plan footer button")?.focus(); });

  /** Command. Crafts every step still to do, in order; closes when the item is made. Stops at the first step that fails. */
  function craftAll() {
    const run = plan, steps = remaining;  // read before crafting: the plans are searched again on the new pack as soon as it changes
    const count = runSteps(game, steps);
    if (frozen) done += count;
    packChanged(); tick++;
    finish(count === steps.length, run);
  }
  /** Command. Crafts one step; the first press freezes the plan so it does not change under the player. */
  function craftStep() {
    if (!frozen) { frozen = plan; done = 0; }
    const run = frozen, ok = runStep(game, run.steps[done]);
    if (ok) done++;
    packChanged(); tick++;
    finish(ok && done === run.steps.length, run);
  }
  /** Command. After a run: announce and close when the whole plan is done, else say where it stopped. */
  function finish(complete, run) {
    if (complete) { game.say(`Made ${amountText([key, run.made.n])}`); modal.close(); return; }
    stopped = "A step could not run. What was already made stays in the pack.";
  }
  const stepLabel = s => amountText([s.out, s.makes]);
</script>

<Modal bind:this={modal} title="Craft plan" class="craft-plan" cancel={frozen ? "Stop" : "Cancel"} onclose={closePlan}>
  {#snippet actions()}
    {#if frozen}
      <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!ready} onclick={craftAll}>Finish</button>
      <button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!ready} onclick={craftStep}>Next step</button>
    {:else}
      <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!ready} onclick={craftStep}>Step by step</button>
      <button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!ready} onclick={craftAll}>Craft all</button>
    {/if}
  {/snippet}

  <div class="plan-head" use:itemtip={ITEM[key]}>
    <ItemIcon {sheet} id={ITEM[key]} /><strong>{itemName(key)}</strong>{#if plan && plan.made.n > 1}<span class="note">makes {plan.made.n}</span>{/if}
  </div>

  {#if !plan}
    <p class="note">The pack cannot make this any more.</p>
  {:else}
    {#if plans.length > 1 && !frozen}
      <span class="section-title">Ways to make it ({plans.length})</span>
      <div class="ways" role="radiogroup" aria-label="Ways to make it">
        {#each plans as p, i}
          {@const chip = chipOf(p)}
          <button class="way" class:selected={i === chosen} role="radio" aria-checked={i === chosen} type="button" onclick={() => { chosen = i; }}>
            <span class="way-top"><span class="way-name">Plan {i + 1}</span><span class="chip" class:bad={chip.bad}>{chip.text}</span></span>
            <span class="way-cost">Uses {amountsText(p.spent)}{p.leftovers.length ? `. Left over ${amountsText(p.leftovers)}` : ""}</span>
          </button>
        {/each}
      </div>
    {/if}

    <span class="section-title">Steps ({plan.steps.length})</span>
    <ol class="steps" aria-label="Steps in order">
      {#each plan.steps as s, i}
        <li class="step" class:finished={frozen && i < done} class:current={frozen && i === done}>
          <span class="number">{i + 1}</span>
          <span class="step-item" use:itemtip={ITEM[s.out]}><ItemIcon {sheet} id={ITEM[s.out]} /><span class="step-name">{stepLabel(s)}</span></span>
          <span class="step-from">from {amountsText(s.uses)}</span>
          <span class="step-where">{s.station === "hand" ? "By hand" : `At the ${stationLabel(s.station)}`}</span>
        </li>
      {/each}
    </ol>

    <div class="totals">
      <div class="line"><span class="label">Uses</span><span>{amountsText(plan.spent)}</span></div>
      <div class="line"><span class="label">Makes</span><span>{amountText([key, plan.made.n])}</span></div>
      <div class="line"><span class="label">Left over</span><span>{amountsText(plan.leftovers)}</span></div>
      <div class="line" class:bad={plan.missing.length}><span class="label">Where</span><span>{stationsText(plan)}{plan.missing.length ? " (not near)" : ""}</span></div>
    </div>
    <p class="problem error-text" role="alert">{problem || stopped}</p>
  {/if}
</Modal>

<style>
  :global(dialog.modal.craft-plan) { --plan-width: calc(24 * var(--toolbar-height)); --plan-ways-height: calc(6 * var(--toolbar-height)); --plan-steps-height: calc(6 * var(--toolbar-height)); width: min(var(--plan-width), calc(var(--full) - 2 * var(--space-large))); }
  .plan-head { display: flex; align-items: center; gap: var(--space-medium); height: var(--toolbar-height); }
  .plan-head :global(canvas), .step :global(canvas) { width: var(--slot-icon); height: var(--slot-icon); image-rendering: pixelated; flex: none; }
  .section-title { display: block; }
  .ways, .steps { border: var(--line-width) solid var(--line); background: var(--panel); box-shadow: var(--sunken-bevel); margin: var(--space-small) var(--zero) var(--zero); padding: var(--zero); list-style: none; }
  .ways { max-height: var(--plan-ways-height); overflow-y: auto; }
  .steps { max-height: var(--plan-steps-height); overflow-y: auto; }
  .way { display: flex; flex-direction: column; justify-content: center; gap: var(--zero); width: var(--full); min-height: calc(2 * var(--toolbar-height)); padding: var(--zero) var(--space-medium); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); font: inherit; font-size: var(--font-size-normal); text-align: left; }
  .way:hover { background: var(--hover); }
  .way.selected { background: var(--raised); box-shadow: inset calc(2 * var(--line-width)) var(--zero) var(--accent); }
  .way-top { display: flex; align-items: center; gap: var(--space-medium); }
  .way-name { flex: 1; }
  .way-cost { color: var(--muted); font-size: var(--font-size-small); }
  .chip { color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .chip.bad, .line.bad { color: var(--color-error); }
  .step { display: flex; align-items: center; gap: var(--space-medium); height: var(--toolbar-height); padding: var(--zero) var(--space-medium); border-bottom: var(--line-width) solid var(--line); font-size: var(--font-size-normal); }
  .step.current { background: var(--raised); box-shadow: inset calc(2 * var(--line-width)) var(--zero) var(--accent); }
  .step.finished { color: var(--muted); }
  .step.finished .step-name { text-decoration: line-through; }
  .number { flex: none; width: var(--icon-size); text-align: right; color: var(--muted); font-size: var(--font-size-small); }
  .step-item { display: flex; align-items: center; gap: var(--space-medium); flex: none; }
  .step-from { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: var(--font-size-small); }
  .step-where { flex: none; color: var(--muted); font-size: var(--font-size-small); }
  .totals { display: flex; flex-direction: column; margin-top: var(--space-medium); }
  .line { display: flex; gap: var(--space-medium); min-height: calc(var(--toolbar-height) / 2); align-items: center; font-size: var(--font-size-normal); }
  .label { flex: none; width: calc(3 * var(--toolbar-height)); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-family: var(--font-label); }
  .problem { margin: var(--space-small) var(--zero) var(--zero); min-height: var(--toolbar-height); }  /* reserved: the window does not jump when a problem appears */
</style>
