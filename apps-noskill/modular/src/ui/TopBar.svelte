<script>
  import { S, UI, live, setMaster, hasAutosave } from '../lib/store.svelte.js';
  import { actions } from '../lib/actions.js';
  import { CATS, MODULES } from '../lib/defs.js';
  import { DEMOS } from '../lib/demos.js';
  import { hasFSA } from '../lib/io.js';
  import Logo from './Logo.svelte';

  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
  const C = mac ? '⌘' : 'Ctrl+';
  const cats = Object.entries(CATS).map(([id, c]) => ({ id, ...c, mods: Object.entries(MODULES).filter(([, d]) => d.cat === id).map(([type, d]) => ({ type, name: d.name, desc: d.desc })) }));

  function toggle(name) { UI.menu = UI.menu === name ? null : name; }
  function hover(name) { if (UI.menu) UI.menu = name; }
  function run(fn, ...a) { UI.menu = null; fn(...a); }

  const fileItems = $derived([
    { l: 'New patch', k: 'Alt+N', a: actions.newPatch },
    { l: 'Open…', k: C + 'O', a: actions.open },
    { l: 'Save', k: C + 'S', a: actions.save },
    { l: 'Save as…', k: C + 'Shift+S', a: actions.saveAs },
    { sep: 1 },
    { l: UI.recording ? 'Stop recording' : 'Record output to WAV', k: 'Alt+R', a: actions.record },
    { sep: 1 },
    { l: hasFSA() ? 'Files: saved with the File System Access API' : 'Files: saved via download link (no file-picker API here)', dim: 1 },
  ]);
  const editItems = $derived([
    { l: 'Undo', k: C + 'Z', a: actions.undo, off: !UI.canUndo },
    { l: 'Redo', k: C + 'Shift+Z', a: actions.redo, off: !UI.canRedo },
    { sep: 1 },
    { l: 'Copy', k: C + 'C', a: actions.copy, off: !S.selection.length },
    { l: 'Paste', k: C + 'V', a: actions.paste },
    { l: 'Duplicate', k: C + 'D', a: actions.duplicate, off: !S.selection.length },
    { l: 'Select all', k: C + 'A', a: actions.selectAll },
    { l: 'Delete', k: 'Del', a: actions.deleteSelection },
    { sep: 1 },
    { l: 'Tidy layout', k: 'Alt+T', a: actions.tidy },
    { l: 'Panic (clear audio memory)', k: 'Alt+P', a: actions.panic },
  ]);
  const viewItems = $derived([
    { l: 'Fit all modules', k: 'Home', a: actions.fit },
    { l: 'Zoom in', k: '+', a: actions.zoomIn },
    { l: 'Zoom out', k: '−', a: actions.zoomOut },
    { l: 'Zoom 100%', k: '0', a: actions.zoomReset },
    { l: UI.minimap ? 'Hide minimap' : 'Show minimap', a: () => (UI.minimap = !UI.minimap) },
    { sep: 1 },
    { l: 'Keyboard shortcuts', k: 'F1', a: actions.help },
  ]);

  const levelPct = $derived(Math.min(100, Math.max(0, ((20 * Math.log10(Math.max(live.out[0], live.out[1]) + 1e-5) + 48) / 48) * 100)));
  function fmtTime(s) { const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
  const audioLabel = $derived(
    UI.audioError ? 'Audio error'
      : UI.audioState === 'running' ? (UI.audioMode === 'worklet' ? 'Audio on' : 'Audio on (compat)')
      : UI.audioState === 'off' ? 'Start audio' : 'Audio paused');
</script>

<header class="topbar">
  <div class="brand">
    <Logo size={30} />
    <div class="brandtxt"><b>Penguin</b> Modular</div>
  </div>

  <nav class="menus" aria-label="Main menu">
    {#each [['File', fileItems], ['Edit', editItems], ['View', viewItems]] as [name, items]}
      <div class="menuwrap">
        <button class={['menubtn', (UI.menu === name) && 'open']} onclick={(e) => { e.stopPropagation(); toggle(name); }} onmouseenter={() => hover(name)} aria-haspopup="menu" aria-expanded={UI.menu === name}>{name}</button>
        {#if UI.menu === name}
          <div class="dropdown" role="menu">
            {#each items as it}
              {#if it.sep}<hr />
              {:else}<button class={['mi', (it.dim) && 'dim']} role="menuitem" disabled={it.off || it.dim} onclick={(e) => { e.stopPropagation(); run(it.a); }}><span>{it.l}</span><kbd>{it.k || ''}</kbd></button>{/if}
            {/each}
          </div>
        {/if}
      </div>
    {/each}

    <div class="menuwrap">
      <button class={['menubtn add', (UI.menu === 'Add') && 'open']} onclick={(e) => { e.stopPropagation(); toggle('Add'); }} onmouseenter={() => hover('Add')} aria-haspopup="menu" aria-expanded={UI.menu === 'Add'}>+ Add module</button>
      {#if UI.menu === 'Add'}
        <div class="dropdown mega" role="menu">
          {#each cats as c}
            <div class="megacol" style="--accent:{c.color}">
              <h4>{c.name}</h4>
              {#each c.mods as m}
                <button role="menuitem" class="mi" title={m.desc} onclick={(e) => { e.stopPropagation(); run(actions.addModule, m.type); }}>{m.name}</button>
              {/each}
            </div>
          {/each}
          <div class="megafoot">Tip: press <kbd>/</kbd> to search, or double-click the rack.</div>
        </div>
      {/if}
    </div>

    <div class="menuwrap">
      <button class={['menubtn demos', (UI.menu === 'Demos') && 'open']} onclick={(e) => { e.stopPropagation(); toggle('Demos'); }} onmouseenter={() => hover('Demos')} aria-haspopup="menu" aria-expanded={UI.menu === 'Demos'}>★ Demos</button>
      {#if UI.menu === 'Demos'}
        <div class="dropdown demomenu" role="menu">
          {#each DEMOS as d, i}
            <button role="menuitem" class="mi demo" onclick={(e) => { e.stopPropagation(); run(actions.loadDemo, d.id); }}>
              <span class="dn">{d.name}</span><span class="dd">{d.blurb}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </nav>

  <div class="spacer"></div>

  <input class="patchname" bind:value={S.name} spellcheck="false" aria-label="Patch name" title="Patch name" onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
  <button class="iconbtn" onclick={actions.undo} disabled={!UI.canUndo} title="Undo ({C}Z)" aria-label="Undo">↶</button>
  <button class="iconbtn" onclick={actions.redo} disabled={!UI.canRedo} title="Redo ({C}Shift+Z)" aria-label="Redo">↷</button>

  <button class={['recbtn', (UI.recording) && 'on']} onclick={actions.record} title="Record the output to a WAV file (Alt+R)">
    <span class="dot"></span>{UI.recording ? fmtTime(UI.recSeconds) : 'REC'}
  </button>

  <div class="master" title="Master volume">
    <span class="mlabel">VOL</span>
    <input type="range" min="0" max="1.2" step="0.01" value={UI.master} oninput={(e) => setMaster(+e.currentTarget.value)} aria-label="Master volume" />
    <div class="lvl"><div class={[(levelPct > 95) && 'hot']} style="width:{levelPct}%"></div></div>
  </div>

  <button class={['powerbtn', (UI.audioState === 'running') && 'on', (!!UI.audioError) && 'err']} onclick={actions.toggleAudio} title={UI.audioNote || 'Start / pause audio (Space)'}>
    <span class="pdot"></span>{audioLabel}
  </button>
  <a class="suite" href="../../" title="Back to the Penguin Suite hub">Penguin Suite</a>
</header>
