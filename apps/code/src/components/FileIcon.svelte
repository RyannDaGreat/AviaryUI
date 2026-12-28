<!--
  FileIcon — the icon of a file type (hue by language) or of a folder.
  Props: path {string}, kind {"file"|"dir"}, open {boolean} (an open folder)
-->
<script>
  import {fileType} from "../lib/editor/languages.js";

  let {path = "", kind = "file", open = false} = $props();
  const type = $derived(kind === "dir" ? null : fileType(path));
</script>

{#if type}
  <iconify-icon icon={type.icon} style:color={`var(--hue-${type.hue})`}></iconify-icon>
{:else}
  <iconify-icon icon={open ? "mdi:folder-open" : "mdi:folder"} style:color="var(--folder-ink)"></iconify-icon>
{/if}
