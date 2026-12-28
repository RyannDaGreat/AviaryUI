<!--
  RuleBlock: one rule as stacked bars.
    bar 1: rule number, ON event, move up / move down / duplicate / delete
    bar 2: IN mode, IF condition
    one bar per action, then ADD ACTION with the action count, then the rule's problems (if any).
  A rule with an error shows its number in the error colour. The rule is never changed here: every edit calls onchange(newRule).
  Props: rule, index (0-based), count (rules in the table), ctx (buildOptions(table)), narrow (a narrow editor stacks each action in two bars), problems (checkRules results of this rule),
  onchange(rule), onmove(delta), onduplicate(), onremove().
-->
<script>
  import {newAction} from "./actions.js";
  import {VERB_ITEMS, withTypedPattern} from "./options.js";
  import {removeAt, replaceAt, withOptional} from "./rule-edit.js";
  import ActionRow from "./ActionRow.svelte";
  import Field from "./Field.svelte";
  import IconButton from "./IconButton.svelte";
  import Pick from "./Pick.svelte";

  const MODE_SQUARES = 4;
  const ADD_SQUARES = 6;
  const NO_MODE = {value: "", label: "Any mode"};

  let {rule, index, count, ctx, narrow, problems, onchange, onmove, onduplicate, onremove} = $props();

  const number = $derived(index + 1);
  const hasError = $derived(problems.some(problem => problem.level === "error"));
  const modeItems = $derived([NO_MODE, ...ctx.modes]);
  const actionCount = $derived(rule.do.length);

  /** Command. Calls onchange with the rule's `on`, `mode` or `if` set. */
  const setOptional = (key, text) => onchange(withOptional(rule, key, text));
  /** Command. Calls onchange with action `i` replaced. */
  const setAction = (i, line) => onchange({...rule, do: replaceAt(rule.do, i, line)});
  /** Command. Calls onchange with action `i` removed. */
  const removeAction = i => onchange({...rule, do: removeAt(rule.do, i)});
  /** Command. Calls onchange with a new action of the chosen verb added at the end. */
  const addAction = verb => onchange({...rule, do: [...rule.do, newAction(verb, ctx)]});
</script>

<section class="rule" aria-label={`Rule ${number}`} data-rule={index}>
  <div class="theme-toolbar" role="group" aria-label={`Rule ${number} event`}>
    <span class="bar-label joined-control sq-1 number" class:has-error={hasError}>{number}</span>
    <span class="bar-label joined-control sq-1">On</span>
    <Pick fill code label={`Event, rule ${number}`} items={ctx.events} value={rule.on} placeholder="Choose an event" decorate={withTypedPattern} onchange={text => onchange({...rule, on: text})} />
    <IconButton icon="mdi:arrow-up" label={`Move rule ${number} up`} tip="Move up" disabled={index === 0} onclick={() => onmove(-1)} />
    <IconButton icon="mdi:arrow-down" label={`Move rule ${number} down`} tip="Move down" disabled={index === count - 1} onclick={() => onmove(1)} />
    <IconButton icon="mdi:content-copy" label={`Duplicate rule ${number}`} tip="Duplicate" onclick={onduplicate} />
    <IconButton icon="mdi:delete-outline" label={`Delete rule ${number}`} tip="Delete" onclick={onremove} />
  </div>
  <div class="theme-toolbar" role="group" aria-label={`Rule ${number} mode and condition`}>
    <span class="bar-label joined-control sq-1">In</span>
    <Pick label={`Mode, rule ${number}`} items={modeItems} value={rule.mode ?? ""} placeholder={NO_MODE.label} squares={MODE_SQUARES} search={false} onchange={text => setOptional("mode", text)} />
    <span class="bar-label joined-control sq-1">If</span>
    <Field bare code label={`Condition, rule ${number}`} value={rule.if ?? ""} placeholder="Always" onchange={text => setOptional("if", text)} />
  </div>
  {#each rule.do as line, i}
    <ActionRow {line} number={i + 1} ruleNumber={number} {ctx} {narrow} onchange={text => setAction(i, text)} onremove={() => removeAction(i)} />
  {/each}
  <div class="theme-toolbar" role="group" aria-label={`Rule ${number} add action`}>
    <Pick label={`Add action to rule ${number}`} items={VERB_ITEMS} value="" placeholder="Add action" icon="mdi:plus" squares={ADD_SQUARES} onchange={addAction} />
    <span class="bar-text fill">{actionCount} {actionCount === 1 ? "action" : "actions"}</span>
  </div>
  {#if problems.length}
    <ul class="problems" aria-label={`Problems in rule ${number}`}>
      {#each problems as problem}
        <li class:error={problem.level === "error"}>
          <iconify-icon icon={problem.level === "error" ? "mdi:alert-circle-outline" : "mdi:alert-outline"}></iconify-icon>
          <span>{problem.message}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .rule { display: flex; flex: none; flex-direction: column; }
  .rule > :global(* + *) { margin-top: calc(-1 * var(--line-width)); }  /* every bar or stack of bars shares one line with the one above */
  .number.has-error { background: var(--color-error); color: var(--background); }
  .fill { flex: 1; justify-content: flex-end; }
  .problems { list-style: none; margin: var(--zero); padding: var(--zero); border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .problems li { display: flex; align-items: center; gap: var(--space-small); min-height: var(--row-height); padding: var(--zero) var(--text-inset); font-size: var(--font-size-small); color: var(--muted); }
  .problems li.error { color: var(--color-error); }
</style>
