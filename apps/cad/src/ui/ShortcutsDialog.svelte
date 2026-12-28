<!--
  ShortcutsDialog: every keyboard shortcut, grouped, read from the command registry (so it never disagrees with the keys),
  then the mouse. Opens with ? or the keyboard button.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {ui} from "./ui.svelte.js";
  import {commands} from "./registry.svelte.js";
  import {keysText} from "./commandspec.js";
  import {bindings} from "../aviary/javascript/commands.js";

  const GROUP_ORDER = ["File", "Edit", "Feature", "Feature tree", "Sketch", "Constraint", "View", "Help"];
  const MOUSE = [
    ["3D view: orbit", "Left-drag"], ["3D view: pan", "Right-drag · Shift+drag"], ["3D view: zoom", "Wheel · pinch"], ["3D view: move the orbit centre", "Double-click"],
    ["Sketch: pan", "Space+drag · middle-drag"], ["Sketch: draw without snapping", "Hold Alt"],
  ];

  const groups = $derived.by(() => {
    const keyed = commands.all().filter(command => command.keys && !command.native);
    return GROUP_ORDER.map(title => ({title, rows: keyed.filter(command => command.group === title).map(command => [command.label, bindings(command).map(keysText).join(" · ")])})).filter(group => group.rows.length);
  });
  let modal;
  $effect(() => { if (ui.dialog === "shortcuts") modal.open(); });
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="wide" cancel="Close" onclose={() => ui.dialog = null}>
  <div class="groups">
    {#each groups as group (group.title)}
      <section>
        <h2>{group.title}</h2>
        <dl>{#each group.rows as [action, keys] (action)}<dt>{action}</dt><dd>{keys}</dd>{/each}</dl>
      </section>
    {/each}
    <section>
      <h2>Mouse</h2>
      <dl>{#each MOUSE as [action, keys] (action)}<dt>{action}</dt><dd>{keys}</dd>{/each}</dl>
    </section>
  </div>
</Modal>

<style>
  .groups { columns: 2; column-gap: var(--space-large); }
  section { break-inside: avoid; margin-bottom: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  dl { display: grid; grid-template-columns: 1fr auto; margin: var(--zero); border-top: var(--line-width) solid var(--line); }
  dt, dd { margin: var(--zero); height: var(--row-height); display: flex; align-items: center; border-bottom: var(--line-width) solid var(--line); }
  dd { justify-content: flex-end; padding-left: var(--space-medium); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); white-space: nowrap; }
</style>
