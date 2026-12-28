<!-- A text cell with a key (an artboard's name): commits on Enter or blur; Escape reverts. -->
<script>
  import {touch} from "./edit.js";

  /** @type {{label: string, value: string, onchange: (value: string) => void}} */
  let {label, value, onchange} = $props();
  let draft = $state(null);

  /** Command. Reports the trimmed draft as the new value, unless it is empty or unchanged. */
  function commit() {
    const text = draft;
    draft = null;
    if (text === null || text.trim() === "" || text.trim() === value) return;  // an empty name is kept as it was
    touch();
    onchange(text.trim());
  }
  /** Command. Enter commits (by leaving the field); Escape drops the draft. */
  function key(e) {
    e.stopPropagation();
    if (e.key === "Enter") e.currentTarget.blur();
    else if (e.key === "Escape") { draft = null; e.currentTarget.blur(); }
  }
</script>

<label class="joined-control ins-cell ins-field text">
  <span class="ins-key">{label}</span>
  <input type="text" autocomplete="off" aria-label={label} value={draft ?? value} onfocus={e => e.currentTarget.select()} oninput={e => { draft = e.currentTarget.value; }} onblur={commit} onkeydown={key} />
</label>
