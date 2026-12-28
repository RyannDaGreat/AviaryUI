<!--
  CodeEditor (the Code tab): the cart's Lua in CodeMirror 6 with FLOE-8 completion, hover help and a signature hint;
  an editor bar (cart info, title, cursor position, text size, find, comment, run, API help); the API help pane at the
  right; the latest run error marked on its line. Every edit writes getCart().code and touch("code"); typing keeps
  CodeMirror's own undo history (Ctrl+Z in the editor). A newly loaded cart replaces the text and the history.
-->
<script module>
  import {PALETTE, paletteHex} from "../../machine/spec.js";
  const PREFS_KEY = "penguin-console.code";  // per-viewer layout conveniences (help pane, its width, text size)
  const prefs = {help: true, splits: [0.62], fontSteps: 0, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}")};
  let handledGoto = 0;  // the gotoLine request already shown (the component is re-created on every tab switch)
  // The syntax colours start from the machine's own palette (spec.js), set once as --floe-<name> tokens on the root.
  PALETTE.forEach((colour, index) => document.documentElement.style.setProperty(`--floe-${colour.name}`, paletteHex()[index]));
</script>

<script>
  import {onMount, onDestroy, tick, untrack} from "svelte";
  import SplitPane from "../../aviary/svelte/SplitPane.svelte";
  import CartInfo from "../CartInfo.svelte";
  import ApiHelp from "../code/ApiHelp.svelte";
  import {app, getCart, touch} from "../../state.svelte.js";
  import {runner} from "../../runner.svelte.js";
  import {API_BY_NAME} from "../code/docs.js";
  import {latestError, markedErrorId} from "../code/errors.js";
  import {createView, closeView, resetView, replaceText, moveView, gotoLine, markError, insertText, commentLines, openFind, wordAtCursor, FROM_CART} from "../code/editor.svelte.js";

  let view = $state(null);
  let viewRev = 0;  // the cartRev the view's document belongs to
  let cursor = $state({line: 1, col: 1});
  let word = $state("");  // the API name at the cursor (highlighted in the help pane)
  let help = $state(prefs.help);
  let splits = $state(prefs.splits);
  let fontSteps = $state(prefs.fontSteps);
  let baseFont = $state(0);  // --code-font-size in px, read once mounted
  let barWidth = $state(0);
  let unit = $state({step: 0, line: 0});  // --toolbar-step and --line-width in px, read once mounted
  let info;
  const FONT_STEP_PX = 1;  // one press of A- / A+ (matches --code-font-step)
  const meta = $derived((void app.rev.meta, void app.cartRev, {...getCart().meta}));
  const fontPx = $derived(baseFont + fontSteps * FONT_STEP_PX);
  // The bar narrows in whole-square steps so its buttons always fit: first the text size readout goes (A- / A+ stay),
  // then the cart title (the cart info button and the window title still show it), then the cursor position.
  const BAR = {buttons: 7, cursor: 3, size: 2, title: 4};  // squares: the seven icon buttons, the readouts, the least room a title reads in
  const fit = $derived(unit.step ? Math.floor((barWidth - unit.line) / unit.step) : Infinity);
  const show = $derived({
    size: fit >= BAR.buttons + BAR.cursor + BAR.size + BAR.title,
    title: fit >= BAR.buttons + BAR.cursor + BAR.title,
    cursor: fit >= BAR.buttons + BAR.cursor,
  });

  $effect(() => { localStorage.setItem(PREFS_KEY, JSON.stringify({help, splits, fontSteps})); });

  /** Command. Reads an editor update: writes typed changes to the cart, follows the cursor. */
  function onUpdate(update) {
    if (update.docChanged && !update.transactions.some(transaction => transaction.isUserEvent(FROM_CART))) {
      getCart().code = update.state.doc.toString();
      touch("code");
    }
    if (update.docChanged || update.selectionSet) follow(update.state);
  }

  /** Command. Shows an editor state's cursor in the bar and its API name in the help pane. */
  function follow(state) {
    const head = state.selection.main.head, line = state.doc.lineAt(head);
    cursor = {line: line.number, col: head - line.from + 1};
    const name = wordAtCursor(state);
    word = API_BY_NAME.has(name) ? name : "";
  }

  /** Svelte attachment (Command). Hosts the editor view in a pane: makes it the first time, moves it on later calls (help toggled). */
  function host(node) {
    untrack(() => {
      if (view) { moveView(view, node); return; }
      view = createView(node, {cartRev: app.cartRev, code: getCart().code, onUpdate});
      viewRev = app.cartRev;
      follow(view.state);
    });
  }

  onMount(() => {
    const style = getComputedStyle(document.documentElement), px = name => parseFloat(style.getPropertyValue(name));
    baseFont = px("--code-font-size");
    unit = {step: px("--toolbar-height") - px("--line-width"), line: px("--line-width")};
  });
  onDestroy(() => { if (view) closeView(view, viewRev); });

  $effect(() => {  // a new cart: new text, fresh history
    const rev = app.cartRev;
    if (view && rev !== viewRev) { resetView(view, getCart().code); viewRev = rev; follow(view.state); }
  });
  $effect(() => {  // the cart's code changed outside the editor (undo in the app bar)
    void app.rev.code;
    if (view && app.cartRev === viewRev && getCart().code !== view.state.doc.toString()) replaceText(view, getCart().code);
  });
  $effect(() => {  // mark the latest run error until the next run
    const error = latestError(runner.log);
    if (view && (error?.id ?? null) !== markedErrorId(view.state)) markError(view, error);
  });
  $effect(() => {  // the console asked to show a line
    const request = app.gotoLine;
    if (view && request && request.at !== handledGoto) { handledGoto = request.at; gotoLine(view, request.line); }
  });
  $effect(() => {  // text size changed: CodeMirror re-measures its lines
    void fontPx;
    if (view) tick().then(() => view.requestMeasure());
  });

  /** Command. Shows or hides the API help pane; the editor keeps the focus if it had it (moving its node drops it). */
  function toggleHelp() {
    const focused = view?.hasFocus;
    help = !help;
    if (focused) tick().then(() => view.focus());
  }

  /** Command. Text size one step smaller or larger. Font sizes must stay positive: at 0 px the text and its lines vanish. */
  function resize(delta) {
    if (baseFont + (fontSteps + delta) * FONT_STEP_PX >= 1) fontSteps += delta;
    view?.focus();
  }

  /** Svelte attachment (Command). Editor keys beyond CodeMirror's, while focus is in the Code tab: Ctrl+= / Ctrl+- text size, F1 the API help pane. */
  function keys(node) {
    const onkey = event => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && (event.key === "=" || event.key === "+")) { event.preventDefault(); resize(1); }
      else if (mod && event.key === "-") { event.preventDefault(); resize(-1); }
      else if (event.key === "F1") { event.preventDefault(); toggleHelp(); }
    };
    node.addEventListener("keydown", onkey);
    return () => node.removeEventListener("keydown", onkey);
  }
