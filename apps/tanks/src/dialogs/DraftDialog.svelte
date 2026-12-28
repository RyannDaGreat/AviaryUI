<!--
  The weapon draft: players take turns picking weapons (snake order). Computer players pick by themselves while you watch.
  Each player's picks show as icon squares at the top.
-->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {draftChoice} from "../game/ai.js";
  import {weaponById} from "../game/weapons/index.js";
  import WeaponPicker from "./WeaponPicker.svelte";

  let {ctl} = $props();
  let modal, selected = $state(null);
  let draft = $derived(ctl.hud.draft);
  let players = $derived(ctl.hud.players);
  let mine = $derived(draft && !players[draft.drafter]?.ai);
  let taken = $derived(draft ? new Set(draft.unique ? draft.arsenals.flat() : draft.arsenals[draft.drafter]) : new Set());
  onMount(() => modal.open());

  /** Command. The current human drafter takes the selected weapon. */
  function pick() {
    if (!mine || !selected || !ctl.game.draftPick(selected)) return;
    selected = null; ctl.syncHud();
    if (ctl.game.phase !== "draft") ctl.closeDialog();
  }

  /** Command. The current human drafter takes the weapon the AI would take. */
  function suggest() {
    const g = ctl.game, who = g.drafter, available = g.draft.pool.filter((id) => !g.players[who].arsenal.includes(id));
    selected = draftChoice(g, who, available, "veteran");
  }
</script>

<Modal bind:this={modal} title="Weapon draft" class="wide" cancel="Quit draft" onclose={() => { if (ctl.dialog === "draft") ctl.toStart(); }}>
  {#if draft}
    {#each players as p, i}
      <div class="theme-toolbar framed" aria-label={`${p.name} picks`}>
        <span class="bar-label joined-control sq-4" class:active={i === draft.drafter} style:color={i === draft.drafter ? "var(--accent)" : null}><span class="pdot" style:--chip={p.color}></span>&nbsp;{p.name}</span>
        {#each draft.arsenals[i] as id}<span class="icon-button joined-control" title={weaponById(id).name} role="img" aria-label={weaponById(id).name}><iconify-icon icon={weaponById(id).icon}></iconify-icon></span>{/each}
        <div class="bar-fill"></div>
        <span class="bar-text">{draft.arsenals[i].length} picked</span>
      </div>
    {/each}
    <p class="form-note" role="status">{mine ? `${players[draft.drafter].name}: pick a weapon (${draft.step + 1} of ${draft.total}).` : `${players[draft.drafter].name} is picking...`}</p>
    <WeaponPicker {taken} bind:selected onpick={(id) => { selected = id; pick(); }} />
  {/if}
  {#snippet actions()}
    <button class="theme-control" type="button" use:squares={{min: 3}} disabled={!mine} onclick={suggest}>Suggest</button>
    <button class="theme-control primary" type="button" use:squares={{min: 3}} disabled={!mine || !selected} onclick={pick}>Pick</button>
  {/snippet}
</Modal>
