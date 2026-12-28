<!--
  SchInspector: the properties of the selected schematic object (reference, value, footprint, turn) or, with nothing selected,
  the sheet's nets. Clicking a net highlights it on the sheet.
-->
<script>
  import {app, commit} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {symbolById} from "../core/symbols.js";
  import {builtinFootprintIds} from "../core/footprints.js";
  import {moveSchematic} from "../editor/schematicOps.js";
  import {cloneJson} from "../core/model.js";

  let {highlightNet = null, onhighlight = () => {}} = $props();

  const FOOTPRINTS = builtinFootprintIds();
  const part = $derived(app.selection.length === 1 ? app.project.schematic.parts.find(p => p.uid === app.selection[0]) : null);
  const label = $derived(app.selection.length === 1 ? app.project.schematic.labels.find(l => l.uid === app.selection[0]) : null);
  const power = $derived(app.selection.length === 1 ? app.project.schematic.powers.find(p => p.uid === app.selection[0]) : null);
  const text = $derived(app.selection.length === 1 ? (app.project.schematic.texts ?? []).find(t => t.uid === app.selection[0]) : null);
  const symbol = $derived(part ? symbolById(part.symbol) : null);
  const customIds = $derived(Object.keys(app.project.library.footprints));
  const nets = $derived([...calc.netlist.nets].filter(n => n.pins.length).sort((a, b) => b.pins.length - a.pins.length));

  /** Command. Change one field of the selected part (one undo step). */
  function setPart(field, value) {
    commit(`Edit ${field}`, project => { project.schematic.parts.find(p => p.uid === part.uid)[field] = value; });
  }

  /** Command. Rename the selected label or power symbol (one undo step). */
  function setName(kind, key, value) {
    const name = value.trim();
    if (!name) return;
    commit("Rename", project => { project.schematic[kind].find(i => i.uid === app.selection[0])[key] = name; });
  }

  /** Command. Change the selected text note. */
  function setText(value) { commit("Edit text", project => { project.schematic.texts.find(t => t.uid === text.uid).text = value; }); }

  /** Command. Turn the selected part to an exact angle (the wires follow). */
  function setRotation(rot) {
    commit("Rotate", project => { project.schematic = moveSchematic(cloneJson(project.schematic), new Map([[part.uid, {rot}]])); });
  }
</script>

{#if part}
  <div class="card"><h4>{symbol.name}</h4><p>{symbol.desc}</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Ref</span><label class="bar-field value-code"><input aria-label="Reference" value={part.ref} onchange={e => setPart("ref", e.currentTarget.value.trim())} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Value</span><label class="bar-field"><input aria-label="Value" value={part.value} onchange={e => setPart("value", e.currentTarget.value)} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Footprint</span><label class="bar-field value-code"><input aria-label="Footprint" list="fp-list" value={part.footprint ?? ""} onchange={e => setPart("footprint", e.currentTarget.value.trim() || undefined)} /></label></div>
  <datalist id="fp-list">{#each [...customIds, ...FOOTPRINTS] as id (id)}<option value={id}></option>{/each}</datalist>
  <div class="form-bar">
    <span class="bar-label sq-2">Turn</span>
    {#each [0, 90, 180, 270] as angle (angle)}<button class="theme-control sq-1" class:toggled={(part.rot ?? 0) === angle} type="button" onclick={() => setRotation(angle)}>{angle}</button>{/each}
    <button class="theme-control sq-3" class:toggled={part.mirror} type="button" aria-pressed={Boolean(part.mirror)} onclick={() => setPart("mirror", !part.mirror)}>Mirror</button>
    <div class="bar-fill"></div>
  </div>
  <div class="card"><h4>Pins</h4>
    <ul class="list">{#each symbol.pins as pin (pin.num)}<li class="list-row"><span class="code">{pin.num}</span><span class="grow">{pin.name}</span><span class="code">{calc.netlist.pinNet.get(`${part.uid}:${pin.num}`) ?? ""}</span></li>{/each}</ul>
  </div>
{:else if label}
  <div class="card"><h4>Net label</h4><p>Every wire with this name is joined, even if no line connects them.</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Name</span><label class="bar-field value-code"><input aria-label="Label name" value={label.name} onchange={e => setName("labels", "name", e.currentTarget.value)} /></label></div>
{:else if power}
  <div class="card"><h4>Power symbol</h4><p>Every power symbol with the same name is joined: all the GND symbols are one wire.</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Net</span><label class="bar-field value-code"><input aria-label="Power net" value={power.net} onchange={e => setName("powers", "net", e.currentTarget.value)} /></label></div>
{:else if text}
  <div class="card"><h4>Note</h4></div>
  <div class="form-bar"><span class="bar-label sq-2">Text</span><label class="bar-field"><input aria-label="Note text" value={text.text} onchange={e => setText(e.currentTarget.value)} /></label></div>
{:else if app.selection.length > 1}
  <div class="card"><h4>{app.selection.length} objects selected</h4><p>Drag to move them together. Delete removes them. R turns the parts.</p></div>
{:else}
  <div class="card"><h4>Nets</h4><p>{nets.length} nets, {app.project.schematic.parts.length} parts. Click a net to light it up on the sheet.</p></div>
  <ul class="list" aria-label="Nets">
    {#each nets as net (net.name)}
      <li><button class="list-row net-row" class:active={highlightNet === net.name} type="button" onclick={() => onhighlight(net.name)}><span class="grow">{net.name}</span><span class="code">{net.pins.length} pins</span></button></li>
    {/each}
  </ul>
{/if}

<style>
  .net-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
</style>