</script>

<section class="editor" aria-label="Code editor" {@attach keys} style:--code-font-size-now="calc(var(--code-font-size) + {fontSteps} * var(--code-font-step))">
  <div class="theme-toolbar" aria-label="Code bar" bind:clientWidth={barWidth}>
    <button class="icon-button theme-control" type="button" aria-label="Cart info" onclick={() => info.open()}><iconify-icon icon="mdi:card-text-outline"></iconify-icon></button>
    {#if show.title}<span class="bar-text title"><span class="name">{meta.title || "untitled"}</span>{#if meta.author}<span class="author">by {meta.author}</span>{/if}</span>
    {:else}<div class="bar-fill"></div>{/if}
    {#if show.cursor}<span class="joined-control bar-readout sq-3" role="status" aria-label="Cursor position">Ln {cursor.line} Col {cursor.col}</span>{/if}
    <button class="icon-button theme-control" type="button" aria-label="Smaller text (Ctrl+-)" disabled={baseFont + (fontSteps - 1) * FONT_STEP_PX < 1} onclick={() => resize(-1)}><iconify-icon icon="mdi:format-font-size-decrease"></iconify-icon></button>
    {#if show.size}<span class="joined-control bar-readout sq-2" aria-label="Text size">{fontPx} px</span>{/if}
    <button class="icon-button theme-control" type="button" aria-label="Larger text (Ctrl+=)" onclick={() => resize(1)}><iconify-icon icon="mdi:format-font-size-increase"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Find (Ctrl+F)" disabled={!view} onclick={() => openFind(view)}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Toggle comment (Ctrl+/)" disabled={!view} onclick={() => commentLines(view)}><iconify-icon icon="mdi:comment-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Run (Ctrl+R)" onclick={() => runner.run()}><iconify-icon icon="mdi:play"></iconify-icon></button>
    <button class={["icon-button theme-control", {on: help}]} type="button" aria-label="API help (F1)" aria-pressed={help} onclick={toggleHelp}><iconify-icon icon="mdi:book-open-page-variant-outline"></iconify-icon></button>
  </div>
  <div class="body">
    {#if help}
      <SplitPane orientation="horizontal" bind:splits snapFrom="end">
        {#snippet children(pane)}
          {#if pane === 0}<div class="pane" {@attach host}></div>
          {:else}<div class="pane"><ApiHelp active={word} oninsert={text => insertText(view, text)} /></div>{/if}
        {/snippet}
      </SplitPane>
    {:else}
      <div class="pane" {@attach host}></div>
    {/if}
  </div>
</section>
<CartInfo bind:this={info} />

<style>
  .editor { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .body { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }  /* shares the bar's bottom line */
  .pane { position: absolute; inset: var(--zero); overflow: hidden; }
  .title { flex: 1; gap: var(--space-medium); }  /* also the bar's fill: the readouts and buttons after it sit at the right end */
  .name { color: var(--text); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); overflow: hidden; text-overflow: ellipsis; }
  .author { overflow: hidden; text-overflow: ellipsis; }
  .on { color: var(--accent); }

  /* Code editor tokens. Syntax colours mix the theme's own colours, so each family and mode gets its own palette. */
  :global(:root) {
    --code-font-size: 13px;  /* the editor's default text size; A- / A+ step it by --code-font-step */
    --code-font-step: 1px;
    --code-line-height: 1.55;  /* room between lines for the error and match marks */
    --code-pad: var(--space-small);  /* space above the first line and below the last */
    --code-caret-width: calc(2 * var(--line-width));
    --code-gutter-min: 3ch;  /* line numbers up to 999 without the gutter growing */
    --code-list-font-size: 12px;  /* completion list and help signatures: a step under the code */
    --code-list-height: calc(12 * var(--menu-row-height));  /* twelve completion rows */
    --code-list-width: calc(6 * var(--toolbar-step));
    --code-doc-width: calc(10 * var(--toolbar-step));  /* help cards wrap at about 60 characters */
    /* Syntax colours: a Floe16 hue mixed with the family's text colour (more text in light mode, for contrast on light
       panels: at least 4.5:1 on every family's panel), keywords also with its accent. */
    --code-keyword: color-mix(in srgb, color-mix(in srgb, var(--floe-lavender) var(--code-hue-share), var(--text)) 70%, var(--accent));
    --code-api: color-mix(in srgb, var(--floe-sky) var(--code-hue-share), var(--text));
    --code-call: color-mix(in srgb, var(--code-api) 40%, var(--text));
    --code-definition: color-mix(in srgb, var(--floe-orange) var(--code-hue-share), var(--text));
    --code-property: color-mix(in srgb, var(--text) 80%, var(--muted));
    --code-namespace: color-mix(in srgb, var(--code-api) 60%, var(--muted));
    --code-number: color-mix(in srgb, var(--floe-pink) var(--code-hue-share), var(--text));
    --code-atom: var(--code-number);
    --code-string: var(--editor-string);
    --code-comment: var(--muted);
    --code-operator: color-mix(in srgb, var(--muted) 70%, var(--text));
    --code-active-line: color-mix(in srgb, var(--hover) 55%, transparent);
    --code-bracket: color-mix(in srgb, var(--accent) 22%, transparent);
    --code-bracket-line: color-mix(in srgb, var(--accent) 60%, transparent);
    --code-match: color-mix(in srgb, var(--color-query) 28%, transparent);
    --code-match-current: color-mix(in srgb, var(--color-query) 50%, transparent);
    --code-selection-match: color-mix(in srgb, var(--accent) 16%, transparent);
    --code-error-line: color-mix(in srgb, var(--color-error) 16%, transparent);
    --code-error-gutter: color-mix(in srgb, var(--color-error) 32%, transparent);
    --code-panel-layer: calc(var(--sticky-layer) - 1);  /* the find bar: one layer over the editor bar at rest, under its raised (hovered) controls */
  }
  :global(:root[data-theme="dark"]) { --code-hue-share: 62%; }
  :global(:root[data-theme="light"]) { --code-hue-share: 48%; }
</style>
