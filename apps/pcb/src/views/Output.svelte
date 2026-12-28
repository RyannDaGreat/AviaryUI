<!--
  Output view: the files a board factory and an assembler need. Download buttons for each, a preview of what they contain, and a check
  that re-reads the Gerber files and compares them with the board.
-->
<script>
  import {onMount} from "svelte";
  import Workspace from "../components/Workspace.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, fillsNow, notify, runDrcNow} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {commands} from "../state/commands.js";
  import {saveFile} from "../lib/files.js";
  import {downloadsFor, packageFiles} from "../output/package.js";
  import {boardPrintSvg, schematicPrintSvg} from "../output/prints.js";
  import {buyList, groupItems, BOM_COLUMNS} from "../output/bom.js";
  import {pickAndPlaceCsv, throughHoleCsv} from "../output/pnp.js";
  import {summarize} from "../core/drc.js";

  const TABS = [["preview", "Preview"], ["bom", "Parts list"], ["place", "Placement"], ["check", "Check"]];
  const BYTES_PER_KB = 1024;

  let tab = $state("preview"), side = $state("top"), what = $state("board");
  let check = $state.raw(null), checking = $state(false), working = $state("");

  const project = $derived($state.snapshot(app.project));
  const options = $derived({fills: fillsNow(), pads: calc.pads});
  const downloads = $derived(downloadsFor(project, options));
  const bom = $derived(groupItems(buyList(project)));
  const preview = $derived(what === "schematic" ? schematicPrintSvg(project) : boardPrintSvg(project, {...options, side}));
  const files = $derived(Object.entries(packageFiles(project, {...options, assembly: true})));
  const drcSummary = $derived(summarize(app.drc));
  const GROUPS = [["Factory", [0, 1]], ["Parts", [2, 3]], ["Pictures", [4, 5, 6, 7]]];

  /** Pure function. A size in bytes as a short text. @example sizeText(2048) // '2.0 kB' */
  const sizeText = bytes => (bytes < BYTES_PER_KB ? `${bytes} B` : `${(bytes / BYTES_PER_KB).toFixed(1)} kB`);

  /** Command. Make one file and save it. */
  async function download(entry) {
    working = entry.name;
    try {
      const saved = await saveFile(entry.name, await entry.make(), entry.mime);
      if (saved) notify(`Saved ${saved}`);
    } catch (error) {
      notify(`Could not make ${entry.name}: ${error.message}`);
      throw error;
    } finally {
      working = "";
    }
  }

  /** Command. Read the Gerber and drill files back with an independent reader and compare them with the board. */
  async function runCheck() {
    checking = true; tab = "check";
    try {
      const {checkGerbers} = await import("../output/gerberCheck.js");
      const made = Object.fromEntries(Object.entries(packageFiles(project, options)).filter(([name]) => /\.(gbr|drl)$/.test(name)));
      check = await checkGerbers(made, project.board, project.library.footprints, options);
      notify(check.ok ? "The files read back the same as the board" : "The files differ from the board: see Check");
    } finally {
      checking = false;
    }
  }

  onMount(() => commands.register({id: "out.check", label: "Check the Gerber files", group: "Output", icon: "mdi:check-decagram-outline", when: ctx => ctx.view === "output", run: runCheck}));
</script>

