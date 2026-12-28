<!-- A square icon button that runs one command from the registry; disabled while the action is unavailable; pressed state for toggles. -->
<script>
  import {commands, context, keysText} from "../editor/registry.svelte.js";

  let {id, pressed = undefined} = $props();
  const command = $derived(commands.get(id));
  const tip = $derived(command.keys ? `${command.label} (${keysText(command.keys)})` : command.label);
</script>

<button class="icon-button theme-control" class:active={pressed} type="button" aria-label={command.label} aria-pressed={pressed} title={tip} disabled={!commands.available(id, context)} onclick={() => commands.run(id, context)}><iconify-icon icon={command.icon}></iconify-icon></button>
