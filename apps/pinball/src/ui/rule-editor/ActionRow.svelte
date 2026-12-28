<!--
  ActionRow: one action of a rule: verb dropdown, one editor per argument, delete button.
  Wide: all in one bar. Narrow: two stacked bars, the verb and delete button above, the arguments below, so every control keeps whole squares.
  An action the editor cannot split into arguments (an unknown verb, too many arguments) is shown as one text field, so nothing is lost.
  Props: line (the action string), number (1-based position), ruleNumber, ctx (buildOptions(table)), narrow, onchange(newLine), onremove().
-->
<script>
  import {readAction, withArg, withVerb, editorArgs, shortHelp, FIELD_KINDS} from "./actions.js";
  import {VERB_ITEMS} from "./options.js";
  import ArgEditor from "./ArgEditor.svelte";
  import Field from "./Field.svelte";
  import IconButton from "./IconButton.svelte";
  import Pick from "./Pick.svelte";

  const VERB_SQUARES = 6;  // room for "Add to end-of-ball bonus"
  const SHORT_HELP_WORDS = 8;  // a verb's help shows as a tooltip only when it is this short

  let {line, number, ruleNumber, ctx, narrow, onchange, onremove} = $props();

  const action = $derived(readAction(line));
  const args = $derived(action?.structured ? editorArgs(action) : []);
  const hasArgs = $derived(!action?.structured || action.spec.args.length > 0);
  const takesFreeSpace = $derived(!action?.structured || action.spec.args.some(arg => FIELD_KINDS.includes(arg.kind)));
  const where = $derived(`action ${number} of rule ${ruleNumber}`);
  const stacked = $derived(narrow && hasArgs);
</script>

{#snippet verbPick(fill)}
  <Pick {fill} label={`Verb, ${where}`} items={VERB_ITEMS} value={action?.verb} placeholder="Action" squares={VERB_SQUARES}
    title={shortHelp(action?.spec?.help, SHORT_HELP_WORDS)} onchange={verb => onchange(withVerb(line, verb, ctx))} />
{/snippet}

{#snippet argEditors()}
  {#if action?.structured}
    {#each action.spec.args as arg, i}
      <ArgEditor {arg} value={args[i]} {ctx} label={`${arg.name[0].toUpperCase()}${arg.name.slice(1)}, ${where}`} onchange={text => onchange(withArg(line, i, text))} />
    {/each}
  {:else}
    <Field fill code label={`Action text, ${where}`} value={line} placeholder="verb argument, argument" onchange={text => onchange(text.trim())} />
  {/if}
  {#if !takesFreeSpace}<div class="bar-fill"></div>{/if}
{/snippet}

{#snippet removeButton()}
  <IconButton icon="mdi:close" label={`Delete ${where}`} tip="Delete" onclick={onremove} />
{/snippet}

{#if stacked}
  <div class="action-stack" role="group" aria-label={`Action ${number}`}>
    <div class="theme-toolbar">{@render verbPick(true)}{@render removeButton()}</div>
    <div class="theme-toolbar">{@render argEditors()}</div>
  </div>
{:else}
  <div class="theme-toolbar" role="group" aria-label={`Action ${number}`}>
    {@render verbPick(narrow)}{#if !narrow}{@render argEditors()}{/if}{@render removeButton()}
  </div>
{/if}

<style>
  .action-stack { display: flex; flex-direction: column; flex: none; }
</style>
