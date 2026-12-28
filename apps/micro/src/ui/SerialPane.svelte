<!--
  SerialPane: Serial Monitor (text out, send with baud and line ending) and Serial Plotter (numbers printed by the sketch as lines).
  A baud rate that differs from the sketch's Serial.begin() shows garbage, as on a real board.
-->
<script>
  import {tick} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {serial, plot, sim, clearSerial, sendSerial} from "../state/runtime.svelte.js";
  import {BAUD_RATES, LINE_ENDINGS, niceTicks, seriesColor} from "../io/serialText.js";

  let {tab = $bindable("monitor")} = $props();

  const PLOT_GRID_LINES = 5;  // wanted number of gridlines (the real number follows the round values)
  const PLOT_PAD = 0.08;  // fraction of the value range kept free above and below the traces
  const LINE_WIDTH_PX = 1.5;
  const TEXT_PX = 11;

  let input = $state(""), log = $state(), canvas = $state(), box = $state(), autoscroll = true;

  const bauds = $derived((BAUD_RATES.includes(serial.monitorBaud) ? BAUD_RATES : [...BAUD_RATES, serial.monitorBaud].sort((a, b) => a - b)).map(value => ({value, label: `${value} baud`})));

  /** Command. Sends the input line and clears the field. */
  function send() {
    sendSerial(input);
    input = "";
  }
  /** Command. Keeps the monitor scrolled to the newest line unless the user scrolled up. */
  function stickToBottom({currentTarget: pane}) { autoscroll = pane.scrollHeight - pane.scrollTop - pane.clientHeight < pane.clientHeight / 2; }  // the event's own element: `log` is already null when the monitor tab is leaving

  $effect(() => {
    void [serial.lines.length, serial.partial];
    if (tab === "monitor" && log && autoscroll) tick().then(() => { if (log) log.scrollTop = log.scrollHeight; });  // the tab may have changed to the plotter meanwhile, which removes the log
  });

  /** Query. A CSS custom property of the page, resolved. */
  const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /** Command. Draws every plotted series into the canvas, auto-scaled to the data. */
  function drawPlot() {
    if (!canvas || !box) return;
    const ratio = devicePixelRatio || 1;
    const width = box.clientWidth, height = box.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const g = canvas.getContext("2d");
    g.scale(ratio, ratio);
    g.clearRect(0, 0, width, height);
    const all = plot.order.flatMap(label => plot.series[label]);
    if (!all.length) return;  // the empty plotter shows its hint, with no axis behind it
    const lo = all.length ? Math.min(...all) : 0, hi = all.length ? Math.max(...all) : 1;
    const span = hi - lo || 1;
    const min = lo - span * PLOT_PAD, max = hi + span * PLOT_PAD;
    const y = value => height - ((value - min) / (max - min)) * height;
    g.font = `${TEXT_PX}px ${token("--font-code")}`;
    g.fillStyle = token("--muted");
    g.strokeStyle = token("--plot-grid");
    g.lineWidth = 1;
    const {ticks, step} = niceTicks(min, max, PLOT_GRID_LINES);
    const decimals = Math.max(0, -Math.floor(Math.log10(step)));
    for (const value of ticks) {
      const py = Math.round(y(value)) + 0.5;
      g.beginPath(); g.moveTo(0, py); g.lineTo(width, py); g.stroke();
      g.fillText(value.toFixed(decimals), TEXT_PX / 2, Math.min(height - TEXT_PX / 2, Math.max(TEXT_PX, py - TEXT_PX / 3)));
    }
    plot.order.forEach((label, index) => {
      const values = plot.series[label];
      g.strokeStyle = seriesColor(label, index);
      g.lineWidth = LINE_WIDTH_PX;
      g.beginPath();
      values.forEach((value, i) => { const px = values.length > 1 ? i / (values.length - 1) * width : width; i ? g.lineTo(px, y(value)) : g.moveTo(px, y(value)); });
      g.stroke();
    });
  }
  $effect(() => { void [plot.version, tab, box?.clientWidth, box?.clientHeight]; if (tab === "plotter") drawPlot(); });
  $effect(() => {
    if (!box) return;
    const observer = new ResizeObserver(drawPlot);
    observer.observe(box);
    return () => observer.disconnect();
  });
</script>

