<!--
  "About This Computer" (Pebble): the system name and logo, total memory and the largest unused block, and one bar
  per open program showing how much of the memory it uses. Opened as a window from the logo menu.
-->
<script module>
  const TOTAL_K = 8192;   // the machine's memory in K, a typical early-90s configuration
  const SYSTEM_K = 2304;  // what the system itself uses
  const DEFAULT_K = 600;  // a program's partition when it is not listed below
  const PROGRAM_K = {explorer: 0, jotter: 512, doodle: 1500, calc: 128, crevasse: 256, toboggan: 768, patience: 512,
    player: 900, control: 192, navigator: 1800};

  /**
   * Pure function. The memory rows for a set of open programs: the system first, then each program once.
   *
   * Args:
   *   apps ({id, name}[]): open programs (duplicates allowed: a program is listed once)
   *
   * Returns:
   *   {rows: {name, k, used}[], free: number}  k = partition size in K, used = the filled part (0..1); free in K
   *
   * Examples:
   *   memoryRows([{id: "calc", name: "Calculator"}, {id: "calc", name: "Calculator"}]).rows.length // 2
   *   memoryRows([]).free // 5888
   */
  export function memoryRows(apps) {
    const unique = [...new Map(apps.map(app => [app.id, app])).values()].filter(app => PROGRAM_K[app.id] !== 0);
    const rows = [{name: "System Software", k: SYSTEM_K, used: 0.82},
      ...unique.map((app, i) => ({name: app.name, k: PROGRAM_K[app.id] ?? DEFAULT_K, used: 0.45 + (i % 3) * 0.15}))];
    return {rows, free: Math.max(0, TOTAL_K - rows.reduce((sum, row) => sum + row.k, 0))};
  }
</script>

<script>
  let {os, win} = $props();

  const open = $derived(os.windows.filter(w => !w.owner && !w.appId.startsWith("__")).map(w => ({id: w.appId, name: os.appName(w.appId)})));
  const memory = $derived(memoryRows(open));
  /** Pure function. Memory as the period showed it. Example: format(8192) // "8,192K" */
  function format(k) { return k.toLocaleString("en-US") + "K"; }
</script>

<div class="about">
  <div class="head">
    <img src={os.icon("logo-pebble", 48)} alt="" />
    <div>
      <b class="name">{os.def.name}</b>
      <span>© Pebble Systems, 1983–{os.def.era}</span>
    </div>
  </div>
  <div class="totals">
    <span>Total Memory:</span><span>{format(TOTAL_K)}</span>
    <span>Largest Unused Block:</span><span>{format(memory.free)}</span>
  </div>
  <div class="r-sep"></div>
  <div class="rows">
    {#each memory.rows as row}
      <span class="label">{row.name}</span>
      <span class="k">{format(row.k)}</span>
      <span class="bar"><span style="width:{row.used * 100}%"></span></span>
    {/each}
  </div>
</div>

<style>
  .about {
    --pad: 12px; --gap: 10px; --logo: 48px; --bar-h: 10px; --bar-w: 120px; --col-gap: 12px;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad); background: var(--r-window); color: var(--r-window-text); overflow: auto;
  }
  .head { display: flex; align-items: center; gap: var(--gap); }
  .head img { width: var(--logo); height: var(--logo); image-rendering: pixelated; }
  .head div { display: flex; flex-direction: column; }
  .name { font-size: 1.3em; }
  .totals { display: grid; grid-template-columns: max-content max-content; gap: 2px var(--col-gap); }
  .rows { display: grid; grid-template-columns: 1fr max-content var(--bar-w); gap: 4px var(--col-gap); align-items: center; }
  .k { text-align: right; }
  .bar { height: var(--bar-h); border: 1px solid #000; background: #fff; display: flex; }
  .bar span { background: repeating-linear-gradient(to right, #444 0 1px, #9b9bff 1px 3px); border-right: 1px solid #000; }
</style>
