<!--
  Waveform: the sampler's sample as a waveform with the start marker; drag the marker to set where playback starts. The
  audio engine hands out the sample only after it has started (the browser needs a user action), so until then a note says
  so, and the view checks again every half second. Props: sample (kit name or "user:<id>"), start (0..1), onstart(value), onbegin(), onend().
-->
<script>
  import PlotCanvas from "./PlotCanvas.svelte";
  import {engine} from "../audio/engine.js";
  import {peaksOf} from "./dspPlots.js";

  let {sample, start, onstart, onbegin = () => {}, onend = () => {}} = $props();

  /** How often to look again for the sample while the engine has not started, ms. */
  const POLL_MS = 500;
  /** Alpha of the shade over the part before the start marker. */
  const SHADE_ALPHA = 0.55;
  const NOTE = "Waveform shows once the audio engine has started: press Play or a piano key.";

  let checks = $state(0);
  let dragging = false;
  let box;

  $effect(() => {  // poll until the sample is available
    checks;
    if (engine.sampleBuffer(sample)) return;
    const id = setTimeout(() => { checks += 1; }, POLL_MS);
    return () => clearTimeout(id);
  });

  /** Command. Read what the drawing depends on. */
  function watch() { sample; start; checks; }

  /** Command. Draw the waveform (or the note), the shade before the start and the marker. */
  function draw(ctx, width, height, colors, dpr) {
    const buffer = engine.sampleBuffer(sample);
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, width, height);
    ctx.font = `${colors.font.small}px ${colors.font.family}`;
    if (!buffer) {
      ctx.fillStyle = colors.muted; ctx.textBaseline = "middle"; ctx.textAlign = "center";
      ctx.fillText(NOTE, width / 2, height / 2, width - 16);
      ctx.textAlign = "left";
      return;
    }
    const middle = height / 2, peaks = peaksOf(buffer.getChannelData(0), Math.max(1, Math.floor(width)));
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, Math.round(middle * dpr) / dpr, width, 1 / dpr);
    ctx.fillStyle = colors.text;
    peaks.forEach(({min, max}, column) => {
      const top = middle - max * middle, bottom = middle - min * middle;
      ctx.fillRect(column, top, 1, Math.max(1 / dpr, bottom - top));
    });
    const marker = Math.round(start * width * dpr) / dpr;
    ctx.fillStyle = colors.panel; ctx.globalAlpha = SHADE_ALPHA; ctx.fillRect(0, 0, marker, height); ctx.globalAlpha = 1;
    ctx.fillStyle = colors.accent; ctx.fillRect(marker, 0, 2 / dpr, height);
  }

  /** Command. Move the start marker to the pointer. */
  function setFrom(event) {
    const rect = box.getBoundingClientRect();
    onstart(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
  }
  const handlers = {
    onpointerdown(event) { if (event.button !== 0 || !engine.sampleBuffer(sample)) return; box = event.currentTarget; box.setPointerCapture(event.pointerId); dragging = true; onbegin(); setFrom(event); },
    onpointermove(event) { if (dragging) setFrom(event); },
    onpointerup() { if (dragging) { dragging = false; onend(); } },
    onpointercancel() { if (dragging) { dragging = false; onend(); } },
  };
</script>

<PlotCanvas label="Sample waveform" height="var(--wave-height)" {draw} {watch} {handlers} />
