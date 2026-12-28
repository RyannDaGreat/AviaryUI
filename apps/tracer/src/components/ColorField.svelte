<!--
  ColorField: a one-square swatch that opens the system colour picker, and the hex code, which can be typed.
  onchange(hex, final): final is false while the picker is being dragged, true when the colour is chosen.
-->
<script>
  let {value, onchange, label} = $props();
  let picker = $state();
  let text = $state("");  // follows value (effect below), editable in between
  $effect(() => { text = value; });

  const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

  /**
   * Pure function. Normalizes "#abc", "abc" or "#aabbcc" to "#aabbcc"; null when not a hex colour.
   *
   * Examples:
   *   >>> // normalizeHex("f80") -> "#ff8800"
   *   >>> // normalizeHex("tomato") -> null
   */
  function normalizeHex(input) {
    const match = HEX.exec(input.trim());
    if (!match) return null;
    const digits = match[1].length === 3 ? [...match[1]].map(digit => digit + digit).join("") : match[1];
    return "#" + digits.toLowerCase();
  }

  /** Command. Applies the typed code if it is a colour, else restores the current one. */
  function commitText() {
    const hex = normalizeHex(text);
    if (hex && hex !== value) onchange(hex, true); else text = value;
  }

  let justFocused = false;  // true from the focus until its mouse button is released

  /** Command. A click or Tab into the field selects the whole code, so typing "f80" replaces it instead of landing in the middle of "#ffc45e". */
  function selectAll(event) { justFocused = true; event.currentTarget.select(); }

  /** Command. The click that focused the field must not drop the selection when its button is released. */
  function keepSelection(event) { if (justFocused) event.preventDefault(); justFocused = false; }

  /** Command. Enter applies the code; Escape gives the old colour back. */
  function key(event) {
    if (event.key === "Enter") commitText();
    else if (event.key === "Escape") { text = value; event.currentTarget.blur(); }
  }
</script>

<button class="theme-control icon-button swatch" type="button" aria-label="Pick {label}" title="Pick colour" onclick={() => picker.click()}>
  <span class="chip" style:background={value}></span>
</button>
<input class="hidden-picker" type="color" bind:this={picker} {value} tabindex="-1" aria-hidden="true"
  oninput={event => onchange(event.currentTarget.value, false)} onchange={event => onchange(event.currentTarget.value, true)} />
<label class="joined-control bar-input hex">
  <input aria-label={label} bind:value={text} onfocus={selectAll} onmouseup={keepSelection} onblur={commitText} onkeydown={key} spellcheck="false" />
</label>

<style>
  .chip { width: var(--icon-size); height: var(--icon-size); border: var(--line-width) solid var(--strong-line); }
  .hidden-picker { position: absolute; width: var(--zero); height: var(--zero); opacity: 0; pointer-events: none; border: var(--zero); padding: var(--zero); }  /* the system picker opens from the swatch; this input only carries it */
  .hex { flex: 1; min-width: var(--zero); }
  .hex input { text-transform: lowercase; }
</style>
