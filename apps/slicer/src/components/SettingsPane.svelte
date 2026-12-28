<!--
  Settings pane: three profile kinds (Print, Filament, Printer) as tabs; a profile bar; a search field; then the settings of
  that kind in groups, rendered from the schema in engine/settings.js (one row per setting: label | value cell).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {store} from "../store/store.svelte.js";
  import {SCHEMA} from "../engine/settings.js";
  import {KINDS, KIND_LABEL} from "../lib/profiles.js";
  import {saveProfileAction, deleteProfileAction, exportProfileAction, importProfileAction} from "../lib/actions.js";

  let query = $state("");
  const kind = $derived(store.settingsKind);
  const profiles = $derived(store.profilesOf(kind));
  const modified = $derived(store.isModified(kind));
  const current = $derived(store.activeProfile(kind));
  const items = $derived(profiles.map(profile => ({value: profile.id, label: profile.id === current.id && modified ? `* ${profile.name}` : profile.name})));

  /** Pure function. Settings of a kind matching the search text, grouped in schema order. @example groupSettings(SCHEMA, "process", "speed")[0].name // "Speed" */
  function groupSettings(schema, wantedKind, text) {
    const needle = text.trim().toLowerCase(), groups = [];
    for (const setting of schema) {
      if (setting.profile !== wantedKind) continue;
      if (needle && !`${setting.label} ${setting.group} ${setting.key}`.toLowerCase().includes(needle)) continue;
      let group = groups.find(g => g.name === setting.group);
      if (!group) groups.push(group = {name: setting.group, settings: []});
      group.settings.push(setting);
    }
    return groups;
  }
  const groups = $derived(groupSettings(SCHEMA, kind, query));

  /**
   * Command. Commits a number field: a valid number is applied, anything else (or one below the setting's min) restores the
   * stored value. The min is not an input attribute: a fractional min would shift the spinner's step grid.
   */
  function commit(setting, input) {
    const parsed = Number.parseFloat(input.value);
    if (!Number.isFinite(parsed) || (setting.min !== undefined && parsed < setting.min)) { input.value = store.values[setting.key]; return; }
    store.setValue(setting.key, parsed);
  }
</script>

