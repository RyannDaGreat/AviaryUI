<!--
  People: everyone in the call with their mic, camera and hand state, and how each connection is carried.
-->
<script>
  import {call} from '../lib/call.svelte.js';
</script>

<ul class="people" aria-label="People in the call">
  {#each call.participants as person (person.id)}
    <li class="row" class:speaking={person.speaking}>
      <span class="who">{person.name}{person.id === 'self' ? ' (you)' : ''}</span>
      <iconify-icon class:off={!person.mic} icon={person.mic ? 'mdi:microphone' : 'mdi:microphone-off'} aria-label={person.mic ? 'Mic on' : 'Mic off'}></iconify-icon>
      <iconify-icon class:off={!person.cam} icon={person.cam ? 'mdi:video' : 'mdi:video-off'} aria-label={person.cam ? 'Camera on' : 'Camera off'}></iconify-icon>
      <iconify-icon class="hand" class:raised={person.hand} icon="mdi:hand-back-right" aria-label={person.hand ? 'Hand raised' : 'Hand down'}></iconify-icon>
      <span class="kind">{person.id === 'self' ? '' : (person.kind ?? 'connecting')}</span>
    </li>
  {/each}
</ul>

<style>
  .people { list-style: none; margin: var(--zero); padding: var(--zero); }
  .row { display: flex; align-items: center; gap: var(--space-small); height: var(--toolbar-height); padding: var(--zero) var(--space-large); border-bottom: var(--line-width) solid var(--line); }
  .row.speaking .who { color: var(--accent); }
  .who { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  iconify-icon { color: var(--muted); }
  iconify-icon.off { color: var(--color-error); }
  .hand { opacity: var(--idle-icon); }
  .hand.raised { opacity: 1; color: var(--accent); }
  .kind { flex: none; width: var(--kind-width); text-align: right; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
</style>
