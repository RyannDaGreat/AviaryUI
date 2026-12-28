<!-- Captions of the overseer of the test facility (game event "lab-caption": {speaker, text, seconds}; text null takes that speaker's line away). One line at a time, bottom middle. -->
<script>
  import {onMount} from "svelte";
  let {game} = $props();
  let line = $state(null), timer = null;
  const MS_PER_SECOND = 1000;
  onMount(() => {
    game.on("lab-caption", c => {
      if (c.text === null) { if (line?.speaker === c.speaker) { clearTimeout(timer); line = null; } return; } // a speaker withdraws its own line (the steward when you leave)
      line = c;
      clearTimeout(timer);
      timer = setTimeout(() => { line = null; }, c.seconds * MS_PER_SECOND);
    });
    return () => clearTimeout(timer);
  });
</script>

{#if line}<div class="hud-pill lab-caption" role="status"><b class="lab-speaker">{line.speaker}</b>{line.text}</div>{/if}

<style>
  .lab-caption { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(3 * var(--toolbar-height)); max-width: 70%; height: auto; min-height: var(--toolbar-height); padding-block: var(--space-medium); pointer-events: none; gap: var(--space-large); }
  .lab-speaker { color: var(--accent); letter-spacing: var(--line-width); }
</style>
