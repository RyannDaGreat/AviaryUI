<!--
  StatusBar: one line of state. Left: a message (an error or warning, else what is going on). Right: the connection
  readout: relays reached, how each peer is connected (direct or relay), and data moved.
-->
<script>
  import {call, connectionSummary} from '../lib/call.svelte.js';
  import {ui} from '../lib/ui.svelte.js';

  const others = $derived(call.participants.filter(person => person.id !== 'self').length);
  const message = $derived.by(() => {
    if (ui.notice) return ui.notice;
    if (ui.view === 'lobby') return 'Join a room by name, or open a demo.';
    if (ui.view === 'prejoin') return 'Check yourself, then join.';
    if (call.demo === 'solo') return 'Solo preview: the penguins are drawn, nothing goes over the network.';
    if (!others) return 'Waiting for others. Copy the link and send it.';
    return `${others} other ${others === 1 ? 'person' : 'people'} here.`;
  });
  const readout = $derived.by(() => {
    if (ui.view !== 'call') return '';
    if (call.demo === 'solo') return 'demo · local only';
    const {kinds, bytes} = connectionSummary();
    return [`${call.relays} ${call.relays === 1 ? 'relay' : 'relays'}`, ...kinds, bytes].join(' · ');
  });
</script>

<footer class="theme-toolbar status" aria-label="Status">
  <span class="bar-text message" class:error={Boolean(ui.notice)} role="status">{message}</span>
  <span class="bar-fill"></span>
  <span class="bar-readout" aria-label="Connection">{readout}</span>
</footer>

<style>
  .error { color: var(--color-error); }
  /* a long message gives way to the readout instead of running under it */
  .message { flex: 0 1 auto; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar-readout { flex: none; }
</style>
