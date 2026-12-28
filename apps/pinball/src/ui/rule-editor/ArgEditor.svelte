<!--
  ArgEditor: the editor of one action argument, chosen by the argument's kind (see VERBS in game/rules.js):
  expr and timer are text fields; every other kind is a dropdown of what the table has.
  Props: arg ({name, kind}), value (text), ctx (buildOptions(table)), label (accessible name), onchange(text).
-->
<script>
  import {LIGHT_STATES, MOODS, STINGERS} from "../../game/rules.js";
  import {SOUND_NAMES} from "../../game/sounds.js";
  import {withTypedPattern} from "./options.js";
  import {FIELD_KINDS} from "./actions.js";
  import Field from "./Field.svelte";
  import Pick from "./Pick.svelte";

  const SEARCH_FROM = 8;  // a list with more choices than this gets a search row (it would take a scroll to read otherwise)
  const SQUARES = {var: 3, light: 4, state: 2, onoff: 2, mood: 3, stinger: 3, mode: 3, saucer: 3, magnet: 3, group: 2, sound: 4};  // preferred widths in squares
  const words = list => list.map(value => ({value, label: value}));

  let {arg, value, ctx, label, onchange} = $props();

  /**
   * Pure function. The dropdown rows for an argument kind, or null for the kinds that are text fields. Throws on a kind it does not know.
   * @example choicesFor("onoff", {}) // [{value: "on", label: "on"}, {value: "off", label: "off"}]
   * @example choicesFor("expr", {}) // null
   */
  function choicesFor(kind, options) {
    const lists = {
      var: options.vars, light: options.lights, mode: options.modes, saucer: options.saucers, magnet: options.magnets, group: options.groups,
      state: words(LIGHT_STATES), onoff: words(["on", "off"]), mood: words(MOODS), stinger: words(STINGERS), sound: words(SOUND_NAMES),
    };
    if (FIELD_KINDS.includes(kind)) return null;
    if (!(kind in lists)) throw new Error(`No editor for the argument kind "${kind}"`);
    return lists[kind];
  }
  const choices = $derived(choicesFor(arg.kind, ctx));
</script>

{#if !choices}
  <Field fill {label} {value} code placeholder={arg.name} {onchange} />
{:else}
  <Pick {label} items={choices} {value} code placeholder={arg.name} squares={SQUARES[arg.kind]}
    search={arg.kind === "light" || choices.length > SEARCH_FROM} decorate={arg.kind === "light" ? withTypedPattern : undefined} {onchange} />
{/if}
