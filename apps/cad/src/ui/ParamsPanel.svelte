<!--
  ParamsPanel: the document's named parameters. Each row is a name, an expression (it may use the parameters above it)
  and the value. Valid text applies live and rebuilds the model; Enter or leaving a field records one undo step.
-->
<script>
  import {cad} from "./store.svelte.js";
  import {evalExpr, formatNumber, evaluateParams} from "../cad/params.js";
  import {paramNameProblem, renameParam} from "../cad/paramEdit.js";
  import {addParameter} from "./actions.js";

  const params = $derived(cad.doc.params);

  /**
   * Query. For each parameter: the scope of the parameters above it, and the value or the error of its expression.
   *
   * @returns {{scope: Object<string, number>, value?: number, error?: string}[]}
   */
  const results = $derived.by(() => {
    const scope = {};
    return params.map(param => {
      const above = {...scope};
      try {
        const value = evalExpr(param.expr, above);
        scope[param.name] = value;
        return {scope: above, value};
      } catch (error) { return {scope: above, error: error.message}; }
    });
  });

  let drafts = $state({});  // expression text being typed, by row, while it differs from the saved one
  const starts = {};  // the saved expression of a row when its field got focus: what an invalid text goes back to

  /** Query. The value or error of what a row shows: the text being typed, else the saved expression. */
  function shownResult(index) {
    if (drafts[index] === undefined) return results[index];
    try { return {value: evalExpr(drafts[index], results[index].scope)}; } catch (error) { return {error: error.message}; }  // shown in the row, not hidden
  }

  /** Command. Removes a parameter (expressions that use it then report the error). */
  function remove(index) {
    cad.change(draft => { draft.params.splice(index, 1); });
  }

  /** Command. Applies an expression live when it evaluates in the scope of the parameters above it. */
  function setExpr(index, text) {
    drafts[index] = text;
    if (shownResult(index).error !== undefined || text.trim() === String(params[index].expr)) return;
    cad.change(draft => { draft.params[index].expr = text.trim(); }, {commit: false});
  }

  /** Command. Ends typing in a row: the saved expression shows again (it differs only when the text was invalid). */
  function endTyping(index) {
    delete drafts[index];
  }

  /** Command. Renames a parameter everywhere when the new name is usable; returns whether it was applied. */
  function setName(index, name) {
    const text = name.trim();
    if (text === params[index].name || paramNameProblem(text, params, index)) return false;
    cad.change(draft => renameParam(draft, params[index].name, text));
    return true;
  }

  /** Command. Escape in a row: the expression it had when the field got focus comes back, and the field is left. */
  function revert(index, input) {
    drafts[index] = starts[index];
    cad.change(draft => { draft.params[index].expr = starts[index]; }, {commit: false});
    input.blur();
  }

  /**
   * Command. Ends typing in a row (the field's change event). Invalid text is reported and the expression the field started
   * with comes back (live typing had applied the valid prefixes of it); then the live edits become one undo step.
   */
  function commit(index) {
    const error = shownResult(index).error;
    if (error !== undefined) {
      const start = starts[index];
      cad.notice = `${params[index].name}: ${error}. Kept ${start}.`;
      cad.change(draft => { draft.params[index].expr = start; }, {commit: false});
    }
    cad.commit();
  }
</script>

<section class="params" aria-label="Parameters">
  <div class="theme-toolbar">
    <span class="bar-label">Parameters</span>
    <span class="bar-text">{params.length}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Add parameter" title="Add parameter" onclick={addParameter}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  </div>
  <ul class="rows">
    {#each params as param, index (index)}
      {@const result = shownResult(index)}
      {@const nameProblem = paramNameProblem(param.name, params, index)}
      <li class="row">
        <input class="name" class:bad={nameProblem} aria-label={`Name of parameter ${index + 1}`} value={param.name} spellcheck="false" autocomplete="off" title={nameProblem ?? undefined}
          onchange={event => { if (!setName(index, event.currentTarget.value)) event.currentTarget.value = param.name; }}
          onkeydown={event => event.key === "Enter" && event.currentTarget.blur()} />
        <input class="expr" class:bad={result.error} aria-label={`Expression of ${param.name}`} value={drafts[index] ?? param.expr} spellcheck="false" autocomplete="off" title={result.error}
          onfocus={() => starts[index] = String(params[index].expr)} oninput={event => setExpr(index, event.currentTarget.value)} onchange={() => commit(index)} onblur={() => endTyping(index)}
          onkeydown={event => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") revert(index, event.currentTarget); }} />
        <span class="value" class:bad={result.error} title={result.error}>{result.error ? "error" : formatNumber(result.value)}</span>
        <button class="remove" type="button" aria-label={`Delete ${param.name}`} onclick={() => remove(index)}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </li>
    {:else}
      <li class="empty">Parameters name a size. Use them in any field: <code>wall * 2</code>.</li>
    {/each}
  </ul>
  {#if cad.params.error}<p class="problem" role="alert">{cad.params.error}</p>{/if}
</section>

<style>
  .params { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .rows { list-style: none; margin: var(--zero); padding: var(--zero); overflow-y: auto; flex: 1; min-height: var(--zero); }
  .row { display: grid; grid-template-columns: minmax(var(--zero), 4fr) minmax(var(--zero), 5fr) minmax(var(--zero), 3fr) var(--row-height); align-items: center; height: var(--row-height); }
  .row:hover { background: var(--hover); }
  .row input { min-width: var(--zero); width: var(--full); height: var(--full); border: var(--zero); background: transparent; padding: var(--zero) var(--text-inset); outline: none; color: var(--text); }
  .row input:focus { background: var(--panel); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .name { font-family: var(--font-interface); color: var(--text); }
  .expr { font-family: var(--font-code); font-size: var(--font-size-small); }
  .value { padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bad { color: var(--color-error); }
  .row input.bad { color: var(--color-error); }
  .remove { display: grid; place-items: center; width: var(--row-height); height: var(--full); border: var(--zero); background: none; color: var(--muted); cursor: pointer; visibility: hidden; padding: var(--zero); }
  .row:hover .remove, .remove:focus { visibility: visible; }
  .remove:hover { color: var(--color-error); }
  .remove iconify-icon { transform: none; }
  .empty { padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .empty code { font-family: var(--font-code); }
  .problem { margin: var(--zero); padding: var(--space-small) var(--text-inset); border-top: var(--line-width) solid var(--color-error); color: var(--color-error); font-size: var(--font-size-small); overflow-wrap: anywhere; }
</style>
