<!--
  TextTab: the rules as text (rulesToText) in a code-font text area that fills the pane.
  Typing parses the text (parseRulesText); errors are listed under the text with their line numbers, and clicking one selects that line.
  A text that parses cleanly is sent to the owner after a short pause. The text area is never rewritten while the owner holds what
  this tab last sent, so the caret, comments and spacing stay as typed. It is rewritten only when the rules change from elsewhere
  (undo, the visual editor).
  Props: rules ({vars, ballVars, modes, rules}), onrules(newRules).
-->
<script>
  import {onDestroy, untrack} from "svelte";
  import {parseRulesText, rulesToText} from "../../game/rules.js";
  import {clone} from "../../game/table.js";
  import {lineRange, sameJson} from "./rule-edit.js";

  const SEND_DELAY_MS = 400;  // a pause in typing this long sends the text on, so one burst of typing is one undo step

  let {rules, onrules} = $props();

  let text = $state(untrack(() => rulesToText(rules.rules)));  // the first look at the rules; the effect below follows later changes
  let seen = untrack(() => JSON.stringify(rules.rules));  // the rule list (as JSON) this tab last sent or showed
  let timer = null;
  let area;

  const parsed = $derived(parseRulesText(text));

  /** Command. Sends the text's rules to the owner if the text parses cleanly and differs from what the owner holds. */
  function send() {
    timer = null;
    if (parsed.errors.length || sameJson(parsed.rules, rules.rules)) return;
    seen = JSON.stringify(parsed.rules);
    onrules({...clone(rules), rules: parsed.rules});
  }

  /** Command. Restarts the send timer after each keystroke. */
  function typed(event) {
    text = event.currentTarget.value;
    clearTimeout(timer);
    timer = setTimeout(send, SEND_DELAY_MS);
  }

  /** Command. Selects a line of the text area (the user clicked its error). */
  function selectLine(line) {
    const [start, end] = lineRange(text, line);
    area.focus();
    area.setSelectionRange(start, end);
  }

  $effect(() => {  // the owner's rules changed: if this tab did not send them, show them
    const held = JSON.stringify(rules.rules);
    if (held === seen) return;
    seen = held;
    clearTimeout(timer);
    timer = null;
    text = rulesToText(rules.rules);
  });

  onDestroy(() => clearTimeout(timer));
</script>

<div class="text-tab">
  <textarea bind:this={area} class="code" aria-label="Rules text" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off"
    value={text} oninput={typed} placeholder={"on bumper:*\n  score 100"} aria-invalid={parsed.errors.length > 0} aria-describedby="rule-text-errors"></textarea>
  <ul id="rule-text-errors" class="errors" aria-label="Text problems" hidden={!parsed.errors.length}>
    {#each parsed.errors as error}
      <li><button type="button" onclick={() => selectLine(error.line)}><span class="line">Line {error.line}</span><span class="message">{error.message}</span></button></li>
    {/each}
  </ul>
</div>

<style>
  .text-tab { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; }
  textarea { flex: 1; min-height: var(--zero); resize: none; border: var(--zero); outline: none; background: var(--background); color: var(--text); padding: var(--space-medium); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; font-variant-ligatures: none; line-height: 1.6; tab-size: 2; white-space: pre; overflow: auto; }
  textarea:focus { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  textarea::placeholder { color: var(--muted); }
  .errors { list-style: none; margin: var(--zero); padding: var(--zero); flex: none; max-height: calc(4 * var(--row-height)); overflow-y: auto; border-top: var(--line-width) solid var(--line); background: var(--panel); }
  .errors[hidden] { display: none; }
  .errors button { display: flex; gap: var(--space-medium); align-items: center; width: var(--full); min-height: var(--row-height); padding: var(--zero) var(--text-inset); border: var(--zero); background: transparent; color: var(--color-error); font-size: var(--font-size-small); text-align: left; cursor: pointer; }
  .errors button:hover, .errors button:focus { background: var(--hover); outline: none; }
  .line { flex: none; font-family: var(--font-code); }
  .message { min-width: var(--zero); }
</style>
