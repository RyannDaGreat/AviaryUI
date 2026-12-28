<!--
  Coach: the guided panel of the tutorial and the puzzle. Steps tick off as the player does them; the puzzle shows its goal, a hint,
  and Retry once the turn is lost.
  Usage: <Coach {coach} {game} {actions} onretry={...} onclose={...} />
-->
<script>
  import {coachProgress} from '../demos/coach.js';

  let {coach, game, actions, onretry, onclose} = $props();
  const progress = $derived(coachProgress(coach, game, actions));
  const current = $derived(coach.kind === 'steps' ? coach.steps[Math.min(progress.done, coach.steps.length - 1)] : null);
  let hintShown = $state(false);
</script>

<section class="coach" aria-label={coach.title}>
  <div class="theme-toolbar" aria-label="{coach.title} bar">
    <span class="bar-label joined-control sq-3">{coach.title}</span>
    {#if coach.kind === 'steps'}<span class="bar-readout joined-control sq-2" role="status">{Math.min(progress.done + 1, coach.steps.length)}/{coach.steps.length}</span>{/if}
    <div class="bar-fill"></div>
    {#if coach.kind === 'puzzle'}
      <button type="button" class="theme-control icon-button" class:active={hintShown} aria-pressed={hintShown} aria-label="Hint" onclick={() => (hintShown = !hintShown)}><iconify-icon icon="mdi:lightbulb-on-outline"></iconify-icon></button>
      <button type="button" class="theme-control icon-button" aria-label="Retry" onclick={onretry}><iconify-icon icon="mdi:restart"></iconify-icon></button>
    {/if}
    <button type="button" class="theme-control icon-button" aria-label="Hide {coach.title}" onclick={onclose}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="body">
    {#if coach.kind === 'puzzle'}
      <p class="goal">{coach.goal}</p>
      {#if hintShown}<p class="hint">{coach.hint}</p>{/if}
      {#if progress.status === 'solved'}<p class="result good" role="status">Solved. That wins.</p>
      {:else if progress.status === 'failed'}<p class="result bad" role="status">Not this time. Press Retry to set the board up again.</p>{/if}
    {:else}
      <ol class="steps">
        {#each coach.steps as step, i (step.title)}
          <li class:done={i < progress.done} class:now={i === progress.done}>
            <iconify-icon icon={i < progress.done ? 'mdi:check-circle' : 'mdi:circle-outline'}></iconify-icon>
            <span>{step.title}</span>
          </li>
        {/each}
      </ol>
      {#if progress.status === 'solved'}
        <p class="result good" role="status">That is the whole game. Keep playing, or open Demos for more.</p>
      {:else}
        <p class="text">{current.text}</p>
      {/if}
    {/if}
  </div>
</section>

<style>
  .coach { flex: none; border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .coach .theme-toolbar { margin-top: var(--zero); }
  .body { padding: var(--space-medium); font-size: var(--font-size-small); line-height: var(--rules-line); max-height: calc(9 * var(--u)); overflow: auto; }
  p { margin: var(--zero); }
  .text, .goal { color: var(--text); }
  .hint { margin-top: var(--space-small); color: var(--accent); }
  .result { margin-top: var(--space-small); font-weight: var(--weight-strong); }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
  .steps { margin: var(--zero) var(--zero) var(--space-small); padding: var(--zero); list-style: none; display: flex; flex-wrap: wrap; gap: var(--space-small) var(--space-medium); }
  .steps li { display: flex; align-items: center; gap: var(--space-small); color: var(--muted); }
  .steps li.done { color: var(--good); }
  .steps li.now { color: var(--text); font-weight: var(--weight-strong); }
</style>
