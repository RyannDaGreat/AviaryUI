<!--
  Logo — Penguin Code's mark: a penguin drawn from the theme's colours (original art). Size follows the font size of the
  parent through `size` (a CSS length token).
-->
<script>
  let {size = "var(--toolbar-height)"} = $props();
</script>

<svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Penguin Code">
  <ellipse class="foot" cx="24" cy="59" rx="7" ry="3" />
  <ellipse class="foot" cx="40" cy="59" rx="7" ry="3" />
  <path class="flipper" d="M14 30 C5 36 6 46 12 50 C14 42 16 36 16 32 Z" />
  <path class="flipper" d="M50 30 C59 36 58 46 52 50 C50 42 48 36 48 32 Z" />
  <ellipse class="body" cx="32" cy="34" rx="19" ry="25" />
  <ellipse class="belly" cx="32" cy="40" rx="12.5" ry="17.5" />
  <circle class="eye" cx="25.5" cy="22" r="4.2" />
  <circle class="eye" cx="38.5" cy="22" r="4.2" />
  <circle class="pupil" cx="26.3" cy="22.4" r="2" />
  <circle class="pupil" cx="37.7" cy="22.4" r="2" />
  <path class="beak" d="M27.5 28 L36.5 28 L32 35.5 Z" />
  <path class="code" d="M22 42 L27 46 L22 50 M30 51 L38 51" />
</svg>

<style>
  .body { fill: color-mix(in srgb, var(--accent) 45%, var(--background)); }
  .flipper { fill: color-mix(in srgb, var(--accent) 35%, var(--background)); }
  .belly { fill: var(--text); }
  .eye { fill: var(--panel); }
  .pupil { fill: var(--text); }
  .beak, .foot { fill: var(--hue-orange); }
  .code { fill: none; stroke: var(--accent); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
</style>
