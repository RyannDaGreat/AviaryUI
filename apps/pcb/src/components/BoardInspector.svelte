<!--
  BoardInspector: properties of the selected board object (part, track, via, pour, text) or, with nothing selected, a summary of the
  board and the autorouter. Every edit is one undo step.
-->
<script>
  import {app, commit, refillNow, notify} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {cancelRouting} from "../state/routing.js";
  import {outlineBox} from "../core/board.js";
  import {copperLayers} from "../core/model.js";
  import {ripUp} from "../editor/boardOps.js";
  import {round, dist} from "../core/geom.js";

  let {onautoroute, nets} = $props();
  const ROTATIONS = [0, 90, 180, 270];

  const board = $derived(app.project.board);
  const one = $derived(app.selection.length === 1 ? app.selection[0] : null);
  const part = $derived(board.footprints.find(f => f.uid === one));
  const track = $derived(board.tracks.find(t => t.uid === one));
  const via = $derived(board.vias.find(v => v.uid === one));
  const zone = $derived(board.zones.find(z => z.uid === one));
  const text = $derived(board.texts.find(t => t.uid === one));
  const box = $derived(outlineBox(board));
  const trackLength = $derived(board.tracks.reduce((sum, t) => sum + t.pts.reduce((s, p, i) => (i ? s + dist(p, t.pts[i - 1]) : s), 0), 0));
  const padsOfPart = $derived(part ? calc.pads.filter(p => p.fpUid === part.uid) : []);

  /** Command. Change fields of one board object (one undo step). */
  function edit(kind, uid, change) {
    commit(`Edit ${kind}`, project => { Object.assign(project.board[kind].find(i => i.uid === uid), change); });
    if (kind === "zones" || kind === "footprints") refillNow();
  }

  /** Command. Read a positive number from an input, or tell the user and keep the old value. */
  function positive(value, what) {
    const number = Number(value);
    if (!(number > 0)) { notify(`${what} must be a number above zero`); return null; }
    return number;
  }

  /** Command. Set a footprint number field (position). */
  function setPos(axis, value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return notify("Position must be a number");
    edit("footprints", part.uid, {[axis]: round(number)});
  }
</script>

