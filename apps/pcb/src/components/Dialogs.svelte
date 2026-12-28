<!--
  Dialogs: the welcome screen, the demo browser, board setup and help. App.svelte calls show('welcome' | 'demos' | 'setup' | 'help').
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";
  import {app, commit, notify} from "../state/store.svelte.js";
  import {commands} from "../state/commands.js";
  import {DEMOS} from "../demos/index.js";
  import {openDemo, openProject, startBlank} from "../state/actions.js";
  import {copperLayers} from "../core/model.js";
  import {outlineBox} from "../core/board.js";

  let {context} = $props();
  const refs = {}, shown = $state({welcome: false, demos: false, setup: false, help: false});
  const DIALOG_SQUARES = 6;  // width of a number field's label

  /** Command. Open one dialog. */
  export async function show(name) {
    shown[name] = true;
    await tick();
    refs[name].open();
  }

  /** Command. Run something, then close the dialog (errors are shown as a message and re-thrown). */
  async function then(name, work) {
    refs[name].close();
    try { await work(); } catch (error) { notify(error.message); throw error; }
  }

  const box = $derived(outlineBox(app.project.board));
  const rules = $derived(app.project.board.rules);
  const RULE_FIELDS = [["clearance", "Gap between copper"], ["trackWidth", "Track width"], ["viaDia", "Via diameter"], ["viaDrill", "Via drill"], ["minTrackWidth", "Narrowest track"], ["copperEdge", "Copper to edge"]];

  /** Command. Make the board outline a rectangle of this size, corner at 0,0. */
  function setSize(w, h) {
    if (!(w > 0 && h > 0)) return notify("Board width and height must be above zero");
    commit("Board size", project => { project.board.outline = [[0, 0], [w, 0], [w, h], [0, h]]; });
  }

  /** Command. Set the number of copper layers. */
  function setLayers(layers) { commit("Board layers", project => { project.board.layers = layers; }); }

  /** Command. Set a design rule (mm). */
  function setRule(key, value) {
    const number = Number(value);
    if (!(number > 0)) return notify("A rule must be a number above zero");
    commit("Design rule", project => { project.board.rules[key] = number; });
  }

  const groups = $derived.by(() => {
    const map = new Map();
    for (const c of commands.palette(context).filter(c => c.keys)) map.set(c.group ?? "General", [...(map.get(c.group ?? "General") ?? []), c]);
    return [...map];
  });
</script>

{#if shown.welcome}
  <Modal bind:this={refs.welcome} title="Welcome" class="wide" cancel="Close" onclose={() => { shown.welcome = false; }}>
    <div class="dialog-grid">
      <div class="prose" style:padding="var(--zero)">
        <h3>Penguin Circuit</h3>
        <p>Draw a circuit, lay it out on a board, and get the files a factory needs. New to this? Start with the breadboard demo: it shows the same circuit three ways.</p>
      </div>
      <div class="tile-grid">
        <button class="tile" type="button" onclick={() => then("welcome", () => openDemo("blinker"))}><iconify-icon icon="mdi:developer-board"></iconify-icon>Breadboard demo</button>
        <button class="tile" type="button" onclick={() => then("welcome", startBlank)}><iconify-icon icon="mdi:file-outline"></iconify-icon>Blank project</button>
        <button class="tile" type="button" onclick={() => then("welcome", openProject)}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Open a file</button>
      </div>
      <div class="prose" style:padding="var(--zero)"><h3>More demos</h3></div>
      <div class="tile-grid">
        {#each DEMOS as demo (demo.id)}<button class="demo-card" type="button" onclick={() => then("welcome", () => openDemo(demo.id))}><span class="title">{demo.name}</span><span class="meta">{demo.parts}</span></button>{/each}
      </div>
    </div>
  </Modal>
{/if}

{#if shown.demos}
  <Modal bind:this={refs.demos} title="Demos" class="wide" cancel="Close" onclose={() => { shown.demos = false; }}>
    <div class="dialog-grid demo-grid">
      {#each DEMOS as demo (demo.id)}
        <button class="demo-card" type="button" data-demo={demo.id} onclick={() => then("demos", () => openDemo(demo.id))}>
          <span class="title">{demo.name}</span><span class="meta">{demo.level} · {demo.parts}</span><span class="desc">{demo.desc}</span>
        </button>
      {/each}
    </div>
  </Modal>
{/if}

{#if shown.setup}
  <Modal bind:this={refs.setup} title="Board setup" cancel="Close" onclose={() => { shown.setup = false; }}>
    <div class="dialog-grid">
      <div class="form-bar"><span class="bar-label sq-{DIALOG_SQUARES}">Copper layers</span>
        {#each [2, 4] as n (n)}<button class="theme-control sq-2" class:toggled={app.project.board.layers === n} type="button" onclick={() => setLayers(n)}>{n}</button>{/each}<div class="bar-fill"></div></div>
      <div class="form-bar"><span class="bar-label sq-{DIALOG_SQUARES}">Width mm</span><label class="bar-field value-code"><input type="number" step="0.5" aria-label="Board width" value={box.x2 - box.x1} onchange={e => setSize(Number(e.currentTarget.value), box.y2 - box.y1)} /></label></div>
      <div class="form-bar"><span class="bar-label sq-{DIALOG_SQUARES}">Height mm</span><label class="bar-field value-code"><input type="number" step="0.5" aria-label="Board height" value={box.y2 - box.y1} onchange={e => setSize(box.x2 - box.x1, Number(e.currentTarget.value))} /></label></div>
      {#each RULE_FIELDS as [key, name] (key)}
        <div class="form-bar"><span class="bar-label sq-{DIALOG_SQUARES}">{name}</span><label class="bar-field value-code"><input type="number" step="0.05" aria-label={name} value={rules[key]} onchange={e => setRule(key, e.currentTarget.value)} /></label></div>
      {/each}
      <p class="muted">{copperLayers(app.project.board).join(", ")}. Rules are in millimetres and match what low-cost board houses make. The design rule check uses them.</p>
    </div>
  </Modal>
{/if}

{#if shown.help}
  <Modal bind:this={refs.help} title="Help" class="wide" cancel="Close" onclose={() => { shown.help = false; }}>
    <div class="prose" style:padding="var(--zero)">
      <h3>How it fits together</h3>
      <p>The <b>Breadboard</b>, <b>Schematic</b> and <b>Board</b> views show one circuit. Wire parts on the breadboard and the schematic gets the same connections. Press Update PCB in the schematic and every part appears on the board with thin lines (the ratsnest) showing what to join. The <b>3D</b> view shows the finished board. <b>Output</b> makes the factory files.</p>
      <h3>Mouse</h3>
      <p>Wheel zooms. Middle or right button drags the view, or hold Space and drag. Click to select, drag to move, drag on empty space to box-select. In the wire tool, click to start, click to turn, double-click or Esc to stop.</p>
      <h3>Keys</h3>
    </div>
    <div class="help-keys">
      {#each groups as [group, list] (group)}
        <div class="list-group">{group}</div>
        {#each list as c (c.id)}<div class="list-row"><span class="grow">{c.label}</span><KeyCombo keys={c.keys} /></div>{/each}
      {/each}
    </div>
  </Modal>
{/if}

<style>
  .demo-grid { grid-template-columns: repeat(2, 1fr); }
  .help-keys { max-height: calc(14 * var(--toolbar-height)); overflow-y: auto; border: var(--line-width) solid var(--line); margin-top: var(--space-medium); }
  .help-keys .list-row { cursor: default; }
  .help-keys .list-row:hover { background: transparent; }
</style>
