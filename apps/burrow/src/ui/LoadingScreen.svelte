<!-- LoadingScreen: world generation progress. One bar with a fill, the stage name and the stage count. -->
<script>
  import {app} from "./app.svelte.js";
  const overall = $derived((app.loading.index + app.loading.fraction) / app.loading.count);
</script>

<div class="loading" role="status" aria-live="polite">
  <div class="card">
    <div class="theme-toolbar"><span class="bar-label joined-control">{app.loading.title}</span><div class="bar-fill"></div><span class="bar-readout joined-control">{Math.round(overall * 100)}%</span></div>
    <div class="theme-toolbar progress" role="progressbar" aria-valuenow={Math.round(overall * 100)} aria-valuemin="0" aria-valuemax="100" aria-label={app.loading.label}>
      <span class="fill" style:width="{overall * 100}%"></span><span class="label">{app.loading.label} ({Math.min(app.loading.count, app.loading.index + 1)} of {app.loading.count})</span>
    </div>
  </div>
</div>

<style>
  .loading { flex: 1; display: grid; place-items: center; background: var(--canvas); }
  .card { width: calc(14 * var(--toolbar-step) + var(--line-width)); background: var(--panel); }
  .progress { position: relative; align-items: center; }
  .fill { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); background: var(--accent); opacity: var(--meter-fill-opacity); }
  .label { position: relative; padding: var(--zero) var(--text-inset); font-size: var(--font-size-small); }
</style>
