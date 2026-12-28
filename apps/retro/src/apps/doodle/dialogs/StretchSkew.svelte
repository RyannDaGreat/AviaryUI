<!--
  Image > Stretch/Skew: stretch by percentages, skew by degrees. Answers {sx, sy, kx, ky} (percent, percent, degrees,
  degrees).
-->
<script>
  import DialogFrame from "./DialogFrame.svelte";

  let {os, win} = $props();
  const uid = $props.id();
  const SKEW_LIMIT = 89;  // degrees: tan(90°) is infinite, so a skew must stay below it
  let sx = $state(100), sy = $state(100), kx = $state(0), ky = $state(0);
  let first = $state();
  $effect(() => { first?.select(); });

  /** Pure function. A typed percentage (at least 1: 0% leaves no picture). Example: percent("250") // 250 */
  function percent(value) { return Math.max(1, Math.round(Number(value) || 100)); }

  /** Pure function. A typed skew angle kept inside ±SKEW_LIMIT degrees. Example: degrees("120") // 89 */
  function degrees(value) { return Math.max(-SKEW_LIMIT, Math.min(SKEW_LIMIT, Math.round(Number(value) || 0))); }
</script>

<DialogFrame {os} {win} value={() => ({sx: percent(sx), sy: percent(sy), kx: degrees(kx), ky: degrees(ky)})}>
  <fieldset class="r-group">
    <legend>Stretch</legend>
    <div class="grid">
      <label for="{uid}-sx">Horizontal:</label><input id="{uid}-sx" class="r-field num" type="number" min="1" bind:value={sx} bind:this={first} /><span>%</span>
      <label for="{uid}-sy">Vertical:</label><input id="{uid}-sy" class="r-field num" type="number" min="1" bind:value={sy} /><span>%</span>
    </div>
  </fieldset>
  <fieldset class="r-group">
    <legend>Skew</legend>
    <div class="grid">
      <label for="{uid}-kx">Horizontal:</label><input id="{uid}-kx" class="r-field num" type="number" min={-SKEW_LIMIT} max={SKEW_LIMIT} bind:value={kx} /><span>degrees</span>
      <label for="{uid}-ky">Vertical:</label><input id="{uid}-ky" class="r-field num" type="number" min={-SKEW_LIMIT} max={SKEW_LIMIT} bind:value={ky} /><span>degrees</span>
    </div>
  </fieldset>
</DialogFrame>

<style>
  .grid { --gap: 6px; --num-w: 56px; display: grid; grid-template-columns: auto var(--num-w) auto; gap: var(--gap); align-items: center; }
  .num { width: var(--num-w); }
</style>
