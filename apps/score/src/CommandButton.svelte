<!--
  CommandButton: a bar button for a registered command. Icon-only buttons are one square and get a tooltip (the command's
  name and its key); text buttons span `squares`. It shows the command's on state (accent), dims when the command cannot run
  now, and runs the command on click. `badge` is a tiny label in the corner (the digit key of a note length).
-->
<script>
  import {commands} from './commands.js';
  import {stateLabel, keyLabel} from './aviary/javascript/commands.js';

  let {id, icon, text, squares = 3, badge, label, pressed} = $props();
  const command = $derived(commands.get(id));
  const on = $derived(pressed ?? (stateLabel(command.state?.()) === 'On' || command.state?.() === true));
  const name = $derived(label ?? command.label);
  const keyText = $derived(command.keys ? ` (${command.keys.map(key => keyLabel(key)).join('+')})` : '');
  const iconOnly = $derived(Boolean(icon) && !text);
  const bare = $derived(iconOnly || squares === 1);  // a one-square button has no room for its name: the tooltip gives it
</script>

<button type="button" class="theme-control cmd sq-{iconOnly ? 1 : squares}" class:icon-button={iconOnly} class:active={on} aria-pressed={command.state || pressed !== undefined ? on : undefined}
  aria-label={name} title={bare ? `${name}${keyText}` : undefined} disabled={!commands.available(id)} onclick={() => commands.run(id)}>
  {#if icon}<iconify-icon icon={icon}></iconify-icon>{/if}{#if text}<span class="text">{text}</span>{/if}{#if badge}<span class="badge">{badge}</span>{/if}
</button>

<style>
  .cmd { position: relative; }
  .badge { position: absolute; right: var(--space-small); bottom: calc(var(--space-small) / 2); font-size: var(--font-size-small); line-height: 1; color: var(--muted); }
  .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
