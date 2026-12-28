<!--
  Data validation editor. Edits a copy of the selection's rule (or a new one); Apply hands it to onapply(rule), or
  onapply(null) when Allow is "Any value" or Remove is pressed (the app then removes validation from the selection).
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import {VALIDATION_OPERATORS, OPERATOR_WORDS, validationProblem} from "../lib/validation.js";
  import {operandFromText} from "../lib/cf.js";

  let {rule = null, selection = "A1", onapply} = $props();  // rule: the selection's Validation or null; selection: A1 text, the range of a new rule

  const ALLOW = [  // tiles: the word, its icon, the Validation type ("any" = no validation)
    {word: "Any", icon: "mdi:all-inclusive", type: "any"},
    {word: "List", icon: "mdi:format-list-bulleted", type: "list"},
    {word: "Whole", icon: "mdi:numeric", type: "whole"},
    {word: "Decimal", icon: "mdi:decimal", type: "decimal"},
    {word: "Date", icon: "mdi:calendar", type: "date"},
    {word: "Length", icon: "mdi:ruler", type: "textLength"},
    {word: "Custom", icon: "mdi:function-variant", type: "custom"},
  ];
  const ALLOW_NAMES = {any: "Any value", list: "List", whole: "Whole number", decimal: "Decimal", date: "Date", textLength: "Text length", custom: "Custom formula"};
  const OPERATORS = VALIDATION_OPERATORS.map(value => ({value, label: OPERATOR_WORDS[value].replace(/^\w/, ch => ch.toUpperCase())}));
  const ERROR_STYLES = [{value: "stop", label: "Stop"}, {value: "warning", label: "Warning"}, {value: "information", label: "Information"}];

  let modal;
  let draft = $state({});
  let type = $state("any");  // the Allow choice; "any" means no validation
  let rangeText = $state("");
  const operands = $derived(/etween/.test(draft.operator) ? 2 : 1);
  const problem = $derived(type === "any" ? null : validationProblem({...draft, type, ranges: splitRanges(rangeText)}));

  /**
   * Pure function. A range field's text as a list of range texts.
   *
   * @param {string} text
   * @returns {string[]}
   *
   * @example splitRanges("B2:B9, D4") // ["B2:B9", "D4"]
   */
  function splitRanges(text) {
    return text.split(",").map(part => part.trim()).filter(Boolean);
  }

  /**
   * Command. Opens the editor on a copy of `rule`, or on a new rule for the selection.
   *
   * @returns {void}
   *
   * @example open() // shows the dialog: Allow "Any" when the selection has no rule
   */
  export function open() {
    const base = {id: "dv-" + Math.random().toString(36).slice(2, 10), operator: "between", values: ["", ""], source: "", formula: "", allowBlank: true, dropdown: true, errorStyle: "stop", errorMessage: "", prompt: ""};  // random id: crypto.randomUUID is missing on plain-http LAN pages
    draft = {...base, ...$state.snapshot(rule ?? {})};
    draft.values = [...(draft.values ?? []), "", ""].slice(0, 2).map(v => String(v));
    type = rule?.type ?? "any";
    rangeText = (rule?.ranges ?? [selection]).join(", ");
    modal.open();
  }

  /** Command. Hands the rule (only the fields its type uses) or null to onapply and closes. */
  function apply(remove = false) {
    if (remove || type === "any") onapply(null);
    else {
      const {id, operator, values, source, formula, allowBlank, dropdown, errorStyle, errorMessage, prompt} = $state.snapshot(draft);
      const out = {id, ranges: splitRanges(rangeText), type, allowBlank, errorStyle};
      if (type === "list") Object.assign(out, {source: source.trim(), dropdown});
      else if (type === "custom") out.formula = formula;
      else Object.assign(out, {operator, values: values.slice(0, operands).map(operandFromText)});
      if (errorMessage) out.errorMessage = errorMessage;
      if (prompt) out.prompt = prompt;
      onapply(out);
    }
    modal.close();
  }
</script>

