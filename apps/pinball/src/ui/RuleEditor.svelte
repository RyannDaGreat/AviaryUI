<!--
  RuleEditor: edits the rules of a pinball table, visually or as text.

    <RuleEditor {table} onrules={rules => ...} />

  table   the normalised table (read only: this component never changes it). It reads table.parts and table.rules.
  onrules called with a COMPLETE NEW rules object ({vars, ballVars, modes, rules}) after every edit; the owner keeps the undo
          history and writes the rules into the table. The rules this component receives are never changed, only copied.
  The component fills its container (a flex column, full height, scrolling inside) and works from about 24 squares wide down to 12.

  Tabs: VISUAL (rule blocks), TEXT (the rules as text), SETUP (variables, ball variables, modes).
  The problems button (right of the bar) lists the results of checkRules(table); choosing one jumps to its rule.
-->
<script>
  import {tick} from "svelte";
  import {checkRules} from "../game/rules.js";
  import {clone} from "../game/table.js";
  import MatchedText from "../aviary/svelte/MatchedText.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {buildOptions} from "./rule-editor/options.js";
  import {insertAfter, moveItem, problemRule, problemsByRule, removeAt, replaceAt, summarizeProblems} from "./rule-editor/rule-edit.js";
  import RuleBlock from "./rule-editor/RuleBlock.svelte";
  import SetupTab from "./rule-editor/SetupTab.svelte";
  import TextTab from "./rule-editor/TextTab.svelte";

  const TABS = [{id: "visual", label: "Visual"}, {id: "text", label: "Text"}, {id: "setup", label: "Setup"}];
  const NEW_RULE_EVENT = "ball:start";  // what a new rule listens to until the user picks an event
  const TAB_SQUARES = 2;
  const PROBLEMS_SQUARES = 2;  // the problems button; its list is wider (PROBLEMS_LIST_FACTOR times this)
  const PROBLEMS_LIST_FACTOR = 12;
  const NARROW_BELOW_SQUARES = 16;  // an editor narrower than this stacks each action in two bars (verb above, arguments below)
  const ADD_RULE_SQUARES = 6;

  let {table, onrules} = $props();

  let view = $state("visual");
  let root;
  let width = $state(0), unit = $state(0);  // the editor's width and one square, in pixels (bound to the element and a probe)

  const narrow = $derived(unit > 0 && width < NARROW_BELOW_SQUARES * unit);
  const rules = $derived(table.rules);
  const options = $derived(buildOptions(table));
  const problems = $derived(checkRules(table));
  const problemsOf = $derived(problemsByRule(problems));
  const summary = $derived(summarizeProblems(problems));
  const problemRows = $derived(problems.map((problem, index) => ({value: index, label: `${problem.where}: ${problem.message}`})));
  const problemIcon = $derived(summary.errors ? "mdi:alert-circle" : summary.warnings ? "mdi:alert" : "mdi:check-circle-outline");

  /** Command. Copies the rules, lets `change` edit the copy, and hands it to the owner. */
  function commitRules(change) {
    const next = clone(rules);
    change(next);
    onrules(next);
  }

  /**
   * Command. After the next render, focuses the first enabled element that matches one of the selectors.
   * @param {...string} selectors  tried in order
   */
  async function focusFirst(...selectors) {
    await tick();
    for (const selector of selectors) {
      const element = root.querySelector(selector);
      if (element && !element.disabled) { element.focus(); return; }
    }
  }

  /** Command. Replaces rule `index` by an edited copy. */
  const changeRule = (index, rule) => commitRules(next => { next.rules = replaceAt(next.rules, index, clone(rule)); });

  /** Command. Moves a rule up (-1) or down (1) and keeps the focus on the same kind of button. */
  function moveRule(index, delta) {
    commitRules(next => { next.rules = moveItem(next.rules, index, delta); });
    const target = index + delta;
    focusFirst(`[data-rule="${target}"] button[aria-label="Move rule ${target + 1} ${delta < 0 ? "up" : "down"}"]`, `[data-rule="${target}"] button[aria-label="Move rule ${target + 1} ${delta < 0 ? "down" : "up"}"]`);
  }

  /** Command. Puts a copy of a rule just below it. */
  function duplicateRule(index) {
    commitRules(next => { next.rules = insertAfter(next.rules, index, clone(next.rules[index])); });
  }

  /** Command. Deletes a rule; the focus goes to the rule that took its place, or to the add button. */
  function removeRule(index) {
    commitRules(next => { next.rules = removeAt(next.rules, index); });
    focusFirst(`[data-rule="${index}"] .dd-trigger`, ".add-rule");
  }

  /** Command. Adds an empty rule at the end and moves to it. */
  function addRule() {
    const index = rules.rules.length;
    commitRules(next => { next.rules = [...next.rules, {on: NEW_RULE_EVENT, do: []}]; });
    focusFirst(`[data-rule="${index}"] .dd-trigger`).then(() => root.querySelector(`[data-rule="${index}"]`)?.scrollIntoView({block: "nearest"}));
  }

  /** Command. Shows the rule a problem is about (a problem of no rule only opens the visual tab). */
  async function showProblem(index) {
    const number = problemRule(problems[index]);
    view = "visual";
    if (number === null) return;
    await focusFirst(`[data-rule="${number - 1}"] .dd-trigger`);
    root.querySelector(`[data-rule="${number - 1}"]`)?.scrollIntoView({block: "nearest"});
  }
