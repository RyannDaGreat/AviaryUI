<!--
  Guide: the two-tab walkthrough. Each step ticks itself off from what really happens in the call, so it proves that two
  browsers see and hear each other. Step 2 opens the same room in a new tab with a different name.
-->
<script>
  import {call} from '../lib/call.svelte.js';
  import {roomLink} from '../lib/links.js';

  const SECOND_NAME = 'Second tab';
  const KEPT_PARAMS = ['relays', 'family', 'theme'];  // the second tab matches the first
  const me = $derived(call.participants.find(person => person.id === 'self'));
  const others = $derived(call.participants.filter(person => person.id !== 'self'));
  const steps = $derived([
    {text: `You are in the room "${call.room}".`, done: call.phase === 'live'},
    {text: 'Open this room in a second tab.', done: others.length > 0, action: 'Open tab'},
    {text: 'Mute the mic in one tab. The other tab shows it.', done: others.some(person => !person.mic) || (me?.mic === false && others.length > 0)},
    {text: 'Send a message from one tab and answer from the other.', done: call.messages.some(message => message.self) && call.messages.some(message => !message.self && !message.system)},
    {text: 'Raise a hand in one tab. The other tab shows it.', done: call.participants.some(person => person.hand)},
    {text: 'Share a screen. The other tab gets a large tile.', done: call.participants.some(person => person.screen)},
  ]);
  const complete = $derived(steps.filter(step => step.done).length);

  /** Command. Opens the room in a new tab, joined at once under another name. */
  function openSecondTab() {
    window.open(roomLink(location.href, call.room, {name: SECOND_NAME, join: '1'}, KEPT_PARAMS), '_blank');
  }
</script>

<ol class="guide" aria-label="Two tabs walkthrough">
  {#each steps as step}
    <li class="step" class:done={step.done}>
      <span class="mark" aria-hidden="true"><iconify-icon icon={step.done ? 'mdi:check-circle' : 'mdi:circle-outline'}></iconify-icon></span>
      <span class="text">{step.text}</span>
      {#if step.action}<button class="theme-control sq-3" type="button" onclick={openSecondTab}>{step.action}</button>{/if}
    </li>
  {/each}
  <li class="progress">{complete} of {steps.length} done</li>
</ol>

<style>
  .guide { list-style: none; margin: var(--zero); padding: var(--zero); }
  .step { display: flex; align-items: center; gap: var(--space-small); min-height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); padding-right: var(--space-medium); }
  .mark { flex: none; width: var(--toolbar-height); display: grid; place-items: center; color: var(--muted); }
  .done .mark { color: var(--accent); }
  .text { flex: 1; min-width: var(--zero); }
  .done .text { color: var(--muted); }
  .step button { flex: none; height: var(--toolbar-height); }
  .progress { padding: var(--space-medium) var(--space-large); color: var(--muted); font-size: var(--font-size-small); }
</style>