{#snippet toggle(label, on, set)}
  <button class="theme-control" type="button" aria-pressed={on} {@attach fromAction(squares, () => ({min: 3}))} onclick={() => set(!on)}><iconify-icon icon={on ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>{label}</button>
{/snippet}

{#snippet textField(label, placeholder, value, set)}
  <span class="bar-label joined-control sq-3">{label}</span>
  <label class="joined-control bar-input bar-fill text-input"><input aria-label={label} {placeholder} {value} oninput={event => set(event.currentTarget.value)} /></label>
{/snippet}

<Modal bind:this={modal} title="Data validation" class="fit">
  <div class="dv-dialog">
    <div class="tiles" role="radiogroup" aria-label="Allow">
      {#each ALLOW as tile}
        <button class={["theme-control tile", {active: type === tile.type}]} type="button" role="radio" aria-checked={type === tile.type} title={ALLOW_NAMES[tile.type]} onclick={() => type = tile.type}>
          <iconify-icon icon={tile.icon}></iconify-icon><span>{tile.word}</span>
        </button>
      {/each}
    </div>

    <div class="bars">
      <div class="theme-toolbar framed">{@render textField("Range", "B2:B40", rangeText, text => rangeText = text)}</div>
      {#if type === "list"}
        <div class="theme-toolbar framed">{@render textField("Items", "Yes,No,Maybe or =$H$2:$H$9", draft.source, text => draft.source = text)}</div>
        <div class="theme-toolbar framed">{@render toggle("Show arrow", draft.dropdown !== false, on => draft.dropdown = on)}{@render toggle("Ignore blank", draft.allowBlank !== false, on => draft.allowBlank = on)}</div>
      {:else if type === "custom"}
        <div class="theme-toolbar framed">{@render textField("Formula", "=ISNUMBER(B2), for the range's top-left cell", draft.formula, text => draft.formula = text)}</div>
        <div class="theme-toolbar framed">{@render toggle("Ignore blank", draft.allowBlank !== false, on => draft.allowBlank = on)}</div>
      {:else if type !== "any"}
        <div class="theme-toolbar framed">
          <span class="bar-label joined-control sq-3">{type === "textLength" ? "Length" : "Value"}</span>
          <div class="bar-slot sq-6"><Dropdown items={OPERATORS} value={draft.operator} ariaLabel="Comparison" onchange={value => draft.operator = value} /></div>
        </div>
        <div class="theme-toolbar framed">
          <span class="bar-label joined-control sq-3">{operands === 2 ? "From" : "Than"}</span>
          {#each {length: operands} as _, i}
            {#if i}<span class="bar-label joined-control sq-2">And</span>{/if}
            <label class="joined-control bar-input sq-4"><input aria-label={i ? "Second value" : "Value"} placeholder={type === "date" ? "yyyy-mm-dd" : ""} bind:value={draft.values[i]} /></label>
          {/each}
        </div>
        <div class="theme-toolbar framed">{@render toggle("Ignore blank", draft.allowBlank !== false, on => draft.allowBlank = on)}</div>
      {/if}
      {#if type !== "any"}
        <div class="theme-toolbar framed">
          <span class="bar-label joined-control sq-3">On error</span>
          <div class="bar-slot sq-4"><Dropdown items={ERROR_STYLES} value={draft.errorStyle} ariaLabel="Error style" onchange={value => draft.errorStyle = value} /></div>
        </div>
        <div class="theme-toolbar framed">{@render textField("Message", "Shown when a value is rejected", draft.errorMessage, text => draft.errorMessage = text)}</div>
        <div class="theme-toolbar framed">{@render textField("Prompt", "Shown when the cell is selected", draft.prompt, text => draft.prompt = text)}</div>
      {/if}
    </div>
    <p class="hint" role="status">{problem ?? (type === "any" ? "Any value: Apply removes validation from the range" : "")}</p>
  </div>
  {#snippet actions()}
    {#if rule}<button class="theme-control" type="button" {@attach fromAction(squares, () => ({min: 2}))} onclick={() => apply(true)}>Remove</button>{/if}
    <button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} disabled={!!problem} onclick={() => apply()}>Apply</button>
  {/snippet}
</Modal>

<style>
  .dv-dialog {
    --dv-tile: calc(2 * var(--toolbar-step) + var(--line-width));  /* an Allow tile: two squares each way */
    --dv-width: calc(7 * var(--dv-tile) + 6 * var(--space-small));  /* the seven Allow tiles in one row; every field row fits in it */
    --dv-tile-line: 1.1;  /* line height of a tile word that wraps */
    width: var(--dv-width); max-width: var(--full);
  }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, var(--dv-tile)); gap: var(--space-small); margin-bottom: var(--space-large); }
  .tile { width: var(--dv-tile); height: var(--dv-tile); flex-direction: column; justify-content: center; gap: var(--space-small); padding: var(--zero) var(--line-width);
    border: var(--line-width) solid var(--line); text-align: center; white-space: normal; line-height: var(--dv-tile-line); }
  .tile:hover, .tile:focus { border-color: var(--strong-line); outline: none; }
  .tile.active { border-color: var(--accent); }
  .tile iconify-icon { flex: none; }
  .bars { display: flex; flex-direction: column; }
  .text-input input { text-align: left; }  /* text and formulas read from the left; numbers stay right-aligned */
  .hint { min-height: var(--row-height); margin: var(--space-small) var(--zero) var(--zero); color: var(--color-error); }  /* reserved, so a hint never moves the fields */
</style>
