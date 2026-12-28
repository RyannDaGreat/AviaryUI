<!-- A colour text cell: shows "#rrggbb"; accepts hex (3, 6 or 8 digits) or a colour name; commits on Enter or blur. A typo is reported in the status bar and reverted. -->
<script>
  import {editor} from "../../editor/store.svelte.js";
  import {parseColor} from "../../doc/color.js";
  import {touch} from "./edit.js";

  /** @type {{color: string, mixed?: boolean, ariaLabel: string, onchange: (next: {color: string, alpha?: number}) => void}} */
  let {color, mixed = false, ariaLabel, onchange} = $props();
  let draft = $state(null);

  /** Command. Parses the typed text and reports the colour; an unreadable text is reported in the status bar and dropped. */
  function commit() {
    const text = draft;
    draft = null;
    if (text === null || text.trim() === "" || text.trim() === color) return;
    const parsed = parseColor(text);
    if (!parsed) { editor.say(`"${text.trim()}" is not a colour. Use hex such as #4d9de0, or a name such as tomato.`, "error"); return; }
    touch();
    onchange(parsed);
  }
  /** Command. Enter commits (by leaving the field); Escape drops the draft. */
  function key(e) {
    e.stopPropagation();
    if (e.key === "Enter") e.currentTarget.blur();
    else if (e.key === "Escape") { draft = null; e.currentTarget.blur(); }
  }
</script>

<label class="joined-control ins-cell ins-field text">
  <input type="text" autocomplete="off" spellcheck="false" aria-label={ariaLabel} value={draft ?? (mixed ? "" : color)} placeholder={mixed ? "Mixed" : ""}
    onfocus={e => e.currentTarget.select()} oninput={e => { draft = e.currentTarget.value; }} onblur={commit} onkeydown={key} />
</label>
