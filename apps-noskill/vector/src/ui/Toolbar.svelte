<script>
  import { app, setTool } from '../lib/store.svelte.js';
  import { TOOLS } from '../lib/actions.js';
  import { finishPen, penActive } from '../lib/interact.svelte.js';
  import Icon from './Icon.svelte';

  function pick(id) {
    if (penActive()) finishPen();
    setTool(id);
  }
  const fillCss = $derived.by(() => {
    const f = app.cur.fill;
    if (!f) return 'transparent';
    if (f.t === 'solid') return f.c;
    return `linear-gradient(135deg, ${f.stops[0].c}, ${f.stops[f.stops.length - 1].c})`;
  });
  const strokeCss = $derived(app.cur.stroke && app.cur.stroke.paint ? (app.cur.stroke.paint.t === 'solid' ? app.cur.stroke.paint.c : app.cur.stroke.paint.stops[0].c) : 'transparent');
  const GROUPS = [['select', 'direct'], ['pen', 'pencil'], ['rect', 'ellipse', 'polygon', 'star', 'line'], ['text', 'artboard', 'gradient', 'eyedropper'], ['hand', 'zoom']];
</script>

<aside class="tools" data-testid="toolbar" aria-label="Tools">
  {#each GROUPS as g, gi}
    {#if gi > 0}<hr />{/if}
    {#each g as id}
      {const t = $derived(TOOLS.find((x) => x.id === id))}
      <button class={[{ on: app.tool === t.id }]} onclick={() => pick(t.id)} title={`${t.label} (${t.key})`} aria-label={t.label} aria-pressed={app.tool === t.id} data-testid={'tool-' + t.id}>
        <Icon name={t.icon} size={19} />
        <span class="k">{t.key}</span>
      </button>
    {/each}
  {/each}
  <div class="grow"></div>
  <div class="fs" title="Current fill and stroke for new objects">
    <span class={["st", { none: strokeCss === 'transparent' }]} style:background={strokeCss}><i></i></span>
    <span class={["fl", { none: fillCss === 'transparent' }]} style:background={fillCss}></span>
  </div>
</aside>

<style>
  .tools { width: 50px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 8px 0; background: #101b28; border-right: 1px solid #22364a; overflow-y: auto; overflow-x: hidden; }
  button { position: relative; width: 38px; height: 36px; display: grid; place-items: center; background: none; border: 1px solid transparent; border-radius: 9px; color: #b4c9dc; cursor: pointer; padding: 0; }
  button:hover { background: #1b3248; color: #fff; }
  button.on { background: linear-gradient(#2d6aa3, #25588a); color: #fff; border-color: #4f9be0; box-shadow: 0 0 0 1px #0006 inset, 0 2px 8px #4aa3ff33; }
  .k { position: absolute; right: 3px; bottom: 1px; font: 700 8px Inter, sans-serif; opacity: .45; }
  hr { width: 26px; border: 0; border-top: 1px solid #243a50; margin: 4px 0; }
  .grow { flex: 1; }
  .fs { position: relative; width: 36px; height: 36px; margin-bottom: 6px; }
  .fl, .st { position: absolute; width: 22px; height: 22px; border-radius: 5px; border: 1.5px solid #fff9; }
  .fl { left: 0; top: 0; }
  .st { right: 0; bottom: 0; background-clip: padding-box; z-index: 0; }
  .st i { position: absolute; inset: 5px; background: #101b28; border-radius: 2px; }
  .fl { z-index: 1; }
  .none { background-image: linear-gradient(135deg, transparent 46%, #ff4d4d 47% 53%, transparent 54%) !important; background-color: #0a131d !important; }
</style>
