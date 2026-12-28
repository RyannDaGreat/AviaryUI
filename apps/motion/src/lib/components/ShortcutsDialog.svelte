<!-- ShortcutsDialog: every keyboard shortcut, grouped. Opened from Help or with "?". The list is read from the command registry (commands.svelte.js), so it cannot drift from the keys that work. -->
<script>
  import Modal from "../../aviary/svelte/Modal.svelte";
  import KeyCombo from "../../aviary/svelte/KeyCombo.svelte";
  import {commands, declared} from "../commands.svelte.js";

  const GROUP_ORDER = ["Playback", "Edit", "Timeline", "View", "File", "Help"];
  let modal;
  let opened = $state(false);  // the list is built on opening: the palette registers its own command only once it is mounted

  /** Query. The groups with their keyed commands: the declared ones, and the palette's own at the top of Help. */
  const groups = $derived(opened ? GROUP_ORDER.map(name => ({
    name: name === "View" ? "Pages" : name,
    rows: [...(name === "Help" ? [commands.get("command-palette")] : []), ...declared.filter(command => command.group === name && command.keys)],
  })) : []);

  /** Command. Shows the dialog. */
  export function open() {
    opened = true;
    modal.open();
  }
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="wide" cancel="Close">
  <div class="groups">
    {#each groups as group}
      <section aria-label={group.name}>
        <h3>{group.name}</h3>
        <dl>{#each group.rows as row (row.id)}<dt><KeyCombo keys={row.keys} aliases={row.aliases} /></dt><dd>{row.label}</dd>{/each}</dl>
      </section>
    {/each}
  </div>
</Modal>

<style>
  .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(10 * var(--toolbar-step)), 1fr)); gap: var(--space-large); }
  h3 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  dl { display: grid; grid-template-columns: auto 1fr; margin: var(--zero); }
  dt, dd { margin: var(--zero); height: var(--row-height); display: flex; align-items: center; border-bottom: var(--line-width) solid var(--line); }
  dt { padding-right: var(--space-medium); }
</style>
