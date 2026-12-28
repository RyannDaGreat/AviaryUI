<!--
  Inspector (right pane, both pages): every parameter of the selected clip, in collapsible sections: Clip, Transform,
  Compositing, Title, Solid, Scene (generator params, shared by every clip of the media), Audio, Transition and the
  Effects stack (cards with enable, reorder, delete, expand; an "Add effect" search). With nothing selected it shows the
  project settings. Rows are ParamRow (inspector/): label | value | ease, previous key, diamond, next key.
-->
<script module>
  const expanded = $state({});  // effect id -> false when its card is collapsed (cards start open)
</script>

<script>
  import {tick, onMount} from "svelte";
  import SearchableDropdown from "../../aviary/svelte/SearchableDropdown.svelte";
  import Section from "./inspector/Section.svelte";
  import ParamRow from "./inspector/ParamRow.svelte";
  import CurvesEditor from "./inspector/CurvesEditor.svelte";
  import {app, commit, selectedClip} from "../store.svelte.js";
  import {registerGroup} from "../commands.svelte.js";
  import {defaultTransform, timecode} from "../model/project.js";
  import {EASES} from "../model/anim.js";
  import {EFFECTS, effectSpec} from "../engine/effects.js";
  import {TRANSITIONS, transitionSpec} from "../engine/transitions.js";
  import {generatorSpec} from "../engine/generators.js";
  import {TITLE_PRESETS, TITLE_FONTS, defaultTitle} from "../engine/titles.js";
  import {TRANSFORM_ROWS, COMPOSITING_ROWS, AUDIO_ROWS, SOLID_ROWS, specDesc, effectRows, isAudioClip} from "./inspector/rows.js";
  import {addEffect, moveEffect, removeEffect, setEffectEnabled} from "./inspector/edit.js";
  import "./inspector/grid.css";

  const KIND_ICONS = {video: "mdi:filmstrip", image: "mdi:image-outline", generator: "mdi:creation-outline", audio: "mdi:waveform", music: "mdi:music",
    title: "mdi:format-text", solid: "mdi:square", adjustment: "mdi:layers-outline"};
  const RESOLUTIONS = [  // common delivery sizes; any other size is typed into Width and Height
    {value: "3840x2160", label: "3840 × 2160 UHD"}, {value: "2560x1440", label: "2560 × 1440 QHD"}, {value: "1920x1080", label: "1920 × 1080 HD"},
    {value: "1280x720", label: "1280 × 720 HD"}, {value: "1080x1920", label: "1080 × 1920 Vertical"}, {value: "1080x1080", label: "1080 × 1080 Square"},
    {value: "1080x1350", label: "1080 × 1350 Portrait"},
  ];
  // Whole frame rates only: timecodes count frames as integers (model/project.js timecode), so 29.97 would drift.
  const FRAME_RATES = [12, 15, 24, 25, 30, 48, 50, 60, 120].map(fps => ({value: fps, label: `${fps} fps`}));
  const ALIGNS = [{value: "left", label: "Left", icon: "mdi:format-align-left"}, {value: "center", label: "Centre", icon: "mdi:format-align-center"},
    {value: "right", label: "Right", icon: "mdi:format-align-right"}];
  const PERCENT = {unit: "%", toDisplay: v => v * 100, fromDisplay: v => v / 100};
  const MIN_PIXELS = 1;  // a frame needs at least one pixel: canvases and encoders reject zero sizes
  // Video elements cannot play backwards (Chrome rejects a negative playbackRate), so speed stops at zero (a freeze).
  const SPEED_FLOOR = 0;

  const project = $derived(app.project);
  const clip = $derived(selectedClip());
  const audioClip = $derived(Boolean(clip && isAudioClip(project, clip)));
  const media = $derived(clip?.kind === "media" ? project.media[clip.mediaId] : null);
  const generator = $derived(media?.source.type === "generator" ? generatorSpec(media.source.generator) : null);
  const fontWeights = $derived(clip?.title ? (TITLE_FONTS.find(font => font.value === clip.title.font)?.weights ?? [clip.title.weight]) : []);
  const resolution = $derived(`${project.width}x${project.height}`);
  const kindIcon = $derived(clip ? KIND_ICONS[media?.kind ?? clip.kind] : "mdi:movie-open-outline");

  /** Query. A target of the selected clip. */
  const at = (path, extra = {}) => ({clipId: clip.id, path, ...extra});
  /** Query. A target of the project (clipId null: no keyframes). */
  const projectAt = path => ({clipId: null, path});

  const clipRows = $derived(clip ? [
    {path: "name", label: "Name", kind: "text", placeholder: "Clip name"},
    {path: "start", label: "Start", kind: "readout", format: t => timecode(t, project.fps)},
    {path: "duration", label: "Duration", kind: "readout", format: t => timecode(t, project.fps)},
    ...(clip.kind === "media" ? [
      {path: "in", label: "Source in", kind: "readout", format: t => timecode(t, project.fps)},
      {path: "speed", label: "Speed", kind: "number", unit: "×", step: 0.01, floor: SPEED_FLOOR},
    ] : []),
  ] : []);

  const titleRows = $derived(clip?.title ? [
    {path: "title.text", label: "Text", kind: "textarea", rows: 3, placeholder: "Title text"},
    {path: "title.subtitle", label: "Subtitle", kind: "text", placeholder: "None"},
    {path: "title.preset", label: "Preset", kind: "select", options: TITLE_PRESETS.map(preset => ({value: preset.id, label: preset.name})), onchange: applyPreset},
    {path: "title.font", label: "Font", kind: "select", options: TITLE_FONTS, onchange: setFont},
    {path: "title.weight", label: "Weight", kind: "select", options: fontWeights.map(weight => ({value: weight, label: String(weight)}))},
    {path: "title.size", label: "Size", kind: "number", unit: "px", step: 1, floor: 0},
    {path: "title.color", label: "Colour", kind: "color"},
    {path: "title.accent", label: "Accent", kind: "color"},
    {path: "title.align", label: "Align", kind: "segmented", options: ALIGNS},
    {path: "title.letterSpacing", label: "Tracking", kind: "number", unit: "em", step: 0.005},
    {path: "title.lineHeight", label: "Leading", kind: "number", unit: "×", step: 0.01},
    {path: "title.x", label: "Position X", kind: "number", step: 0.1, decimals: 1, ...PERCENT},
    {path: "title.y", label: "Position Y", kind: "number", step: 0.1, decimals: 1, ...PERCENT},
    {path: "title.shadow", label: "Shadow", kind: "number", step: 0.01, floor: 0},
    {path: "title.inDuration", label: "In", kind: "number", unit: "s", step: 0.01, floor: 0},
    {path: "title.outDuration", label: "Out", kind: "number", unit: "s", step: 0.01, floor: 0},
  ] : []);

  const transitionRows = $derived(clip?.transition ? [
    {path: "transition.type", label: "Type", kind: "select", options: TRANSITIONS.map(spec => ({value: spec.type, label: spec.name})), onchange: setTransitionType},
    {path: "transition.duration", label: "Duration", kind: "number", unit: "s", step: 0.01, floor: 0},
    {path: "transition.ease", label: "Ease", kind: "select", options: EASES},
    ...transitionSpec(clip.transition.type).params.map(spec => ({path: `transition.params.${spec.key}`, fallback: spec.default, ...specDesc(spec, false)})),
  ] : []);

  const projectRows = [
    {path: "name", label: "Name", kind: "text", placeholder: "Untitled"},
    {path: "width", label: "Width", kind: "number", unit: "px", step: 1, floor: MIN_PIXELS},
    {path: "height", label: "Height", kind: "number", unit: "px", step: 1, floor: MIN_PIXELS},
    {path: "fps", label: "Frame rate", kind: "select", options: FRAME_RATES},
    {path: "background", label: "Background", kind: "color"},
    {path: "sampleRate", label: "Audio", kind: "readout", format: rate => `${rate / 1000} kHz`},
  ];

  /** Command. A title preset: its whole look, keeping the clip's own words. */
  function applyPreset(preset) {
    commit("Change title preset", draft => {
      const old = draft.clips[clip.id].title;
      draft.clips[clip.id].title = {...defaultTitle(preset), text: old.text, subtitle: old.subtitle};
    });
  }

  /** Command. A title font, with its default weight when the old weight is not bundled for it. */
  function setFont(font) {
    const weights = TITLE_FONTS.find(entry => entry.value === font).weights;
    commit("Change font", draft => {
      const title = draft.clips[clip.id].title;
      title.font = font;
      if (!weights.includes(title.weight)) title.weight = weights[0];
    });
  }

  /** Command. A transition type; its parameters start at the new type's defaults. */
  function setTransitionType(type) {
    commit("Change transition", draft => { draft.clips[clip.id].transition = {...draft.clips[clip.id].transition, type, params: {}}; });
  }

  /** Command. Removes the clip's transition. */
  function removeTransition() {
    commit("Remove transition", draft => { draft.clips[clip.id].transition = null; });
  }

  /** Command. Puts the transform back to centred, fitted, upright. */
  function resetTransform() {
    commit("Reset transform", draft => { draft.clips[clip.id].transform = defaultTransform(); });
  }

  const effectIndex = $derived(clip ? clip.effects?.findIndex(effect => effect.id === app.selectedEffect) ?? -1 : -1);  // the effect card last opened, -1 when none
  const canTransform = $derived(Boolean(clip && !audioClip && clip.kind !== "adjustment"));
  onMount(() => registerGroup("Inspector", [
    {id: "reset-transform", label: "Reset transform", icon: "mdi:restore", enabled: () => canTransform, run: resetTransform},
    {id: "remove-transition", label: "Remove transition", icon: "mdi:close", enabled: () => Boolean(clip?.transition), run: removeTransition},
    {id: "effect-toggle", label: "Turn selected effect on or off", icon: "mdi:eye-outline", enabled: () => effectIndex >= 0, run: () => setEffectEnabled(clip.id, app.selectedEffect, !clip.effects[effectIndex].enabled)},
    {id: "effect-up", label: "Move selected effect up", icon: "mdi:arrow-up", enabled: () => effectIndex > 0, run: () => moveEffect(clip.id, app.selectedEffect, -1)},
    {id: "effect-down", label: "Move selected effect down", icon: "mdi:arrow-down", enabled: () => effectIndex >= 0 && effectIndex < clip.effects.length - 1, run: () => moveEffect(clip.id, app.selectedEffect, 1)},
    {id: "effect-delete", label: "Delete selected effect", icon: "mdi:delete-outline", enabled: () => effectIndex >= 0, run: () => removeEffect(clip.id, app.selectedEffect)},
  ]));

  /** Command. A resolution preset. */
  function setResolution(value) {
    const [width, height] = value.split("x").map(Number);
    commit("Change resolution", draft => { Object.assign(draft, {width, height}); });
  }

  const effectItems = EFFECTS.map(spec => ({value: spec.type, label: spec.name}));
  let scroller = $state();

  /** Command. Adds an effect and scrolls the inspector so its new card (just above the Add bar) is in view. */
  async function addAndReveal(type) {
    addEffect(clip.id, type);
    await tick();
    const card = [...scroller.querySelectorAll(".card")].at(-1), bar = scroller.querySelector(".add");
    const overflow = bar.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
    if (overflow > 0) scroller.scrollTop += overflow;
    const above = scroller.getBoundingClientRect().top - card.getBoundingClientRect().top;
    if (above > 0) scroller.scrollTop -= above;
  }
