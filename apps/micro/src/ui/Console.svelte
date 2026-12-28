<!--
  Console: Problems (compiler diagnostics, click to jump), Output (build log and memory use), Circuit (simulator warnings).
-->
<script>
  import {build, view} from "../state/runtime.svelte.js";

  let {tab = $bindable("problems"), ongoto = () => {}} = $props();

  const result = $derived(build.result);
  const problems = $derived(result?.diagnostics ?? []);
  const errors = $derived(problems.filter(d => d.severity === "error").length);
  const warnings = $derived(view.snap?.warnings ?? []);
  const percent = (used, max) => Math.round(100 * used / max);
  const size = $derived(result?.size);
  const TABS = $derived([
    {id: "problems", label: "Problems", count: problems.filter(d => d.severity !== "note").length},
    {id: "output", label: "Output", count: 0},
    {id: "circuit", label: "Circuit", count: warnings.length},
  ]);
  const ICONS = {error: "mdi:alert-circle-outline", warning: "mdi:alert-outline", note: "mdi:information-outline"};
</script>

<section class="console" aria-label="Console">
  <div class="theme-toolbar" aria-label="Console tabs">
    {#each TABS as t}
      <button class="theme-control theme-tab sq-3" class:active={tab === t.id} type="button" aria-pressed={tab === t.id} onclick={() => (tab = t.id)}>{t.label}{#if t.count} <span class="badge">{t.count}</span>{/if}</button>
    {/each}
    <div class="bar-fill"></div>
    <span class="bar-readout" role="status">
      {#if build.phase === "compiling"}{build.stage}…
      {:else if build.error}Toolchain error
      {:else if result}{errors ? `${errors} error${errors > 1 ? "s" : ""}` : "Build OK"}{#if size}{" · "}{size.flashUsed} B flash ({percent(size.flashUsed, size.flashMax)}%) · {size.ramUsed} B RAM{/if}
      {:else}Not built yet{/if}
    </span>
  </div>
  <div class="content" role="log" aria-label={TABS.find(t => t.id === tab).label}>
    {#if tab === "problems"}
      {#if build.error}<div class="row error"><iconify-icon icon={ICONS.error}></iconify-icon><span class="msg">{build.error}</span></div>{/if}
      {#each problems as d}
        <button class="row {d.severity}" type="button" onclick={() => ongoto(d.file, d.line, d.col)}>
          <iconify-icon icon={ICONS[d.severity] ?? ICONS.note}></iconify-icon>
          <span class="where">{d.file ?? "toolchain"}{d.line ? `:${d.line}` : ""}</span><span class="msg">{d.message}</span>
        </button>
      {/each}
      {#if !problems.length && !build.error}<p class="empty">{result ? "No problems." : "Press Run (Ctrl+Enter) or Verify to build the sketch."}</p>{/if}
    {:else if tab === "output"}
      {#if size}<pre>Sketch uses {size.flashUsed} bytes ({percent(size.flashUsed, size.flashMax)}%) of program storage space. Maximum is {size.flashMax} bytes.
Global variables use {size.ramUsed} bytes ({percent(size.ramUsed, size.ramMax)}%) of dynamic memory, leaving {size.ramMax - size.ramUsed} bytes for local variables. Maximum is {size.ramMax} bytes.
{result.stages.map(s => `${s.name}: ${Math.round(s.ms)} ms`).join("\n")}</pre>{/if}
      <pre>{result?.log || (result ? "" : "No build output yet.")}</pre>
    {:else}
      {#each warnings as w}<div class="row warning"><iconify-icon icon={ICONS.warning}></iconify-icon><span class="where">{w.partId ?? "circuit"}</span><span class="msg">{w.text}</span></div>{/each}
      {#if !warnings.length}<p class="empty">No circuit warnings.</p>{/if}
    {/if}
  </div>
</section>

<style>
  .console .bar-readout { justify-content: flex-start; min-width: var(--zero); }  /* a narrow pane cuts the end of the status, never its first words */
  .console { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); background: var(--panel); }
  .content { flex: 1; min-height: var(--zero); overflow: auto; font-size: var(--font-size-small); }
  .row { display: flex; align-items: center; gap: var(--space-small); width: var(--full); height: var(--row-height); padding: var(--zero) var(--text-inset); border: none; background: none; text-align: left; color: var(--text); }
  button.row { cursor: pointer; }
  button.row:hover { background: var(--hover); }
  .row.error iconify-icon { color: var(--color-error); }
  .row.warning iconify-icon { color: var(--color-warn); }
  .where { font-family: var(--font-code); color: var(--muted); white-space: nowrap; }
  .msg { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  pre { margin: var(--zero); padding: var(--space-small) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-small); white-space: pre-wrap; color: var(--muted); }
  .empty { margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); }
  .badge { margin-left: var(--space-small); color: var(--accent); }
</style>