<section class="serial" aria-label="Serial">
  <div class="theme-toolbar" aria-label="Serial tabs">
    <button class="theme-control theme-tab sq-3" class:active={tab === "monitor"} type="button" aria-pressed={tab === "monitor"} onclick={() => (tab = "monitor")} title="Serial Monitor">Monitor</button>
    <button class="theme-control theme-tab sq-3" class:active={tab === "plotter"} type="button" aria-pressed={tab === "plotter"} onclick={() => (tab = "plotter")} title="Serial Plotter">Plotter</button>
    <div class="bar-fill"></div>
    <div class="bar-slot sq-3"><Dropdown items={bauds} value={serial.monitorBaud} ariaLabel="Baud rate" onchange={value => { serial.monitorBaud = value; serial.autoBaud = false; }} /></div>
    <div class="bar-slot sq-3"><Dropdown items={LINE_ENDINGS} value={serial.lineEnding} ariaLabel="Line ending" onchange={value => (serial.lineEnding = value)} /></div>
    <button class="icon-button theme-control" type="button" aria-label="Clear" title="Clear" onclick={clearSerial}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
  </div>
  <div class="content">
    {#if tab === "monitor"}
      <div class="log" bind:this={log} onscroll={stickToBottom} role="log" aria-label="Serial output">
        {#each serial.lines as line}<div class="line {line.dir}">{line.dir === "tx" ? "> " : ""}{line.text || " "}</div>{/each}
        {#if serial.partial}<div class="line rx">{serial.partial}</div>{/if}
        {#if !serial.lines.length && !serial.partial}<p class="empty">{sim.loaded ? "Waiting for Serial output. Use Serial.begin(9600) and Serial.println() in the sketch." : "Run a sketch that prints with Serial to see its output here."}</p>{/if}
      </div>
      {#if serial.mismatch}<div class="warn" role="alert">Baud mismatch: the sketch runs at {sim.baud} baud but the monitor is set to {serial.monitorBaud}. Garbled text is what a real board shows too.</div>{/if}
    {:else}
      <div class="plot" bind:this={box}>
        <canvas bind:this={canvas} aria-label="Serial plot"></canvas>
        <div class="legend">{#each plot.order as label, i}<span><i style:background={seriesColor(label, i)}></i>{label} {plot.series[label].at(-1)}</span>{/each}</div>
        {#if !plot.order.length}<p class="empty over">Print numbers, one line at a time (Serial.println(value), or several separated by commas, or name:value) to plot them.</p>{/if}
      </div>
    {/if}
  </div>
  <div class="theme-toolbar framed" aria-label="Send">
    <label class="bar-field"><iconify-icon icon="mdi:send"></iconify-icon><input placeholder="Send to the board (Enter)" aria-label="Text to send" bind:value={input} disabled={!sim.loaded} onkeydown={event => { if (event.key === "Enter" && input !== "") send(); }} /></label>
    <button class="theme-control sq-2" type="button" disabled={!sim.loaded || input === ""} onclick={send} use:squares={{min: 2}}>Send</button>
  </div>
</section>

<style>
  .serial { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); background: var(--panel); }
  .content { flex: 1; min-height: var(--zero); position: relative; overflow: hidden; display: flex; flex-direction: column; }
  .log { flex: 1; min-height: var(--zero); overflow: auto; padding: var(--space-small) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-normal); line-height: var(--monitor-line-height); }
  .line { white-space: pre-wrap; overflow-wrap: anywhere; }
  .line.tx { color: var(--serial-tx); }
  .empty { margin: var(--zero); color: var(--muted); font-family: var(--font-interface); font-size: var(--font-size-small); }
  .empty.over { position: absolute; inset: var(--space-large); display: grid; place-items: center; text-align: center; pointer-events: none; }
  .warn { padding: var(--space-small) var(--text-inset); background: var(--raised); color: var(--color-warn); font-size: var(--font-size-small); border-top: var(--line-width) solid var(--line); }
  .plot { position: relative; flex: 1; min-height: var(--zero); }
  .plot canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); }
  .legend { position: absolute; top: var(--space-small); right: var(--space-medium); display: flex; gap: var(--space-medium); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--text); background: var(--panel); padding: var(--zero) var(--space-small); }
  .legend i { display: inline-block; width: var(--space-medium); height: var(--space-small); margin-right: var(--space-small); }
</style>
