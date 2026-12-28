<!--
  SetupTab: the table's variables, ball variables and modes, one bar per item.
  Renaming a variable or a mode rewrites every rule that uses it (rename.js); the status bar at the bottom says what happened.
  Names must be identifiers. A refused edit puts the old text back and says why.
  Props: rules ({vars, ballVars, modes, rules}), onrules(newRules).
-->
<script>
  import {clone} from "../../game/table.js";
  import {RESERVED_NAMES} from "./options.js";
  import {renameMode, renameVariable, modeUses, variableUses} from "./rename.js";
  import {nameProblem, removeAt, replaceAt, uniqueName} from "./rule-edit.js";
  import Field from "./Field.svelte";
  import IconButton from "./IconButton.svelte";

  const START_SQUARES = 3;
  const MODE_ID_SQUARES = 4;
  const SECONDS_SQUARES = 3;
  const GROUPS = [
    {key: "vars", title: "Variable", singular: "variable", tip: "Kept all game", prefix: "var"},
    {key: "ballVars", title: "Ball variable", singular: "ball variable", tip: "Reset each ball", prefix: "ballVar"},
  ];

  let {rules, onrules} = $props();
  let status = $state({error: false, text: ""});

  const variableNames = $derived([...Object.keys(rules.vars), ...Object.keys(rules.ballVars)]);
  const modeIds = $derived(rules.modes.map(mode => mode.id));

  /** Command. Shows a message in the status bar. */
  const say = (text, error = false) => { status = {error, text}; };
  /** Command. Shows an error and returns false, so a Field puts the old text back. */
  const refuse = text => { say(text, true); return false; };
  /** Command. Sends the new rules to the owner and clears the status (or shows `text`). */
  const commit = (next, text = "") => { onrules(next); say(text); };
  /**
   * Pure function. A count of rules in words.
   * @example plural(2) // "2 rules"
   * @example plural(1) // "1 rule"
   */
  const plural = n => `${n} rule${n === 1 ? "" : "s"}`;
  /**
   * Pure function. A field's text as a finite number, or null when it is not one.
   * @example toNumber("2.5") // 2.5
   * @example toNumber("abc") // null
   * @example toNumber("") // null
   */
  const toNumber = text => (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null);

  /** Command. Adds a variable named var1, var2... starting at 0. */
  function addVariable(group) {
    const next = clone(rules);
    next[group.key][uniqueName(group.prefix, variableNames)] = 0;
    commit(next);
  }

  /** Command. Renames a variable and every use of it in the rules. Returns false when the name is refused. */
  function renameVariableTo(group, from, text) {
    const to = text.trim();
    if (to === from) return true;
    const problem = nameProblem(to, variableNames.filter(name => name !== from), RESERVED_NAMES);
    if (problem) return refuse(problem);
    const uses = variableUses(rules, from);
    commit(renameVariable(clone(rules), from, to), uses ? `Renamed ${from} to ${to} in ${plural(uses)}` : `Renamed ${from} to ${to}`);
    return true;
  }

  /** Command. Sets a variable's start value. Returns false when the text is not a number. */
  function setStart(group, name, text) {
    const value = toNumber(text);
    if (value === null) return refuse(`The start value of ${name} must be a number`);
    const next = clone(rules);
    next[group.key][name] = value;
    commit(next);
    return true;
  }

  /** Command. Deletes a variable; says so when rules still use it (they then show a problem). */
  function removeVariable(group, name) {
    const uses = variableUses(rules, name);
    const next = clone(rules);
    delete next[group.key][name];
    commit(next, uses ? `Deleted ${name}; ${plural(uses)} still use it` : "");
  }

  /** Command. Adds a mode named mode1, mode2... that lasts until ended. */
  function addMode() {
    const id = uniqueName("mode", modeIds);
    commit({...clone(rules), modes: [...clone(rules.modes), {id, title: id.toUpperCase(), seconds: 0}]});
  }

  /** Command. Renames a mode id and every use of it in the rules. Returns false when the id is refused. */
  function renameModeTo(from, text) {
    const to = text.trim();
    if (to === from) return true;
    const problem = nameProblem(to, modeIds.filter(id => id !== from));
    if (problem) return refuse(problem);
    const uses = modeUses(rules, from);
    commit(renameMode(clone(rules), from, to), uses ? `Renamed ${from} to ${to} in ${plural(uses)}` : `Renamed ${from} to ${to}`);
    return true;
  }

  /** Command. Changes a mode's title. */
  const setTitle = (index, text) => commit({...clone(rules), modes: replaceAt(clone(rules.modes), index, {...rules.modes[index], title: text})});

  /** Command. Sets a mode's seconds (0 = until ended). Returns false when the text is not a number. */
  function setSeconds(index, text) {
    const seconds = toNumber(text);
    if (seconds === null) return refuse(`The seconds of ${rules.modes[index].id} must be a number (0 = until ended)`);
    commit({...clone(rules), modes: replaceAt(clone(rules.modes), index, {...clone(rules.modes[index]), seconds})});
    return true;
  }

  /** Command. Deletes a mode; says so when rules still use it. */
  function removeMode(index) {
    const id = rules.modes[index].id;
    const uses = modeUses(rules, id);
    commit({...clone(rules), modes: removeAt(clone(rules.modes), index)}, uses ? `Deleted ${id}; ${plural(uses)} still use it` : "");
  }
