<!--
  One module in the rack: a one-square header bar (name, remove button; drag it to move the module) above the panel
  body, a grid of square cells holding knobs, sliders, switches, jacks, lights and displays (see engine/registry.js).
  Drawn in two parts so the patch cables pass between them: part "body" (under the cables) and part "head" (the title
  bar and the selection frame, over the cables, so names and the remove button's outline are never covered).
-->
<script>
  import Knob from "./Knob.svelte";
  import Slider from "./Slider.svelte";
  import Display from "./Display.svelte";
  import Keys from "./Keys.svelte";
  import {formatValue} from "../lib/params.js";
  import {ROWS} from "../engine/registry.js";

  const NARROW_SQUARES = 2;  // a module this narrow has one square for its name beside the remove button

  let {part, m, def, frame, selected, connected, dragFrom, zoom, theme, keyBase,
    onheaderdown, onjackdown, onclose, onselect, onparam, oncommit, onreadout, onnote} = $props();

  /** Pure function. Cell placement as CSS custom properties. @example place([1, 2], 2, 1) // "--c:1;--r:2;--cw:2;--ch:1" */
  const place = (at, w = 1, h = 1) => `--c:${at[0]};--r:${at[1]};--cw:${w};--ch:${h}`;

  /** Command. Step a choice to its next option (previous with Shift or the right button). */
  function cycle(param, event, dir = 1) {
    event.preventDefault();
    const n = param.options.length, step = event.shiftKey ? -dir : dir;
    onparam(param.id, (m.params[param.id] + step + n) % n);
    oncommit();
    onreadout({text: `${param.label} ${formatValue(param, m.params[param.id])}`, el: event.currentTarget});
  }

  /** Command. Hold a momentary button. */
  function hold(param, on, event) {
    if (event.button > 0) return;
    if (on) { event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); }
    onparam(param.id, on ? 1 : 0);
  }

  /** Query. Whether a jack is a valid drop target for the cable being dragged. */
  const target = dir => dragFrom && dragFrom !== dir;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (pointer selection only; every control inside has its own keyboard access) -->
