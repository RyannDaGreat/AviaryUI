<!--
  HelpDialog: every shortcut, grouped, read from the command registry, plus the mouse and touch gestures.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  let {commands} = $props();
  let modal;
  const GESTURES = [
    ["Sculpt", "Left drag on the model"], ["Orbit", "Drag on empty space, or Alt drag"], ["Pan", "Shift drag, middle drag or two fingers"],
    ["Zoom", "Mouse wheel or pinch"], ["Smooth", "Hold Shift while stroking"], ["Invert", "Hold Ctrl while stroking"], ["Touch undo", "Tap with 2 fingers, redo with 3"],
  ];
  const groups = $derived.by(() => {
    const byGroup = new Map();
    for (const command of commands.palette().filter(c => c.keys && c.group)) byGroup.set(command.group, [...(byGroup.get(command.group) ?? []), command]);
    return [...byGroup];
  });

  /** Command. Open the dialog. */
  export function open() { modal.open(); }
</script>

<Modal bind:this={modal} title="Help" class="wide" cancel="Close">
  <div class="help">
    <section><h2>Mouse and touch</h2>
      <dl>{#each GESTURES as [name, how]}<dt>{name}</dt><dd>{how}</dd>{/each}</dl>
    </section>
    {#each groups as [group, list] (group)}
      <section><h2>{group}</h2>
        <dl>{#each list as command (command.id)}<dt>{command.label}</dt><dd><KeyCombo keys={command.keys} aliases={command.aliases ?? []} /></dd>{/each}</dl>
      </section>
    {/each}
  </div>
</Modal>

<style>
  .help { columns: calc(7 * var(--toolbar-step)); column-gap: var(--space-large); }  /* sections flow into as many columns as fit */
  .help section { break-inside: avoid; margin-bottom: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-size: var(--font-size-small); font-weight: normal; color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }  /* a section name: the same treatment as a bar label */
  dl { margin: var(--zero); display: grid; grid-template-columns: 1fr auto; align-items: center; }
  dt, dd { margin: var(--zero); min-height: var(--row-height); display: flex; align-items: center; border-bottom: var(--line-width) solid var(--line); font-size: var(--font-size-normal); }
  dd { justify-content: flex-end; padding-left: var(--space-medium); color: var(--muted); }
</style>