</script>

<div class="setup">
  <div class="scroll">
    {#each GROUPS as group}
      <section aria-label={`${group.title}s`}>
        <div class="theme-toolbar">
          <span class="bar-label joined-control grow" title={group.tip}>{group.title}</span>
          <span class="bar-label joined-control right" style:--n={START_SQUARES}>Start</span>
          <IconButton icon="mdi:plus" label={`Add ${group.singular}`} tip="Add" onclick={() => addVariable(group)} />
        </div>
        {#each Object.entries(rules[group.key]) as [name, start]}
          <div class="theme-toolbar" role="group" aria-label={name}>
            <Field fill code label={`Name of ${name}`} value={name} onchange={text => renameVariableTo(group, name, text)} />
            <Field code align="right" type="number" label={`Start value of ${name}`} value={String(start)} squares={START_SQUARES} onchange={text => setStart(group, name, text)} />
            <IconButton icon="mdi:delete-outline" label={`Delete ${name}`} tip="Delete" onclick={() => removeVariable(group, name)} />
          </div>
        {:else}
          <div class="theme-toolbar"><span class="bar-text joined-control grow">None yet</span></div>
        {/each}
      </section>
    {/each}

    <section aria-label="Modes">
      <div class="theme-toolbar">
        <span class="bar-label joined-control" style:--n={MODE_ID_SQUARES}>Mode</span>
        <span class="bar-label joined-control grow">Title</span>
        <span class="bar-label joined-control right" style:--n={SECONDS_SQUARES} title="0 = until ended">Seconds</span>
        <IconButton icon="mdi:plus" label="Add mode" tip="Add" onclick={addMode} />
      </div>
      {#each rules.modes as mode, index}
        <div class="theme-toolbar" role="group" aria-label={mode.id}>
          <Field code squares={MODE_ID_SQUARES} label={`Id of mode ${mode.id}`} value={mode.id} onchange={text => renameModeTo(mode.id, text)} />
          <Field fill label={`Title of mode ${mode.id}`} value={mode.title} onchange={text => setTitle(index, text)} />
          <Field code align="right" type="number" squares={SECONDS_SQUARES} label={`Seconds of mode ${mode.id}`} value={String(mode.seconds)} onchange={text => setSeconds(index, text)} />
          <IconButton icon="mdi:delete-outline" label={`Delete mode ${mode.id}`} tip="Delete" onclick={() => removeMode(index)} />
        </div>
      {:else}
        <div class="theme-toolbar"><span class="bar-text joined-control grow">None yet</span></div>
      {/each}
    </section>
  </div>
  <div class="theme-toolbar status">
    <span class="bar-text" class:error={status.error} role="status">{status.text || "Names start with a letter and use letters, digits and _"}</span>
  </div>
</div>

<style>
  .setup { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; }
  .scroll { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-medium) var(--zero); display: flex; flex-direction: column; gap: var(--space-medium); }
  section { display: flex; flex-direction: column; }
  .grow { flex: 1; min-width: var(--zero); }
  .bar-label.grow { justify-content: flex-start; }
  .joined-control[style] { flex: none; width: calc(var(--n) * var(--toolbar-step) + var(--line-width)); justify-content: flex-start; }  /* a column label spans the squares of its column, its text over the column's text */
  .joined-control.right[style] { justify-content: flex-end; }
  .status { margin-top: calc(-1 * var(--line-width)); }
  .error { color: var(--color-error); }
</style>
