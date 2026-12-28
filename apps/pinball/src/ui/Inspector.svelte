<!--
  Inspector: the editor's right pane. Three tabs: PART (the selected part's properties, with its physics), TABLE (name, size,
  look, music, goals) and RULES (the rule editor).
  Props: table, selected (parts), tab (bindable), onlive(key, value) (a value changed: redraw now), oncommit() (the edit is done: one undo step),
  onaction(name) (duplicate, mirror, delete), onrename(id), ontable(path, value), onrules(rules) (a complete new rules object).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import RuleEditor from "./RuleEditor.svelte";
  import {visibleFields, TABLE_FIELDS} from "./editor/fields.js";
  import {PATTERNS} from "../game/art.js";
  import {MUSIC_PRESETS} from "../game/audio.js";

  let {table, selected, tab = $bindable("part"), onlive, oncommit, onaction, onrename, ontable, onrules} = $props();

  const TABS = [{id: "part", label: "Part"}, {id: "table", label: "Table"}, {id: "rules", label: "Rules"}];
  const DISPLAY_DECIMALS = 100;  // numbers show with two decimals; dragging produces long fractions
  const THEME_COLORS = [["bg.0", "Background top"], ["bg.1", "Background bottom"], ["accent", "Accent"], ["accent2", "Second accent"], ["wall", "Walls"], ["dmd", "Display"]];
  const PART_ACTIONS = [{name: "duplicate", label: "Duplicate", icon: "mdi:content-duplicate"}, {name: "mirror", label: "Mirror left-right", icon: "mdi:flip-horizontal"}, {name: "delete", label: "Delete", icon: "mdi:delete-outline"}];

  const one = $derived(selected.length === 1 ? selected[0] : null);
  const patternItems = PATTERNS.map(value => ({value, label: value}));
  const musicItems = Object.keys(MUSIC_PRESETS).map(value => ({value, label: value}));
  let idDraft = $state("");

  /**
   * Pure function. A number as shown in a field.
   * @example shown(12.34567) // 12.35
   * @example shown(3) // 3
   */
  const shown = value => Math.round(value * DISPLAY_DECIMALS) / DISPLAY_DECIMALS;

  /**
   * Pure function. Reads a theme colour by a path like "bg.1" or "accent".
   * @example themeColor({bg: ["#111", "#222"], accent: "#fff"}, "bg.1") // "#222"
   */
  const themeColor = (theme, path) => path.split(".").reduce((node, key) => node[key], theme);

  /** Command. A number field changed (typing, arrows or the spinner). An empty field changes nothing. */
  function numberInput(field, event) {
    const value = event.currentTarget.valueAsNumber;
    if (!Number.isNaN(value)) onlive(field.key, value);
  }

  /** Command. A table number field changed. A field with a placeholder (an optional number) set to empty means "not set". */
  function tableNumber(field, event) {
    const value = event.currentTarget.valueAsNumber;
    if (!Number.isNaN(value)) ontable(field.key, value);
    else if (field.placeholder) ontable(field.key, null);
  }

  $effect(() => { idDraft = one?.id ?? ""; });
</script>

