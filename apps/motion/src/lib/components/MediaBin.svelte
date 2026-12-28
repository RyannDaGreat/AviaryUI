<!--
  MediaBin: the library on the left of the Cut page. Tabs: the project's media, procedural scenes, synthesized music,
  title presets, effects and transitions. Drag any tile onto the timeline (README "Drag and drop"); double-click adds it
  at the playhead (effects and transitions go on the selected clip).
-->
<script>
  import {onMount} from "svelte";
  import {app, setStatus} from "../store.svelte.js";
  import {registerGroup} from "../commands.svelte.js";
  import * as actions from "../actions.js";
  import {importMediaCommand} from "../io/commands.js";
  import {pool} from "../engine/media.js";
  import {GENERATORS} from "../engine/generators.js";
  import {RECIPES} from "../engine/music.js";
  import {TITLE_PRESETS, defaultTitle, drawTitle} from "../engine/titles.js";
  import {EFFECTS} from "../engine/effects.js";
  import {TRANSITIONS} from "../engine/transitions.js";
  import {timecode, STILL_DURATION} from "../model/project.js";
  import {thumbnailFor, animateTile} from "./binThumbs.js";

  let {onrecord = () => {}} = $props();

  const TABS = [
    {id: "media", label: "Project media", icon: "mdi:folder-play-outline"},
    {id: "scenes", label: "Scenes", icon: "mdi:image-filter-hdr"},
    {id: "music", label: "Music", icon: "mdi:music"},
    {id: "titles", label: "Titles", icon: "mdi:format-title"},
    {id: "effects", label: "Effects", icon: "mdi:auto-fix"},
    {id: "transitions", label: "Transitions", icon: "mdi:transition"},
  ];
  const KIND_ICONS = {video: "mdi:filmstrip", audio: "mdi:waveform", image: "mdi:image-outline", generator: "mdi:image-filter-hdr", music: "mdi:music"};
  const PAYLOAD_TYPE = "application/x-pmotion";

  let tab = $state(new URLSearchParams(location.search).get("bin") ?? "scenes"), query = $state("");  // ?bin=<tab id> opens a tab (links, the audit)

  /** Pure function. Case-insensitive substring filter on `name`. @example matches({name: "Ocean sunset"}, "sun") // true */
  const matches = (item, text) => item.name.toLowerCase().includes(text.trim().toLowerCase());

  const mediaItems = $derived(Object.values(app.project.media).filter(media => matches(media, query)));
  const scenes = $derived(GENERATORS.filter(spec => matches(spec, query)));
  const music = $derived(RECIPES.filter(recipe => matches(recipe, query)));
  const titles = $derived(TITLE_PRESETS.filter(preset => matches(preset, query)));
  const effects = $derived(EFFECTS.filter(spec => matches(spec, query)));
  const transitions = $derived(TRANSITIONS.filter(spec => matches(spec, query)));
  const count = $derived({media: mediaItems, scenes, music, titles, effects, transitions}[tab].length);

  /** Command. Starts a drag carrying a library payload. */
  function dragstart(event, payload) {
    event.dataTransfer.setData(PAYLOAD_TYPE, JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "copy";
  }

  /**
   * Query. The track a double-clicked tile lands on: the lowest unlocked track of the kind with nothing in
   * [t, t + STILL_DURATION) (so a title goes above the shot it captions), else the top one of the kind (overwrite).
   */
  function freeTrack(kind) {
    const tracks = app.project.tracks.filter(track => track.kind === kind && !track.locked);
    const ordered = kind === "video" ? [...tracks].reverse() : tracks;  // video: bottom (V1) first; audio: A1 first
    const busy = track => Object.values(app.project.clips).some(clip => clip.trackId === track.id && clip.start < app.time + STILL_DURATION && clip.start + clip.duration > app.time);
    return (ordered.find(track => !busy(track)) ?? ordered.at(-1))?.id ?? null;
  }

  /** Command. Adds a clip payload at the playhead (double-click or Enter on a tile). */
  function place(payload, kind = "video") {
    try { actions.addFromPayload(payload, freeTrack(kind), app.time); }
    catch (error) { console.error(error); setStatus(error.message); }
  }

  /** Command. Applies an effect or transition to the selected clip. */
  function apply(kind, type) {
    const clipId = app.selection[0];
    if (!clipId) { setStatus("Select a clip first"); return; }
    if (kind === "effect") actions.addEffect(clipId, type); else actions.setTransition(clipId, type);
  }

  const SCENE_ICON = "mdi:image-filter-hdr";
  onMount(() => {
    const clips = (group, list, payloadOf, kind, fallback) => registerGroup(group, list.map(spec => ({id: `add-${payloadOf(spec).kind}-${spec.id}`, label: spec.name, icon: spec.icon ?? fallback, run: () => place(payloadOf(spec), kind)})));
    const onClip = (group, list, kind) => registerGroup(group, list.map(spec => ({id: `apply-${kind}-${spec.type}`, label: spec.name, icon: spec.icon, run: () => apply(kind, spec.type)})));
    const removers = [
      registerGroup("Library", [
        ...TABS.map(entry => ({id: `bin-${entry.id}`, label: `Show ${entry.label.toLowerCase()}`, icon: entry.icon, state: () => tab === entry.id ? "Active" : undefined, run: () => { tab = entry.id; }})),
        {id: "add-solid", label: "Add solid", icon: "mdi:square", run: () => place({kind: "solid"})},
        {id: "add-adjustment", label: "Add adjustment layer", icon: "mdi:layers-outline", run: () => place({kind: "adjustment"})},
      ]),
      clips("Add scene", GENERATORS, spec => ({kind: "generator", generator: spec.id}), "video", SCENE_ICON),
      clips("Add music", RECIPES, spec => ({kind: "music", recipe: spec.id}), "audio", "mdi:music"),
      clips("Add title", TITLE_PRESETS, spec => ({kind: "title", preset: spec.id}), "video", "mdi:format-title"),
      onClip("Add effect", EFFECTS, "effect"),
      onClip("Add transition", TRANSITIONS, "transition"),
    ];
    return () => removers.forEach(remove => remove());
  });

  /** Command. Keyboard on a tile: Enter places it. */
  const enter = run => event => { if (event.key === "Enter") { event.preventDefault(); run(); } };

  /** Svelte action. Paints a library thumbnail into a tile's canvas, and animates scene tiles while hovered. Command. */
  function thumb(canvas, spec) {
    let stop = () => {};
    const paint = async () => {
      const image = await thumbnailFor(spec);
      if (image) canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    paint();
    const enter = () => { if (spec.kind === "scene") stop = animateTile(canvas, spec.id); };
    const leave = () => { stop(); stop = () => {}; paint(); };
    const tile = canvas.closest(".tile");
    tile.addEventListener("pointerenter", enter);
    tile.addEventListener("pointerleave", leave);
    return {destroy() { stop(); tile.removeEventListener("pointerenter", enter); tile.removeEventListener("pointerleave", leave); }};
  }

  /** Svelte action. Draws a project media thumbnail: a frame for pictures, the waveform for sound. Command. */
  function mediaThumb(canvas, mediaId) {
    const draw = () => {
      const media = app.project.media[mediaId];
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!media) return;
      if (media.kind === "audio" || media.kind === "music") { drawPeaks(ctx, pool.peaks(mediaId), canvas.width, canvas.height); return; }
      const image = pool.thumbnail(mediaId, media.duration ? media.duration / 2 : 1);
      if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    };
    const effect = $effect.root(() => { $effect(() => { void pool.version; draw(); }); });
    return {destroy: effect};
  }

  /** Command. Draws a coarse waveform across a canvas, in the accent colour. */
  function drawPeaks(ctx, peaks, width, height) {
    if (!peaks) return;
    const level = peaks.levels[0];
    ctx.fillStyle = getComputedStyle(ctx.canvas).color;
    const n = level.min.length;
    for (let x = 0; x < width; x++) {
      const i = Math.floor(x / width * n);
      const top = (0.5 - level.max[i] / 2) * height, bottom = (0.5 - level.min[i] / 2) * height;
      ctx.fillRect(x, top, 1, Math.max(1, bottom - top));
    }
  }

</script>

<section class="pane bin" aria-label="Library">
  <div class="theme-toolbar" role="tablist" aria-label="Library tabs">
    {#each TABS as entry}
      <button class="icon-button theme-control theme-tab" class:active={tab === entry.id} type="button" role="tab" aria-selected={tab === entry.id} aria-label={entry.label} onclick={() => tab = entry.id}><iconify-icon icon={entry.icon}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
  </div>
  <div class="theme-toolbar" aria-label="Library search">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find in {TABS.find(entry => entry.id === tab).label.toLowerCase()}" aria-label="Find in library" bind:value={query} /></label>
    <span class="bar-readout joined-control sq-2" aria-label="Items shown">{count}</span>
  </div>
  {#if tab === "media"}
    <div class="theme-toolbar" aria-label="Media actions">
      <button class="icon-button theme-control" type="button" aria-label="Import media" title="Import (Ctrl+I)" onclick={() => importMediaCommand().catch(error => setStatus(error.message))}><iconify-icon icon="mdi:import"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Record webcam" onclick={onrecord}><iconify-icon icon="mdi:webcam"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Add solid" draggable="true" ondragstart={event => dragstart(event, {kind: "solid"})} onclick={() => place({kind: "solid"})}><iconify-icon icon="mdi:square"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Add adjustment layer" draggable="true" ondragstart={event => dragstart(event, {kind: "adjustment"})} onclick={() => place({kind: "adjustment"})}><iconify-icon icon="mdi:layers-outline"></iconify-icon></button>
      <div class="bar-fill"></div>
    </div>
  {/if}

  <div class="scroll">
    {#if tab === "media"}
      {#if mediaItems.length}
        <div class="tiles">
          {#each mediaItems as media (media.id)}
            <div class="tile" role="button" tabindex="0" draggable="true" aria-label={media.name} ondragstart={event => dragstart(event, {kind: "media", mediaId: media.id})}
              ondblclick={() => place({kind: "media", mediaId: media.id}, media.kind === "audio" || media.kind === "music" ? "audio" : "video")} onkeydown={enter(() => place({kind: "media", mediaId: media.id}, media.kind === "audio" || media.kind === "music" ? "audio" : "video"))}>
              <span class="picture"><canvas width="160" height="90" use:mediaThumb={media.id}></canvas><iconify-icon class="kind" icon={KIND_ICONS[media.kind]}></iconify-icon>{#if media.duration}<span class="badge">{timecode(media.duration, app.project.fps).slice(3)}</span>{/if}</span>
              <span class="name">{media.name}</span>
            </div>
          {/each}
        </div>
      {:else}
        <p class="empty">{query ? "Nothing matches." : "No media yet. Import files, drop them here, or record the webcam."}</p>
      {/if}
    {:else if tab === "scenes"}
      <div class="tiles">
        {#each scenes as spec (spec.id)}
          <div class="tile" role="button" tabindex="0" draggable="true" aria-label={spec.name} ondragstart={event => dragstart(event, {kind: "generator", generator: spec.id})} ondblclick={() => place({kind: "generator", generator: spec.id})} onkeydown={enter(() => place({kind: "generator", generator: spec.id}))}>
            <span class="picture"><canvas width="160" height="90" use:thumb={{kind: "scene", id: spec.id}}></canvas></span>
            <span class="name">{spec.name}</span>
          </div>
        {/each}
      </div>
    {:else if tab === "music"}
      <div class="rows">
        {#each music as recipe (recipe.id)}
          <div class="row" role="button" tabindex="0" draggable="true" aria-label={recipe.name} ondragstart={event => dragstart(event, {kind: "music", recipe: recipe.id})} ondblclick={() => place({kind: "music", recipe: recipe.id}, "audio")} onkeydown={enter(() => place({kind: "music", recipe: recipe.id}, "audio"))}>
            <iconify-icon icon={recipe.icon ?? "mdi:music"}></iconify-icon><span class="name">{recipe.name}</span><span class="meta">{recipe.defaultBpm} bpm · {Math.round(recipe.defaultDuration)} s</span>
          </div>
        {/each}
      </div>
    {:else if tab === "titles"}
      <div class="tiles">
        {#each titles as preset (preset.id)}
          <div class="tile" role="button" tabindex="0" draggable="true" aria-label={preset.name} ondragstart={event => dragstart(event, {kind: "title", preset: preset.id})} ondblclick={() => place({kind: "title", preset: preset.id})} onkeydown={enter(() => place({kind: "title", preset: preset.id}))}>
            <span class="picture title-picture"><canvas width="320" height="180" use:thumb={{kind: "title", id: preset.id}}></canvas></span>
            <span class="name">{preset.name}</span>
          </div>
        {/each}
      </div>
    {:else if tab === "effects"}
      <div class="rows">
        {#each effects as spec (spec.type)}
          <div class="row" role="button" tabindex="0" draggable="true" aria-label={spec.name} ondragstart={event => dragstart(event, {kind: "effect", type: spec.type})} ondblclick={() => apply("effect", spec.type)} onkeydown={enter(() => apply("effect", spec.type))}>
            <iconify-icon icon={spec.icon}></iconify-icon><span class="name">{spec.name}</span>
          </div>
        {/each}
      </div>
    {:else}
      <div class="rows">
        {#each transitions as spec (spec.type)}
          <div class="row" role="button" tabindex="0" draggable="true" aria-label={spec.name} ondragstart={event => dragstart(event, {kind: "transition", type: spec.type})} ondblclick={() => apply("transition", spec.type)} onkeydown={enter(() => apply("transition", spec.type))}>
            <iconify-icon icon={spec.icon}></iconify-icon><span class="name">{spec.name}</span>
          </div>
        {/each}
      </div>
    {/if}
  </div>
  <div class="hint bar-text">{tab === "effects" || tab === "transitions" ? "Drag onto a clip, or double-click for the selected clip" : "Drag to the timeline, or double-click to add at the playhead"}</div>
</section>

<style>
  .bin {
    --tile-min: calc(3 * var(--toolbar-height));  /* tiles reflow at three squares wide: two columns in a narrow bin */
    --tile-gap: var(--space-small);
    --badge-pad: calc(var(--space-small) / 2);
    --badge-ink: #ffffff; --badge-plate: #000000a6;  /* timecode badge over any picture */
  }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; margin-top: calc(-1 * var(--line-width)); border-top: var(--line-width) solid var(--line); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--tile-min), 1fr)); gap: var(--tile-gap); padding: var(--tile-gap); }
  .tile { display: flex; flex-direction: column; gap: var(--badge-pad); cursor: grab; outline: none; color: var(--muted); }
  .picture { position: relative; display: block; aspect-ratio: 16 / 9; background: var(--canvas); border: var(--line-width) solid var(--line); overflow: hidden; color: var(--accent); }
  .title-picture { background: var(--canvas); }
  .picture canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); }
  .tile:is(:hover, :focus) .picture { border-color: var(--strong-line); }
  .tile:is(:hover, :focus) { color: var(--text); }
  .kind { position: absolute; left: var(--badge-pad); top: var(--badge-pad); color: var(--badge-ink); filter: drop-shadow(0 0 var(--line-width) var(--badge-plate)); }
  .badge { position: absolute; right: var(--badge-pad); bottom: var(--badge-pad); padding: var(--zero) var(--badge-pad); background: var(--badge-plate); color: var(--badge-ink); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .name { font-size: var(--font-size-small); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rows { list-style: none; margin: var(--zero); padding: var(--zero); }
  .row { display: grid; grid-template-columns: var(--toolbar-height) 1fr auto; align-items: center; height: var(--row-height); padding-right: var(--text-inset); border-bottom: var(--line-width) solid var(--line); cursor: grab; outline: none; }
  .row iconify-icon { justify-self: center; color: var(--muted); }
  .row .name { font-size: var(--font-size-normal); color: var(--text); }
  .row .meta { color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .row:is(:hover, :focus) { background: var(--hover); }
  .row:is(:hover, :focus) iconify-icon { color: var(--accent); }
  .empty { margin: var(--zero); padding: var(--space-large); color: var(--muted); }
  .hint { flex: none; height: var(--row-height); border-top: var(--line-width) solid var(--line); background: var(--panel); }
</style>
