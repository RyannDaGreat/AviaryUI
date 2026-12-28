<!-- ExportDialog: save the flattened picture as PNG, JPEG or WebP, with the file size shown before saving. -->
<script>
  import Dialog from "./Dialog.svelte";
  import Slider from "../Slider.svelte";
  import {activeEditor, notify} from "../../state/app.svelte.js";
  import {EXPORT_FORMATS, exportBlob} from "../../commands/file.js";
  import {saveBlob, safeName} from "../../engine/io.js";

  const FORMAT_ICONS = {png: "mdi:file-png-box", jpeg: "mdi:file-jpg-box", webp: "mdi:image-outline"};
  const SIZE_DELAY_MS = 250;  // the size is measured this long after the last change
  const MATTES = [{value: "#ffffff", label: "White"}, {value: "#000000", label: "Black"}];
  const editor = activeEditor();
  let dialog;
  let format = $state("png"), quality = $state(92), matte = $state("#ffffff"), name = $state(safeName(editor.doc.name));
  let size = $state(null), failure = $state(null);
  let spec = $derived(EXPORT_FORMATS[format]);

  /**
   * Pure function. A byte count as text.
   *
   * @example sizeText(512) // "512 B"
   * @example sizeText(1536) // "1.5 KB"
   * @example sizeText(5 * 1024 * 1024) // "5.0 MB"
   */
  function sizeText(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  $effect(() => {  // measure the file after a pause
    const settings = [format, quality, matte];
    size = null; failure = null;
    const timer = setTimeout(async () => {
      try { size = (await exportBlob(editor, settings[0], settings[1] / 100, settings[2])).size; } catch (error) { failure = error.message; }
    }, SIZE_DELAY_MS);
    return () => clearTimeout(timer);
  });

  /** Command (async, writes a file). Encode and save; a failure is shown in the dialog and thrown again. */
  async function save() {
    try {
      const blob = await exportBlob(editor, format, quality / 100, matte);
      const handle = await saveBlob(blob, `${safeName(name)}${spec.extension}`);
      notify(handle ? `Exported ${handle.name}.` : `Downloaded ${safeName(name)}${spec.extension}.`);
    } catch (error) { failure = error.message; throw error; }
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title="Export">
  <div class="tiles last" style="--tile-columns: 3">
    {#each Object.entries(EXPORT_FORMATS) as [id, option] (id)}
      <button class="theme-control tile" class:active={format === id} type="button" aria-pressed={format === id} onclick={() => { format = id; }}><iconify-icon icon={FORMAT_ICONS[id]}></iconify-icon>{option.label}</button>
    {/each}
  </div>
  <div class="fields">
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Name</span><label class="joined-control bar-input bar-fill"><input type="text" bind:value={name} aria-label="File name" /><span>{spec.extension}</span></label></div>
    <div class="theme-toolbar framed"><Slider label="Quality" bind:value={quality} min={0} max={100} step={1} unit="%" class="bar-fill" disabled={!spec.lossy} /></div>
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Matte</span>
      {#each MATTES as option (option.value)}<button class="theme-control bar-fill" class:active={matte === option.value} type="button" aria-pressed={matte === option.value} disabled={!spec.opaque} onclick={() => { matte = option.value; }}>{option.label}</button>{/each}</div>
  </div>
  <p class="note" class:error={failure}>{failure ?? (size === null ? "Measuring…" : `${editor.doc.width} × ${editor.doc.height} px, about ${sizeText(size)}.${spec.opaque ? " JPEG has no transparency: the matte fills it." : ""}`)}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" disabled={size === null} onclick={save}>Export</button>{/snippet}
</Dialog>