</script>

<section class="rule-editor" aria-label="Rules" bind:this={root} bind:clientWidth={width}>
  <div class="unit" bind:clientWidth={unit}></div>
  <div class="theme-toolbar" role="group" aria-label="Rules view">
    {#each TABS as tab}
      <button class="theme-control theme-tab sq-2" class:active={view === tab.id} type="button" aria-pressed={view === tab.id} onclick={() => (view = tab.id)}>{tab.label}</button>
    {/each}
    <div class="bar-fill"></div>
    <div class="bar-slot problems" class:has-errors={summary.errors > 0} style:--n={PROBLEMS_SQUARES} title={summary.label}>
      <SearchableDropdown label="Problems" items={problemRows} emptyMessage="No problems" searchPlaceholder="Find a problem" widen={PROBLEMS_LIST_FACTOR} onchange={showProblem}>
        {#snippet trigger()}
          <iconify-icon icon={problemIcon}></iconify-icon>
          <span class="count">{problems.length}</span>
        {/snippet}
        {#snippet item(option)}
          <span class="problem-row" class:error={problems[option.value].level === "error"}>
            <iconify-icon icon={problems[option.value].level === "error" ? "mdi:alert-circle-outline" : "mdi:alert-outline"}></iconify-icon>
            <span class="problem-text"><MatchedText runs={option._searchRuns} /></span>
          </span>
        {/snippet}
      </SearchableDropdown>
    </div>
    <span class="sr-only" role="status">{summary.label}</span>
  </div>

  <div class="body">
    {#if view === "visual"}
      <div class="list" aria-label="Rule list">
        {#if !rules.rules.length}
          <p class="hint">No rules yet. A rule runs actions when something happens on the table, such as a bumper hit.</p>
        {/if}
        {#each rules.rules as rule, index}
          <RuleBlock {rule} {index} count={rules.rules.length} ctx={options} {narrow} problems={problemsOf.get(index) ?? []}
            onchange={next => changeRule(index, next)} onmove={delta => moveRule(index, delta)} onduplicate={() => duplicateRule(index)} onremove={() => removeRule(index)} />
        {/each}
        <div class="theme-toolbar" role="group" aria-label="Add rule">
          <button class="theme-control add-rule" style:--n={ADD_RULE_SQUARES} type="button" onclick={addRule}><iconify-icon icon="mdi:plus"></iconify-icon>Add rule</button>
          <span class="bar-text count-text">{rules.rules.length} {rules.rules.length === 1 ? "rule" : "rules"}</span>
        </div>
      </div>
    {/if}
    <div class="text-pane" class:shown={view === "text"}><TextTab {rules} onrules={onrules} /></div>
    {#if view === "setup"}<SetupTab {rules} {onrules} />{/if}
  </div>
</section>

<style>
  .rule-editor { position: relative; display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); min-height: var(--zero); background: var(--background); color: var(--text); overflow: clip; }  /* clip, not hidden: a menu or focus can never scroll the editor sideways */
  .body { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; margin-top: calc(-1 * var(--line-width)); }  /* shares the bar's bottom line */

  .unit { position: absolute; width: var(--toolbar-step); height: var(--zero); visibility: hidden; }  /* measures one square in pixels */
  .problems { flex: none; width: calc(var(--n) * var(--toolbar-step) + var(--line-width)); }
  .problems .count { font-family: var(--font-code); font-size: var(--font-size-small); }
  .problems.has-errors iconify-icon { color: var(--color-error); }
  .problem-row { display: flex; align-items: center; gap: var(--space-small); min-width: var(--zero); }
  .problem-row.error iconify-icon { color: var(--color-error); }
  .problem-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sr-only { position: absolute; width: var(--line-width); height: var(--line-width); overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  .list { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-medium) var(--zero); display: flex; flex-direction: column; gap: var(--space-medium); }
  .hint { margin: var(--zero); padding: var(--zero) var(--space-medium); min-height: calc(2 * var(--row-height)); color: var(--muted); font-size: var(--font-size-small); display: flex; align-items: center; }
  .add-rule { flex: none; width: calc(var(--n) * var(--toolbar-step) + var(--line-width)); justify-content: center; }
  .count-text { flex: 1; justify-content: flex-end; }

  .text-pane { flex: 1; min-height: var(--zero); display: none; flex-direction: column; }
  .text-pane.shown { display: flex; }
</style>
