<!--
  About the suite: what it tests and how the apps were made, the hub's keys, and the counts.
-->
<script>
  /** @type {{element?: HTMLElement, appCount: number, categoryCount: number, builtCount: number|null}} */
  let {element = $bindable(), appCount, categoryCount, builtCount} = $props();

  const KEYS = [
    ['/', 'Search'], ['Type', 'Search'], ['Arrows', 'Move between apps'], ['Enter', 'Open the app'],
    ['[ ]', 'Previous or next category'], ['Esc', 'Clear the search'],
  ];
</script>

<section class="about" bind:this={element} tabindex="-1" aria-labelledby="about-title">
  <div class="text">
    <h2 id="about-title">About Penguin Suite</h2>
    <p>
      Penguin Suite tests how far one design skill can go. Every app here was built by its own AI agent from the
      <strong>Aviary UI style</strong> skill alone: its kit of Svelte templates, its rules (a square button unit, a strict
      grid, single one-pixel strokes, theme tokens) and its checks, followed at the skill's <strong>perfection level</strong>,
      where every control, seam, menu and dialog is measured in light and dark mode and then looked at pixel by pixel.
    </p>
    <p>
      Each app is a separate static build with its own demos. They all save to and load from your computer, switch between
      light and dark and the same colour families as this page, and keep a Penguin button in the top-left corner that leads back here.
    </p>
  </div>
  <dl class="facts">
    <div><dt>Apps</dt><dd>{appCount}</dd></div>
    <div><dt>Categories</dt><dd>{categoryCount}</dd></div>
    <div><dt>Built</dt><dd>{builtCount ?? '—'}</dd></div>
  </dl>
  <dl class="keys" aria-label="Keys">
    {#each KEYS as [key, action]}<div><dt><kbd>{key}</kbd></dt><dd>{action}</dd></div>{/each}
  </dl>
</section>

<style>
  .about {
    --about-text-width: 44rem;  /* about 80 characters a line: comfortable reading */
    --about-columns: minmax(var(--zero), var(--about-text-width)) repeat(2, minmax(calc(6 * var(--toolbar-step)), 1fr));
    margin-top: var(--space-large); display: grid; grid-template-columns: var(--about-columns);
    border: var(--line-width) solid var(--line); background: var(--panel); outline: none;
  }
  .about:focus { border-color: var(--strong-line); }
  .about > * { padding: var(--space-large); }
  .about > * + * { border-left: var(--line-width) solid var(--line); }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); font-family: var(--font-label); font-size: var(--font-size-normal); font-weight: normal; text-transform: uppercase; letter-spacing: var(--brand-tracking); }
  p { margin: var(--zero) var(--zero) var(--space-medium); line-height: 1.55; color: var(--muted); }
  p:last-child { margin-bottom: var(--zero); }
  strong { color: var(--text); font-weight: normal; font-family: var(--font-label); }  /* the two names this paragraph is about */
  dl { margin: var(--zero); display: flex; flex-direction: column; }
  dl > div { display: flex; align-items: center; justify-content: space-between; gap: var(--space-medium); height: var(--row-height); border-bottom: var(--line-width) solid var(--line); }
  dl > div:last-child { border-bottom: var(--zero); }
  dt { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; }
  dd { margin: var(--zero); font-family: var(--font-code); }
  .keys dd { font-family: inherit; color: var(--muted); }
  kbd { font-family: var(--font-code); color: var(--text); font-size: var(--font-size-small); }
  @media (max-width: 60rem) {
    .about { grid-template-columns: minmax(var(--zero), 1fr); }
    .about > * + * { border-left: var(--zero); border-top: var(--line-width) solid var(--line); }
  }
</style>