<section class="pane" aria-label="Settings">
  <div class="theme-toolbar" aria-label="Setting kinds">
    {#each KINDS as each}
      <button class="theme-control theme-tab" class:active={kind === each} type="button" aria-pressed={kind === each} use:squares={{min: 2}} onclick={() => store.settingsKind = each}>{KIND_LABEL[each]}</button>
    {/each}
    <div class="bar-fill"></div>
  </div>
  <div class="theme-toolbar" aria-label="Profile">
    <div class="bar-slot bar-fill"><Dropdown {items} value={current.id} ariaLabel={`${KIND_LABEL[kind]} profile`} onchange={id => store.chooseProfile(kind, id)} /></div>
    <button class="icon-button theme-control" type="button" aria-label="Save profile" title="Save profile" onclick={() => saveProfileAction(kind)}><iconify-icon icon="mdi:content-save"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Save as new profile" title="Save as new" onclick={() => saveProfileAction(kind, true)}><iconify-icon icon="mdi:content-save-plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Revert changes" title="Revert changes" disabled={!modified} onclick={() => store.resetProfile(kind)}><iconify-icon icon="mdi:restore"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Delete profile" title="Delete profile" disabled={current.builtin} onclick={() => deleteProfileAction(kind)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Import profile" title="Import profile" onclick={importProfileAction}><iconify-icon icon="mdi:file-import-outline"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Export profile" title="Export profile" onclick={() => exportProfileAction(kind)}><iconify-icon icon="mdi:file-export-outline"></iconify-icon></button>
  </div>
  <div class="theme-toolbar" aria-label="Find setting"><label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find setting" aria-label="Find setting" bind:value={query} /></label></div>

  <div class="rows" role="list">
    {#each groups as group (group.name)}
      <div class="group" role="listitem">
        <div class="group-title">{group.name}</div>
        {#each group.settings as setting (setting.key)}
          {#if setting.kind === "gcode"}
            <div class="row code-row"><label for={`s-${setting.key}`} class="row-label">{setting.label}</label></div>
            <textarea id={`s-${setting.key}`} class="code" spellcheck="false" value={store.values[setting.key]} onchange={event => store.setValue(setting.key, event.currentTarget.value)}></textarea>
          {:else}
            <div class="row" class:changed={store.values[setting.key] !== current.values[setting.key]}>
              <label for={`s-${setting.key}`} class="row-label" title={setting.why ? `Minimum ${setting.min}: ${setting.why}` : undefined}>{setting.label}</label>
              <div class="cell">
                {#if setting.kind === "number"}
                  <input id={`s-${setting.key}`} type="number" step={setting.step} value={store.values[setting.key]} onchange={event => commit(setting, event.currentTarget)} />
                  {#if setting.unit}<span class="unit">{setting.unit}</span>{/if}
                {:else if setting.kind === "bool"}
                  <button id={`s-${setting.key}`} class="toggle theme-control" class:active={store.values[setting.key]} type="button" aria-pressed={store.values[setting.key]} onclick={() => store.setValue(setting.key, !store.values[setting.key])}>{store.values[setting.key] ? "On" : "Off"}</button>
                {:else if setting.kind === "select"}
                  <Dropdown id={`s-${setting.key}`} items={setting.options.map(([value, label]) => ({value, label}))} value={store.values[setting.key]} ariaLabel={setting.label} onchange={value => store.setValue(setting.key, value)} />
                {/if}
              </div>
            </div>
          {/if}
        {/each}
      </div>
    {:else}
      <p class="empty">No setting matches "{query}".</p>
    {/each}
  </div>
</section>

<style>
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: clip; }
  .rows { flex: 1; min-height: var(--zero); overflow-y: auto; margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); background: var(--panel); }
  .group-title { height: var(--row-height); display: flex; align-items: center; padding: var(--zero) var(--text-inset); background: var(--raised); color: var(--muted); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); border-bottom: var(--line-width) solid var(--line); }
  .row { display: grid; grid-template-columns: 1fr var(--setting-cell); height: var(--row-height); border-bottom: var(--line-width) solid var(--line); }
  .row-label { display: flex; align-items: center; padding: var(--zero) var(--text-inset); min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .changed .row-label { color: var(--accent); }  /* differs from the profile: the same colour as an active control */
  .cell { display: flex; align-items: center; border-left: var(--line-width) solid var(--line); min-width: var(--zero); position: relative; }
  .cell input { flex: 1; min-width: var(--zero); width: var(--zero); height: var(--full); border: var(--zero); background: transparent; padding: var(--zero) var(--text-inset); font-family: var(--font-code); text-align: right; outline: none; appearance: textfield; -moz-appearance: textfield; }
  .cell input::-webkit-inner-spin-button, .cell input::-webkit-outer-spin-button { appearance: none; margin: var(--zero); }
  .cell:focus-within { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .unit { padding-right: var(--text-inset); color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .cell :global(.dd), .cell .toggle { width: var(--full); height: var(--full); }
  .cell :global(.dd-trigger) { height: var(--full); min-height: var(--zero); border: var(--zero); background: transparent; font-family: var(--font-code); font-size: var(--font-size-small); }
  .cell :global(.dd-trigger:hover) { background: var(--hover); }
  .cell :global(.dd-open) { background: var(--hover); }
  .cell :global(.dd-menu) { min-width: var(--full); }
  .toggle { justify-content: center; border: var(--zero); font-family: var(--font-code); background: transparent; }
  .cell .toggle.theme-control { border-radius: var(--zero); background: transparent; box-shadow: none; }  /* a value cell is flat in every family: the tide family rounds and bevels loose buttons */
  .cell .toggle.theme-control:hover { background: var(--hover); }
  .toggle.active { color: var(--accent); }
  .code-row { grid-template-columns: 1fr; }
  .code { display: block; width: var(--full); height: calc(8 * var(--row-height)); resize: none; border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: var(--canvas); color: var(--text); padding: var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-small); outline: none; white-space: pre; overflow: auto; }
  .code:focus { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .empty { margin: var(--zero); padding: var(--space-large) var(--text-inset); color: var(--muted); }
</style>
