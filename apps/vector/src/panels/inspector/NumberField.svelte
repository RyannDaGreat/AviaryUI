<!-- A numeric cell: a short key (drag it sideways to scrub), the value, an optional unit. Commits while typing (merged into one undo
     step per focus), Up/Down step (Shift x10, Alt x0.1), Enter keeps, Escape reverts. `live={false}` commits on Enter or blur only. -->
<script>
  import {editor} from "../../editor/store.svelte.js";
  import {touch} from "./edit.js";
  import {fmtNum, parseNum, MIXED} from "./values.js";

  /**
   * @type {{label: string, ariaLabel?: string, value: number | symbol | undefined, step?: number, min?: number, max?: number,
   *   live?: boolean, suffix?: string, disabled?: boolean, wide?: boolean, onchange: (v: number) => void}}
   */
  let {label, ariaLabel = label, value, step = 1, min = undefined, max = undefined, live = true, suffix = "", disabled = false, wide = false, onchange} = $props();

  const COARSE = 10;  // Shift multiplies a step
  const FINE = 0.1;  // Alt multiplies a step
  const SCRUB_PIXELS = 2;  // pointer travel that scrubs one step
  const ARROW_STEPS = {ArrowUp: 1, ArrowDown: -1};

  let draft = $state(null);
  let committed = false;
  const unknown = $derived(value === MIXED || value === undefined);
  const shown = $derived(draft ?? fmtNum(value));

  /** Command. Sends a number to the owner; `min` and `max` are the owner's hard limits (see its comment). */
  function send(v) {
    if (v === null || disabled) return;
    onchange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
    committed = true;
  }

  /** Pure function. Rounds away float noise (three decimals, as fmtNum shows). @example tidy(0.1 + 0.2) // 0.3 */
  const tidy = v => Number(fmtNum(v));  // three decimals: 0.1 + 0.2 never becomes 0.30000000000000004
  /** Pure function. The step multiplier of the held modifier keys. @example multiplier({shiftKey: true}) // 10; multiplier({altKey: true}) // 0.1 */
  const multiplier = e => (e.shiftKey ? COARSE : e.altKey ? FINE : 1);

  /** Command. Up and Down step the value; Enter keeps; Escape undoes this focus's edits. */
  function key(e) {
    e.stopPropagation();
    const dir = ARROW_STEPS[e.key];
    if (dir) {
      e.preventDefault();
      const base = parseNum(draft ?? "") ?? (typeof value === "number" ? value : 0);
      const next = tidy(base + dir * step * multiplier(e));
      draft = fmtNum(next);
      send(next);
    } else if (e.key === "Enter") e.currentTarget.blur();
    else if (e.key === "Escape") {
      if (committed) editor.undo();
      committed = false;
      draft = null;
      e.currentTarget.blur();
    }
  }

  /** Command. Starts an editing session (one undo step) and selects the text. */
  function focus(e) { touch(); committed = false; e.currentTarget.select(); }
  /** Command. Keeps the typed text as the draft and, when live, sends the parsed number. */
  function input(e) { draft = e.currentTarget.value; if (live) send(parseNum(draft)); }
  /** Command. Sends the draft if it was not live, then drops it. */
  function blur() {
    if (!live && draft !== null) send(parseNum(draft));
    draft = null;
  }

  /** Command. Svelte action: dragging the key scrubs the value by `step` per SCRUB_PIXELS of travel. */
  function scrub(node) {
    let start = null, moved = false;
    /** Command. Starts a scrub from the pointer position and the current value. */
    const down = e => {
      if (disabled || typeof value !== "number") return;
      touch();
      start = {x: e.clientX, value};
      moved = false;
      node.setPointerCapture(e.pointerId);
    };
    /** Command. Sends the start value plus one step per SCRUB_PIXELS of sideways travel. */
    const move = e => {
      if (!start) return;
      const steps = Math.round((e.clientX - start.x) / SCRUB_PIXELS);
      if (steps) moved = true;
      send(tidy(start.value + steps * step * multiplier(e)));
    };
    /** Command. Ends the scrub. */
    const up = () => { start = null; };
    /** Command. Cancels the click that follows a scrub. */
    const click = e => { if (moved) { e.preventDefault(); moved = false; } };  // a scrub is not a click into the field
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    node.addEventListener("click", click);
    return {destroy() {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      node.removeEventListener("click", click);
    }};
  }
</script>

<label class="joined-control ins-cell ins-field" class:disabled class:ins-wide={wide}>
  {#if label}<span class="ins-key" use:scrub>{label}</span>{/if}
  <input type="text" inputmode="decimal" autocomplete="off" aria-label={ariaLabel} value={shown} placeholder={unknown ? "Mixed" : ""} {disabled} onfocus={focus} oninput={input} onblur={blur} onkeydown={key} />
  {#if suffix}<span class="ins-unit">{suffix}</span>{/if}
</label>
