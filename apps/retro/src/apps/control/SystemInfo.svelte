<!--
  System: what this computer is — the system, its maker, memory, and how full its disk is.
-->
<script>
  import {nodeSize, formatSize} from "../../os/vfs.js";

  let {os, win, draft = $bindable(), onchange} = $props();

  const MACHINES = {
    floe95: {cpu: "FLOE 486DX2 at 66 MHz", memory: "16.0 MB RAM", disk: 540},
    floe98: {cpu: "FLOE Penta-II at 300 MHz", memory: "64.0 MB RAM", disk: 4300},
    pebble: {cpu: "Pebble 68040 at 33 MHz", memory: "8 MB built-in memory", disk: 230},
    floexb: {cpu: "FLOE Quad-Fin at 1.4 GHz", memory: "256 MB of RAM", disk: 40000},
  };
  const machine = $derived(MACHINES[os.skin]);
  const used = $derived(nodeSize(os.volume));
  const capacity = $derived(machine.disk * 1024 * 1024);
</script>

<div class="system">
  <img class="logo" src={os.icon(os.skin === "pebble" ? "logo-pebble" : "logo-floe", 48)} alt="" />
  <div class="facts">
    <p class="bold">{os.def.name}</p>
    <p>A {os.def.style}, {os.def.era}</p>
    <p>Rookery Systems, Inc.</p>
    <p>&nbsp;</p>
    <p>Registered to: {draft.user}</p>
    <p>Computer: {machine.cpu}</p>
    <p>{machine.memory}</p>
    <p>&nbsp;</p>
    <p>Disk: {formatSize(used)} used of {formatSize(capacity)}</p>
    <div class="r-progress"><div class="r-progress-bar" style="width:{Math.max(1, used / capacity * 100)}%"></div></div>
  </div>
</div>

<style>
  .system { --gap: 14px; --logo: 64px; display: flex; gap: var(--gap); }
  .logo { width: var(--logo); height: var(--logo); image-rendering: pixelated; }
  .facts { flex: 1; }
  .facts p { margin: 0; line-height: 1.35; }
  .bold { font-weight: var(--r-font-bold); }
</style>
