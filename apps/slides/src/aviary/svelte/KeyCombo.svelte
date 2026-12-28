<!--
  KeyCombo: a shortcut as key caps (⌘ K), each alias after a slash (⌘ K / ⌘ ⇧ P). Gestures (Click, Drag, Wheel, Pinch)
  show as icons. Used by CommandPalette rows and ShortcutBar hints.
-->
<script>
  import {GESTURE_ICONS, keyLabel} from '../javascript/commands.js';
  let {keys, aliases = []} = $props();  // keys: ['Mod', 'K']; aliases: [['Mod', 'Shift', 'P']]
</script>

<span class="key-combo">{#each [keys, ...aliases] as binding, j}{#if j}<span class="key-or">/</span>{/if}{#each binding as key}<kbd>{#if GESTURE_ICONS[key]}<iconify-icon icon={GESTURE_ICONS[key]} aria-label={key}></iconify-icon>{:else}{keyLabel(key)}{/if}</kbd>{/each}{/each}</span>

<style>
  .key-combo { display: inline-flex; align-items: center; gap: var(--key-gap); flex: none; white-space: nowrap; }
  kbd { display: inline-flex; align-items: center; justify-content: center; min-width: var(--key-height); height: var(--key-height); padding: var(--zero) var(--key-padding);
    border: var(--line-width) solid var(--strong-line); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; line-height: 1; color: var(--text); }  /* a cap: one line round it, the key in the code face; no tracking, so ⌘ and K sit centred */
  kbd iconify-icon { width: 1em; height: 1em; font-size: var(--font-size-normal); transform: none; }  /* a gesture icon fits its cap like a letter */
  .key-or { color: var(--muted); font-size: var(--font-size-small); }
</style>
