<script>
  import { app, loadDoc, toast } from '../lib/store.svelte.js';
  import { ACTIONS } from '../lib/actions.js';
  import { DEMOS, buildDemo } from '../demos/index.js';
  import Icon from './Icon.svelte';

  const MENUS = [
    { label: 'File', items: ['file.new', 'file.open', 'file.save', 'file.saveas', '-', 'file.import', 'file.export', '-', 'file.start'] },
    { label: 'Edit', items: ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.pasteinplace', '-', 'edit.duplicate', 'edit.delete', '-', 'edit.selectall', 'edit.deselect'] },
    { label: 'Object', items: ['obj.group', 'obj.ungroup', '-', 'obj.front', 'obj.forward', 'obj.backward', 'obj.back', '-', 'obj.lock', 'obj.unlockall', 'obj.hide', 'obj.showall', '-', 'obj.fliph', 'obj.flipv', 'obj.rot90', 'obj.rot-90', '-', 'align.left', 'align.hcenter', 'align.right', 'align.top', 'align.vcenter', 'align.bottom', '-', 'dist.h', 'dist.v', 'dist.hs', 'dist.vs'] },
    { label: 'Path', items: ['path.unite', 'path.subtract', 'path.intersect', 'path.exclude', '-', 'path.topath', 'path.compound', 'path.release', 'path.clip', 'path.unclip', '-', 'path.reverse', 'path.close', '-', 'path.smooth', 'path.corner', 'path.delpts'] },
    { label: 'Type', items: ['type.outline', 'type.onpath', 'type.release'] },
    { label: 'View', items: ['view.fit', 'view.fitsel', 'view.actual', 'view.in', 'view.out', '-', 'view.guides', 'view.grid', 'view.snapgrid', 'view.rulers', 'view.minimap', 'view.outline', '-', 'art.new', 'art.dup', 'layer.new'] },
    { label: 'Demos', demos: true },
    { label: 'Help', items: ['help.shortcuts', 'help.about'] },
  ];
  let busy = $state(false);
  async function openDemo(id) {
    app.openMenu = null;
    if (busy) return;
    busy = true;
    try {
      const doc = await buildDemo(id);
      loadDoc(doc, doc.name + '.pvec');
      app.dialog = null;
      toast(`Opened demo “${doc.name}”`, 'success', 2500);
    } catch (e) {
      toast('Could not open demo: ' + e.message, 'error', 6000);
    } finally { busy = false; }
  }
  function run(id) {
    app.openMenu = null;
    const a = ACTIONS[id];
    if (!a.enabled || a.enabled()) a.run();
  }
  function toggle(label, e) {
    e.stopPropagation();
    app.openMenu = app.openMenu === label ? null : label;
  }
  function hover(label) { if (app.openMenu && app.openMenu !== label) app.openMenu = label; }
</script>

<header class="bar" data-testid="menubar">
  <button class="brand" onclick={() => (app.dialog = 'start')} title="Start screen" aria-label="Penguin Vector home">
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <defs><linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a6fa8" /><stop offset="1" stop-color="#143452" /></linearGradient></defs>
      <rect width="32" height="32" rx="8" fill="url(#bg1)" />
      <path d="M16 4.5c-5 0-8 4.5-8 10.5 0 6.5 3 12 8 12s8-5.500 8-12C24 9 21 4.500 16 4.500z" fill="#0c2236" />
      <ellipse cx="16" cy="19" rx="5.200" ry="7.500" fill="#fff" />
      <path d="M13.200 12.800l2.800 3 2.800-3z" fill="#ff9a3c" />
      <circle cx="13.600" cy="11.200" r="1" fill="#fff" /><circle cx="18.400" cy="11.200" r="1" fill="#fff" />
      <path d="M12 26.500l-1.800 2h4zM20 26.500l1.800 2h-4z" fill="#ff9a3c" />
    </svg>
    <span>Penguin <b>Vector</b></span>
  </button>
  <nav class="menus">
    {#each MENUS as m (m.label)}
      <div class="menu">
        <button class={["mbtn", { open: app.openMenu === m.label }]} onclick={(e) => toggle(m.label, e)} onmouseenter={() => hover(m.label)} data-testid={'menu-' + m.label.toLowerCase()}>{m.label}</button>
        {#if app.openMenu === m.label}
          <div class="drop" role="menu" onclick={(e) => e.stopPropagation()} onkeydown={() => {}} tabindex="-1">
            {#if m.demos}
              {#each DEMOS as d}
                <button role="menuitem" class="demo" onclick={() => openDemo(d.id)} data-testid={'demo-' + d.id}>
                  <span class="dt">{d.tag}</span><span class="dn">{d.title}</span>
                </button>
              {/each}
            {:else}
              {#each m.items as id}
                {#if id === '-'}<hr />{:else}
                  {const a = $derived(ACTIONS[id])}
                  <button role="menuitem" disabled={a.enabled && !a.enabled()} onclick={() => run(id)} data-testid={'act-' + id}>
                    <span class="ck">{#if a.checked && a.checked()}<Icon name="check" size={13} sw={2.4} />{/if}</span>
                    <span class="lb">{a.label}</span>
                    <kbd>{a.keys || ''}</kbd>
                  </button>
                {/if}
              {/each}
            {/if}
          </div>
        {/if}
      </div>
    {/each}
  </nav>
  <div class="spacer"></div>
  <div class="docname" title={app.fileName}>
    <span class={["dot", { dirty: app.dirty }]}></span>{app.fileName}
  </div>
  <button class="tb" disabled={!app.canUndo} onclick={() => ACTIONS['edit.undo'].run()} title="Undo (Ctrl+Z)" aria-label="Undo" data-testid="undo"><Icon name="undo" size={17} /></button>
  <button class="tb" disabled={!app.canRedo} onclick={() => ACTIONS['edit.redo'].run()} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" data-testid="redo"><Icon name="redo" size={17} /></button>
  <button class="tb" onclick={() => ACTIONS['file.save'].run()} title="Save (Ctrl+S)" aria-label="Save" data-testid="save"><Icon name="save" size={17} /></button>
  <button class="primary" onclick={() => ACTIONS['file.export'].run()} data-testid="export-btn"><Icon name="download" size={15} /> Export</button>
  <a class="suite" href="../../" data-testid="suite-link">Penguin Suite</a>
</header>

<style>
  .bar { display: flex; align-items: center; gap: 6px; height: 44px; padding: 0 10px; background: linear-gradient(#142132, #0f1a28); border-bottom: 1px solid #26394e; color: #dbe9f6; position: relative; z-index: 30; flex: none; }
  .brand { display: flex; align-items: center; gap: 8px; background: none; border: 0; color: #fff; font: 500 15px Inter, system-ui, sans-serif; letter-spacing: .01em; cursor: pointer; padding: 4px 8px 4px 2px; border-radius: 8px; }
  .brand b { color: #5ad1ff; font-weight: 700; }
  .brand:hover { background: #ffffff10; }
  .menus { display: flex; gap: 1px; margin-left: 6px; }
  .menu { position: relative; }
  .mbtn { background: none; border: 0; color: #cfe0f0; font: 500 13px Inter, sans-serif; padding: 7px 10px; border-radius: 7px; cursor: pointer; }
  .mbtn:hover, .mbtn.open { background: #24405b; color: #fff; }
  .drop { position: absolute; top: 100%; left: 0; min-width: 270px; max-height: calc(100vh - 70px); overflow: auto; background: #14222f; border: 1px solid #34506b; border-radius: 10px; padding: 5px; box-shadow: 0 18px 44px rgba(0,0,0,.6); }
  .drop button { display: flex; align-items: center; gap: 6px; width: 100%; text-align: left; background: none; border: 0; color: #dbe9f6; font: 500 12.5px Inter, system-ui, sans-serif; padding: 6px 10px 6px 4px; border-radius: 6px; cursor: pointer; }
  .drop button:hover:not(:disabled) { background: #28527a; }
  .drop button:disabled { opacity: .35; cursor: default; }
  .ck { width: 18px; display: grid; place-items: center; color: #5ad1ff; }
  .lb { flex: 1; }
  kbd { font: 500 11px Inter, sans-serif; color: #7f97ad; }
  hr { border: 0; border-top: 1px solid #263a4f; margin: 4px 2px; }
  .demo { flex-direction: column; align-items: flex-start !important; gap: 1px !important; padding-left: 10px !important; }
  .dt { font: 700 9.5px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #5ad1ff; }
  .dn { font: 600 13px Inter, sans-serif; }
  .spacer { flex: 1; }
  .docname { font: 500 12px Inter, sans-serif; color: #93a9bd; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; align-items: center; gap: 6px; margin-right: 6px; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: #3a566f; }
  .dot.dirty { background: #ff9a3c; }
  .tb { width: 32px; height: 30px; display: grid; place-items: center; background: none; border: 0; border-radius: 7px; color: #cfe0f0; cursor: pointer; }
  .tb:hover:not(:disabled) { background: #24405b; }
  .tb:disabled { opacity: .3; cursor: default; }
  .primary { display: flex; align-items: center; gap: 6px; background: linear-gradient(#3b97f2, #2273c9); border: 1px solid #5db0ff; color: #fff; font: 600 12.5px Inter, sans-serif; padding: 6px 12px; border-radius: 8px; cursor: pointer; margin-left: 4px; }
  .primary:hover { filter: brightness(1.1); }
  .suite { color: #ffb15c; text-decoration: none; font: 600 12.5px Inter, sans-serif; padding: 6px 10px; border: 1px solid #5a4630; border-radius: 8px; margin-left: 8px; background: #2a1f14; }
  .suite:hover { background: #3b2a18; }
</style>
