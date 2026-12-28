<!--
  Keyboard and mouse reference: every command of the registry (lib/commands.js) in groups, name left and keys right,
  searchable by name (fuzzy) or by key. Registers as refs.dialogs.shortcuts. The list area has a fixed height, so the
  dialog does not change size while the search narrows the rows.
-->
<script module>
  const FRAME_IDS = ["newFrame", "duplicateFrame", "deleteFrame", "prevFrame", "nextFrame", "play", "onion"];  // listed as Frames, not under the menu they sit in
  const COLUMNS = 2;
  const MOUSE_ROWS = [
    {id: "mouse:primary", name: "Draw with the primary colour", keys: "Left click"},
    {id: "mouse:secondary", name: "Draw with the secondary colour", keys: "Right click"},
    {id: "mouse:pan", name: "Pan the canvas", keys: "Space + drag / Middle drag"},
    {id: "mouse:zoom", name: "Zoom at the pointer", keys: "Ctrl + wheel / Pinch"},
    {id: "mouse:scroll", name: "Scroll the canvas", keys: "Wheel / Two-finger drag"},
    {id: "mouse:picker", name: "Pick a colour from the canvas", keys: "Alt + click"},
    {id: "mouse:snap", name: "Snap lines, make squares and circles", keys: "Shift + drag"},
  ];

  /**
   * Pure function. The commands grouped for the list: Tools, each menu (File, Edit, Sprite, View), Frames, Other
   * (commands in no menu), Mouse. Demo commands are left out. A row is {id, name, keys} with the keys as text.
   *
   * @param {Object<string, {id, label, keys: string[]}>} commands - the registry
   * @param {{name: string, items: string[]}[]} menus
   * @returns {{name: string, rows: {id: string, name: string, keys: string}[]}[]}
   *
   * @example
   * const commands = {"tool:pencil": {id: "tool:pencil", label: "Pencil", keys: ["B"]}, undo: {id: "undo", label: "Undo", keys: ["Ctrl+Z"]}, grid: {id: "grid", label: "Pixel grid", keys: ["#"]}};
   * buildGroups(commands, [{name: "Edit", items: ["undo"]}]).map(group => `${group.name}: ${group.rows.map(row => row.keys)}`)
   * // ["Tools: B", "Edit: Ctrl+Z", "Frames: ", "Other: #", "Mouse: Left click,Right click,Space + drag / Middle drag,Ctrl + wheel / Pinch,Wheel / Two-finger drag,Alt + click,Shift + drag"]
   */
  export function buildGroups(commands, menus) {
    const listed = new Set();
    const take = ids => ids.filter(id => commands[id] && !listed.has(id)).map(id => {
      listed.add(id);
      return {id, name: commands[id].label, keys: commands[id].keys.map(showKeys).join(" / ")};
    });
    const ids = Object.keys(commands);
    const tools = take(ids.filter(id => id.startsWith("tool:")));
    const frames = take(FRAME_IDS);
    const menuGroups = menus.map(menu => ({name: menu.name, rows: take(menu.items)}));
    const other = take(ids.filter(id => !id.startsWith("demo:")));
    return [{name: "Tools", rows: tools}, ...menuGroups, {name: "Frames", rows: frames}, {name: "Other", rows: other}, {name: "Mouse", rows: MOUSE_ROWS}];
  }

  /**
   * Pure function. Spread groups over columns, each group going to the column that is shorter so far (a group counts
   * its rows and its header); the order inside a column is the order of the groups.
   *
   * @param {{rows: any[]}[]} groups @param {number} count - columns
   * @returns {{rows: any[]}[][]}
   *
   * @example balanceColumns([{rows: [1, 2, 3]}, {rows: [1]}, {rows: [1, 2]}], 2).map(column => column.map(group => group.rows.length)) // [[3], [1, 2]]
   */
  export function balanceColumns(groups, count) {
    const columns = Array.from({length: count}, () => ({groups: [], size: 0}));
    for (const group of groups) {
      const shortest = columns.reduce((best, column) => (column.size < best.size ? column : best));
      shortest.groups.push(group);
      shortest.size += group.rows.length + 1;
    }
    return columns.map(column => column.groups);
  }
