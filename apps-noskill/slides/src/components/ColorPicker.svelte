<script>
  import { app } from '../lib/store.svelte.js'
  import { color } from '../lib/resolve.js'
  import { TOKENS } from '../lib/themes.js'

  let { value = 'tx1', onpick, allowNone = false, label = '', kind = 'swatch', title = '' } = $props()
  let open = $state(false)
  let btn = $state(null)
  let pos = $state({ x: 0, y: 0 })
  let hexIn = $state('')

  const theme = $derived(app.deck?.theme)
  const STD = ['#000000', '#ffffff', '#c00000', '#ff6a00', '#ffc000', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#7030a0', '#ff4fa3', '#8b5a2b']

  function toggle() {
    if (!open) {
      const r = btn.getBoundingClientRect()
      pos = { x: Math.min(window.innerWidth - 250, r.left), y: Math.min(window.innerHeight - 330, r.bottom + 4) }
      hexIn = color(value, theme).startsWith('#') ? color(value, theme) : ''
    }
    open = !open
  }
  function pick(c) {
    onpick(c)
    if (c && !TOKENS.includes(c)) app.recentColors = [c, ...app.recentColors.filter((x) => x !== c)].slice(0, 10)
    open = false
  }
  function close(e) { if (open && !e.target.closest('.pop') && !btn.contains(e.target)) open = false }
  const cur = $derived(value ? color(value, theme) : 'transparent')
</script>

<svelte:window onpointerdown={close} />

{#if kind === 'swatch'}
  <button class="swatch-btn" bind:this={btn} onclick={toggle} title={title || label} data-testid="cp-{label}">
    <span style="font-weight:700;font-size:13px;line-height:1">{label === 'text' ? 'A' : '▣'}</span>
    <i style="background:{cur}"></i>
  </button>
{:else}
  <button class="fld" bind:this={btn} onclick={toggle} title={title || label} style="width:44px;padding:2px;display:inline-flex" data-testid="cp-{label}">
    <span style="flex:1;border-radius:4px;border:1px solid rgba(0,0,0,.2);background:{value ? cur : 'repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0 0/8px 8px'}"></span>
  </button>
{/if}

{#if open}
  <div class="pop nofocus" data-keep style="left:{pos.x}px;top:{pos.y}px" onmousedown={(e) => { if (!e.target.closest('input')) e.preventDefault() }}>
    <h5 style="margin-top:0">Theme colors</h5>
    <div class="palette">
      {#each TOKENS as t}
        <button class="pal" style="background:{theme.colors[t]}" title={t} onclick={() => pick(t)}></button>
      {/each}
    </div>
    <h5>Standard</h5>
    <div class="palette">
      {#each STD as c}<button class="pal" style="background:{c}" title={c} onclick={() => pick(c)}></button>{/each}
    </div>
    {#if app.recentColors.length}
      <h5>Recent</h5>
      <div class="palette">{#each app.recentColors as c}<button class="pal" style="background:{c}" onclick={() => pick(c)}></button>{/each}</div>
    {/if}
    <h5>Custom</h5>
    <div style="display:flex;gap:6px;align-items:center">
      <input type="color" value={hexIn && hexIn.length === 7 ? hexIn : '#1f7ae0'} oninput={(e) => (hexIn = e.target.value)} style="width:34px;height:28px;padding:0;border:1px solid var(--line);border-radius:6px" />
      <input class="fld w" placeholder="#rrggbb" bind:value={hexIn} onkeydown={(e) => { if (e.key === 'Enter' && /^#[0-9a-f]{6}$/i.test(hexIn)) pick(hexIn) }} />
      <button class="btn sm primary" onclick={() => /^#[0-9a-f]{6}$/i.test(hexIn) && pick(hexIn)}>OK</button>
    </div>
    {#if allowNone}<button class="btn sm" style="margin-top:8px;width:100%" onclick={() => pick(null)}>No color</button>{/if}
  </div>
{/if}