<div class="module {part}-part" class:selected class:narrow={def.w <= NARROW_SQUARES} style:--w={def.w} style:--rows={ROWS} data-module={m.id}
  aria-label={part === "body" ? `${def.title} module` : undefined} onpointerdown={event => { event.stopPropagation(); onselect(); }}>
  {#if part === "head"}
  <!-- svelte-ignore a11y_no_static_element_interactions (drag handle; Delete removes, arrows are not needed to move a module) -->
  <div class="theme-toolbar framed head" aria-label="{def.title} title bar" onpointerdown={event => { if (!event.target.closest("button")) onheaderdown(event); }}>
    <span class="bar-label name">{def.name}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control close" type="button" aria-label="Remove {def.name}" title="Remove {def.name}" onclick={onclose}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if selected}<div class="selection" aria-hidden="true"></div>{/if}
  {:else}
  <div class="head-space" aria-hidden="true"></div>
  <div class="body">
    {#each def.displays ?? [] as d}
      <div class="cell display" style={place(d.at, d.w, d.h)}>
        {#if d.kind === "keys"}
          <Keys base={keyBase} octaves={2} notes={frame?.keys?.notes ?? []} onnote={(note, on) => onnote(note, on)} />
        {:else}
          <Display kind={d.kind} data={frame?.[d.key ?? d.kind]} {zoom} {theme} />
        {/if}
      </div>
    {/each}
    {#each def.params as param}
      {@const value = m.params[param.id]}
      {#if param.kind === "knob"}
        <div class="cell" style={place(param.at, param.size ?? 1, param.size ?? 1)}>
          <span class="label">{param.label}</span>
          <div class="control"><Knob {param} {value} onchange={v => onparam(param.id, v)} {oncommit} {onreadout} /></div>
        </div>
      {:else if param.kind === "slider"}
        <div class="cell" style={place(param.at, 1, param.h ?? 3)}>
          <span class="label">{param.label}</span>
          <div class="control"><Slider {param} {value} lit={frame?.sliders?.[param.id]} onchange={v => onparam(param.id, v)} {oncommit} {onreadout} /></div>
        </div>
      {:else if param.kind === "toggle"}
        <div class="cell" style={place(param.at)}>
          <span class="label">{param.label}</span>
          <div class="control"><button class="switch" class:on={value} type="button" aria-label={param.label} aria-pressed={!!value}
            onpointerdown={event => event.stopPropagation()}
            onclick={event => { onparam(param.id, value ? 0 : 1); oncommit(); onreadout({text: `${param.label} ${value ? "Off" : "On"}`, el: event.currentTarget}); }}
            onpointerenter={event => onreadout({text: `${param.label} ${formatValue(param, value)}`, el: event.currentTarget})}
            onpointerleave={() => onreadout(null)}></button></div>
        </div>
      {:else if param.kind === "choice"}
        <div class="cell" style={place(param.at, param.w ?? 2, 1)}>
          <button class="choice" type="button" aria-label="{param.label}: {param.options[value]}"
            onpointerdown={event => event.stopPropagation()} onclick={event => cycle(param, event)} oncontextmenu={event => cycle(param, event, -1)}
            onpointerenter={event => onreadout({text: `${param.label} ${formatValue(param, value)}`, el: event.currentTarget})}
            onpointerleave={() => onreadout(null)}>{param.options[value]}</button>
        </div>
      {:else if param.kind === "button"}
        <div class="cell" style={place(param.at)}>
          <span class="label">{param.label}</span>
          <div class="control"><button class="push" class:on={value} type="button" aria-label={param.label}
            onpointerdown={event => hold(param, true, event)} onpointerup={event => hold(param, false, event)} onpointercancel={event => hold(param, false, event)}
            onkeydown={event => (event.key === " " || event.key === "Enter") && onparam(param.id, 1)} onkeyup={() => onparam(param.id, 0)}></button></div>
        </div>
      {/if}
    {/each}
    {#each def.inputs as port}
      <div class="cell" style={place(port.at)}>
        <span class="label">{port.label}</span>
        <div class="control"><button class="jack" class:patched={connected.has(`in:${port.id}`)} class:target={target("in")} type="button"
          aria-label="{def.name} input {port.label}" data-jack="in" data-m={m.id} data-p={port.id}
          onpointerdown={event => onjackdown(event, "in", port.id)}></button></div>
      </div>
    {/each}
    {#each def.outputs as port}
      <div class="cell plate" style={place(port.at)}>
        <span class="label">{port.label}</span>
        <div class="control"><button class="jack" class:patched={connected.has(`out:${port.id}`)} class:target={target("out")} type="button"
          aria-label="{def.name} output {port.label}" data-jack="out" data-m={m.id} data-p={port.id}
          onpointerdown={event => onjackdown(event, "out", port.id)}></button></div>
      </div>
    {/each}
    {#each def.lights ?? [] as light, i}
      <div class="cell light-cell" style={place(light.at)}><span class="light" style:--glow={frame?.lights?.[i] ?? 0}></span></div>
    {/each}
  </div>
  {/if}
</div>

<style>
  .module { position: absolute; width: calc(var(--w) * var(--toolbar-step) + var(--line-width)); height: calc((var(--rows) + 1) * var(--toolbar-step) + var(--line-width)); display: flex; flex-direction: column; }
  .module.selected { z-index: var(--sticky-layer); }
  .head, .head-space { flex: none; height: var(--toolbar-height); }
  .head { background: var(--panel); cursor: grab; pointer-events: auto; }
  .head-part { pointer-events: none; }  /* the head layer covers the whole module box (for the selection frame) but only its bar takes the pointer */
  .head:active { cursor: grabbing; }
  .module:not(.selected) .head:not(:hover, :focus-within) .close { visibility: hidden; }  /* the remove X shows only on a hovered, focused or selected module, so it never crowds the name or gets hit while reading */
  .name { color: var(--text); font-family: var(--font-label); overflow: hidden; }
  /* Deviation: a two-square module's name gets one square, too small for the bar label size ("NOISE" would clip), so it uses
     the panel print size and a smaller inset there. */
  .narrow .name { font-size: var(--panel-label-size); letter-spacing: var(--panel-letter-spacing); padding: var(--zero) var(--narrow-name-inset); }
  .body { position: relative; flex: 1; margin-top: calc(-1 * var(--line-width)); background: var(--panel); border: var(--line-width) solid var(--line); }
  .selection { position: absolute; inset: var(--zero); border: var(--line-width) solid var(--accent); pointer-events: none; z-index: calc(var(--raised-bar-layer) - 1); }  /* over the resting title bar, under a hovered one, so its control keeps its whole outline */

  /* Cells: whole squares from the body's outer edge (the border is part of the first square). */
  .cell { position: absolute; left: calc(var(--c) * var(--toolbar-step) - var(--line-width)); top: calc(var(--r) * var(--toolbar-step) - var(--line-width));
    width: calc(var(--cw) * var(--toolbar-step) + var(--line-width)); height: calc(var(--ch) * var(--toolbar-step) + var(--line-width)); display: flex; flex-direction: column; }
  .label { flex: none; height: var(--cell-label); display: flex; align-items: flex-end; justify-content: center; font-family: var(--font-label); font-size: var(--panel-label-size);
    letter-spacing: var(--panel-letter-spacing); color: var(--label-ink); white-space: nowrap; overflow: hidden; line-height: 1; pointer-events: none; }
  .control { flex: 1; min-height: var(--zero); display: flex; align-items: center; justify-content: center; }
  .plate { background: var(--plate); }
  .plate .label { color: var(--plate-text); }
  .display { padding: var(--display-inset); }

  .jack { width: var(--jack-size); height: var(--jack-size); padding: var(--zero); border-radius: 50%; border: var(--jack-ring) solid var(--strong-line); background: var(--jack-hole); cursor: crosshair; outline: none; }
  .jack:hover, .jack:focus { border-color: var(--accent); }
  .jack.target { border-color: var(--accent); box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .switch { width: var(--switch-size); height: var(--switch-size); padding: var(--zero); border: var(--line-width) solid var(--strong-line); background: var(--canvas); cursor: pointer; outline: none; }
  .switch.on { background: var(--accent); }
  .switch:hover, .switch:focus { border-color: var(--accent); }
  .push { width: var(--switch-size); height: var(--switch-size); padding: var(--zero); border-radius: 50%; border: var(--line-width) solid var(--strong-line); background: var(--raised); cursor: pointer; outline: none; }
  .push.on { background: var(--accent); }
  .push:hover, .push:focus { border-color: var(--accent); }
  .choice { margin: var(--choice-inset); width: calc(var(--full) - 2 * var(--choice-inset)); height: calc(var(--full) - 2 * var(--choice-inset)); padding: var(--zero); border: var(--line-width) solid var(--line);
    background: var(--display-bg); color: var(--display-trace); font-family: var(--font-code); font-size: var(--panel-label-size); cursor: pointer; outline: none; white-space: nowrap; overflow: hidden; }
  .choice:hover, .choice:focus { border-color: var(--accent); }
  .light-cell { align-items: center; justify-content: center; pointer-events: none; }
  .light { width: var(--light-size); height: var(--light-size); border-radius: 50%; border: var(--line-width) solid var(--strong-line);
    background: color-mix(in srgb, var(--light-on) calc(var(--glow) * 100%), var(--canvas)); box-shadow: var(--zero) var(--zero) calc(var(--glow) * var(--light-size)) color-mix(in srgb, var(--light-on) calc(var(--glow) * 100%), transparent); }
</style>