</script>

<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import MatchedText from "../aviary/svelte/MatchedText.svelte";
  import {searchItems, searchSyntaxError} from "../aviary/javascript/fuzzy-search.js";
  import {refs} from "../lib/app.svelte.js";
  import {COMMANDS, MENUS} from "../lib/commands.js";
  import {showKeys} from "../lib/keys.js";

  let modal, query = $state("");
  const groups = buildGroups(COMMANDS, MENUS);
  const rows = groups.flatMap(group => group.rows.map(row => ({...row, label: row.name})));  // label: what the fuzzy search matches
  const error = $derived(searchSyntaxError(query));
  const hits = $derived.by(() => {  // row id -> the name's highlighted runs (null: matched by its keys, or no search)
    const text = query.trim();
    if (!text) return new Map(rows.map(row => [row.id, null]));
    if (error) return new Map();
    const found = new Map(searchItems(rows, text).map(row => [row.id, row._searchRuns]));
    for (const row of rows) if (!found.has(row.id) && row.keys.toLowerCase().includes(text.toLowerCase())) found.set(row.id, null);
    return found;
  });
  const shown = $derived(groups.map(group => ({...group, rows: group.rows.filter(row => hits.has(row.id))})).filter(group => group.rows.length));
  const columns = $derived(balanceColumns(shown, COLUMNS));
  refs.dialogs.shortcuts = {open: () => { query = ""; modal.open(); }};  // each opening starts with the full list
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="wide" cancel="Close">
  <div class="theme-toolbar framed" aria-label="Search shortcuts">
    <label class="bar-field"><input type="text" placeholder="Search commands and keys" aria-label="Search shortcuts" autocomplete="off" bind:value={query} /></label>
    <span class="joined-control bar-readout sq-3" role="status">{hits.size} of {rows.length}</span>
    <button class="icon-button theme-control" type="button" aria-label="Clear search" title="Clear" disabled={!query} onclick={() => (query = "")}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  <div class="list">
    {#if !shown.length}
      <p class="empty" role={error ? "alert" : "status"}>{error || "No command matches"}</p>
    {/if}
    {#each columns as column}
      <div class="column">
        {#each column as group (group.name)}
          <section aria-label={group.name}>
            <div class="theme-toolbar framed"><span class="bar-label">{group.name}</span></div>
            {#each group.rows as row (row.id)}
              <div class="row">
                <span class="name">{#if hits.get(row.id)}<MatchedText runs={hits.get(row.id)} />{:else}{row.name}{/if}</span>
                <kbd class="keys" class:none={!row.keys}>{row.keys || "none"}</kbd>
              </div>
            {/each}
          </section>
        {/each}
      </div>
    {/each}
  </div>
</Modal>

<style>
  .list { --list-height: 60vh; --keys-width: calc(6 * var(--toolbar-step) + var(--line-width)); height: var(--list-height); overflow: auto; margin-top: var(--space-large); display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(14 * var(--toolbar-step)), 1fr)); gap: var(--space-large); align-content: start; align-items: start; }
  .column { display: flex; flex-direction: column; gap: var(--space-large); min-width: var(--zero); }
  .row { display: flex; height: var(--row-height); margin-top: calc(-1 * var(--line-width)); border: var(--line-width) solid var(--line); }
  .name { flex: 1; min-width: var(--zero); display: flex; align-items: center; padding: var(--zero) var(--text-inset); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .keys { width: var(--keys-width); flex: none; display: flex; align-items: center; justify-content: center; border-left: var(--line-width) solid var(--line); white-space: nowrap; }
  .keys.none { color: var(--muted); }
  .empty { grid-column: 1 / -1; color: var(--muted); font-size: var(--font-size-small); padding: var(--space-medium) var(--zero); }
</style>
