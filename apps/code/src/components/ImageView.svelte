<!--
  ImageView — a picture file (PNG, JPEG, GIF, WebP, SVG...) shown to fit the pane; click it to toggle actual size.
  A file the browser cannot show as an image gets a short note and a download button instead.

  Props: path {string}
-->
<script>
  import {vfs} from "../lib/workspace.svelte.js";
  import {imageMime, fileType} from "../lib/editor/languages.js";
  import {downloadPath} from "../lib/file-ops.js";
  import {humanSize} from "../lib/terminal/text.js";
  import {attempt} from "../lib/notify.svelte.js";

  let {path} = $props();
  let natural = $state(null), actual = $state(false);

  const mime = $derived(imageMime(path));
  const url = $derived.by(() => {
    void vfs.version;
    return mime && vfs.isFile(path) ? URL.createObjectURL(new Blob([vfs.readBytes(path)], {type: mime})) : "";
  });
  const size = $derived(vfs.isFile(path) ? vfs.stat(path).size : 0);

  // A Blob URL holds the file's bytes until it is revoked.
  $effect(() => { const made = url; natural = null; return () => { if (made) URL.revokeObjectURL(made); }; });
</script>

<div class="view">
  {#if url}
    <div class="stage" class:actual>
      <button type="button" class="picture" aria-label="Toggle actual size" onclick={() => { actual = !actual; }}><img src={url} alt={path} onload={event => { natural = {w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight}; }} /></button>
    </div>
    <div class="info" role="status">{natural ? `${natural.w} × ${natural.h}  ·  ` : ""}{humanSize(size)}  ·  {fileType(path).name}</div>
  {:else}
    <div class="binary">
      <iconify-icon icon="mdi:file-question-outline"></iconify-icon>
      <p>{fileType(path).name || "This file"} is not text, and the editor cannot show it. {humanSize(size)}</p>
      <button type="button" class="theme-control" onclick={() => attempt("Download", () => downloadPath(path))}><iconify-icon icon="mdi:download"></iconify-icon>Download</button>
    </div>
  {/if}
</div>

<style>
  .view { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--canvas); }
  .stage { flex: 1; min-height: var(--zero); overflow: auto; display: grid; place-items: center; padding: var(--space-large);
    background-image: conic-gradient(var(--panel) 25%, transparent 25% 50%, var(--panel) 50% 75%, transparent 75%); background-size: var(--toolbar-height) var(--toolbar-height); }  /* a checkerboard shows transparency */
  .picture { padding: var(--zero); border: var(--zero); background: none; cursor: zoom-in; max-width: var(--full); max-height: var(--full); display: grid; }
  .picture img { max-width: var(--full); max-height: 100%; object-fit: contain; image-rendering: auto; }
  .stage.actual .picture { cursor: zoom-out; max-width: none; max-height: none; }
  .stage.actual .picture img { max-width: none; max-height: none; }
  .info { flex: none; padding: var(--space-small) var(--space-medium); background: var(--panel); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); box-shadow: inset var(--zero) var(--line-width) var(--line); }
  .binary { margin: auto; display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); color: var(--muted); }
  .binary p { margin: var(--zero); text-align: center; }
  .binary iconify-icon { color: var(--muted); transform: scale(3); margin-bottom: var(--space-medium); }
</style>