</script>

{#snippet rows(list, targetOf)}
  {#each list as row (row.path)}<ParamRow target={targetOf(row)} desc={row} />{/each}
{/snippet}

<section class="pane inspector" aria-label="Inspector">
  <div class="theme-toolbar head" aria-label="Inspector bar">
    <span class="bar-label kind"><iconify-icon icon={kindIcon}></iconify-icon></span>
    <span class="bar-text title">{clip ? clip.name || "Untitled clip" : project.name}</span>
    {#if app.selection.length > 1}<span class="bar-readout joined-control sq-3" title="Selected clips">{app.selection.length} clips</span>{/if}
  </div>

  <div class="scroll" bind:this={scroller}>
    {#if !clip}
      <Section name="Project" icon="mdi:movie-open-outline">
        {@render rows(projectRows.slice(0, 1), row => projectAt(row.path))}
        <ParamRow target={projectAt("width")} desc={{label: "Size", kind: "select", options: RESOLUTIONS.some(entry => entry.value === resolution) ? RESOLUTIONS : [...RESOLUTIONS, {value: resolution, label: `${project.width} × ${project.height} Custom`}], onchange: setResolution, toDisplay: () => resolution}} />
        {@render rows(projectRows.slice(1), row => projectAt(row.path))}
      </Section>
      <p class="hint">Select a clip to edit it. The diamond beside a value keys it at the playhead.</p>
    {:else}
      <Section name="Clip" icon={kindIcon}>{@render rows(clipRows, row => at(row.path))}</Section>

      {#if !audioClip && clip.kind !== "adjustment"}
        <Section name="Transform" icon="mdi:axis-arrow">
          {#snippet tools()}<button class="icon-button theme-control" type="button" aria-label="Reset transform" onclick={resetTransform}><iconify-icon icon="mdi:restore"></iconify-icon></button>{/snippet}
          {@render rows(TRANSFORM_ROWS, row => at(row.path))}
        </Section>
      {/if}
      {#if !audioClip}
        <Section name="Compositing" icon="mdi:layers-triple-outline">{@render rows(COMPOSITING_ROWS, row => at(row.path))}</Section>
      {/if}
      {#if clip.title}
        <Section name="Title" icon="mdi:format-text">{@render rows(titleRows, row => at(row.path))}</Section>
      {/if}
      {#if clip.kind === "solid" && clip.solid}
        <Section name="Solid" icon="mdi:square">{@render rows(SOLID_ROWS, row => at(row.path))}</Section>
      {/if}
      {#if generator}
        <Section name="Scene" icon={generator.icon}>
          {@render rows(generator.params.map(spec => ({path: `@media.source.params.${spec.key}`, fallback: spec.default, ...specDesc(spec, false)})), row => at(row.path, {fallback: row.fallback}))}
        </Section>
      {/if}
      {#if audioClip}
        <Section name="Audio" icon="mdi:volume-high">{@render rows(AUDIO_ROWS, row => at(row.path))}</Section>
      {/if}
      {#if clip.transition}
        <Section name="Transition" icon={transitionSpec(clip.transition.type).icon}>
          {#snippet tools()}<button class="icon-button theme-control" type="button" aria-label="Remove transition" onclick={removeTransition}><iconify-icon icon="mdi:close"></iconify-icon></button>{/snippet}
          {@render rows(transitionRows, row => at(row.path, {fallback: row.fallback}))}
        </Section>
      {/if}

      {#if !audioClip}
        <Section name="Effects" icon="mdi:auto-fix" grid={false}>
          {#each clip.effects as effect, index (effect.id)}
            {@const spec = effectSpec(effect.type)}
            {@const open = expanded[effect.id] !== false}
            <div class="card" class:disabled={!effect.enabled}>
              <div class="theme-toolbar" aria-label="{spec.name} effect">
                <button class="icon-button theme-control" type="button" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open} onclick={() => { expanded[effect.id] = !open; app.selectedEffect = effect.id; }}>
                  <iconify-icon icon={open ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon></button>
                <button class="icon-button theme-control" class:on={effect.enabled} type="button" aria-pressed={effect.enabled} aria-label={effect.enabled ? "Disable" : "Enable"} title={effect.enabled ? "Disable" : "Enable"}
                  onclick={() => setEffectEnabled(clip.id, effect.id, !effect.enabled)}><iconify-icon icon={effect.enabled ? "mdi:eye-outline" : "mdi:eye-off-outline"}></iconify-icon></button>
                <span class="bar-label effect-name" class:selected={app.selectedEffect === effect.id}><iconify-icon icon={spec.icon}></iconify-icon>{spec.name}</span>
                <div class="bar-fill"></div>
                <button class="icon-button theme-control" type="button" aria-label="Move up" disabled={index === 0} onclick={() => moveEffect(clip.id, effect.id, -1)}><iconify-icon icon="mdi:arrow-up"></iconify-icon></button>
                <button class="icon-button theme-control" type="button" aria-label="Move down" disabled={index === clip.effects.length - 1} onclick={() => moveEffect(clip.id, effect.id, 1)}><iconify-icon icon="mdi:arrow-down"></iconify-icon></button>
                <button class="icon-button theme-control" type="button" aria-label="Delete effect" onclick={() => removeEffect(clip.id, effect.id)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
              </div>
              {#if open}
                {@const list = effectRows(effect)}
                {#if list.some(row => row.kind !== "curves")}
                  <div class="pgrid">{@render rows(list.filter(row => row.kind !== "curves"), row => at(row.path))}</div>
                {/if}
                {#if list.some(row => row.kind === "curves")}<div class="curves-box"><CurvesEditor clipId={clip.id} /></div>{/if}
              {/if}
            </div>
          {/each}
          <div class="theme-toolbar add" aria-label="Add effect">
            <div class="bar-slot add-slot">
              <SearchableDropdown label="Add effect" items={effectItems} value="" placeholder="Add effect" searchPlaceholder="Find an effect" onchange={type => { if (type) addAndReveal(type); }}>
                {#snippet trigger()}<iconify-icon icon="mdi:plus"></iconify-icon><span class="dropdown-value">Add effect</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
              </SearchableDropdown>
            </div>
          </div>
        </Section>
      {/if}
    {/if}
  </div>
</section>

<style>
  .inspector { --curves-height: calc(6 * var(--toolbar-step) + var(--line-width)); }  /* six squares: a curve plot big enough to place points precisely */
  .scroll { flex: 1; min-height: var(--zero); overflow-y: auto; overflow-x: hidden; margin-top: calc(-1 * var(--line-width)); }  /* the first section's bar shares the pane bar's line */
  .head { z-index: calc(var(--sticky-layer) + 1); }  /* above the scrolled rows, whose cells (positioned, raised when hovered) would paint over its bottom line */
  .kind { padding: var(--zero); width: var(--toolbar-height); justify-content: center; flex: none; }
  .kind iconify-icon { transform: scale(var(--button-icon-scale)); }  /* same size as the section headers' button icons below it */
  .title { flex: 1; color: var(--text); font-size: var(--font-size-normal); padding-left: var(--zero); }
  .hint { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); line-height: 1.5; }
  .card { display: flex; flex-direction: column; margin-top: calc(-1 * var(--line-width)); }  /* each card's bar shares the line above it */
  .card.disabled .pgrid, .card.disabled .curves-box { opacity: var(--disabled-ink); }
  .effect-name { flex: 0 1 auto; min-width: var(--zero); overflow: hidden; color: var(--text); }
  .effect-name.selected { color: var(--accent); }
  .curves-box { height: var(--curves-height); margin-top: calc(-1 * var(--line-width)); }
  .add { margin-top: calc(-1 * var(--line-width)); }
  .add-slot { flex: 1; min-width: var(--zero); }
  .add-slot :global(.dd-trigger) { justify-content: flex-start; padding: var(--zero) var(--text-inset); }
</style>
