<!-- Help: every keyboard shortcut (read from the same tables the app runs) and the mouse gestures. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {commands, keysText} from "../editor/registry.svelte.js";

  /** The sections, each listing the command groups it shows (every keyed command of those groups, read from the registry). */
  const GROUPS = [["Tools", ["Tool"]], ["File and edit", ["File", "Edit"]], ["Object", ["Object", "Path", "Arrange"]], ["View", ["View", "Help"]]];
  const PALETTE_KEYS = ["Mod", "K"];  // the palette registers its own command when it mounts; the dialog names it here
  const EXTRA_ROWS = {View: [["Command palette", keysText(PALETTE_KEYS)], ["Zoom", "Ctrl or Alt + wheel"]]};
  const MOUSE = [["Constrain / keep ratio", "Shift"], ["Copy while dragging", "Alt + drag"], ["Draw from centre", "Alt"], ["Enter a group", "Double-click"], ["Pull handles from an anchor", "Alt + drag anchor"], ["Nudge", "Arrow keys (Shift: 10)"]];
  const SECTIONS = $derived([
    ...GROUPS.map(([title, groups]) => [title, [...commands.all().filter(c => c.keys && !c.native && groups.includes(c.group)).map(c => [c.label, keysText(c.keys)]), ...(EXTRA_ROWS[title] ?? [])]]),
    ["Mouse", MOUSE],
  ]);
  let modal;
  /** Command. Opens the dialog. */
  export const open = () => modal.open();
</script>

<Modal bind:this={modal} title="Shortcuts and help" class="wide" cancel="Close">
  <div class="sections">
    {#each SECTIONS as [title, rows]}
      <section>
        <h3>{title}</h3>
        <dl>{#each rows as [name, key]}<dt>{name}</dt><dd>{key}</dd>{/each}</dl>
      </section>
    {/each}
  </div>
</Modal>

<style>
  .sections { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-large); max-height: 60vh; overflow-y: auto; }
  h3 { margin: var(--zero) var(--zero) var(--space-small); color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-weight: normal; }
  dl { display: grid; grid-template-columns: 1fr auto; margin: var(--zero) var(--zero) var(--space-large); }
  dt, dd { margin: var(--zero); padding: var(--zero) var(--zero); height: var(--menu-row-height); line-height: var(--menu-row-height); border-bottom: var(--line-width) solid var(--line); }
  dd { color: var(--accent); font-family: var(--font-code); font-size: var(--font-size-small); text-align: right; padding-left: var(--space-large); }
</style>