{#if part}
  <div class="card"><h4>{part.ref}</h4><p>Footprint {part.fp}, on the {part.side === "bottom" ? "bottom" : "top"} of the board.</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Value</span><label class="bar-field"><input aria-label="Value" value={part.value} onchange={e => edit("footprints", part.uid, {value: e.currentTarget.value})} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">X mm</span><label class="bar-field value-code"><input type="number" step="0.1" aria-label="X position" value={part.x} onchange={e => setPos("x", e.currentTarget.value)} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Y mm</span><label class="bar-field value-code"><input type="number" step="0.1" aria-label="Y position" value={part.y} onchange={e => setPos("y", e.currentTarget.value)} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Turn</span>
    {#each ROTATIONS as angle (angle)}<button class="theme-control sq-1" class:toggled={part.rot === angle} type="button" onclick={() => edit("footprints", part.uid, {rot: angle})}>{angle}</button>{/each}
    <div class="bar-fill"></div></div>
  <div class="form-bar"><span class="bar-label sq-2">Side</span>
    <button class="theme-control sq-2" class:toggled={part.side !== "bottom"} type="button" onclick={() => edit("footprints", part.uid, {side: "top"})}>Top</button>
    <button class="theme-control sq-2" class:toggled={part.side === "bottom"} type="button" onclick={() => edit("footprints", part.uid, {side: "bottom"})}>Bottom</button><div class="bar-fill"></div></div>
  <div class="card"><h4>Pads</h4>
    <ul class="list">{#each padsOfPart.filter(p => p.n) as pad, i (i)}<li><button class="list-row pad-row" type="button" onclick={() => { app.pcb.highlightNet = pad.net || null; }}><span class="code">{pad.n}</span><span class="grow">{pad.net || "no net"}</span></button></li>{/each}</ul></div>
{:else if track}
  <div class="card"><h4>Track</h4><p>A copper wire on {track.layer}. {round(track.pts.reduce((s, p, i) => (i ? s + dist(p, track.pts[i - 1]) : s), 0), 2)} mm long.</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Net</span><label class="bar-field value-code"><input aria-label="Net" value={track.net} onchange={e => edit("tracks", track.uid, {net: e.currentTarget.value})} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Width</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Track width mm" value={track.w} onchange={e => { const w = positive(e.currentTarget.value, "Track width"); if (w) edit("tracks", track.uid, {w}); }} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Layer</span>
    {#each copperLayers(board) as layer (layer)}<button class="theme-control sq-2 layer-button" class:toggled={track.layer === layer} type="button" onclick={() => edit("tracks", track.uid, {layer})}>{layer.replace(".Cu", "")}</button>{/each}<div class="bar-fill"></div></div>
  <div class="form-bar"><button class="theme-control sq-6" type="button" onclick={() => { commit("Rip up net", project => { project.board = ripUp(project.board, track.net); }); app.selection = []; }}>Remove all tracks of {track.net || "this net"}</button><div class="bar-fill"></div></div>
{:else if via}
  <div class="card"><h4>Via</h4><p>A hole plated with copper that joins the layers.</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Net</span><label class="bar-field value-code"><input aria-label="Net" value={via.net} onchange={e => edit("vias", via.uid, {net: e.currentTarget.value})} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Dia</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Via diameter mm" value={via.dia} onchange={e => { const dia = positive(e.currentTarget.value, "Via diameter"); if (dia) edit("vias", via.uid, {dia}); }} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Drill</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Via drill mm" value={via.drill} onchange={e => { const drill = positive(e.currentTarget.value, "Via drill"); if (drill) edit("vias", via.uid, {drill}); }} /></label></div>
{:else if zone}
  <div class="card"><h4>Copper pour</h4><p>Fills free space on {zone.layer} with copper joined to net {zone.net}. It keeps a gap from other nets and joins its own pads with thermal spokes.</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Net</span><label class="bar-field value-code"><input aria-label="Net" list="zone-nets" value={zone.net} onchange={e => edit("zones", zone.uid, {net: e.currentTarget.value})} /></label></div>
  <datalist id="zone-nets">{#each nets as n (n)}<option value={n}></option>{/each}</datalist>
  <div class="form-bar"><span class="bar-label sq-2">Gap</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label="Clearance mm" value={zone.clearance} onchange={e => { const clearance = positive(e.currentTarget.value, "Gap"); if (clearance) edit("zones", zone.uid, {clearance}); }} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Layer</span>
    {#each copperLayers(board) as layer (layer)}<button class="theme-control sq-2 layer-button" class:toggled={zone.layer === layer} type="button" onclick={() => edit("zones", zone.uid, {layer})}>{layer.replace(".Cu", "")}</button>{/each}<div class="bar-fill"></div></div>
{:else if text}
  <div class="card"><h4>Silkscreen text</h4></div>
  <div class="form-bar"><span class="bar-label sq-2">Text</span><label class="bar-field"><input aria-label="Text" value={text.text} onchange={e => edit("texts", text.uid, {text: e.currentTarget.value})} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Size</span><label class="bar-field value-code"><input type="number" step="0.1" aria-label="Text size mm" value={text.size} onchange={e => { const size = positive(e.currentTarget.value, "Text size"); if (size) edit("texts", text.uid, {size}); }} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Turn</span>
    {#each ROTATIONS as angle (angle)}<button class="theme-control sq-1" class:toggled={(text.rot ?? 0) === angle} type="button" onclick={() => edit("texts", text.uid, {rot: angle})}>{angle}</button>{/each}<div class="bar-fill"></div></div>
{:else if app.selection.length > 1}
  <div class="card"><h4>{app.selection.length} objects selected</h4><p>Drag to move them together. R turns the parts, F flips them to the other side.</p></div>
{:else}
  <div class="card"><h4>Board</h4>
    <p>{round(box.x2 - box.x1, 2)} x {round(box.y2 - box.y1, 2)} mm, {board.layers} copper layers. {board.footprints.length} parts, {board.tracks.length} tracks ({round(trackLength, 1)} mm), {board.vias.length} vias, {board.zones.length} pours.</p></div>
  <div class="card"><h4>Connections</h4>
    <p>{calc.connectivity.ratsnest.length ? `${calc.connectivity.ratsnest.length} connections still need copper. Thin lines show them.` : "Every connection has copper."}</p></div>
  <div class="card"><h4>Autorouter (basic)</h4>
    <p>A simple maze router: it finds paths with 45 degree turns and vias around what is already on the board. It never moves other tracks, so tight boards may need you to finish some by hand. Click a thin line with the route tool to route just that one.</p></div>
  <div class="theme-toolbar" aria-label="Autorouter">
    {#if app.routing}<button class="theme-control bar-primary sq-6" type="button" onclick={cancelRouting}><iconify-icon icon="mdi:stop"></iconify-icon>Stop routing</button>
    {:else}<button class="theme-control bar-primary sq-6" type="button" onclick={onautoroute}><iconify-icon icon="mdi:robot-outline"></iconify-icon>Autoroute all</button>{/if}
    <div class="bar-fill"></div>
  </div>
  <div class="theme-toolbar" aria-label="Clean up">
    <button class="theme-control sq-6" type="button" onclick={() => { commit("Remove all routing", project => { project.board.tracks = []; project.board.vias = []; }); }}>Remove all tracks</button><div class="bar-fill"></div>
  </div>
{/if}

<style>
  .pad-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .layer-button { font-size: var(--font-size-small); }
</style>
