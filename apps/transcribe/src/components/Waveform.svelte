<!--
  Waveform: the zoomable time strip of the open recording. Navigator (with an overview) on top, then the time ruler, the
  waveform (one viewport-sized canvas), and the word lane. Click or drag the ruler or waveform to scrub; click a word to
  seek to it. Shows transcription progress as tinted chunks. Fills its positioned parent.
  The host's pane edges and the bar below close the outer lines: this component draws only its inner separators.
  Instance methods for the transport bar: zoomIn(), zoomOut(), fit().
-->
<script module>
  import { formatClock } from "../lib/transcript.js";

  // Nice ruler intervals in seconds; past the last one, hours double.
  const TICK_INTERVALS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  const LABEL_SPACING_PX = 72;  // room for an "H:MM:SS" label in the small code font plus a gap before the next one
  const MINOR_SPACING_PX = 8;  // minor ticks closer than this read as a grey bar, not as ticks
  const PAGE_TRIGGER = 0.85;  // follow mode turns the page when the playhead passes this fraction of the view
  const PAGE_LANDING = 0.15;  // ...and puts the playhead here, leaving most of the view for what comes next

  /**
   * Pure function. Ruler intervals for a zoom: labelled major ticks at least LABEL_SPACING_PX apart, and the smallest
   * nice interval dividing them that is at least MINOR_SPACING_PX apart (equal to major when none fits).
   *
   * @param {number} pixelsPerSecond - Current zoom
   * @returns {{major: number, minor: number}} Seconds
   *
   * @example tickIntervals(100) // {major: 1, minor: 0.1}   (100 px per second)
   * @example tickIntervals(2) // {major: 60, minor: 5}       (a long recording at fit)
   */
  export function tickIntervals(pixelsPerSecond) {
    let major = TICK_INTERVALS.find(interval => interval * pixelsPerSecond >= LABEL_SPACING_PX);
    if (major === undefined) {
      major = TICK_INTERVALS.at(-1);
      while (major * pixelsPerSecond < LABEL_SPACING_PX) major *= 2;
    }
    const divides = interval => Math.abs(major / interval - Math.round(major / interval)) < 1e-9;
    const minor = TICK_INTERVALS.find(interval => interval < major && divides(interval) && interval * pixelsPerSecond >= MINOR_SPACING_PX);
    return { major, minor: minor ?? major };
  }

  /**
   * Pure function. Multiples of an interval inside [start, end], never negative. Built from integer counts, so no
   * floating-point drift accumulates.
   *
   * @param {number} start - Seconds
   * @param {number} end - Seconds
   * @param {number} interval - Seconds
   * @returns {number[]} Seconds
   *
   * @example tickTimes(1.2, 3.1, 0.5) // [1.5, 2, 2.5, 3]
   * @example tickTimes(-2, 1, 1) // [0, 1]
   */
  export function tickTimes(start, end, interval) {
    const times = [];
    for (let k = Math.max(0, Math.ceil(start / interval - 1e-9)); k * interval <= end; k++) times.push(k * interval);
    return times;
  }

  /**
   * Pure function. Ruler label: "M:SS" (or "H:MM:SS"), with as many decimals as the interval needs.
   *
   * @param {number} seconds - Tick time
   * @param {number} interval - Major tick interval in seconds
   * @returns {string}
   *
   * @example rulerLabel(65, 5) // "1:05"
   * @example rulerLabel(65.5, 0.5) // "1:05.5"
   * @example rulerLabel(2.04, 0.02) // "0:02.04"
   */
  export function rulerLabel(seconds, interval) {
    const decimals = interval >= 1 ? 0 : Math.ceil(-Math.log10(interval) - 1e-9);
    if (!decimals) return formatClock(Math.round(seconds));
    const scaled = Math.round(seconds * 10 ** decimals);
    const fraction = String(scaled % 10 ** decimals).padStart(decimals, "0");
    return `${formatClock(Math.floor(scaled / 10 ** decimals))}.${fraction}`;
  }

  /**
   * Pure function. Index range [first, last) of items (sorted by start) that may overlap [start, end].
   *
   * @param {{start: number, end: number}[]} items - Sorted by start
   * @param {number} start - Seconds
   * @param {number} end - Seconds
   * @returns {{first: number, last: number}}
   *
   * @example visibleRange([{start: 0, end: 1}, {start: 1, end: 2}, {start: 2, end: 3}, {start: 3, end: 4}], 1.5, 2.5) // {first: 1, last: 3}
   */
  export function visibleRange(items, start, end) {
    const upperBound = time => {
      let lo = 0, hi = items.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (items[mid].start <= time) lo = mid + 1; else hi = mid; }
      return lo;
    };
    return { first: Math.max(0, upperBound(start) - 1), last: upperBound(end) };
  }

  /**
   * Pure function. Whole-pixel box of a time span in viewport coordinates. Rounding both ends (not the width) makes
   * neighbours meet on the same pixel column, so their borders overlap into one line.
   *
   * @param {number} start - Seconds
   * @param {number} end - Seconds
   * @param {number} pixelsPerSecond - Zoom
   * @param {number} scrollLeft - Viewport offset in CSS px
   * @returns {{left: number, width: number}} CSS px
   *
   * @example spanBox(1.2, 1.5, 100, 50) // {left: 70, width: 30}
   */
  export function spanBox(start, end, pixelsPerSecond, scrollLeft) {
    const left = Math.round(start * pixelsPerSecond - scrollLeft);
    return { left, width: Math.round(end * pixelsPerSecond - scrollLeft) - left };
  }

  /**
   * Pure function. Follow-mode paging: a new scroll offset when the playhead left the view or passed PAGE_TRIGGER of it
   * (it lands at PAGE_LANDING), otherwise null.
   *
   * @param {number} playheadX - Playhead in extent px
   * @param {number} scrollLeft - Current offset
   * @param {number} viewWidth - Viewport width
   * @returns {number|null}
   *
   * @example pageScroll(900, 0, 1000) // 750   (passed 85%: the playhead moves to 15%)
   * @example pageScroll(400, 0, 1000) // null
   */
  export function pageScroll(playheadX, scrollLeft, viewWidth) {
    const inView = playheadX >= scrollLeft && playheadX <= scrollLeft + PAGE_TRIGGER * viewWidth;
    return inView ? null : playheadX - PAGE_LANDING * viewWidth;
  }
