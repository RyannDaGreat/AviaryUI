<!--
  Field: a text or number field for a bar. It commits on Enter and on leaving the field (the browser's change event), and
  Escape puts the old value back. `bare` makes it a borderless whole-bar field (the bar's lines are its frame); otherwise it is a joined cell.
  Props: label (accessible name), value, placeholder, code (code font), align ("left" | "right"), type, bare, squares or fill (as Pick), onchange(text) (return false to refuse the text).
-->
<script>
  let {label, value = "", placeholder = "", code = false, align = "left", type = "text", bare = false, squares, fill = false, onchange} = $props();

  /** Command. Passes the field's text to the owner. An owner that returns false refuses the text: the old value comes back. */
  function commit(event) { if (onchange(event.currentTarget.value) === false) event.currentTarget.value = value; }

  /** Command. Escape: shows the stored value again, dropping what was typed. */
  function revert(event) { if (event.key === "Escape") event.currentTarget.value = value; }
</script>

{#if bare}
  <label class="bar-field"><input class:code {type} {value} {placeholder} aria-label={label} spellcheck="false" autocomplete="off" onchange={commit} onkeydown={revert} /></label>
{:else}
  <label class="joined-control bar-input field" class:right={align === "right"} class:fill style:--n={squares}><input class:code {type} {value} {placeholder} aria-label={label} spellcheck="false" autocomplete="off" onchange={commit} onkeydown={revert} /></label>
{/if}

<style>
  .field { flex: none; width: calc(var(--n) * var(--toolbar-step) + var(--line-width)); }
  .field.fill { flex: 1 1 var(--zero); width: auto; min-width: var(--zero); }
  .field input { text-align: left; }
  .field.right input { text-align: right; }
  .code { font-family: var(--font-code); font-size: var(--font-size-small); font-variant-ligatures: none; }  /* >= and == stay as typed */
  input::placeholder { color: var(--muted); opacity: 1; }
  input[type="number"] { appearance: textfield; }  /* the number spinner would take room from the value */
  input[type="number"]::-webkit-inner-spin-button { appearance: none; }
</style>
