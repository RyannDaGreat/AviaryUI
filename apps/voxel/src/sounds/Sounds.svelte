<!-- The sound listing page (sounds.html): every sound effect and SADOS clip of Penguin Voxel with where the game plays it. -->
<script>
  import listing from "virtual:sound-listing";
  import {createPlayer, DEFAULT_GAP_SECONDS} from "./player.js";
  import {loadMarks, saveMarks} from "./marks.js";
  import {filterRows, groupRows, groupCounts, markedText, staleMarks, hitPlace, hitSummary, VOICE_GROUP, VISIBLE_HITS, THEME_KEY} from "./view.js";

  const PITCH_RANGE = 24;   // semitones either way: two octaves
  const VOLUME_MAX = 2;     // the master limiter catches the peaks above 1
  const GAP_MAX = 5;        // seconds
  const SLIDER_STEP = {pitch: 1, volume: 0.05, gap: 0.1};
  /** Browser storage behind a wrapper: reading `localStorage` itself can throw, and loadMarks / saveMarks report that. */
  const storage = {getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value)};

  const player = createPlayer();
  const soundRows = listing.sounds.map(s => ({...s, kind: "sound"}));
  const clipRows = listing.clips.map(c => ({...c, kind: "clip", name: c.id, group: VOICE_GROUP, source: "recorded"}));
  const allRows = [...soundRows, ...clipRows];
  const stored = loadMarks(storage);

  let query = $state(""), group = $state(null);
  let semitones = $state(0), volume = $state(1), gap = $state(DEFAULT_GAP_SECONDS);
  let marks = $state(stored.marks);
  let opened = $state(new Set());           // rows whose contexts are all shown
  let status = $state(stored.error ?? "Click Play on a sound. The first click starts the audio.");
  let current = $state(null);               // name of the row being played
  let listStop = null;                      // {stopped} of the running "Play all", or null
  let copyText = $state(null);              // text to select by hand when the clipboard is not available
  let theme = $state(document.documentElement.dataset.theme);

  const shown = $derived(filterRows(allRows, {query, group}));
  const sections = $derived(groupRows(shown));
  const chips = $derived(groupCounts(allRows));
  const marked = $derived(allRows.filter(r => marks.has(r.name)).length);
  const stale = staleMarks(listing, stored.marks);  // marks saved by an earlier visit

  /** Command. Says something in the status line. */
  const say = text => { status = text; };

  /** Command. Plays one row (a sound or a clip) and reports it. */
  async function play(row) {
    stopList();
    current = row.name;
    try {
      const result = row.kind === "clip" ? await player.playClip(row, {volume}) : player.playSound(row.name, {semitones, volume});
      say(result.message);
    } catch (err) {
      console.error(err);
      say(`Error: ${err.message}`);
    }
  }

  /** Command. Plays a list of rows in order, with the gap between them. */
  async function playAll(label, rows) {
    stopList();
    const signal = {stopped: false};
    listStop = signal;
    try {
      const count = await player.playList(rows, {
        semitones, volume, gap,
        onItem: (item, result) => { current = item?.name ?? null; say(result.ok ? `${label}: ${result.message}` : result.message); },
      }, signal);
      if (!signal.stopped) say(`${label}: played ${count} of ${rows.length}.`);
    } catch (err) {
      console.error(err);
      say(`Error: ${err.message}`);
    } finally {
      if (listStop === signal) listStop = null;
      current = null;
    }
  }

  /** Command. Ends a running "Play all". */
  function stopList() { if (listStop) { listStop.stopped = true; listStop = null; } }

  /** Command. The Stop button: ends "Play all" and silences everything this page started. */
  function stop() { stopList(); player.stopAll(); current = null; say("Stopped."); }

  /** Command. Marks or unmarks a row and saves the marks. */
  function toggleMark(name) {
    const next = new Set(marks);
    if (!next.delete(name)) next.add(name);
    marks = next;
    const error = saveMarks(storage, marks);
    if (error) say(error);
  }

  /** Command. Opens or closes all the contexts of a row. */
  function toggleOpen(name) {
    const next = new Set(opened);
    if (!next.delete(name)) next.add(name);
    opened = next;
  }

  /**
   * Command (async). Writes text to the clipboard. The clipboard API only exists on https and localhost; on plain http a hidden text field
   * and the older copy command do it (both need the click that called us).
   *
   * @param {string} text
   */
  async function writeClipboard(text) {
    if (navigator.clipboard) { await navigator.clipboard.writeText(text); return; }
    const field = document.createElement("textarea");
    field.value = text;
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("the browser refused to copy");
  }

  /** Command. Puts the marked names on the clipboard; when the browser refuses, shows the text to copy by hand. */
  async function copyMarked() {
    const text = markedText(listing, marks);
    if (!text) { say("Nothing is marked yet. Press the heart on a sound."); return; }
    try {
      await writeClipboard(text);
      copyText = null;
      say(`Copied ${marked} marked ${marked === 1 ? "name" : "names"}.`);
    } catch (err) {
      console.error("Sound listing: copy failed", err);
      copyText = text;
      say(`Could not copy (${err.message}). The text is below: select it and copy.`);
    }
  }

  /** Command. Switches between the dark and the light theme. */
  function toggleTheme() {
    theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (err) { console.error("Sound listing: the theme could not be saved", err); say(`Theme not saved: ${err.message}`); }
  }

  /** Command. Escape stops; "/" jumps to the search field. */
  function onKey(event) {
    if (event.key === "Escape") stop();
    else if (event.key === "/" && event.target.tagName !== "INPUT") { event.preventDefault(); document.getElementById("search").focus(); }
  }

  /** Query. The mark button's label for a row. */
  const markLabel = row => `${marks.has(row.name) ? "Unmark" : "Mark"} ${row.name}`;