<div class="inspector">
  <div class="theme-toolbar" role="tablist" aria-label="Inspector">
    {#each TABS as item}
      <button class="theme-control theme-tab sq-2" class:active={tab === item.id} type="button" role="tab" aria-selected={tab === item.id} onclick={() => { tab = item.id; }}>{item.label}</button>
    {/each}
    <span class="bar-text bar-fill">{tab === "part" ? (one ? one.type : selected.length ? `${selected.length} parts` : "") : ""}</span>
  </div>

  <div class="body">
    {#if tab === "part"}
      {#if selected.length === 0}
        <p class="note">Nothing is selected. Click a part on the table, or pick a tool on the left and click the table to place one.</p>
        <p class="note">Drag the handles of a selected part to reshape it. Press Delete to remove it. Space or middle mouse drags the view; the wheel zooms.</p>
      {:else}
        {#if one}
          <div class="prop-row"><span>Id</span><input type="text" bind:value={idDraft} aria-label="Part id" spellcheck="false" onchange={() => onrename(idDraft)} /></div>
          {#each visibleFields(one) as field (field.key)}
            <div class="prop-row">
              <span>{field.label}</span>
              {#if field.kind === "number"}
                <input type="number" value={shown(one[field.key])} min={field.min} max={field.max} step={field.step} aria-label={field.label} oninput={event => numberInput(field, event)} onchange={oncommit} />
              {:else if field.kind === "bool"}
                <input type="checkbox" checked={one[field.key]} aria-label={field.label} onchange={event => { onlive(field.key, event.currentTarget.checked); oncommit(); }} />
              {:else if field.kind === "color"}
                <input type="color" value={one[field.key]} aria-label={field.label} oninput={event => onlive(field.key, event.currentTarget.value)} onchange={oncommit} />
              {:else if field.kind === "choice"}
                <div class="dd-cell"><Dropdown items={field.choices} value={one[field.key]} ariaLabel={field.label} onchange={value => { onlive(field.key, value); oncommit(); }} /></div>
              {:else}
                <input type="text" value={one[field.key]} aria-label={field.label} spellcheck="false" oninput={event => onlive(field.key, event.currentTarget.value)} onchange={oncommit} />
              {/if}
            </div>
          {/each}
        {:else}
          <p class="note">{selected.length} parts selected. Drag any of them to move the group.</p>
        {/if}
        <div class="theme-toolbar actions">
          {#each PART_ACTIONS as action}
            <button class="icon-button theme-control" type="button" aria-label={action.label} onclick={() => onaction(action.name)}><iconify-icon icon={action.icon}></iconify-icon></button>
          {/each}
          <span class="bar-text bar-fill"></span>
        </div>
      {/if}
    {:else if tab === "table"}
      {#each TABLE_FIELDS as field (field.key)}
        <div class="prop-row">
          <span>{field.label}</span>
          {#if field.kind === "number"}
            <input type="number" value={table[field.key] == null ? "" : shown(table[field.key])} placeholder={field.placeholder} min={field.min} step={field.step} aria-label={field.label} oninput={event => tableNumber(field, event)} onchange={oncommit} />
          {:else}
            <input type="text" value={table[field.key]} aria-label={field.label} oninput={event => ontable(field.key, event.currentTarget.value)} onchange={oncommit} />
          {/if}
        </div>
      {/each}
      <div class="prop-head">Look</div>
      <div class="prop-row"><span>Backdrop</span><div class="dd-cell"><Dropdown items={patternItems} value={table.theme.pattern} ariaLabel="Backdrop" onchange={value => { ontable("theme.pattern", value); oncommit(); }} /></div></div>
      {#each THEME_COLORS as [path, label]}
        <div class="prop-row"><span>{label}</span><input type="color" value={themeColor(table.theme, path)} aria-label={label} oninput={event => ontable(`theme.${path}`, event.currentTarget.value)} onchange={oncommit} /></div>
      {/each}
      <div class="prop-head">Music</div>
      <div class="prop-row"><span>Style</span><div class="dd-cell"><Dropdown items={musicItems} value={table.music.preset} ariaLabel="Music style" onchange={value => { ontable("music.preset", value); oncommit(); }} /></div></div>
      <div class="prop-head">Goals shown to the player</div>
      <textarea class="goals" aria-label="Goals, one per line" spellcheck="true" value={table.help.join("\n")} oninput={event => ontable("help", event.currentTarget.value.split("\n"))} onchange={oncommit}></textarea>
    {:else}
      <RuleEditor {table} {onrules} />
    {/if}
  </div>
</div>

<style>
  .inspector { display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); background: var(--panel); }
  .body { flex: 1; min-height: var(--zero); overflow-y: auto; }
  .note { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .actions { margin-top: var(--line-width); }
  .goals { display: block; width: var(--full); min-height: calc(5 * var(--toolbar-height)); padding: var(--space-small) var(--text-inset); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: transparent; color: var(--text); font-family: var(--font-interface); font-size: var(--font-size-small); line-height: 1.5; resize: vertical; outline: none; }
  .goals:focus { box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
</style>
