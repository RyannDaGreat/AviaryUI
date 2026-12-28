<!--
  MarkdownPreview — a Markdown file rendered as a readable document (GitHub-flavoured), docked border to border; it scrolls.

  Props:
    text         {string}  Markdown source
    path         {string}  the file's path; relative links and images resolve against its folder
    files        {Record<string, string|Uint8Array>}  workspace files, for images
    highlight    {(code, lang) => string | Promise<string>}  coloured HTML for a code block (the app passes Monaco's colorize)
    onnavigate   {(path: string, hash: string) => void}  a link to another workspace file was clicked
    scrollRatio  {number}  $bindable 0..1: how far the document is scrolled, to sync with the editor
  "#anchor" links scroll inside the preview; web links open in a new tab.
-->
<script>
  import {renderMarkdown, escapeHtml, HEADING_ID_PREFIX} from "./render.js";

  const RATIO_EPSILON = 0.001;  // a ratio change smaller than this is our own scroll echoing back, not a request to move

  let {text = "", path = "/README.md", files = {}, highlight = undefined, onnavigate = undefined, scrollRatio = $bindable(0)} = $props();

  let html = $state("");
  let scroller = $state();
  let ownRatio = 0;

  $effect(() => {
    const source = text, options = {path, files, highlight};
    let current = true;
    renderMarkdown(source, options).then(
      result => { if (current) html = result; },
      error => { if (current) html = `<p class="render-error">Could not render this file: ${escapeHtml(String(error.message ?? error))}</p>`; },
    );
    return () => { current = false; };
  });

  // The app moved scrollRatio (the editor scrolled): follow it.
  $effect(() => {
    const ratio = scrollRatio;
    if (!scroller || Math.abs(ratio - ownRatio) < RATIO_EPSILON) return;
    ownRatio = ratio;
    scroller.scrollTop = ratio * (scroller.scrollHeight - scroller.clientHeight);
  });

  /** Command. Report how far the document is scrolled. */
  function onScroll() {
    const room = scroller.scrollHeight - scroller.clientHeight;
    ownRatio = room > 0 ? scroller.scrollTop / room : 0;
    scrollRatio = ownRatio;
  }

  /** Command. Scroll to a heading or element by its "#id" (headings carry the md- prefix). */
  function scrollToHash(hash) {
    const id = decodeURIComponent(hash.slice(1));
    const target = id ? scroller.querySelector(`[id="${CSS.escape(HEADING_ID_PREFIX + id)}"], [id="${CSS.escape(id)}"], a[name="${CSS.escape(id)}"]`) : null;
    if (target) target.scrollIntoView({block: "start"});
    else if (!id) scroller.scrollTop = 0;
  }

  /** Command. Links: "#anchor" scrolls here, workspace files go to the app, web links open in a new tab (their target). */
  function onClick(event) {
    const link = event.target.closest?.("a[href]");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const href = link.getAttribute("href");
    if (href.startsWith("#")) { event.preventDefault(); scrollToHash(href); return; }
    if (!link.dataset.path) return;
    event.preventDefault();
    const at = link.dataset.path.indexOf("#");
    const target = at < 0 ? link.dataset.path : link.dataset.path.slice(0, at), hash = at < 0 ? "" : link.dataset.path.slice(at);
    if (target === path && hash) scrollToHash(hash);
    else onnavigate?.(target, hash);
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (delegated link clicks; links keep their own keyboard behaviour) -->
<div class="markdown-preview" bind:this={scroller} onscroll={onScroll} onclick={onClick}>
  <article class="markdown">{@html html}</article>
</div>

<style>
  .markdown-preview {
    --md-column-width: 46rem;  /* about 80 characters of body text: a comfortable reading line */
    --md-font-size: 0.95rem;  /* reading text, larger than the chrome's labels */
    --md-line-height: 1.65;
    --md-gap: var(--space-large);  /* between blocks */
    --md-h1-size: 1.9em; --md-h2-size: 1.45em; --md-h3-size: 1.2em; --md-h4-size: 1em; --md-h5-size: 0.9em; --md-h6-size: 0.85em;
    --md-code-size: 0.86em;
    --md-quote-bar: calc(3 * var(--line-width));  /* a quotation mark, not a seam: wider than a line so it reads at a glance */
    --md-radius: var(--zero);
    height: var(--full); overflow: auto; background: var(--background); color: var(--text);
  }
  .markdown { box-sizing: border-box; max-width: var(--md-column-width); margin: var(--zero) auto; padding: var(--space-large) calc(2 * var(--space-large)) calc(4 * var(--space-large));
    font-family: var(--font-interface); font-size: var(--md-font-size); line-height: var(--md-line-height); letter-spacing: normal; overflow-wrap: break-word; }
  .markdown :global(:is(p, ul, ol, pre, table, blockquote, hr, details, dl)) { margin: var(--zero) var(--zero) var(--md-gap); }
  .markdown :global(:is(h1, h2, h3, h4, h5, h6)) { position: relative; margin: calc(1.5 * var(--md-gap)) var(--zero) var(--md-gap); font-family: var(--font-label); font-weight: normal; line-height: 1.25; scroll-margin-top: var(--md-gap); }
  .markdown :global(:is(h1, h2, h3, h4, h5, h6):first-child) { margin-top: var(--space-medium); }
  .markdown :global(h1) { font-size: var(--md-h1-size); padding-bottom: var(--space-small); border-bottom: var(--line-width) solid var(--line); }
  .markdown :global(h2) { font-size: var(--md-h2-size); padding-bottom: var(--space-small); border-bottom: var(--line-width) solid var(--line); }
  .markdown :global(h3) { font-size: var(--md-h3-size); }
  .markdown :global(h4) { font-size: var(--md-h4-size); }
  .markdown :global(h5) { font-size: var(--md-h5-size); }
  .markdown :global(h6) { font-size: var(--md-h6-size); color: var(--muted); }
  .markdown :global(.anchor) { position: absolute; right: var(--full); padding-right: var(--space-small); color: var(--muted); text-decoration: none; opacity: 0; }
  .markdown :global(.anchor)::before { content: "#"; }
  .markdown :global(:is(h1, h2, h3, h4, h5, h6):hover .anchor) { opacity: 1; }
  .markdown :global(a) { color: var(--accent); text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--accent) 40%, transparent); text-underline-offset: 0.2em; }
  .markdown :global(a:hover) { text-decoration-color: currentColor; }
  .markdown :global(strong) { font-family: var(--font-label); font-weight: normal; }  /* the brand's medium cut is its bold */
  .markdown :global(del) { color: var(--muted); }
  .markdown :global(:is(ul, ol)) { padding-left: calc(1.6 * var(--space-large)); }
  .markdown :global(li + li), .markdown :global(li > :is(ul, ol)) { margin-top: calc(var(--space-small) / 2); }
  .markdown :global(li > :is(ul, ol)) { margin-bottom: var(--zero); }
  .markdown :global(li:has(> input[type=checkbox])), .markdown :global(li:has(> p > input[type=checkbox]:first-child)) { list-style: none; }
  .markdown :global(input[type=checkbox]) { margin: var(--zero) var(--space-small) var(--zero) calc(-1.25 * var(--space-large)); vertical-align: middle; accent-color: var(--accent); }
  .markdown :global(code) { font-family: var(--font-code); font-size: var(--md-code-size); }
  .markdown :global(:not(pre) > code) { padding: calc(var(--space-small) / 4) calc(var(--space-small) / 1.5); background: var(--raised); border-radius: var(--md-radius); }
  .markdown :global(pre) { position: relative; padding: var(--space-medium) var(--space-large); overflow: auto; background: var(--canvas); border: var(--line-width) solid var(--line); line-height: 1.5; }
  .markdown :global(pre[data-lang])::before { content: attr(data-lang); position: absolute; top: var(--zero); right: var(--zero); padding: var(--zero) var(--space-small);
    font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  .markdown :global(pre code) { font-size: var(--md-code-size); white-space: pre; }
  .markdown :global(blockquote) { padding: var(--zero) var(--space-large); border-left: var(--md-quote-bar) solid var(--accent); color: var(--muted); }
  .markdown :global(blockquote > :last-child) { margin-bottom: var(--zero); }
  .markdown :global(hr) { height: var(--zero); border: var(--zero); border-top: var(--line-width) solid var(--line); margin: calc(1.5 * var(--md-gap)) var(--zero); }
  .markdown :global(table) { display: block; width: max-content; max-width: var(--full); overflow: auto; border-collapse: collapse; }  /* collapsed: each cell edge is one line */
  .markdown :global(:is(th, td)) { padding: calc(var(--space-small) / 1.5) var(--space-medium); border: var(--line-width) solid var(--line); }
  .markdown :global(th) { background: var(--raised); font-family: var(--font-label); font-weight: normal; text-align: left; }
  .markdown :global(tr:nth-child(2n) td) { background: color-mix(in srgb, var(--raised) 45%, transparent); }
  .markdown :global(img) { max-width: var(--full); height: auto; }
  .markdown :global(img[data-missing]) { outline: var(--line-width) dashed var(--color-error); }
  .markdown :global(.render-error) { color: var(--color-error); }
</style>
