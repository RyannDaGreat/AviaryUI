<script>
  import { app, addMaster, addLayout, deleteLayout, deleteMaster, checkpoint } from '../lib/store.svelte.js'
  import Thumb from './Thumb.svelte'
  import Icon from './Icon.svelte'

  const KINDS = [['clean', 'Clean'], ['bold', 'Bold band'], ['frame', 'Frame'], ['plain', 'Soft gradient']]
  let kind = $state('clean')

  function lp(l) {
    return { id: 'lp' + l.id, layout: l.id, bg: null, anims: [], elements: l.placeholders.map((p) => ({ id: p.id, type: 'text', ph: p.id, x: p.x, y: p.y, w: p.w, h: p.h, rot: 0, html: `<p>${p.prompt}</p>`, style: {} })) }
  }
  function mp(m) { return { id: 'mp' + m.id, layout: m.layouts[0].id, bg: null, anims: [], elements: [] } }
</script>

<div class="mlist" data-testid="master-list">
  {#each app.deck.masters as m (m.id)}
    <h5>{m.name}</h5>
    <button class="mitem" class:on={app.mSel.mid === m.id && !app.mSel.lid} onclick={() => { app.mSel = { mid: m.id, lid: null }; app.sel = [] }} data-testid="m-{m.id}">
      <Thumb slide={mp(m)} deck={app.deck} width={160} bg={m.bg} />
      Master slide
    </button>
    {#each m.layouts as l (l.id)}
      <button class="mitem" class:on={app.mSel.lid === l.id} onclick={() => { app.mSel = { mid: m.id, lid: l.id }; app.sel = [] }} data-testid="l-{l.name}">
        <Thumb slide={lp(l)} deck={app.deck} width={160} />
        {l.name}
      </button>
    {/each}
    <div style="display:flex;gap:4px;margin-bottom:6px">
      <button class="btn sm" onclick={() => addLayout(m.id)} data-testid="add-layout"><Icon n="plus" size={13} /> Layout</button>
      {#if app.mSel.mid === m.id && app.mSel.lid}<button class="btn sm danger" onclick={() => deleteLayout(m.id, app.mSel.lid)}>Delete layout</button>{/if}
      {#if app.mSel.mid === m.id && !app.mSel.lid}<button class="btn sm danger" onclick={() => deleteMaster(m.id)}>Delete master</button>{/if}
    </div>
  {/each}
  <h5>New master</h5>
  <div style="display:flex;gap:4px">
    <select class="fld w" bind:value={kind}>{#each KINDS as [k, l]}<option value={k}>{l}</option>{/each}</select>
    <button class="btn sm primary" onclick={() => addMaster(kind)} data-testid="add-master">Add</button>
  </div>
</div>
