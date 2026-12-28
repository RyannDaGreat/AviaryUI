<!-- The status bar: the tool's hint or the last message, the pointer position, zoom, and the canvas toggles. -->
<script>
  import ActionButton from "./ActionButton.svelte";
  import {editor} from "../editor/store.svelte.js";
  import {commands, context} from "../editor/registry.svelte.js";
  import {HINTS} from "./hints.js";

  const PERCENT = 100;
  const TOGGLES = [["toggle-snap", "mdi:magnet"], ["toggle-guides", "mdi:ruler"], ["toggle-grid", "mdi:grid"], ["toggle-outline", "mdi:vector-square"], ["toggle-minimap", "mdi:map-outline"]];
  const percent = $derived(Math.round(editor.view.zoom * PERCENT));
  const text = $derived(editor.message || HINTS[editor.tool]);
</script>

<div class="theme-toolbar" role="toolbar" aria-label="Status bar">
  <span class="bar-text message" class:error={editor.messageKind === "error" && editor.message} role="status">{text}</span>
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout sq-4" aria-label="Pointer position">{Math.round(editor.pointer.x)}, {Math.round(editor.pointer.y)}</span>
  <ActionButton id="zoom-out" />
  <button class="theme-control sq-2" type="button" aria-label="Actual size" title="Actual size" onclick={() => commands.run("zoom-actual", context)}>{percent}%</button>
  <ActionButton id="zoom-in" />
  <ActionButton id="fit-all" />
  {#each TOGGLES as [id, icon]}
    <button class="icon-button theme-control" class:active={commands.get(id).state(context)} type="button" aria-label={commands.get(id).label} aria-pressed={commands.get(id).state(context)} title={commands.get(id).label} onclick={() => commands.run(id, context)}><iconify-icon {icon}></iconify-icon></button>
  {/each}
</div>

<style>
  .message { flex: 0 1 auto; }
  .message.error { color: var(--color-error); }
</style>
