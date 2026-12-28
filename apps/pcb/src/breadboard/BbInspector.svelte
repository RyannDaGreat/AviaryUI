<!--
  BbInspector: the right pane of the breadboard view.
  A part is selected: its card, reference, value, colour (LED), leg spacing, turn, each leg's hole and net, delete.
  A wire is selected: its card, colour, delete. Nothing selected: the "what is happening" card (how the board joins things, the nets in plain words, the sync status).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {LED_COLORS} from "../view3d/values.js";
  import {symbolById} from "../core/symbols.js";
  import {catalogueEntry, pinLabel} from "./bbCatalogue.js";
  import {WIRE_COLOURS} from "./bbModel.js";
  import {describePart, describeWire, describeHole, explainBoard} from "./bbDescribe.js";
  import {bbui} from "./bbUi.svelte.js";
  import {setPartField, setWireColor, setSpan, turnSelected, deleteSelected} from "./bbActions.js";

  let {breadboard, analysis, status, selected = []} = $props();

  const WIRE_ITEMS = WIRE_COLOURS.map(value => ({value, label: value}));
  const single = $derived(selected.length === 1 ? selected[0] : null);
  const part = $derived(single ? breadboard.parts.find(p => p.uid === single) ?? null : null);
  const wire = $derived(single ? breadboard.wires.find(w => w.uid === single) ?? null : null);
  const entry = $derived(part ? catalogueEntry(part.symbol) : null);
  const story = $derived(explainBoard(breadboard, analysis));

  /** Query. The net name a leg is on, or "" when nothing else shares its strip. @example netOf({uid: 'a'}, {pin: '1'}) // 'GND' */
  const netOf = (p, leg) => analysis.pinNet.get(`${p.uid}:${leg.pin}`) ?? "";

  /** Query. Plain name of a pin for the list, from its symbol. @example legName({symbol: 'R'}, {pin: '1'}) // 'pin 1' */
  const legName = (p, leg) => pinLabel(p.symbol, leg.pin);
</script>

