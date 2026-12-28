<!--
  Palette tools: import and export palette files (.hex, .gpl), sort, fill from the sprite's colours, reset, and load one of
  a few small built-in palettes. Registers as refs.dialogs.palette. Every change is one undo step (doc.setPalette).
  An import or a preset asks whether to replace the palette or add its colours to it.
-->
<script module>
  /** Original small palettes the dialog offers: name and colours, dark to light. */
  export const PRESETS = [
    {name: "Ember Court", colors: ["#14101a", "#3a1d2e", "#7d2a3a", "#c4453c", "#ef8a3c", "#ffd166", "#fff1c9", "#5b6aa8"]},
    {name: "Salt Marsh", colors: ["#1e2a24", "#3c5a45", "#7a9a6a", "#c7d29a", "#e8e2c8", "#a65d3b"]},
    {name: "Paper Moon", colors: ["#1b1b22", "#4a4a52", "#8d8a85", "#c9c2b4", "#f4efe6"]},
  ];
  const SORTS = [{id: "hue", label: "Hue"}, {id: "lightness", label: "Lightness"}, {id: "luma", label: "Luma"}];
  const GREY_SATURATION = 0.08;  // below this a colour counts as grey for the hue sort: its hue is noise, so greys go first
  const PALETTE_TYPES = {"text/plain": [".hex", ".gpl", ".txt"]};

  /**
   * Pure function. Palette colours in sorted order. "hue": greys first (by lightness), then colours around the colour wheel
   * from red; "lightness": OKLab lightness; "luma": Rec. 709 luma. Ties keep their order.
   *
   * @param {string[]} colors - "#rrggbb"
   * @param {"hue"|"lightness"|"luma"} by
   * @returns {string[]} a new array
   *
   * @example sortPalette(["#ffffff", "#000000", "#808080"], "luma") // ["#000000", "#808080", "#ffffff"]
   * @example sortPalette(["#0000ff", "#ff0000", "#00ff00"], "hue") // ["#ff0000", "#00ff00", "#0000ff"]
   * @example sortPalette(["#ff0000", "#777777", "#222222"], "hue") // ["#222222", "#777777", "#ff0000"]
   */
  export function sortPalette(colors, by) {
    const key = hex => {
      const pixel = hexToPixel(hex), [r, g, b] = unpack(pixel), [hue, saturation] = rgbToHsv(r, g, b);
      if (by === "luma") return [luma(pixel)];
      if (by === "lightness") return [oklab(pixel)[0]];
      return saturation < GREY_SATURATION ? [-1, luma(pixel)] : [hue, luma(pixel)];
    };
    const keyed = colors.map((hex, index) => ({hex, index, key: key(hex)}));
    const compare = (a, b) => a.key[0] - b.key[0] || (a.key[1] ?? 0) - (b.key[1] ?? 0) || a.index - b.index;
    return keyed.sort(compare).map(entry => entry.hex);
  }

  /**
   * Pure function. The palette with the new colours added at the end; colours already in it are left out.
   *
   * @param {string[]} palette @param {string[]} colors - "#rrggbb"
   * @returns {string[]}
   *
   * @example mergePalette(["#ff0000"], ["#FF0000", "#00ff00", "#00ff00"]) // ["#ff0000", "#00ff00"]
   */
  export function mergePalette(palette, colors) {
    const seen = new Set(palette.map(hex => hex.toLowerCase()));
    return [...palette, ...colors.filter(hex => !seen.has(hex.toLowerCase()) && seen.add(hex.toLowerCase()))];
  }
</script>

