<!--
  Inspector: the level's settings (name, author, theme, music, time limit, size) and, when an object is selected, its
  properties. Every row is one bar: a label of whole squares, then its control. Object fields are built from the
  prop schema in game/entities.js, so a new prop needs no code here.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {THEMES, THEME_NAMES} from "../game/constants.js";
  import {ENTITY_BY_TYPE} from "../game/entities.js";
  import {TRACKS, playMusic, stopMusic} from "../game/music.js";
  import {trackFor} from "../game/runner.js";
  import {sizeProblem, levelProblems} from "../game/level.js";
  import {initAudio} from "../game/audio.js";

  /** editor: the Editor; active: whether the editor view is showing (the music preview stops when it is not) */
  let {editor, active = true} = $props();

  const level = $derived((void editor.version, editor.level));
  const selected = $derived(editor.selected);
  const info = $derived(selected ? ENTITY_BY_TYPE[selected.type] : null);
  const problems = $derived(levelProblems(level));
  const themeItems = THEMES.map(value => ({value, label: THEME_NAMES[value]}));
  const musicItems = [{value: "theme", label: "Theme music"}, ...TRACKS.map(t => ({value: t.id, label: t.name})), {value: "none", label: "No music"}];
  let previewing = $state(false);
  let sizeDraft = $state({w: 0, h: 0});
  $effect(() => { sizeDraft = {w: level.width, h: level.height}; });

  /** Command. Plays or stops the level's music, to hear it while editing. */
  function togglePreview() {
    if (previewing) { stopMusic(); previewing = false; return; }
    initAudio();
    const track = trackFor(level);
    if (track) { playMusic(track); previewing = true; }
  }
  $effect(() => { void level.music; void level.theme; if (previewing) { const track = trackFor(level); if (track) playMusic(track); else { stopMusic(); previewing = false; } } });
  $effect(() => { if (!active && previewing) { stopMusic(); previewing = false; } });  // leaving the editor silences the preview

  let sizeError = $state("");
  /** Command. Applies a typed size. A size that cannot be a level (see sizeProblem) is shown as an error and the fields go back to the level's size. */
  function applySize() {
    const w = Math.round(sizeDraft.w), h = Math.round(sizeDraft.h);
    sizeError = sizeProblem(w, h);
    if (sizeError) { sizeDraft = {w: level.width, h: level.height}; return; }
    editor.resize(w, h);
  }

  /** Command. Applies a number prop from its field, kept inside the prop's own limits. */
  function setNumber(prop, raw) {
    const n = Number(raw);
    if (Number.isNaN(n)) return;
    editor.setProp(prop.key, Math.min(prop.max ?? Infinity, Math.max(prop.min, n)));  // a prop with no max has none
  }
  /** Command. Steps a number prop by its own step. */
  function bump(prop, direction) { setNumber(prop, selected[prop.key] + direction * prop.step); }
</script>