</script>

<svelte:window onpointerdown={() => player.unlock()} onkeydown={onKey} />

<div class="listing">
  <header class="listing-head">
    <div class="theme-toolbar framed" aria-label="Sound listing">
      <span class="bar-label">Sound listing</span>
      <label class="bar-field"><input id="search" type="search" placeholder="Search names, groups, files, functions (press /)" aria-label="Search" bind:value={query} /></label>
      <button class="theme-control" type="button" title="Stop everything (Escape)" onclick={stop}><iconify-icon icon="mdi:stop"></iconify-icon>Stop</button>
      <button class="theme-control" type="button" title="Copy the names you marked" onclick={copyMarked}><iconify-icon icon="mdi:content-copy"></iconify-icon>Copy marked ({marked})</button>
      <button class="theme-control sq-1" type="button" aria-label="Dark or light" title="Dark or light" onclick={toggleTheme}><iconify-icon icon="mdi:theme-light-dark"></iconify-icon></button>
    </div>
    <div class="theme-toolbar framed sliders" aria-label="Playback">
      <label class="slider-cell"><span class="bar-label">Pitch</span><input type="range" min={-PITCH_RANGE} max={PITCH_RANGE} step={SLIDER_STEP.pitch} bind:value={semitones} aria-label="Pitch in semitones" /><span class="bar-readout">{semitones > 0 ? "+" : ""}{semitones}</span></label>
      <label class="slider-cell"><span class="bar-label">Volume</span><input type="range" min="0" max={VOLUME_MAX} step={SLIDER_STEP.volume} bind:value={volume} aria-label="Volume" /><span class="bar-readout">{Math.round(volume * 100)}%</span></label>
      <label class="slider-cell"><span class="bar-label">Gap</span><input type="range" min="0" max={GAP_MAX} step={SLIDER_STEP.gap} bind:value={gap} aria-label="Gap between sounds in Play all" /><span class="bar-readout">{gap.toFixed(1)} s</span></label>
    </div>
    <div class="status" role="status" aria-live="polite" id="status">{status}</div>
  </header>

  <main class="listing-body">
    <p class="intro">{listing.summary.sounds} sounds and {listing.summary.clips} voice clips. {listing.summary.withCallSite} sounds have a call site in the code ({listing.summary.withCallOrTemplate} of them a direct call or a name pattern; the rest only appear in data tables), {listing.summary.withoutCallSite} have none (data driven, or unused). A heart marks a sound; Copy marked gives the list to paste as feedback.{#if stale.length} {stale.length} saved marks are for names that no longer exist: {stale.join(", ")}.{/if}</p>

    <div class="joined-controls wrap chips" role="group" aria-label="Groups">
      <button class="theme-control" class:active={group === null} aria-pressed={group === null} type="button" onclick={() => group = null}>All ({allRows.length})</button>
      {#each chips as chip}
        <button class="theme-control" class:active={group === chip.group} aria-pressed={group === chip.group} type="button" onclick={() => group = group === chip.group ? null : chip.group}>{chip.group} ({chip.count})</button>
      {/each}
    </div>

    {#if copyText !== null}<textarea class="copy-box" readonly rows="6" aria-label="Marked names" onfocus={e => e.currentTarget.select()}>{copyText}</textarea>{/if}

    {#each sections as section (section.group)}
      <section class="group" aria-label={section.group}>
        <div class="theme-toolbar framed group-title">
          <span class="bar-label group-name">{section.group}</span>
          <span class="bar-text">{section.rows.length} shown</span>
          <span class="bar-fill"></span>
          <button class="theme-control" type="button" title="Play every sound shown in this group, one after another" onclick={() => playAll(section.group, section.rows)}><iconify-icon icon="mdi:play"></iconify-icon>Play all in this group</button>
        </div>
        <ul class="rows">
          {#each section.rows as row (row.name)}
            <li class="row" class:playing={current === row.name} data-name={row.name}>
              <button class="theme-control play" type="button" aria-label={`Play ${row.name}`} title={`Play ${row.name}`} onclick={() => play(row)}><iconify-icon icon="mdi:play"></iconify-icon></button>
              <button class="theme-control mark" class:active={marks.has(row.name)} type="button" aria-pressed={marks.has(row.name)} aria-label={markLabel(row)} title={markLabel(row)} onclick={() => toggleMark(row.name)}><iconify-icon icon={marks.has(row.name) ? "mdi:heart" : "mdi:heart-outline"}></iconify-icon></button>
              <div class="main">
                <div class="title">
                  <code class="name">{row.name}</code>
                  {#if row.kind === "sound"}<span class="badge" data-source={row.source}>{row.source}</span>{:else}<span class="badge" data-source="recorded">{row.seconds?.toFixed(1)} s</span>{/if}
                </div>
                {#if row.kind === "clip"}<div class="quote">{row.text}</div><div class="context">{row.context}</div>{/if}
                <div class="context summary">{hitSummary(row.hits)}</div>
                {#each row.hits.slice(0, opened.has(row.name) ? row.hits.length : VISIBLE_HITS) as hit}
                  <div class="hit"><span class="hit-kind" data-kind={hit.kind} title={hit.kind === "template" ? `matched by the pattern ${hit.via}` : hit.kind === "data" ? "the name is quoted in data, not necessarily played here" : `called through ${hit.via}`}>{hit.kind}</span><span class="hit-place">{hitPlace(hit)}</span><code class="hit-text" title={hit.text}>{hit.text}</code></div>
                {/each}
                {#if row.hits.length > VISIBLE_HITS}
                  <button class="more" type="button" aria-expanded={opened.has(row.name)} onclick={() => toggleOpen(row.name)}><iconify-icon icon={opened.has(row.name) ? "mdi:chevron-down" : "mdi:chevron-right"}></iconify-icon>{opened.has(row.name) ? "Show fewer" : `Show all ${row.hits.length} contexts`}</button>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      </section>
    {:else}
      <p class="intro">Nothing matches.</p>
    {/each}
  </main>
</div>