<script>
  import {ChevronDown} from "lucide-svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import FormRow from "./FormRow.svelte";
  import {ed, refs} from "../lib/app.svelte.js";
  import {DEFAULT_PALETTE} from "../lib/doc.svelte.js";
  import {hexToPixel, unpack, rgbToHsv, luma, oklab} from "../lib/color.js";
  import {guarded} from "../lib/project_io.js";
  import {openFile, saveFile} from "../lib/io/files.js";
  import {parsePaletteFile, serializeHexPalette, serializeGpl, paletteFromPixels} from "../lib/io/palette_formats.js";

  let modal, preset = $state(undefined);
  const doc = $derived(ed.doc);
  const presetItems = PRESETS.map(({name, colors}) => ({value: name, label: name, colors}));
  refs.dialogs.palette = {open: () => modal.open()};

  /** Command (undoable). Set the palette and say so. */
  function apply(colors, label) {
    doc.setPalette(colors, label);
    ed.say(`${label}: ${colors.length} colours`);
  }

  /** Command (undoable). Ask whether colours replace the palette or are added to it, then do it. */
  async function replaceOrAdd(name, colors) {
    const answer = await ask("Load palette", `${name} has ${colors.length} colours.`, [{value: "cancel", label: "Cancel"}, {value: "add", label: "Add to palette"}, {value: "replace", label: "Replace palette"}]);
    if (answer === "replace") apply(colors, "Replace palette");
    else if (answer === "add") apply(mergePalette(doc.palette, colors), "Add colours");
  }

  /** Command. Open a palette file and load it. */
  const importFile = guarded("import the palette", async () => {
    const picked = await openFile({description: "Palette", accept: PALETTE_TYPES});
    if (!picked) return;
    const colors = parsePaletteFile(picked.file.name, await picked.file.text());
    if (!colors.length) throw new Error(`${picked.file.name} has no colours`);
    await replaceOrAdd(picked.file.name, colors);
  });

  /** Command. Save the palette as .hex or .gpl (a download where the browser has no save dialog). */
  const exportFile = guarded("export the palette", async kind => {
    const hex = kind === "hex";
    await saveFile(new Blob([hex ? serializeHexPalette(doc.palette) : serializeGpl(doc.palette, doc.name)], {type: "text/plain"}), {
      suggestedName: `${doc.name}.${kind}`, description: hex ? "Hex palette" : "GIMP palette", mime: "text/plain", extensions: [`.${kind}`],
    });
  });

  /** Command (undoable). Sort the palette. */
  function sort(by) {
    const sorted = sortPalette(doc.palette, by);
    if (sorted.every((hex, i) => hex === doc.palette[i])) return ed.say("Already in that order");
    apply(sorted, `Sort by ${by}`);
  }

  /** Command (undoable). Replace the palette with the opaque colours of every frame of the sprite. */
  function fromSprite() {
    const colors = doc.frames.reduce((all, _, frame) => [...all, ...paletteFromPixels(ed.flatten(frame))], []);
    const unique = mergePalette([], colors);
    if (!unique.length) return ed.say("The sprite has no opaque pixels");
    apply(unique, "Palette from sprite");
  }
</script>

<Modal bind:this={modal} title="Palette" class="fit" cancel="Close">
  <div class="form">
    <FormRow label="Colours"><span class="joined-control bar-readout fill" role="status">{doc.palette.length} colours</span></FormRow>
    <FormRow label="Import">
      <button class="theme-control sq-3" type="button" onclick={importFile}>Open file</button>
      <span class="bar-text fill">.hex, .gpl or .txt</span>
    </FormRow>
    <FormRow label="Export">
      <button class="theme-control sq-3" type="button" aria-label="Export as .hex" onclick={() => exportFile("hex")}>.hex</button>
      <button class="theme-control sq-3" type="button" aria-label="Export as .gpl" onclick={() => exportFile("gpl")}>.gpl</button>
    </FormRow>
    <FormRow label="Sort">
      {#each SORTS as sorting (sorting.id)}
        <button class="theme-control sq-3" type="button" aria-label={`Sort by ${sorting.id}`} onclick={() => sort(sorting.id)}>{sorting.label}</button>
      {/each}
    </FormRow>
    <FormRow label="Fill">
      <button class="theme-control sq-3" type="button" aria-label="Palette from the sprite's colours" onclick={fromSprite}>From sprite</button>
      <button class="theme-control sq-3" type="button" aria-label="Reset to the default palette" onclick={() => apply([...DEFAULT_PALETTE], "Reset palette")}>Default</button>
    </FormRow>
    <FormRow label="Presets">
      <div class="bar-slot fill">
        <Dropdown items={presetItems} bind:value={preset} ariaLabel="Preset palettes" onchange={name => { preset = undefined; replaceOrAdd(name, PRESETS.find(item => item.name === name).colors); }}>
          {#snippet trigger()}<span class="dd-trigger-label">Load a preset</span><ChevronDown class="dd-caret" size={14} aria-hidden="true" />{/snippet}
          {#snippet item(option)}<span class="preset"><span class="name">{option.label}</span><span class="strip">{#each option.colors as color}<i style:background={color}></i>{/each}</span></span>{/snippet}
        </Dropdown>
      </div>
    </FormRow>
  </div>
</Modal>

<style>
  .form { width: calc(12 * var(--toolbar-step) + var(--line-width)); max-width: var(--full); }  /* 12 squares: a 3-square label and 9 squares of controls */
  .fill { flex: 1; min-width: var(--zero); }  /* the row's last control takes what is left of the 12 squares: a whole number of squares by construction */
  .fill + :global(.bar-fill) { display: none; }
  .preset { display: flex; align-items: center; justify-content: space-between; gap: var(--space-medium); }
  .strip { display: flex; }
  .strip i { width: var(--space-medium); height: var(--space-medium); }
</style>
