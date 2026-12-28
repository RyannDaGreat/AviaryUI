<!--
  Prompt: the sheet for a question the engine asks (pick cards, choose one, yes or no). Numbers on the options are keys:
  1-9 toggle or choose, Enter confirms, Y and N answer yes or no. Cost picks cannot be cancelled: the engine already decided to activate.
-->
<script>
  import Card from '../ui/Card.svelte';
  import {pickValid} from './view.js';

  let {g, v, pending, chosen, seen, onToggle, onhover, onanswer} = $props();
  let valid = $derived(pending.kind === 'pick' && pickValid(g, pending, chosen));
  let total = $derived(chosen.reduce((t, u) => t + v.cards[u].level, 0));
  let sourceName = $derived(pending.src !== null && pending.src !== undefined ? v.cards[pending.src].name : null);
  const ROLE_LABEL = {cost: 'Pay cost', target: 'Choose target', choose: 'Choose'};
</script>

<section class="sheet theme-dialog" aria-label="Question" data-testid="prompt">
  <header class="head">
    <span class="heading">{pending.title}</span>
    {#if sourceName}<span class="note">from {sourceName}</span>{/if}
    {#if pending.kind === 'pick'}
      <span class="note">{ROLE_LABEL[pending.role] ?? 'Choose'} · {pending.min === pending.max ? pending.min : `${pending.min} to ${pending.max}`}
        {#if pending.sumLevel} · levels {total} of {pending.sumLevel.target}{pending.sumLevel.atLeast ? ' or more' : ''}{/if}</span>
    {/if}
  </header>
  {#if pending.kind === 'pick'}
    <div class="options scroll-y">
      {#each pending.options as uid, n (uid)}
        {@const info = v.cards[uid]}
        <button class="option" class:on={chosen.includes(uid)} onclick={() => onToggle(uid)} onpointerenter={() => onhover(uid)} aria-pressed={chosen.includes(uid)}>
          <span class="key">{n + 1}</span>
          <Card card={seen(uid) ? info.d : null} face={seen(uid)} mini atk={info.type === 'creature' ? info.atk : null} def={info.type === 'creature' ? info.def : null} level={info.type === 'creature' ? info.level : null} selected={chosen.includes(uid)} />
        </button>
      {/each}
    </div>
    <footer class="foot"><button class="theme-control app-primary" disabled={!valid} onclick={() => onanswer(chosen)}>Confirm</button></footer>
  {:else if pending.kind === 'choice'}
    <div class="choices">
      {#each pending.options as label, n}
        <button class="theme-control choice" onclick={() => onanswer(n)}><span class="key">{n + 1}</span>{label}</button>
      {/each}
    </div>
  {:else}
    <footer class="foot yesno">
      <button class="theme-control" onclick={() => onanswer(false)}>No <span class="key">N</span></button>
      <button class="theme-control app-primary" onclick={() => onanswer(true)}>Yes <span class="key">Y</span></button>
    </footer>
  {/if}
</section>

<style>
  .sheet { position: absolute; left: 50%; bottom: var(--space-large); transform: translateX(-50%); z-index: var(--sheet-layer); width: min(var(--sheet-width), calc(var(--full) - 2 * var(--space-large))); background: var(--panel); border: var(--line-width) solid var(--accent); color: var(--text); display: flex; flex-direction: column; gap: var(--space-medium); padding: var(--space-medium); max-height: 80%; }
  .head { display: flex; gap: var(--space-medium); align-items: baseline; flex-wrap: wrap; }
  .options { display: flex; gap: var(--space-medium); padding: var(--space-medium) var(--space-small); }
  .option { position: relative; width: var(--overlay-card-width); flex: none; padding: var(--zero); border: var(--zero); background: transparent; cursor: pointer; }
  .option.on { outline: var(--focus-ring) solid var(--accent); outline-offset: var(--ring-width); }
  .key { background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); padding: var(--zero) var(--space-small); min-width: var(--space-large); text-align: center; display: inline-block; }
  .option .key { position: absolute; top: var(--space-small); right: var(--space-small); z-index: 2; }
  .choices { display: flex; flex-direction: column; gap: var(--space-small); }
  .choice { display: flex; gap: var(--space-medium); align-items: center; text-align: left; }
  .foot { display: flex; justify-content: flex-end; gap: var(--space-small); }
</style>
