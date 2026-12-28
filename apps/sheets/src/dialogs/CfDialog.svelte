<!--
  Conditional formatting manager. Left: the sheet's rules (format preview, description, range) with add, delete, move up and
  down. Right: the selected rule's editor (type tiles, the type's fields, range). Edits a copy; Apply hands the new list to
  onapply(rules) and closes, Cancel or Escape discards.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {fromAction} from "svelte/attachments";
  import {squares} from "../aviary/bar/squares.js";
  import {CF_PRESETS, CF_OPERATORS, OPERATOR_TEXT, ICON_SETS, DEFAULT_SCALE2, DEFAULT_SCALE3, DEFAULT_BAR, newCfRule, describeRule, validateCfRule, operandFromText} from "../lib/cf.js";
  import {ICON_COUNTS, iconSetSvg} from "../lib/cf-icons.js";

  let {rules = [], selection = "A1", onapply} = $props();  // rules: the sheet's CfRule[]; selection: A1 text, the range of a new rule

  const TILES = [  // rule type tiles: the word, its icon, the CfRule types it edits (Highlight also edits blank)
    {word: "Highlight", icon: "mdi:format-color-highlight", type: "cellIs", types: ["cellIs", "blank"]},
    {word: "Top / bottom", icon: "mdi:sort-numeric-descending", type: "top10"},
    {word: "Average", icon: "mdi:approximately-equal", type: "aboveAverage"},
    {word: "Duplicates", icon: "mdi:content-duplicate", type: "duplicate"},
    {word: "Text", icon: "mdi:format-text", type: "textContains"},
    {word: "Formula", icon: "mdi:function-variant", type: "formula"},
    {word: "Color scale", icon: "mdi:gradient-horizontal", type: "colorScale"},
    {word: "Data bar", icon: "mdi:align-horizontal-left", type: "dataBar"},
    {word: "Icons", icon: "mdi:traffic-light-outline", type: "iconSet"},
  ];
  const HIGHLIGHT_TYPES = ["cellIs", "blank", "textContains", "top10", "aboveAverage", "duplicate", "formula"];
  const CONDITIONS = [...CF_OPERATORS.map(value => ({value, label: OPERATOR_TEXT[value].replace(/^\w/, ch => ch.toUpperCase())})),
    {value: "blank", label: "Is blank"}, {value: "notBlank", label: "Is not blank"}];
  const PALETTE = [["Light red", "#ffc7ce"], ["Dark red", "#9c0006"], ["Light yellow", "#ffeb9c"], ["Dark yellow", "#9c5700"], ["Light green", "#c6efce"],
    ["Dark green", "#006100"], ["Light blue", "#ddebf7"], ["Dark blue", "#1f4e79"], ["Light grey", "#ededed"], ["Grey", "#7f7f7f"], ["Black", "#000000"], ["White", "#ffffff"]]
    .map(([label, value]) => ({value, label}));
  const SET_NAMES = {arrows3: "3 arrows", arrows5: "5 arrows", traffic3: "Traffic lights", symbols3: "Symbols", stars3: "Stars", flags3: "Flags", rating5: "Rating", quarters5: "Quarters"};
  const BAND_SPLITS = {3: [67, 33], 5: [80, 60, 40, 20]};  // percent of min..max, highest band first (cf.js's thresholds)
  const SAMPLE = "AaBbCc 123";  // text of the format preview
  const PREVIEW_BAR = 60;  // percent of the data-bar preview that the bar fills

  let modal;
  let list = $state([]);
  let selectedId = $state(null);
  let rangeText = $state("");  // the range field's text while typing; the rule gets the parsed list
  const current = $derived(list.find(rule => rule.id === selectedId));
  const index = $derived(list.findIndex(rule => rule.id === selectedId));
  const problems = $derived(list.map(validateCfRule));
  const hint = $derived(index >= 0 && problems[index] ? problems[index] : problems.some(Boolean) ? `Rule ${problems.findIndex(Boolean) + 1}: ${problems.find(Boolean)}` : "");

  /**
   * Command. Opens the manager on a copy of the rules; with a type, also adds a new rule of that type on the selection.
   *
   * @param {string} [focusNewType] - One of CF_TYPES
   * @returns {void}
   *
   * @example open("colorScale") // shows the dialog with a new colour scale on the selected range, selected
   */
  export function open(focusNewType) {
    list = $state.snapshot(rules);
    select(list[0]?.id ?? null);
    if (focusNewType || !list.length) add(focusNewType || "cellIs");  // a sheet with no rules opens on a new one for the selection
    modal.open();
  }

  /** Command. Selects a rule and loads its range text. */
  function select(id) {
    selectedId = id;
    rangeText = list.find(rule => rule.id === id)?.ranges.join(", ") ?? "";
  }

  /** Command. Adds a new rule (a highlight rule unless a type is given) on the selection and selects it. */
  function add(type = "cellIs") {
    const rule = newCfRule(type, selection);
    list.push(rule);
    select(rule.id);
  }

  /** Command. Deletes the selected rule; selects its neighbour. */
  function remove() {
    list.splice(index, 1);
    select(list[Math.min(index, list.length - 1)]?.id ?? null);
  }

  /** Command. Moves the selected rule by delta places (later rules win where formats overlap). */
  function move(delta) {
    const [rule] = list.splice(index, 1);
    list.splice(index + delta, 0, rule);
  }

  /** Command. Turns the selected rule into another type, keeping its id, ranges and (between highlight types) its format. */
  function retype(type, extra = {}) {
    const old = current, next = {...newCfRule(type, ""), id: old.id, ranges: old.ranges, ...extra};
    if (HIGHLIGHT_TYPES.includes(type) && old.style) next.style = old.style;
    list[index] = next;
  }

  /** Command. Applies the Highlight tile's condition: a comparison (cellIs) or blank / not blank. */
  function setCondition(value) {
    if (value === "blank" || value === "notBlank") return retype("blank", {not: value === "notBlank"});
    if (current.type !== "cellIs") return retype("cellIs", {operator: value, values: [""]});
    current.operator = value;
  }

  /** Command. Sets (or with "" removes) a key of the selected rule's format. */
  function setStyle(key, value) {
    const style = {...current.style};
    if (value === "" || value === false) delete style[key]; else style[key] = value;
    current.style = style;
  }

  /** Command. Sets colour i of a colour scale or data bar. */
  function setColor(i, value) {
    current.colors[i] = value;
  }

  /** Command. Hands the edited rules (operands as numbers where numeric) to onapply and closes. */
  function apply() {
    const plain = $state.snapshot(list).map(rule => rule.values ? {...rule, values: rule.values.map(operandFromText)} : rule);
    onapply(plain);
    modal.close();
  }

  /** Command. Arrow keys move the selection in the rule list; Delete removes the selected rule. */
  function listKeys(event) {
    const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
    if (step && list.length) { event.preventDefault(); select(list[Math.max(0, Math.min(list.length - 1, index + step))].id); }
    if (event.key === "Delete" && current) { event.preventDefault(); remove(); }
  }

  /**
   * Pure function. The colour menu: the palette, the current colour first when it is not in it, and None when allowed.
   *
   * @param {string} [value] - "#rrggbb" or "" / undefined for none
   * @param {boolean} allowNone
   * @returns {{value: string, label: string}[]}
   *
   * @example colorItems("#123456", true)[0] // {value: "", label: "None"}
   * @example colorItems("#123456", false)[0] // {value: "#123456", label: "#123456"}
   */
  function colorItems(value, allowNone) {
    const custom = value && !PALETTE.some(item => item.value === value.toLowerCase()) ? [{value, label: value}] : [];
    return [...(allowNone ? [{value: "", label: "None"}] : []), ...custom, ...PALETTE];
  }

  /**
   * Pure function. The CSS of a rule's preview swatch: its fill and text colour, a gradient, or a bar.
   *
   * @param {import('../lib/doc.js').CfRule} rule
   * @returns {string}
   *
   * @example swatchCss({type: "cellIs", style: {fill: "#ffc7ce", color: "#9c0006"}}) // "background: #ffc7ce; color: #9c0006;"
   * @example swatchCss({type: "colorScale", colors: ["#f8696b", "#63be7b"]}) // "background: linear-gradient(in oklab to right, #f8696b, #63be7b);"
   */
  function swatchCss(rule) {
    if (rule.type === "colorScale") return `background: linear-gradient(in oklab to right, ${rule.colors.join(", ")});`;
    if (rule.type === "dataBar") return `background: linear-gradient(to right, ${rule.colors?.[0] ?? DEFAULT_BAR} ${PREVIEW_BAR}%, transparent ${PREVIEW_BAR}%);`;
    const s = rule.style ?? {};
    return [s.fill && `background: ${s.fill};`, s.color && `color: ${s.color};`, s.bold && "font-weight: bold;", s.italic && "font-style: italic;",
      (s.underline || s.strike) && `text-decoration: ${[s.underline && "underline", s.strike && "line-through"].filter(Boolean).join(" ")};`].filter(Boolean).join(" ");
  }

  /**
   * Pure function. Index of the preset whose format equals the style exactly, or -1 (custom).
   *
   * @param {Object} [style]
   * @returns {number}
   *
   * @example presetIndex({fill: "#ffc7ce", color: "#9c0006"}) // 0
   * @example presetIndex({fill: "#123456"}) // -1
   */
  function presetIndex(style = {}) {
    const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => a[key] === b[key]);
    return CF_PRESETS.findIndex(preset => same(preset.style, style));
  }
