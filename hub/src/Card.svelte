<!--
  One app's card: a preview screenshot (or a placeholder), the app's mark, name, category and tagline. A built app's card
  links to ./<id>/; an app that is not built yet is a focusable card with no link. When the app also has a build made with no
  style guidance (./noskill/<id>/), a one-square button in the bottom-right corner (a bird in a "no" sign) opens it.
-->
<script>
  import MatchedText from './aviary/svelte/MatchedText.svelte';
  import {splitName} from './lib/catalog.js';

  /** @type {{app: object, runs: {name: object[], tagline: object[]}, preview: {built: boolean, src: string|null, srcset: string|null}|null, noskill: boolean}} */
  let {app, runs, preview, noskill = false} = $props();

  const PREVIEW_SIZE = {width: 1600, height: 1000};  // scripts/previews.mjs captures at this size; the box keeps its ratio before the image loads
  const SIZES = '(max-width: 40rem) 100vw, 25vw';  // one card across a phone, about four across a desktop window

  let failed = $state(false);
  const suite = $derived(splitName(app.name).suite);
  const built = $derived(preview?.built ?? true);
  const placeholder = $derived(preview === null ? '' : !built ? 'Not built yet' : 'No preview yet');  // null: still loading, no words yet
</script>

<div class="tile">
<svelte:element this={built ? 'a' : 'div'} class={["card", {pending: !built, "has-noskill": noskill}]} href={built ? `./${app.id}/` : undefined}
  tabindex={built ? undefined : 0} role={built ? undefined : 'group'} aria-label={built ? undefined : `${app.name}, not built yet`} data-id={app.id}>
  <div class="shot">
    {#if preview?.src && !failed}
      {#key preview.src}
        <img src={preview.src} srcset={preview.srcset} sizes={SIZES} alt="" loading="lazy" decoding="async" {...PREVIEW_SIZE} onerror={() => failed = true} />
      {/key}
    {:else}
      <div class="placeholder">
        <iconify-icon icon={app.icon} aria-hidden="true"></iconify-icon>
        <span>{placeholder}</span>
      </div>
    {/if}
  </div>
  <div class="info">
    <span class="mark"><iconify-icon icon={app.icon} aria-hidden="true"></iconify-icon></span>
    <span class="name">{#if suite}<span class="suite">{`${suite} `}</span>{/if}<span class="own"><MatchedText runs={runs.name} /></span></span>
    <span class="category">{app.category}</span>
    <span class="tagline"><MatchedText runs={runs.tagline} /></span>
  </div>
</svelte:element>
{#if noskill}
  <a class="noskill" href={`./noskill/${app.id}/`} title="The same app, built with no style guidance at all (no Aviary skill)" aria-label={`${app.name} built with no style guidance`}>
    <span class="no-bird" aria-hidden="true"><iconify-icon icon="mdi:bird"></iconify-icon><iconify-icon class="no-sign" icon="mdi:cancel"></iconify-icon></span>
  </a>
{/if}
</div>

<style>
  .tile { position: relative; flex: 1; display: flex; min-width: var(--zero); }  /* holds the card link and, beside it (links cannot nest), the no-style button */
  .noskill {
    --no-sign-scale: 1.6;  /* the "no" ring is drawn larger than the bird so the bird sits inside it */
    position: absolute; right: var(--zero); bottom: var(--zero); z-index: calc(var(--sticky-layer) + 1);  /* above a raised card: it stays clickable */
    width: var(--toolbar-height); height: var(--toolbar-height);  /* one square; its right and bottom lines lie on the card's own */
    display: flex; align-items: center; justify-content: center;
    border: var(--line-width) solid var(--line); background: var(--panel); color: var(--muted); text-decoration: none; outline: none;
  }
  .noskill:is(:hover, :focus) { z-index: calc(var(--sticky-layer) + 2); border-color: var(--strong-line); color: var(--accent); }  /* all four edges show, like any control */
  .noskill:active { background: var(--hover); }
  .no-bird { position: relative; display: flex; align-items: center; justify-content: center; }
  .no-bird .no-sign { position: absolute; transform: scale(var(--no-sign-scale)); }
  .has-noskill .tagline { padding-right: calc(var(--toolbar-height) + var(--text-inset)); }  /* the tagline stops before the corner button */
  .card {
    --shot-ratio: 16 / 10;  /* the preview screenshots' 1600 x 1000 */
    --info-height: calc(2 * var(--toolbar-step) - var(--line-width));  /* with the card's lines, the text block spans two squares */
    --mark-width: calc(var(--toolbar-step) - var(--line-width));  /* with the card's left line and its own right line, the mark is one square */
    --tagline-lines: 2;
    --tagline-line-height: 1.35;
    --placeholder-icon-scale: 4;
    --placeholder-dot: var(--line-width);
    --placeholder-pitch: calc(var(--toolbar-step) / 2);  /* half a square: the dot grid follows the unit */
    position: relative; flex: 1; display: flex; flex-direction: column; min-width: var(--zero);
    border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); text-decoration: none; outline: none;
  }
  .card:is(:hover, :focus) { z-index: var(--sticky-layer); border-color: var(--strong-line); }  /* raised above its neighbours: all four edges show; mouse and keyboard focus look alike */
  .card:is(:hover, :focus) .own { color: var(--accent); }  /* the name lights up: this card opens */
  a.card:active .info { background: var(--hover); }
  .shot { position: relative; aspect-ratio: var(--shot-ratio); overflow: hidden; border-bottom: var(--line-width) solid var(--line); background: var(--canvas); }
  .shot img { display: block; width: var(--full); height: var(--full); object-fit: cover; }
  .placeholder {
    position: absolute; inset: var(--zero); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-large);
    color: var(--muted); background-color: var(--raised);
    background-image: radial-gradient(circle, var(--line) var(--placeholder-dot), transparent var(--placeholder-dot));
    background-size: var(--placeholder-pitch) var(--placeholder-pitch); background-position: center;
  }
  .placeholder iconify-icon { transform: scale(var(--placeholder-icon-scale)); margin-bottom: var(--space-large); }
  .placeholder span { font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); min-height: 1lh; }  /* the line is held while loading, so the icon does not move */
  .pending .shot { opacity: 0.75; }
  .info { display: grid; grid-template-columns: var(--mark-width) minmax(var(--zero), 1fr) auto; grid-template-rows: var(--mark-width) 1fr; height: var(--info-height); }
  .mark { grid-row: 1 / 3; display: flex; justify-content: center; padding-top: calc((var(--mark-width) - var(--icon-size)) / 2); border-right: var(--line-width) solid var(--line); color: var(--muted); }
  .mark iconify-icon { transform: scale(var(--button-icon-scale)); }  /* the same size as a square button's icon */
  .card:is(:hover, :focus) .mark { color: var(--accent); }
  .name { align-self: center; padding: var(--zero) var(--text-inset); font-family: var(--font-label); text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .suite { color: var(--muted); }  /* the suite's name on every card: quieter than the app's own */
  .category { align-self: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; }
  .tagline {
    grid-column: 2 / 4; padding: var(--zero) var(--text-inset); color: var(--muted); line-height: var(--tagline-line-height);
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--tagline-lines); line-clamp: var(--tagline-lines); overflow: hidden;
  }
</style>
