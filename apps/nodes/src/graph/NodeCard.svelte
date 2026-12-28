<!--
  One node on the canvas: header (icon, name, eye), a square thumbnail of its first output, then one row per port with the
  input port on the left edge and the output port on the right edge. All sizes are fractions of the square unit and come
  in through `box` (layout.js nodeBox), so the card sits on the bar grid. Pointer handling lives in GraphCanvas
  (delegation through the data-node and data-port attributes).
-->
<script>
  import {registerThumb} from "./runtime.svelte.js";
  import {visiblePorts} from "./layout.js";

  let {node, def, box, selected, viewed, error, outTypes} = $props();
  const ports = $derived(visiblePorts(def));

  /** Svelte action. Registers the thumbnail canvas with the runtime, which paints it whenever the node re-renders. */
  function thumb(canvas) {
    const unregister = registerThumb(node.id, canvas);
    return {destroy: unregister};
  }
</script>

<div class="node theme-surface" class:selected class:viewed class:failed={Boolean(error)} data-node={node.id}
  style:left="{node.x}px" style:top="{node.y}px" style:width="{box.width}px" style:height="{box.height}px"
  style:--header="{box.header}px" style:--row="{box.row}px" style:--thumb="{box.thumb}px">
  <header>
    <iconify-icon icon={def.icon}></iconify-icon>
    <span class="name">{node.label ?? def.name}</span>
    {#if error}<iconify-icon class="warn" icon="mdi:alert-circle-outline" title={error}></iconify-icon>{/if}
    <button class="eye" class:on={viewed} type="button" data-eye={node.id} aria-pressed={viewed} aria-label="View {node.label ?? def.name}" title="View"><iconify-icon icon={viewed ? "mdi:eye" : "mdi:eye-outline"}></iconify-icon></button>
  </header>
  <canvas class="thumb" use:thumb></canvas>
  <div class="rows">
    {#each {length: Math.max(ports.inputs.length, ports.outputs.length)} as _, row}
      {@const input = ports.inputs[row]}
      {@const output = ports.outputs[row]}
      <div class="row">
        <span class="label in">{input?.name ?? ""}</span>
        <span class="label out">{output?.name ?? ""}</span>
        {#if input}<span class="port in" data-port="in" data-node-id={node.id} data-port-id={input.id} data-type={input.type}></span>{/if}
        {#if output}<span class="port out" data-port="out" data-node-id={node.id} data-port-id={output.id} data-type={outTypes?.[output.id] ?? output.type}></span>{/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .node { position: absolute; display: flex; flex-direction: column; background: var(--panel); cursor: grab; user-select: none; }
  .node::after { content: ""; position: absolute; inset: var(--zero); border: var(--line-width) solid var(--line); pointer-events: none; z-index: var(--sticky-layer); }  /* the frame is an overlay, so the card is exactly the layout box and ports meet the cables' ends */
  .node:hover::after { border-color: var(--strong-line); }
  .node.viewed::after { border-color: var(--accent); }
  .node.selected { z-index: var(--sticky-layer); box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .node.selected::after { border-color: var(--accent); }
  .node.failed::after { border-color: var(--color-error); }
  header { display: flex; align-items: center; gap: var(--space-small); height: var(--header); flex: none; padding-left: var(--space-small); border-bottom: var(--line-width) solid var(--line); background: var(--raised); color: var(--muted); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--text); }
  .warn { color: var(--color-error); }
  .eye { flex: none; width: var(--header); height: var(--full); display: grid; place-items: center; padding: var(--zero); border: var(--zero); border-left: var(--line-width) solid var(--line); background: none; color: var(--muted); cursor: pointer; }
  .eye:hover { background: var(--hover); color: var(--text); }
  .eye.on { color: var(--accent); }
  .thumb { display: block; width: var(--full); height: var(--thumb); flex: none; background: var(--canvas); }
  .rows { flex: 1; position: relative; }
  .row { position: relative; height: var(--row); display: flex; align-items: center; justify-content: space-between; padding: var(--zero) var(--space-medium); font-size: var(--font-size-small); color: var(--muted); }
  .label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 50%; }
  .label.out { margin-left: auto; text-align: right; }
  .port { position: absolute; top: calc(var(--row) / 2 - var(--port-size) / 2); width: var(--port-size); height: var(--port-size); background: var(--port-gray); border: var(--line-width) solid var(--panel); cursor: crosshair; z-index: var(--sticky-layer); }
  .port.in { left: calc(-1 * var(--port-size) / 2); }
  .port.out { right: calc(-1 * var(--port-size) / 2); }
  .port[data-type="color"] { background: var(--port-color); }
  .port[data-type="any"] { background: linear-gradient(135deg, var(--port-gray) 50%, var(--port-color) 50%); }
  .port::before { content: ""; position: absolute; inset: calc(-1 * var(--port-hit)); }  /* a larger target than the square we draw */
  .port:hover { border-color: var(--text); }
</style>