{#if part}
  <div class="card"><h4>{symbolById(part.symbol).name} {part.ref}</h4><p>{describePart(part).text}</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Ref</span><label class="bar-field value-code"><input aria-label="Reference" value={part.ref} onchange={e => { if (!setPartField(part.uid, "ref", e.currentTarget.value)) e.currentTarget.value = part.ref; }} /></label></div>
  <div class="form-bar"><span class="bar-label sq-2">Value</span><label class="bar-field"><input aria-label="Value" value={part.value} onchange={e => setPartField(part.uid, "value", e.currentTarget.value)} /></label></div>
  {#if part.symbol === "LED"}
    <div class="form-bar">
      <span class="bar-label sq-2">Colour</span>
      {#each Object.entries(LED_COLORS) as [name, hex] (name)}
        <button class="theme-control sq-1 dot-button" class:toggled={part.value.toLowerCase().includes(name)} type="button" aria-label={name} aria-pressed={part.value.toLowerCase().includes(name)} onclick={() => setPartField(part.uid, "value", `${name} LED`)}><span class="dot" style:background={hex}></span></button>
      {/each}
      <div class="bar-fill"></div>
    </div>
  {/if}
  {#if entry.flex}
    <div class="form-bar">
      <span class="bar-label sq-2">Legs apart</span>
      <button class="icon-button theme-control" type="button" aria-label="Legs closer" disabled={part.pose.span <= entry.flex.min} onclick={() => setSpan(part.uid, part.pose.span - 1)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
      <span class="joined-control bar-readout sq-2" role="status">{part.pose.span} {part.pose.span === 1 ? "hole" : "holes"}</span>
      <button class="icon-button theme-control" type="button" aria-label="Legs further apart" onclick={() => setSpan(part.uid, part.pose.span + 1)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      <div class="bar-fill"></div>
    </div>
  {/if}
  <div class="form-bar">
    <button class="theme-control sq-3" type="button" disabled={entry.rots.length < 2} onclick={turnSelected}><iconify-icon icon="mdi:rotate-left"></iconify-icon>Turn (R)</button>
    <button class="theme-control sq-3" type="button" onclick={deleteSelected}><iconify-icon icon="mdi:delete-outline"></iconify-icon>Delete</button>
    <div class="bar-fill"></div>
  </div>
  <div class="card"><h4>Legs</h4>
    <ul class="list">{#each part.legs as leg (leg.pin + leg.hole)}
      <li class="list-row" title={describeHole(breadboard, leg.hole, netOf(part, leg)).text}><span class="grow">{legName(part, leg)}</span><span class="code">{leg.hole}</span><span class="code">{netOf(part, leg)}</span></li>
    {/each}</ul>
  </div>
{:else if wire}
  <div class="card"><h4>Jumper wire</h4><p>{describeWire(wire).text}</p></div>
  <div class="form-bar"><span class="bar-label sq-2">Colour</span><div class="bar-slot sq-3"><Dropdown items={WIRE_ITEMS} value={wire.color} ariaLabel="Wire colour" onchange={color => setWireColor(wire.uid, color)} /></div><div class="bar-fill"></div></div>
  <div class="form-bar"><button class="theme-control sq-3" type="button" onclick={deleteSelected}><iconify-icon icon="mdi:delete-outline"></iconify-icon>Delete</button><div class="bar-fill"></div></div>
{:else if selected.length > 1}
  <div class="card"><h4>{selected.length} items selected</h4><p>Delete removes them.</p></div>
{:else}
  <div class="card what-card">
    <h4>What is happening</h4>
    <p>{story.intro}</p>
  </div>
  {#if story.nets.length}
    <div class="card"><h4>The circuit in words</h4><p>Each line is a set of pins that are connected. Click one to light it up on the board.</p></div>
    <ul class="list" aria-label="Nets">
      {#each story.nets as net (net.name)}
        <li><button class="list-row net-row" class:active={bbui.pinnedNet === net.name} type="button" title={net.pins} onclick={() => { bbui.pinnedNet = bbui.pinnedNet === net.name ? null : net.name; }}><span class="grow">{net.name}</span><span class="code">{net.count} {net.count === 1 ? "pin" : "pins"}</span></button></li>
      {/each}
    </ul>
    {#if bbui.pinnedNet}<div class="card"><p>{story.nets.find(n => n.name === bbui.pinnedNet)?.pins ?? ""} {story.nets.find(n => n.name === bbui.pinnedNet)?.count === 1 ? "is alone on its strip." : "are joined."}</p></div>{/if}
  {/if}
  <div class="card"><h4>Schematic</h4>
    {#if status.empty}<p>Nothing on the breadboard and nothing in the schematic yet.</p>
    {:else if status.inSync}<p>The breadboard and the schematic show the same circuit.</p>
    {:else}
      <p>The breadboard and the schematic differ:</p>
      <ul class="notes">{#each status.notes as note (note)}<li>{note}</li>{/each}</ul>
    {/if}
    {#if status.skipped.length}<p class="muted">Not on the breadboard: </p><ul class="notes">{#each status.skipped as note (note)}<li class="muted">{note}</li>{/each}</ul>{/if}
  </div>
  {#if analysis.warnings.length}
    <div class="card"><h4>Take care</h4><ul class="notes">{#each analysis.warnings as warning (warning)}<li class="error-text">{warning}</li>{/each}</ul></div>
  {/if}
{/if}

<style>
  .net-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .dot { display: block; width: var(--icon-size); height: var(--icon-size); border-radius: var(--full); border: var(--line-width) solid var(--strong-line); }
  .dot-button { display: grid; place-items: center; }
  .notes { margin: var(--zero); padding-left: var(--space-large); line-height: 1.45; font-size: var(--font-size-normal); }
  .notes li + li { margin-top: var(--space-small); }
</style>