</script>

<script>
  import { untrack } from "svelte";
  import HorizontalViewport from "../aviary/sveltelib/HorizontalViewport.svelte";
  import { app } from "../lib/app.svelte.js";
  import { peaksForRange, WHISPER_SAMPLE_RATE } from "../lib/audio.js";
  import { wordIndexAt } from "../lib/transcript.js";

  const BASE_PX_PER_SECOND = 100;  // scale 1 shows 100 px per second: a short word is about 30 px, enough for its text
  const ZOOM_STEP = 2;  // zoomIn / zoomOut halve or double the visible time
  const INITIAL_PX_PER_SECOND = 110;  // zoom when a file opens: at a speaking rate of ~2.5 words a second most words fit their text
  const INITIAL_ZOOM_MIN_RATIO = 1.5;  // files shorter than this many windows open whole: zooming in would hide little
  const AMPLITUDE_HEADROOM = 0.92;  // a full-scale peak stops short of the separator lines
  const UNPLAYED_OPACITY = 0.55;  // unplayed bars recede behind the played (accent) part, still clear on every family's panel
  const WORD_MIN_PITCH_PX = 4;  // below this average width per word the blocks are only their borders: show a hint instead
  const LABEL_ELLIPSIS_PX = 40;  // a block this wide shows a cut-off word with at least three letters before its ellipsis; narrower blocks show a word only if it fits whole

  let root = $state();
  let lane = $state();
  let probe = $state();  // a hidden word block, measured for its padding
  let labelWidth = $state(() => Infinity);  // CSS px a word's label needs in the lane: its text plus the block's padding
  let viewport = $state();
  let waveCanvas = $state();
  let overviewCanvas = $state();
  let scale = $state(1);
  let scrollLeft = $state(0);
  let viewportWidth = $state(0);
  let waveSize = $state({ width: 0, height: 0 });  // CSS px of the waveform area
  let overviewSize = $state({ width: 0, height: 0 });  // CSS px of the navigator
  let pixelRatio = $state(window.devicePixelRatio);
  let colours = $state(null);
  let scrubbing = $state(false);

  const contentWidth = $derived(app.duration * BASE_PX_PER_SECOND);
  const pixelsPerSecond = $derived(BASE_PX_PER_SECOND * scale);
  const viewStart = $derived(scrollLeft / pixelsPerSecond);
  const viewEnd = $derived((scrollLeft + viewportWidth) / pixelsPerSecond);
  const playheadX = $derived(app.currentTime * pixelsPerSecond - scrollLeft);
  const playheadShown = $derived(app.duration > 0 && playheadX >= 1 && playheadX < viewportWidth);  // not on the first column: there it would double the pane's left line (at 0:00 the played colour is absent anyway)
  const ticks = $derived(tickIntervals(pixelsPerSecond));
  const majorTicks = $derived(app.duration > 0 ? tickTimes(viewStart, Math.min(viewEnd, app.duration), ticks.major) : []);
  const minorTicks = $derived(app.duration > 0 && ticks.minor < ticks.major
    ? tickTimes(viewStart, Math.min(viewEnd, app.duration), ticks.minor).filter(time => Math.abs(time / ticks.major - Math.round(time / ticks.major)) > 1e-6)
    : []);
  const words = $derived(app.shownWords);
  const wordSpan = $derived(visibleRange(words, viewStart, viewEnd));
  const provisional = $derived(app.job?.provisional ?? []);
  const provisionalSpan = $derived(visibleRange(provisional, viewStart, viewEnd));
  const wordsDense = $derived((wordSpan.last - wordSpan.first + provisionalSpan.last - provisionalSpan.first) * WORD_MIN_PITCH_PX > viewportWidth);
  const currentWord = $derived(app.job ? wordIndexAt(app.shownWords, app.currentTime) : app.currentWord);
  const chunks = $derived(app.job && !app.job.live
    ? app.job.chunks.map(chunk => ({ start: chunk.start / WHISPER_SAMPLE_RATE, end: chunk.end / WHISPER_SAMPLE_RATE, state: chunk.state }))
      .filter(chunk => chunk.state !== "done" && chunk.end >= viewStart && chunk.start <= viewEnd)
    : []);
  const waveColumns = $derived(Math.round(waveSize.width * pixelRatio));
  const wavePeaks = $derived(app.pyramid && waveColumns > 0 && viewportWidth > 0
    ? peaksForRange(app.pyramid, viewStart * WHISPER_SAMPLE_RATE, viewEnd * WHISPER_SAMPLE_RATE, waveColumns)
    : null);
  const overviewColumns = $derived(Math.round(overviewSize.width * pixelRatio));
  const overviewPeaks = $derived(app.pyramid && overviewColumns > 0 && app.duration > 0
    ? peaksForRange(app.pyramid, 0, app.duration * WHISPER_SAMPLE_RATE, overviewColumns)
    : null);

  /**
   * Query. The theme colours and line width the canvases need, from the CSS tokens on an element.
   *
   * @param {HTMLElement} element - Element inside the themed document
   * @returns {{accent: string, muted: string, line: string, lineWidth: number}}
   */
  function readColours(element) {
    const style = getComputedStyle(element);
    const token = name => style.getPropertyValue(name).trim();
    return { accent: token("--accent"), muted: token("--muted"), line: token("--line"), lineWidth: parseFloat(token("--line-width")) };
  }

  /**
   * Command. Paints the centre line and (min, max) bars mirrored about it, resizing the canvas backing store to device
   * pixels. Columns before playedColumns use the accent; the rest are muted.
   *
   * Shapes: peaks Float32Array [2 * W] (min, max) per device-pixel column, W = round(width * ratio)
   *
   * @param {HTMLCanvasElement} canvas - Target
   * @param {{width: number, height: number}} size - CSS px
   * @param {number} ratio - devicePixelRatio
   * @param {Float32Array|null} peaks - From peaksForRange, or null for the centre line only
   * @param {number} playedColumns - Columns drawn as played
   * @param {{accent: string, muted: string, line: string, lineWidth: number}} palette - From readColours
   */
  function paintPeaks(canvas, size, ratio, peaks, playedColumns, palette) {
    const width = Math.round(size.width * ratio), height = Math.round(size.height * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, width, height);
    const stroke = Math.max(1, Math.round(palette.lineWidth * ratio));
    const middle = Math.floor(height / 2);
    context.fillStyle = palette.line;
    context.fillRect(0, middle, width, stroke);
    if (!peaks) return;
    const amplitude = middle * AMPLITUDE_HEADROOM;
    const columnsRange = (from, to) => {
      context.beginPath();
      for (let column = from; column < to; column++) {
        const top = Math.round(middle - peaks[2 * column + 1] * amplitude);
        const bottom = Math.round(middle - peaks[2 * column] * amplitude);
        context.rect(column, top, 1, Math.max(stroke, bottom - top));
      }
      context.fill();
    };
    const split = Math.max(0, Math.min(width, playedColumns));
    context.fillStyle = palette.accent;
    columnsRange(0, split);
    context.globalAlpha = UNPLAYED_OPACITY;
    context.fillStyle = palette.muted;
    columnsRange(split, width);
    context.globalAlpha = 1;
  }

  /**
   * Near-pure function (creates a ResizeObserver). A Svelte attachment that reports an element's content size.
   *
   * @param {(size: {width: number, height: number}) => void} report - Receives CSS px on every resize
   * @returns {(element: HTMLElement) => () => void}
   */
  function observeSize(report) {
    return element => {
      const observer = new ResizeObserver(([entry]) => report({ width: entry.contentRect.width, height: entry.contentRect.height }));
      observer.observe(element);
      return () => observer.disconnect();
    };
  }

  /**
   * Query. Seconds under a pointer event's x position.
   *
   * @param {PointerEvent} event - Pointer event over the strip
   * @returns {number}
   */
  function timeAtPointer(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return (event.clientX - rect.left + scrollLeft) / pixelsPerSecond;
  }

  /** Command. Starts scrubbing: captures the pointer and seeks to it. */
  function beginScrub(event) {
    if (event.button !== 0 || app.duration <= 0) return;
    scrubbing = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    app.seek(timeAtPointer(event));
  }

  /** Command. Seeks to the pointer while scrubbing. */
  function moveScrub(event) {
    if (scrubbing) app.seek(timeAtPointer(event));
  }

  /** Command. Ends scrubbing. */
  function endScrub() {
    scrubbing = false;
  }

  /** Command. Keyboard seeking on the strip: arrows step one major tick, Home and End jump to the ends. */
  function scrubKey(event) {
    const steps = { ArrowLeft: app.currentTime - ticks.major, ArrowRight: app.currentTime + ticks.major, Home: 0, End: app.duration };
    if (!(event.key in steps) || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();  // the window's arrow keys move by word; on the focused strip they move the playhead
    app.seek(steps[event.key]);
  }

  /**
   * Query. Viewport fraction for zooming: the playhead's if it is in view, else the centre.
   *
   * @returns {number}
   */
  function zoomFocus() {
    return playheadShown ? playheadX / viewportWidth : 0.5;
  }

  /** Command. Halves the visible time about the playhead (if visible) or the centre. */
  export function zoomIn() {
    viewport?.zoomAt(ZOOM_STEP, zoomFocus());
  }

  /** Command. Doubles the visible time about the playhead (if visible) or the centre. */
  export function zoomOut() {
    viewport?.zoomAt(1 / ZOOM_STEP, zoomFocus());
  }

  /** Command. Shows the whole recording. */
  export function fit() {
    viewport?.fit();
  }

  // Colours follow the theme: read them now and whenever the root's theme attributes change.
  $effect(() => {
    colours = readColours(root);
    const observer = new MutationObserver(() => { colours = readColours(root); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-family"] });
    return () => observer.disconnect();
  });

  // Word labels: measure each text in the lane's font (again after a theme change, which can change the face).
  $effect(() => {
    colours;
    if (!lane || !probe) return;
    const style = getComputedStyle(lane);
    const context = document.createElement("canvas").getContext("2d");
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;  // the font shorthand can come back empty
    context.letterSpacing = style.letterSpacing;  // the lane inherits the chrome's tracking
    const block = getComputedStyle(probe);  // custom properties come back unresolved (calc text): read a real block's box instead
    const padding = 2 * (parseFloat(block.paddingLeft) + parseFloat(block.borderLeftWidth));
    const cache = new Map();
    labelWidth = text => {
      if (!cache.has(text)) cache.set(text, Math.min(LABEL_ELLIPSIS_PX, context.measureText(text).width + padding));
      return cache.get(text);
    };
  });

  // Browser zoom and moving to another screen change the device pixel ratio.
  $effect(() => {
    const query = matchMedia(`(resolution: ${pixelRatio}dppx)`);
    const update = () => { pixelRatio = window.devicePixelRatio; };
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  });

  $effect(() => {
    if (!waveCanvas || !colours) return;
    paintPeaks(waveCanvas, waveSize, pixelRatio, wavePeaks, Math.round(playheadX * pixelRatio), colours);
  });

  $effect(() => {
    if (!overviewCanvas || !colours) return;
    const played = app.duration > 0 ? app.currentTime / app.duration * overviewColumns : 0;
    paintPeaks(overviewCanvas, overviewSize, pixelRatio, overviewPeaks, Math.round(played), colours);
  });

  // A new file opens zoomed to INITIAL_PX_PER_SECOND at its start, where the word lane is readable (the navigator shows the
  // whole); a short file or a recording shows whole.
  $effect(() => {
    app.media;
    app.recorder.recording;
    const decoded = Boolean(app.pyramid);
    untrack(() => {
      viewport?.fit();
      const visible = viewportWidth / INITIAL_PX_PER_SECOND;
      if (decoded && !app.recorder.recording && app.duration > visible * INITIAL_ZOOM_MIN_RATIO) requestAnimationFrame(() => viewport?.zoomAt(app.duration / visible, 0));
    });
  });

  // Follow: turn the page so the playhead stays in view while playing.
  $effect(() => {
    const time = app.currentTime;
    if (!app.follow || !app.playing || scrubbing) return;
    untrack(() => {
      const next = pageScroll(time * pixelsPerSecond, scrollLeft, viewportWidth);
      if (next !== null) viewport?.scrollTo(next);
    });
  });

  // Recording: keep the growing end in view (at fit the view refits by itself).
  $effect(() => {
    app.duration;
    if (app.recorder.recording) untrack(() => viewport?.scrollTo(Infinity));
  });
</script>

<div class="waveform" bind:this={root}>
  <HorizontalViewport bind:this={viewport} {contentWidth} bind:scale bind:scrollLeft bind:viewportWidth refit="fitted" wheelZoom>
    {#snippet navigator()}
      <canvas class="overview" bind:this={overviewCanvas} {@attach observeSize(size => { overviewSize = size; })} aria-hidden="true"></canvas>
    {/snippet}
    {#snippet children()}
      <div class="stage" style={`width:${viewportWidth}px`}>
        <div class="scrub" role="slider" tabindex="0" aria-label="Playback position" aria-valuemin="0" aria-valuemax={app.duration}
          aria-valuenow={app.currentTime} aria-valuetext={formatClock(app.currentTime)}
          onpointerdown={beginScrub} onpointermove={moveScrub} onpointerup={endScrub} onpointercancel={endScrub} onlostpointercapture={endScrub}
          onkeydown={scrubKey}>
          <div class="ruler" aria-hidden="true">
            {#each minorTicks as time (time)}
              {const x = $derived(Math.round(time * pixelsPerSecond - scrollLeft))}
              {#if x > 0}<div class="tick minor" style={`left:${x}px`}></div>{/if}
            {/each}
            {#each majorTicks as time (time)}
              {const x = $derived(Math.round(time * pixelsPerSecond - scrollLeft))}
              {#if x > 0}<div class="tick major" style={`left:${x}px`}></div>{/if}
              <span class="label" style={`left:${x}px`}>{rulerLabel(time, ticks.major)}</span>
            {/each}
          </div>
          <div class="wave" {@attach observeSize(size => { waveSize = size; })}>
            <canvas class="peaks" bind:this={waveCanvas} aria-hidden="true"></canvas>
            {#each chunks as chunk (chunk.start)}
              {const box = $derived(spanBox(chunk.start, chunk.end, pixelsPerSecond, scrollLeft))}
              <div class="chunk {chunk.state}" style={`left:${box.left}px;width:${box.width}px`}></div>
            {/each}
          </div>
          {#if playheadShown}<div class="playhead" style={`left:${Math.round(playheadX)}px`}></div>{/if}
        </div>
        <div class="words" role="group" aria-label="Words" bind:this={lane}>
          <span class="word probe" aria-hidden="true" bind:this={probe}></span>
          {#if wordsDense}
            <span class="hint">Zoom in to see words</span>
          {:else}
            {#each words.slice(wordSpan.first, wordSpan.last) as word, offset (wordSpan.first + offset)}
              {const index = $derived(wordSpan.first + offset)}
              {const box = $derived(spanBox(word.start, word.end, pixelsPerSecond, scrollLeft))}
              <button class={["word", {current: index === currentWord}]} type="button" aria-label={word.text.trim()}
                style={`left:${box.left}px;width:calc(${box.width}px + var(--line-width))`} onclick={() => app.seek(word.start)}>
                {#if box.width >= labelWidth(word.text.trim())}<span>{word.text.trim()}</span>{/if}
              </button>
            {/each}
            {#each provisional.slice(provisionalSpan.first, provisionalSpan.last) as word, offset (provisionalSpan.first + offset)}
              {const box = $derived(spanBox(word.start, word.end, pixelsPerSecond, scrollLeft))}
              <span class="word provisional" style={`left:${box.left}px;width:calc(${box.width}px + var(--line-width))`}>
                {#if box.width >= labelWidth(word.text.trim())}<span>{word.text.trim()}</span>{/if}
              </span>
            {/each}
          {/if}
        </div>
      </div>
    {/snippet}
  </HorizontalViewport>
  {#if app.decoding}<div class="notice">Decoding audio…</div>{/if}
</div>

<style>
  .waveform {
    --waveform-ruler-height: calc(var(--toolbar-height) / 2);  /* half a square: one line of small code text */
    --waveform-word-height: var(--row-height);  /* a list row: three quarters of a square */
    --waveform-minor-tick: calc(var(--waveform-ruler-height) / 4);  /* minor ticks stay low, out of the labels' way */
    --waveform-word-padding: calc(var(--space-small) / 2);  /* words are narrow: half the small space keeps text off the lines */
    --waveform-stripe: calc(var(--toolbar-height) / 8);  /* pending stripes: fine enough to read as a texture, not as bars */
    --waveform-pending: color-mix(in srgb, var(--muted) 16%, transparent);
    --waveform-active: color-mix(in srgb, var(--accent) 24%, transparent);
    --waveform-pulse-period: 0.9s;  /* one breath in, one out: reads as "working", not as a warning blink */
    --waveform-pulse-dim: 0.35;
    position: absolute;
    inset: var(--zero);
    overflow: hidden;
    color: var(--text);
  }

  .overview {
    position: absolute;
    inset: var(--zero);
    width: var(--full);
    height: var(--full);
    pointer-events: none;
  }

  .stage {
    position: sticky;
    left: var(--zero);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .scrub {
    position: relative;
    flex: 1;
    min-height: var(--zero);
    display: flex;
    flex-direction: column;
    cursor: text;
    outline: none;
    touch-action: none;
  }

  .scrub:focus::after {
    content: "";
    position: absolute;
    inset: var(--zero);
    border: var(--line-width) solid var(--accent);
    pointer-events: none;
    z-index: var(--sticky-layer);
  }

  .ruler {
    position: relative;
    flex: none;
    height: var(--waveform-ruler-height);
    font-family: var(--font-code);
    font-size: var(--font-size-small);
    letter-spacing: normal;
    color: var(--muted);
  }

  .tick {
    position: absolute;
    bottom: var(--zero);
    width: var(--line-width);
    background: var(--line);
  }

  .tick.major { top: var(--zero); }
  .tick.minor { height: var(--waveform-minor-tick); }

  .label {
    position: absolute;
    top: var(--zero);
    line-height: var(--waveform-ruler-height);
    padding-left: var(--space-small);
    white-space: nowrap;
  }

  .wave {
    position: relative;
    flex: 1;
    min-height: var(--zero);
    border-block: var(--line-width) solid var(--line);
  }

  .peaks {
    position: absolute;
    inset: var(--zero);
    width: var(--full);
    height: var(--full);
  }

  .chunk {
    position: absolute;
    inset-block: var(--zero);
    pointer-events: none;
  }

  .chunk.pending {
    background: repeating-linear-gradient(135deg, var(--waveform-pending) var(--zero) var(--waveform-stripe), transparent var(--waveform-stripe) calc(2 * var(--waveform-stripe)));
  }

  .chunk.active {
    background: var(--waveform-active);
    animation: pulse var(--waveform-pulse-period) ease-in-out infinite alternate;
  }

  @keyframes pulse {
    from { opacity: 1; }
    to { opacity: var(--waveform-pulse-dim); }
  }

  @media (prefers-reduced-motion: reduce) {
    .chunk.active { animation: none; }
  }

  .playhead {
    position: absolute;
    inset-block: var(--zero);
    width: var(--line-width);
    background: var(--text);
    pointer-events: none;
  }

  /* Word blocks: full frames, so a hovered word lights all four edges. The top line overlaps the waveform's bottom line;
     neighbours overlap their side lines (spanBox plus one line of width); the bottom line lies on the transport bar's top
     line, which the host lets this strip paint over (App.svelte .wave-slot). */
  .words {
    position: relative;
    flex: none;
    height: var(--waveform-word-height);
    font-size: var(--font-size-small);
  }

  .word {
    position: absolute;
    top: calc(-1 * var(--line-width));
    bottom: var(--zero);
    box-sizing: border-box;
    display: flex;
    align-items: center;
    min-width: var(--zero);
    padding: var(--zero) var(--waveform-word-padding);
    border: var(--line-width) solid var(--line);
    background: transparent;
    color: var(--text);
    font: inherit;
    cursor: pointer;
    outline: none;
  }

  .word > span {
    min-width: var(--zero);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .word:is(:hover, :focus) {
    z-index: var(--sticky-layer);
    background: var(--hover);
    border-color: var(--strong-line);
  }

  .word.current {
    z-index: var(--sticky-layer);
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
  }

  .word.current:is(:hover, :focus) { border-color: var(--text); }

  .word.probe { visibility: hidden; }

  .word.provisional {
    border-style: dashed;
    color: var(--muted);
    cursor: default;
  }

  .hint,
  .notice {
    position: absolute;
    inset: var(--zero);
    display: grid;
    place-items: center;
    color: var(--muted);
    pointer-events: none;
  }

  .notice { font-size: var(--font-size-normal); }
</style>
