<!--
  Tune Player: plays the synthesized .tune songs (engine.js) with a glowing display, a visualizer (spectrum bars,
  oscilloscope or aurora), seek and volume sliders, transport buttons and a playlist of the tunes in the folder.
-->
<script>
  import {untrack, onDestroy} from "svelte";
  import {TuneEngine} from "./engine.js";
  import {parseTune, clock, stepSeconds} from "./tune.js";
  import {joinPath, dirname, basename, stem, fileType} from "../../os/vfs.js";

  let {os, win} = $props();

  const MUSIC = "/Music";
  const STYLES = [{id: "bars", label: "&Spectrum Bars"}, {id: "scope", label: "&Oscilloscope"}, {id: "aurora", label: "&Aurora"}];
  const BAR_COUNT = 24;
  const GLYPHS = {  // 9x9 pixel transport glyphs (SVG paths on a 9-unit grid), drawn in the button's text colour
    prev: "M1 1h2v7H1zM8 1v7L3 4.5z", play: "M2 1l6 3.5L2 8z", pause: "M2 1h2v7H2zM5 1h2v7H5z", stop: "M1.5 1.5h6v6h-6z",
    next: "M6 1h2v7H6zM1 1v7l5-3.5z", repeat: "M1 4V2h6V1l2 2-2 2V4H3v1H1zM8 5v2H2v1L0 6l2-2v1h4V5z", volume: "M1 3h2l3-2v7L3 6H1z",
  };

  const engine = new TuneEngine();
  let path = $state(null);
  let tune = $state(null);
  let playing = $state(false);
  let position = $state(0);
  let step = $state(0);
  let volume = $state(0.8);
  let loop = $state(false);
  let style = $state("bars");
  let showList = $state(true);
  let canvas = $state();
  let frame = null;

  const folder = $derived(path ? dirname(path) : MUSIC);
  const playlist = $derived(os.fs.exists(folder) ? os.fs.list(folder).filter(node => fileType(node) === "tune").map(node => joinPath(folder, node.name)) : []);
  const status = $derived(!tune ? "No tune" : playing ? "Playing" : position > 0 ? "Paused" : "Stopped");

  /** Command. Loads a tune file; shows an error box for a score that does not parse. Returns true if loaded. */
  function load(next) {
    let parsed;
    try {
      parsed = parseTune(os.fs.readText(next));
    } catch (error) {
      os.alert({title: os.appName("player"), message: `${basename(next)} cannot be played.\n\n${error.message}`, icon: "error", owner: win});
      return false;
    }
    engine.load(parsed);
    tune = parsed; path = next; playing = false; position = 0; step = 0;
    os.setTitle(win, `${parsed.title} - ${os.appName("player")}`);
    return true;
  }

  /** Command. Plays or pauses. */
  function toggle() {
    if (!tune) return openTune();
    if (playing) { engine.pause(); playing = false; } else { engine.play(); playing = true; }
  }

  /** Command. Stops and rewinds. */
  function stop() { engine.stop(); playing = false; position = 0; step = 0; }

  /** Command. Moves through the playlist (wrapping) and plays. */
  function skipBy(delta) {
    if (!playlist.length) return;
    const index = (playlist.indexOf(path) + delta + playlist.length) % playlist.length;
    if (load(playlist[index])) toggle();
  }

  /** Command. Picks a tune with the file dialog and plays it. */
  async function openTune() {
    const chosen = await os.pickFile({mode: "open", types: ["tune"], dir: folder, owner: win});
    if (chosen && load(chosen)) toggle();
  }

  engine.onend = () => {
    playing = false;
    if (playlist.length > 1) skipBy(1);
  };
  engine.onstep = at => { step = at; };
  $effect(() => { engine.volume = volume; });
  $effect(() => { engine.loop = loop; });

  untrack(() => {
    const first = win.args.path ?? playlist[0];
    if (first && load(first) && win.args.path) toggle();
  });

  /** Command. Draws one visualizer frame and the time readout. */
  function draw() {
    frame = requestAnimationFrame(draw);
    position = engine.position;
    if (!canvas) return;
    const g = canvas.getContext("2d"), {width: w, height: h} = canvas;
    const analyser = engine.analyser;
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    if (style === "scope") {
      const data = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(data);
      g.strokeStyle = "#39ff6a"; g.lineWidth = 2; g.beginPath();
      data.forEach((v, i) => { const x = i / data.length * w, y = v / 255 * h; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
      return;
    }
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    if (style === "bars") {
      const barW = w / BAR_COUNT;
      for (let i = 0; i < BAR_COUNT; i++) {
        const value = data[Math.floor(i ** 1.4 * 0.9)] / 255, segments = Math.round(value * 12);
        for (let s = 0; s < segments; s++) {
          g.fillStyle = s > 9 ? "#ff4040" : s > 6 ? "#ffd040" : "#39ff6a";
          g.fillRect(i * barW + 1, h - (s + 1) * (h / 12), barW - 2, h / 12 - 2);
        }
      }
      return;
    }
    const t = performance.now() / 1000;  // aurora: soft ribbons whose height follows the music
    for (let band = 0; band < 3; band++) {
      const energy = data.slice(band * 20, band * 20 + 20).reduce((a, b) => a + b, 0) / 20 / 255;
      g.fillStyle = [`hsla(140, 90%, 60%, 0.5)`, `hsla(190, 90%, 60%, 0.45)`, `hsla(280, 80%, 65%, 0.4)`][band];
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) g.lineTo(x, h * 0.75 - energy * h * 0.7 * (0.6 + 0.4 * Math.sin(x / 30 + t * (1 + band) + band)));
      g.lineTo(w, h); g.fill();
    }
  }
  frame = requestAnimationFrame(draw);
  onDestroy(() => { cancelAnimationFrame(frame); engine.dispose(); });

  $effect(() => {
    os.setMenus(win, [
      {label: "&File", items: [
        {label: "&Open...", shortcut: "Ctrl+O", action: openTune},
        {label: "&Edit Score in " + os.appName("jotter"), disabled: !path, action: () => os.launch("jotter", {path})},
        {sep: true},
        {label: "E&xit", action: () => os.close(win.id)},
      ]},
      {label: "&Play", items: [
        {label: playing ? "&Pause" : "&Play", shortcut: "Ctrl+P", action: toggle},
        {label: "&Stop", shortcut: "Ctrl+.", action: stop},
        {label: "P&revious Tune", shortcut: "Ctrl+B", action: () => skipBy(-1)},
        {label: "&Next Tune", shortcut: "Ctrl+F", action: () => skipBy(1)},
        {sep: true},
        {label: "Re&peat", checked: loop, action: () => loop = !loop},
      ]},
      {label: "&View", items: [
        ...STYLES.map(each => ({label: each.label, radio: true, checked: style === each.id, action: () => style = each.id})),
        {sep: true},
        {label: "Play&list", checked: showList, action: () => showList = !showList},
      ]},
      {label: "&Help", items: [{label: "&About Tune Player", action: () => os.alert({title: "About Tune Player", owner: win,
        message: "Tune Player\nPlays .tune scores with a built-in synthesizer.\nOpen a score in " + os.appName("jotter") + " to change the notes."})}]},
    ]);
  });
</script>

{#snippet glyph(name)}<svg class="glyph" viewBox="0 0 9 9" aria-hidden="true"><path d={GLYPHS[name]} fill="currentColor" /></svg>{/snippet}

<div class="player">
  <div class="screen r-sunken">
    <canvas class="viz" width="240" height="72" bind:this={canvas} aria-label="Visualizer"></canvas>
    <div class="readout">
      <div class="title">{tune?.title ?? "Insert a tune"}</div>
      <div class="time">{clock(position)} / {clock(engine.duration)}</div>
      <div class="meta">{status}{tune ? ` · ${tune.tempo} BPM · bar ${Math.floor(step / tune.steps / 4) + 1}` : ""}</div>
    </div>
  </div>
  <input class="r-slider seek" type="range" min="0" max={engine.duration || 1} step="0.1" value={position} aria-label="Position"
    disabled={!tune} oninput={event => { engine.seek(Number(event.currentTarget.value)); }} />
  <div class="transport">
    <button type="button" class="r-btn" data-tip="Previous" aria-label="Previous" onclick={() => skipBy(-1)}>{@render glyph("prev")}</button>
    <button type="button" class={["r-btn", "main", {on: playing}]} data-tip={playing ? "Pause" : "Play"} aria-label={playing ? "Pause" : "Play"} onclick={toggle}>{@render glyph(playing ? "pause" : "play")}</button>
    <button type="button" class="r-btn" data-tip="Stop" aria-label="Stop" onclick={stop}>{@render glyph("stop")}</button>
    <button type="button" class="r-btn" data-tip="Next" aria-label="Next" onclick={() => skipBy(1)}>{@render glyph("next")}</button>
    <button type="button" class={["r-btn", {on: loop}]} data-tip="Repeat" aria-label="Repeat" aria-pressed={loop} onclick={() => loop = !loop}>{@render glyph("repeat")}</button>
    <span class="fill"></span>
    <span class="vol-label" aria-hidden="true">{@render glyph("volume")}</span>
    <input class="r-slider volume" type="range" min="0" max="1" step="0.01" bind:value={volume} aria-label="Volume" />
  </div>
  {#if showList}
    <div class="r-list list" role="listbox" aria-label="Playlist">
      {#each playlist as item (item)}
        <div class={["r-item", "entry", {sel: item === path}]} role="option" tabindex="-1" aria-selected={item === path}
          ondblclick={() => { if (load(item)) toggle(); }} onclick={() => { if (item !== path && !playing) load(item); }}
          onkeydown={event => { if (event.key === "Enter" && load(item)) toggle(); }}>
          <img src={os.icon("doc-tune", 16)} alt="" /><span>{stem(basename(item))}</span>
        </div>
      {:else}
        <div class="empty">No tunes in {os.fs.display(folder)}</div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .player {
    --pad: 6px; --gap: 6px; --lcd: #001a0a; --lcd-ink: #39ff6a; --lcd-dim: #1f9a40; --button: 32px; --volume-w: 80px;
    --title-size: 1.25em; --glyph: 9px;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad); height: 100%; background: var(--r-face);
  }
  .screen { display: flex; gap: var(--gap); padding: var(--pad); background: var(--lcd); flex: none; }
  .viz { width: 50%; height: auto; aspect-ratio: 240 / 72; image-rendering: pixelated; background: #000; }
  .readout { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; color: var(--lcd-ink); font-family: var(--r-font-mono); }
  .title { font-size: var(--title-size); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .time { font-size: var(--title-size); }
  .meta { color: var(--lcd-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .seek { width: 100%; flex: none; }
  .transport { display: flex; align-items: center; gap: var(--gap); flex: none; }
  .transport .r-btn { width: var(--button); min-width: var(--button); padding: 0; }
  .fill { flex: 1; }
  .glyph { width: var(--glyph); height: var(--glyph); display: block; margin: auto; shape-rendering: crispEdges; }
  .volume { width: var(--volume-w); }
  .list { flex: 1; min-height: 0; }
  .entry { display: flex; align-items: center; gap: var(--gap); }
  .entry img { image-rendering: pixelated; }
  .empty { padding: var(--pad); opacity: 0.7; }
</style>