<div class="inspector" role="group" aria-label="Inspector">
  <div class="theme-toolbar"><span class="bar-label">Level</span></div>
  <div class="theme-toolbar"><label class="bar-input joined-control bar-fill"><span>Name</span><input value={level.name} onchange={event => editor.setSetting("name", event.target.value)} aria-label="Level name" /></label></div>
  <div class="theme-toolbar"><label class="bar-input joined-control bar-fill"><span>Author</span><input value={level.author} onchange={event => editor.setSetting("author", event.target.value)} aria-label="Author" /></label></div>
  <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Theme</span><div class="bar-slot bar-fill"><Dropdown items={themeItems} value={level.theme} ariaLabel="Theme" onchange={value => editor.setSetting("theme", value)} /></div></div>
  <div class="theme-toolbar">
    <span class="bar-label joined-control sq-3">Music</span>
    <div class="bar-slot bar-fill"><Dropdown items={musicItems} value={level.music} ariaLabel="Music" onchange={value => editor.setSetting("music", value)} /></div>
    <button class="icon-button theme-control" class:active={previewing} type="button" aria-label="Preview music" aria-pressed={previewing} onclick={togglePreview}><iconify-icon icon={previewing ? "mdi:stop" : "mdi:play"}></iconify-icon></button>
  </div>
  <div class="theme-toolbar">
    <label class="bar-input joined-control bar-fill"><span>Time (s)</span><input type="number" min="0" step="10" value={level.timeLimit} aria-label="Time limit in seconds, 0 for none" onchange={event => editor.setSetting("timeLimit", Math.max(0, Math.round(Number(event.target.value) || 0)))} /></label>
    <span class="bar-text joined-control sq-3">{level.timeLimit ? "per attempt" : "no limit"}</span>
  </div>
  <div class="theme-toolbar">
    <label class="bar-input joined-control bar-fill"><span>Width</span><input type="number" min="1" bind:value={sizeDraft.w} onchange={applySize} aria-label="Level width in tiles" /></label>
    <label class="bar-input joined-control bar-fill"><span>Height</span><input type="number" min="1" bind:value={sizeDraft.h} onchange={applySize} aria-label="Level height in tiles" /></label>
  </div>
  {#if sizeError}<div class="theme-toolbar"><span class="bar-text problem"><iconify-icon icon="mdi:alert-outline"></iconify-icon>&nbsp;{sizeError}</span></div>{/if}
  {#each problems as problem}<div class="theme-toolbar"><span class="bar-text problem"><iconify-icon icon="mdi:alert-outline"></iconify-icon>&nbsp;{problem}</span></div>{/each}

  {#if selected}
    <div class="theme-toolbar"><span class="bar-label">{info.label}</span><div class="bar-fill"></div>
      <button class="icon-button theme-control" type="button" aria-label="Delete object" onclick={() => editor.deleteSelected()}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button></div>
    {#each info.props as prop (prop.key)}
      <div class="theme-toolbar">
        <span class="bar-label joined-control sq-3">{prop.label}</span>
        {#if prop.kind === "number"}
          <button class="icon-button theme-control" type="button" aria-label={`Less ${prop.label}`} disabled={selected[prop.key] <= prop.min} onclick={() => bump(prop, -1)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
          <input class="theme-control value" type="number" min={prop.min} max={prop.max} step={prop.step} value={selected[prop.key]} aria-label={prop.label} onchange={event => setNumber(prop, event.target.value)} />
          <button class="icon-button theme-control" type="button" aria-label={`More ${prop.label}`} disabled={selected[prop.key] >= (prop.max ?? Infinity)} onclick={() => bump(prop, 1)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
        {:else if prop.kind === "choice"}
          <div class="bar-slot bar-fill"><Dropdown items={prop.options.map(value => ({value, label: value}))} value={selected[prop.key]} ariaLabel={prop.label} onchange={value => editor.setProp(prop.key, value)} /></div>
        {:else if prop.kind === "toggle"}
          <button class="theme-control bar-fill" class:active={selected[prop.key]} type="button" aria-pressed={selected[prop.key]} onclick={() => editor.setProp(prop.key, !selected[prop.key])}>{selected[prop.key] ? "On" : "Off"}</button>
        {:else if prop.kind === "text"}
          <label class="bar-field"><input value={selected[prop.key]} aria-label={prop.label} onchange={event => editor.setProp(prop.key, event.target.value)} /></label>
        {/if}
      </div>
    {/each}
    {#if !info.props.length}<div class="theme-toolbar"><span class="bar-text">Nothing to set. Drag it with the Select tool.</span></div>{/if}
  {:else}
    <div class="theme-toolbar"><span class="bar-text">Select an object to edit it.</span></div>
  {/if}
</div>

<style>
  .inspector { height: var(--full); overflow-y: auto; background: var(--panel); }
  .problem { color: var(--color-error); }
  /* A number field between its two step buttons: the bar's lines frame it, so it has no border box of its own. */
  :global(:root body) .inspector input.value { flex: 1; min-width: var(--zero); height: var(--full); text-align: center; font-family: var(--font-code); background: var(--panel); appearance: textfield; }
  input[type="number"] { appearance: textfield; }
  input[type="number"]::-webkit-inner-spin-button, input[type="number"]::-webkit-outer-spin-button { appearance: none; margin: var(--zero); }
</style>
