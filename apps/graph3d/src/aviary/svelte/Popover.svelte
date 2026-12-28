<!--
  Popover [visual, general] — an anchored panel that opens from a bar button (project addition to the kit).
  Its outer edges lie on the trigger's: left edges aligned (or right edges with align="end"), and it overlaps the trigger
  by one line, so the two read as one shape. It never shifts to fit the window; it flips above or to the other edge.
  Closes one way, like the Dropdown: a press outside, Escape, or focus leaving.

  Usage:
    <Popover label="Bounds" class="sq-3" align="end">
      {#snippet trigger()}Bounds{/snippet}
      {#snippet children(close)}...panel content...{/snippet}
    </Popover>
-->
<script>
  import {tick} from "svelte";
  import {autoUpdate, computePosition, flip, offset} from "@floating-ui/dom";

  let {label, class: kind = "", align = "start", icon = false, open = $bindable(false), trigger, children} = $props();  // label: accessible name and tooltip; kind: the trigger's square class; icon: an icon-only trigger
  let root = $state(), panel = $state();

  /** Command. Opens or closes the panel. */
  const toggle = () => { open = !open; };
  /** Command. Closes the panel; returns focus to the trigger when asked (Escape). */
  function close(refocus = false) {
    open = false;
    if (refocus) root?.querySelector(".pop-trigger").focus({preventScroll: true});
  }

  $effect(() => {  // place the panel on its trigger while it is open
    if (!open || !panel) return;
    const button = root.querySelector(".pop-trigger"), line = parseFloat(getComputedStyle(root).getPropertyValue("--line-width"));
    const side = align === "end" ? "end" : "start", other = side === "end" ? "start" : "end";
    const place = () => computePosition(button, panel, {placement: `bottom-${side}`, strategy: "fixed",
      middleware: [offset(-line), flip({padding: {top: 0, bottom: 0, left: 0, right: 0}, fallbackPlacements: [`top-${side}`, `bottom-${other}`, `top-${other}`]})]})
      .then(({x, y}) => Object.assign(panel.style, {left: `${x}px`, top: `${y}px`}));
    const stop = autoUpdate(button, panel, place);
    tick().then(() => panel?.querySelector("input, button, [tabindex]")?.focus({preventScroll: true}));
    return stop;
  });

  $effect(() => {  // a press outside closes it
    if (!open) return;
    const outside = event => { if (!root.contains(event.target)) close(); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });

  /** Command. Escape closes and refocuses the trigger. */
  function keydown(event) { if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); close(true); } }
  /** Command. Focus moving out of the trigger and panel closes it. */
  function focusout(event) { if (open && event.relatedTarget && !root.contains(event.relatedTarget)) close(); }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Escape and focus leaving are caught for the trigger and panel together.) -->
<div class="pop" bind:this={root} onkeydown={keydown} onfocusout={focusout}>
  <button type="button" class="pop-trigger theme-control {kind}" class:icon-button={icon} class:dd-open={open} aria-label={icon ? label : undefined} aria-haspopup="dialog" aria-expanded={open} onclick={toggle}>{@render trigger()}</button>
  {#if open}
    <div class="pop-panel theme-dialog theme-menu" role="dialog" aria-label={label} bind:this={panel}>{@render children(close)}</div>
  {/if}
</div>

<style>
  .pop { display: flex; height: var(--full); }
  .pop-trigger { height: var(--full); justify-content: center; }
  .pop-panel { position: fixed; z-index: var(--overlay-z-index); background: var(--panel); border: var(--line-width) solid var(--strong-line); border-radius: var(--zero); color: var(--text); }  /* the open trigger's frame is the strong line too: one outline for the shape */
</style>