</script>

{#snippet swatchItem(item)}<span class="menu-row"><span class="chip" style:background={item.value || null}></span>{item.label}</span>{/snippet}

{#snippet iconSetItem(item)}<span class="menu-row">{#each {length: ICON_COUNTS[item.value]} as _, i}<span class="menu-icon">{@html iconSetSvg(item.value, ICON_COUNTS[item.value] - 1 - i)}</span>{/each}{item.label}</span>{/snippet}

{#snippet colorField(label, value, set, allowNone)}
  <span class="bar-label joined-control sq-3">{label}</span>
  <div class="bar-slot sq-4"><Dropdown items={colorItems(value, allowNone)} value={value ?? ""} ariaLabel="{label} colour" item={swatchItem} onchange={set} /></div>
  <input class="theme-control color-input sq-1" type="color" aria-label="Custom {label.toLowerCase()} colour" value={value || "#ffffff"} oninput={event => set(event.currentTarget.value)} />
{/snippet}

{#snippet toggle(label, on, set)}
  <button class="theme-control" type="button" aria-pressed={on} {@attach fromAction(squares, () => ({min: 3}))} onclick={() => set(!on)}><iconify-icon icon={on ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>{label}</button>
{/snippet}

{#snippet valueField(label, i)}
  <label class="joined-control bar-input sq-4"><input aria-label={label} value={current.values?.[i] ?? ""} oninput={event => current.values[i] = event.currentTarget.value} /></label>
{/snippet}

<Modal bind:this={modal} title="Conditional formatting" class="wide">
  <div class="cf-dialog">
    <section class="rules" aria-label="Rules">
      <div class="theme-toolbar framed attached">
        <button class="icon-button theme-control" type="button" aria-label="New rule" onclick={() => add()}><iconify-icon icon="mdi:plus"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Delete rule" disabled={!current} onclick={remove}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Move up" disabled={index <= 0} onclick={() => move(-1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Move down" disabled={index < 0 || index >= list.length - 1} onclick={() => move(1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
        <div class="bar-fill"></div>
        <span class="bar-text">Later rules win</span>
      </div>
      <ul class="rule-list" role="listbox" aria-label="Rules" tabindex="0" onkeydown={listKeys}>
        {#each list as rule, i (rule.id)}
          <!-- svelte-ignore a11y_click_events_have_key_events (Arrow keys and Delete are handled by the list.) -->
          <li role="option" aria-selected={rule.id === selectedId} class={{invalid: problems[i]}} onclick={() => select(rule.id)}>
            <span class="swatch" style={swatchCss(rule)}>{#if rule.type === "iconSet"}{@html iconSetSvg(rule.icons, ICON_COUNTS[rule.icons] - 1)}{:else if !["colorScale", "dataBar"].includes(rule.type)}Aa{/if}</span>
            <span class="description">{describeRule(rule)}</span>
            <span class="range">{rule.ranges.join(", ")}</span>
          </li>
        {/each}
      </ul>
      {#if !list.length}<p class="empty">No rules on this sheet</p>{/if}
    </section>

    <section class="editor" aria-label="Rule">
      {#if current}
        <div class="tiles" role="radiogroup" aria-label="Rule type">
          {#each TILES as tile}
            {const on = $derived((tile.types ?? [tile.type]).includes(current.type))}
            <button class={["theme-control tile", {active: on}]} type="button" role="radio" aria-checked={on} onclick={() => !on && retype(tile.type)}>
              <iconify-icon icon={tile.icon}></iconify-icon><span>{tile.word}</span>
            </button>
          {/each}
        </div>

        <div class="bars">
          <div class="theme-toolbar framed">
            <span class="bar-label joined-control sq-3">Range</span>
            <label class="joined-control bar-input bar-fill text-input"><input aria-label="Range" placeholder="B2:B40" bind:value={rangeText}
              oninput={() => current.ranges = rangeText.split(",").map(text => text.trim()).filter(Boolean)} /></label>
          </div>

          {#if current.type === "cellIs" || current.type === "blank"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Value</span>
              <div class="bar-slot sq-5"><Dropdown items={CONDITIONS} value={current.type === "blank" ? (current.not ? "notBlank" : "blank") : current.operator} ariaLabel="Condition" onchange={setCondition} /></div>
              {#if current.type === "cellIs"}
                {@render valueField("Value", 0)}
                {#if /etween/.test(current.operator)}<span class="bar-label joined-control sq-2">And</span>{@render valueField("Second value", 1)}{/if}
              {/if}
            </div>
          {:else if current.type === "top10"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Show</span>
              <div class="bar-slot sq-3"><Dropdown items={[{value: false, label: "Top"}, {value: true, label: "Bottom"}]} value={!!current.bottom} ariaLabel="Top or bottom" onchange={value => current.bottom = value} /></div>
              <label class="joined-control bar-input sq-2"><input type="number" min="1" aria-label="How many" bind:value={current.rank} /></label>
              <div class="bar-slot sq-3"><Dropdown items={[{value: false, label: "Items"}, {value: true, label: "Percent"}]} value={!!current.percent} ariaLabel="Items or percent" onchange={value => current.percent = value} /></div>
            </div>
          {:else if current.type === "aboveAverage"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Show</span>
              <div class="bar-slot sq-5"><Dropdown items={[{value: false, label: "Above average"}, {value: true, label: "Below average"}]} value={!!current.below} ariaLabel="Above or below" onchange={value => current.below = value} /></div>
            </div>
          {:else if current.type === "duplicate"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Show</span>
              <div class="bar-slot sq-5"><Dropdown items={[{value: false, label: "Duplicate values"}, {value: true, label: "Unique values"}]} value={!!current.unique} ariaLabel="Duplicate or unique" onchange={value => current.unique = value} /></div>
            </div>
          {:else if current.type === "textContains"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Contains</span>
              <label class="joined-control bar-input bar-fill text-input"><input aria-label="Text to find" placeholder="Any case" bind:value={current.text} /></label>
            </div>
          {:else if current.type === "formula"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Formula</span>
              <label class="joined-control bar-input bar-fill text-input"><input aria-label="Formula" placeholder="=$C2>100, for the range's top-left cell" bind:value={current.formula} /></label>
            </div>
          {:else if current.type === "colorScale"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Colours</span>
              <div class="bar-slot sq-4"><Dropdown items={[{value: 2, label: "2 colours"}, {value: 3, label: "3 colours"}]} value={current.colors.length} ariaLabel="Number of colours"
                onchange={count => current.colors = count === 3 ? [current.colors[0], DEFAULT_SCALE3[1], current.colors.at(-1)] : [current.colors[0], current.colors.at(-1)]} /></div>
              <span class="joined-control preview bar-fill" style="background: linear-gradient(in oklab to right, {current.colors.join(', ')});" aria-label="Scale preview" role="img"></span>
            </div>
            {#each current.colors as color, i}
              <div class="theme-toolbar framed">{@render colorField(i === 0 ? "Minimum" : i === current.colors.length - 1 ? "Maximum" : "Midpoint", color, value => setColor(i, value || (current.colors.length === 3 ? DEFAULT_SCALE3 : DEFAULT_SCALE2)[i]), false)}</div>
            {/each}
          {:else if current.type === "dataBar"}
            <div class="theme-toolbar framed">{@render colorField("Bar", current.colors?.[0] ?? DEFAULT_BAR, value => current.colors = [value], false)}
              <span class="joined-control preview bar-fill" style={swatchCss(current)} aria-label="Bar preview" role="img"></span></div>
            <div class="theme-toolbar framed">{@render toggle("Show value", current.showValue !== false, on => current.showValue = on)}</div>
          {:else if current.type === "iconSet"}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Icons</span>
              <div class="bar-slot sq-6"><Dropdown items={ICON_SETS.map(value => ({value, label: SET_NAMES[value]}))} value={current.icons} ariaLabel="Icon set" item={iconSetItem} onchange={value => current.icons = value} /></div>
              {@render toggle("Reverse", !!current.reverse, on => current.reverse = on)}
              {@render toggle("Show value", current.showValue !== false, on => current.showValue = on)}
            </div>
            <div class="theme-toolbar framed" aria-label="Icon bands">
              {#each BAND_SPLITS[ICON_COUNTS[current.icons]] ?? [] as split, band}
                {const count = $derived(ICON_COUNTS[current.icons])}
                <span class="joined-control band sq-3"><span class="band-icon">{@html iconSetSvg(current.icons, current.reverse ? band : count - 1 - band)}</span>≥ {split}%</span>
              {/each}
              <span class="joined-control band sq-3"><span class="band-icon">{@html iconSetSvg(current.icons, current.reverse ? ICON_COUNTS[current.icons] - 1 : 0)}</span>Rest</span>
            </div>
          {/if}

          {#if HIGHLIGHT_TYPES.includes(current.type)}
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Format</span>
              <div class="bar-slot sq-8"><Dropdown items={[...CF_PRESETS.map((preset, i) => ({value: i, label: preset.label})), {value: -1, label: "Custom format", disabled: true}]}
                value={presetIndex(current.style)} ariaLabel="Preset format" onchange={i => current.style = {...CF_PRESETS[i].style}} /></div>
              <span class="joined-control preview bar-fill" style={swatchCss(current)} aria-label="Format preview" role="img">{SAMPLE}</span>
            </div>
            <div class="theme-toolbar framed">{@render colorField("Fill", current.style?.fill, value => setStyle("fill", value), true)}{@render colorField("Text", current.style?.color, value => setStyle("color", value), true)}</div>
            <div class="theme-toolbar framed">
              <span class="bar-label joined-control sq-3">Style</span>
              {#each [["bold", "mdi:format-bold", "Bold"], ["italic", "mdi:format-italic", "Italic"], ["underline", "mdi:format-underline", "Underline"], ["strike", "mdi:format-strikethrough-variant", "Strikethrough"]] as [key, icon, name]}
                <button class={["icon-button theme-control", {active: current.style?.[key]}]} type="button" aria-label={name} aria-pressed={!!current.style?.[key]} onclick={() => setStyle(key, !current.style?.[key])}><iconify-icon {icon}></iconify-icon></button>
              {/each}
            </div>
          {/if}
        </div>
        <p class="hint" role="status">{hint}</p>
      {:else}
        <p class="empty">Add a rule with <iconify-icon icon="mdi:plus"></iconify-icon></p>
      {/if}
    </section>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" {@attach fromAction(squares, () => ({min: 2}))} disabled={problems.some(Boolean)} onclick={apply}>Apply</button>{/snippet}
</Modal>

<style>
  .cf-dialog {
    --cf-list-width: calc(12 * var(--toolbar-step) + var(--line-width));  /* the rule list: twelve squares, room for a description and its range */
    --cf-height: calc(var(--modal-viewport-height) * 3 / 5);  /* fixed, so switching rule types never resizes the dialog */
    --cf-tile: calc(2 * var(--toolbar-step) + var(--line-width));  /* a type tile: two squares each way */
    --cf-icon: calc(var(--menu-row-height) * 3 / 4);  /* an icon inside a menu row or a list swatch */
    --cf-tile-line: 1.1;  /* line height of a tile word that wraps */
    display: grid; grid-template-columns: var(--cf-list-width) 1fr; gap: var(--space-large); height: var(--cf-height);
  }
  .rules, .editor { display: flex; flex-direction: column; min-height: var(--zero); min-width: var(--zero); }
  .editor { overflow-y: auto; }
  .rule-list { flex: 1; margin: var(--zero); padding: var(--zero); list-style: none; overflow-y: auto; border: var(--line-width) solid var(--line); background: var(--panel); outline: none; }
  .rule-list:focus { border-color: var(--strong-line); }
  .rule-list li { display: grid; grid-template-columns: var(--row-height) 1fr auto; align-items: center; height: var(--row-height); cursor: pointer; }
  .rule-list li + li { border-top: var(--line-width) solid var(--line); }  /* one line between rows; the list's frame is the outer line */
  .rule-list li:hover { background: var(--hover); }
  .rule-list li[aria-selected="true"] { background: var(--selection); }
  .swatch { display: grid; place-items: center; height: var(--full); border-right: var(--line-width) solid var(--line); font-size: var(--font-size-small); }
  .swatch :global(svg) { width: var(--cf-icon); height: var(--cf-icon); }
  .description { padding: var(--zero) var(--text-inset); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .invalid .description { color: var(--color-error); }
  .range { padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); white-space: nowrap; }
  .empty { color: var(--muted); display: flex; align-items: center; gap: var(--space-small); }

  .tiles { display: grid; grid-template-columns: repeat(auto-fill, var(--cf-tile)); gap: var(--space-small); margin-bottom: var(--space-large); }
  .tile { width: var(--cf-tile); height: var(--cf-tile); flex-direction: column; justify-content: center; gap: var(--space-small); padding: var(--zero) var(--line-width);
    border: var(--line-width) solid var(--line); text-align: center; white-space: normal; line-height: var(--cf-tile-line); }
  .tile:hover { border-color: var(--strong-line); }
  .tile:focus { border-color: var(--strong-line); outline: none; }
  .tile.active { border-color: var(--accent); }
  .tile iconify-icon { flex: none; }

  .bars { display: flex; flex-direction: column; }
  .text-input input { text-align: left; }  /* text and formulas read from the left; numbers stay right-aligned */
  .color-input { height: var(--full); padding: var(--space-small); background: var(--panel); cursor: pointer; }
  .color-input::-webkit-color-swatch-wrapper { padding: var(--zero); }
  .color-input::-webkit-color-swatch { border: var(--line-width) solid var(--line); }
  .color-input::-moz-color-swatch { border: var(--line-width) solid var(--line); }
  .preview { display: flex; align-items: center; justify-content: center; min-width: var(--zero); font-size: var(--font-size-normal); }
  .band { display: flex; align-items: center; justify-content: center; gap: var(--space-small); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .band-icon :global(svg), .menu-icon :global(svg) { display: block; width: var(--cf-icon); height: var(--cf-icon); }
  .band-icon :global(svg) { width: var(--icon-size); height: var(--icon-size); }
  .menu-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
  .chip { width: var(--cf-icon); height: var(--cf-icon); border: var(--line-width) solid var(--line); flex: none; }
  .hint { min-height: var(--row-height); margin: var(--space-small) var(--zero) var(--zero); color: var(--color-error); }  /* reserved, so a hint never moves the fields */
</style>