{#snippet tools()}
  {#each TABS as [id, label] (id)}
    <button class="theme-control theme-tab" class:active={tab === id} type="button" aria-pressed={tab === id} use:squares={{min: 3}} onclick={() => { tab = id; }}>{label}</button>
  {/each}
  {#if tab === "preview"}
    <button class="theme-control sq-3" class:toggled={what === "board" && side === "top"} type="button" onclick={() => { what = "board"; side = "top"; }}>Top</button>
    <button class="theme-control sq-3" class:toggled={what === "board" && side === "bottom"} type="button" onclick={() => { what = "board"; side = "bottom"; }}>Bottom</button>
    <button class="theme-control sq-3" class:toggled={what === "schematic"} type="button" onclick={() => { what = "schematic"; }}>Schematic</button>
  {/if}
  <div class="bar-fill"></div>
  <button class="theme-control sq-4" type="button" onclick={runDrcNow}>Run DRC</button>
  <button class="theme-control bar-primary sq-5" type="button" disabled={checking} onclick={runCheck}><iconify-icon icon="mdi:check-decagram-outline"></iconify-icon>Check files</button>
{/snippet}

{#snippet left()}
  <div class="scroll">
    {#each GROUPS as [group, indexes] (group)}
      <div class="list-group">{group}</div>
      {#each indexes as i (i)}
        {@const entry = downloads[i]}
        <button class="list-row dl" type="button" disabled={working === entry.name} aria-label={`Download ${entry.label}`} onclick={() => download(entry)}>
          <iconify-icon icon="mdi:download-outline"></iconify-icon><span class="grow" title={entry.name}>{entry.label}</span>
        </button>
      {/each}
    {/each}
    <div class="list-group">Files in the assembly zip</div>
    {#each files as [name, text] (name)}<div class="list-row file"><span class="grow" title={name}>{name}</span><span class="code">{sizeText(text.length)}</span></div>{/each}
  </div>
{/snippet}

{#snippet center()}
  <div class="out-center">
    {#if tab === "preview"}
      <div class="preview-sheet" class:sch-sheet={what === "schematic"}>{@html preview}</div>
    {:else if tab === "bom"}
      <table class="grid" aria-label="Parts list">
        <thead><tr>{#each BOM_COLUMNS as c (c)}<th>{c}</th>{/each}</tr></thead>
        <tbody>{#each bom as row (row.refs.join())}<tr><td>{row.refs.join(", ")}</td><td>{row.value}</td><td>{row.footprint}</td><td>{row.refs.length}</td><td>{row.description}</td></tr>{/each}</tbody>
      </table>
    {:else if tab === "place"}
      <div class="prose"><h3>Surface mount parts</h3><pre>{pickAndPlaceCsv(project)}</pre><h3>Through-hole parts</h3><pre>{throughHoleCsv(project)}</pre></div>
    {:else}
      {#if checking}<div class="prose">Reading the files back...</div>
      {:else if !check}<div class="prose"><h3>Check the files</h3><p>This writes every Gerber and drill file, reads them back with a separate program, draws what it read, and compares that picture with your board. If they match, the factory will see what you see.</p></div>
      {:else}
        <div class="prose"><h3>{check.ok ? "The files match the board" : "The files do not match the board"}</h3>{#each check.messages as m (m)}<p>{m}</p>{/each}</div>
        <table class="grid" aria-label="Gerber check">
          <thead><tr><th>Layer</th><th>Pads</th><th>Strokes</th><th>Areas</th><th>Picture difference</th></tr></thead>
          <tbody>{#each check.layers as l (l.file)}{@const d = check.diffs.find(x => x.layer === l.layer)}<tr><td>{l.file}</td><td>{l.flashes} / {l.expected.flashes}</td><td>{l.draws} / {l.expected.draws}</td><td>{l.regions} / {l.expected.regions}</td><td>{d ? `${d.mismatchPercent.toFixed(2)} %` : "n/a"}</td></tr>{/each}</tbody>
        </table>
        <div class="prose"><h3>Drill files</h3></div>
        <table class="grid" aria-label="Drill check">
          <thead><tr><th>File</th><th>Holes</th><th>Expected</th><th>Missing</th><th>Extra</th></tr></thead>
          <tbody>{#each check.drills as d (d.file)}<tr><td>{d.file}</td><td>{d.holes}</td><td>{d.expected}</td><td>{d.missing.length}</td><td>{d.extra.length}</td></tr>{/each}</tbody>
        </table>
        <div class="reread">{#each check.layers.filter(l => l.svg) as l (l.file)}<figure><figcaption>{l.layer}: read back from the file</figcaption><div class="reread-img">{@html l.svg}</div></figure>{/each}</div>
      {/if}
    {/if}
  </div>
{/snippet}

{#snippet inspector()}
  <div class="card"><h4>Ready for the factory?</h4>
    <p>{!app.drcRan ? "Run DRC first: it finds tracks that touch or sit too close." : drcSummary.errors ? `DRC found ${drcSummary.errors} errors. The factory may reject this board.` : "DRC found no errors."}</p></div>
  <div class="card"><h4>What to do with these</h4>
    <p>Upload the Fabrication zip to a board house: it holds the Gerber files (one picture per layer) and the drill files. For assembly, also give them the parts list and the placement file.</p></div>
  <div class="card"><h4>Board</h4><p>{project.board.layers} copper layers, {project.board.footprints.length} parts, {project.board.tracks.length} tracks, {project.board.vias.length} vias.</p></div>
{/snippet}

<Workspace {tools} {left} {center} {inspector} checks="pcb" leftLabel="Downloads" />

<style>
  .out-center { position: absolute; inset: var(--zero); overflow: auto; background: var(--canvas); }
  .preview-sheet { position: absolute; inset: var(--zero); padding: var(--space-large); display: flex; }  /* the picture fits the pane, whole */
  .preview-sheet :global(svg) { width: var(--full); height: var(--full); background: var(--background); }
  .list-row.dl { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .list-row.file { cursor: default; }
  .list-row.file:hover { background: transparent; }
  table.grid { width: var(--full); border-collapse: collapse; font-size: var(--font-size-normal); }
  table.grid th, table.grid td { text-align: left; padding: var(--space-small) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  table.grid th { font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); font-weight: normal; }
  pre { font-family: var(--font-code); font-size: var(--font-size-small); margin: var(--zero); white-space: pre-wrap; }
  .reread { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(8 * var(--toolbar-height)), 1fr)); gap: var(--space-large); padding: var(--space-large); }
  .reread-img :global(svg) { width: var(--full); height: auto; background: var(--background); border: var(--line-width) solid var(--line); }
  figcaption { font-size: var(--font-size-small); color: var(--muted); margin-bottom: var(--space-small); }
</style>
