<script>
  import { color, fillCss, fontCss, effStyle, shapePath, connectorPath, TEXT_DEFAULTS, layoutPh, contrastOn } from '../lib/resolve.js'
  import { displaySrc, app, registerEditor, discardCheckpoint, checkpoint } from '../lib/store.svelte.js'
  import { sanitizeHtml, setEditor, textOf } from '../lib/richtext.js'
  import ChartView from './ChartView.svelte'
  import ElementView from './ElementView.svelte'

  let { el, ctx, top = false } = $props()

  const theme = $derived(ctx.theme)
  const isPh = $derived(!!ctx.phIds && ctx.phIds.has(el.id))
  const st = $derived(isPh ? { ...TEXT_DEFAULTS, ...(el.style || {}) } : effStyle(el, ctx.deck, ctx.layoutId))
  const editingText = $derived(app.editing === el.id && ctx.mode === 'edit')
  const rot = $derived(el.rot || 0)
  const hasText = $derived(el.type === 'text' || el.type === 'shape' || isPh)
  const html = $derived(
    el.field === 'slideNum' ? `<p>${ctx.slideNo ?? 1}</p>` : isPh ? `<p>${el.prompt || ''}</p>` : el.html || ''
  )
  const prompt = $derived(el.ph && ctx.mode === 'edit' && ctx.deck ? layoutPh(ctx.deck, ctx.layoutId, el.ph)?.prompt || '' : '')
  const empty = $derived(!isPh && hasText && !textOf(el.html))
  const pad = $derived(el.pad ?? (el.type === 'shape' ? 14 : 8))
  const shadowCss = (s) => (s ? `drop-shadow(${s.x ?? 0}px ${s.y ?? 6}px ${s.blur ?? 12}px ${color(s.c || 'rgba(0,0,0,0.35)', theme)})` : '')

  const boxStyle = $derived(
    `left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;` +
      (rot || el.flipH || el.flipV ? `transform:rotate(${rot}deg)${el.flipH ? ' scaleX(-1)' : ''}${el.flipV ? ' scaleY(-1)' : ''};` : '') +
      (el.opacity !== undefined && el.opacity < 1 ? `opacity:${el.opacity};` : '') +
      (el.type === 'text' && el.shadow ? `filter:${shadowCss(el.shadow)};` : '')
  )

  function txStyle(s) {
    const jc = s.valign === 'middle' ? 'center' : s.valign === 'bottom' ? 'flex-end' : 'flex-start'
    return (
      `font-family:${fontCss(s.font, theme)};font-size:${s.size}px;color:${color(s.color, theme)};` +
      `font-weight:${s.bold ? 700 : 400};font-style:${s.italic ? 'italic' : 'normal'};` +
      `text-decoration:${s.underline ? 'underline' : 'none'};text-align:${s.align};line-height:${s.lh};` +
      `letter-spacing:${s.ls || 0}px;justify-content:${jc};padding:${pad}px;`
    )
  }

  function dash(d, w) { return d === 'dash' ? `${w * 3} ${w * 2}` : d === 'dot' ? `${w} ${w * 1.6}` : 'none' }

  // ---- text editing --------------------------------------------------------
  function editable(node, p) {
    node.innerHTML = p.html && textOf(p.html) ? p.html : p.html || '<p><br></p>'
    if (!node.firstChild) node.innerHTML = '<p><br></p>'
    setEditor(node)
    node.focus({ preventScroll: true })
    const r = document.createRange()
    r.selectNodeContents(node)
    r.collapse(false)
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r)
    try { document.execCommand('defaultParagraphSeparator', false, 'p') } catch {}
    registerEditor(() => commit(node, p))
    const onPaste = (e) => {
      e.preventDefault()
      const t = (e.clipboardData || window.clipboardData).getData('text/plain')
      document.execCommand('insertText', false, t)
    }
    node.addEventListener('paste', onPaste)
    return { destroy() { node.removeEventListener('paste', onPaste); setEditor(null) } }
  }
  function commit(node, p) {
    const h = sanitizeHtml(node)
    if (p.cell) {
      const cell = el.cells[p.cell.r][p.cell.c]
      if (cell.html !== h) { checkpoint(); cell.html = h }
      return
    }
    const fresh = app.freshText === el.id
    if (fresh && !textOf(h) && el.type === 'text') {
      const arr = ctx.slideEls
      if (arr) { const i = arr.findIndex((x) => x.id === el.id); if (i >= 0) { arr.splice(i, 1); discardCheckpoint(); app.sel = [] } }
      app.freshText = null
      return
    }
    app.freshText = null
    if (h !== (el.html || '')) { checkpoint(); el.html = h }
    if (el.autoH && el.type === 'text') {
      const need = Math.ceil(node.offsetHeight + pad * 2)
      if (Math.abs(need - el.h) > 1) el.h = Math.max(need, 24)
    }
  }
  function cellStyle(r, c) {
    const head = el.header && r === 0
    const band = el.banded && !head && r % 2 === 0
    const bg = head ? color('accent1', theme) : band ? color('bg2', theme) : 'transparent'
    const fg = head ? contrastOn('accent1', theme) : color('tx1', theme)
    const bc = color(el.borderC || 'bg2', theme)
    return `background:${bg};color:${fg};font-weight:${head ? 700 : 400};border:1px solid ${bc};`
  }
  const cellEditing = (r, c) => app.editingCell && app.editingCell.id === el.id && app.editingCell.r === r && app.editingCell.c === c && ctx.mode === 'edit'

  // ---- connector -----------------------------------------------------------
  const conn = $derived(el.type === 'connector' ? buildConn(el) : null)
  function headShape(kind, tip, from, w, col) {
    if (!kind || kind === 'none') return null
    const dx = tip.x - from.x, dy = tip.y - from.y
    const L = Math.hypot(dx, dy) || 1
    const ux = dx / L, uy = dy / L
    const len = Math.max(14, w * 4.2), half = len * 0.42
    const bx = tip.x - ux * len, by = tip.y - uy * len
    if (kind === 'arrow') return { k: 'poly', pts: `${tip.x},${tip.y} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`, col, trim: len * 0.85 }
    if (kind === 'dot') { const r = Math.max(6, w * 1.7); return { k: 'circle', x: tip.x - ux * r, y: tip.y - uy * r, r, col, trim: r } }
    if (kind === 'diamond') { const r = Math.max(8, w * 2.4); const cx = tip.x - ux * r, cy = tip.y - uy * r; return { k: 'poly', pts: `${tip.x},${tip.y} ${cx - uy * r * 0.7},${cy + ux * r * 0.7} ${cx - ux * r},${cy - uy * r} ${cx + uy * r * 0.7},${cy - ux * r * 0.7}`, col, trim: r * 1.6 } }
    if (kind === 'open') return { k: 'line2', a: `${bx - uy * half},${by + ux * half}`, t: `${tip.x},${tip.y}`, b: `${bx + uy * half},${by - ux * half}`, col, trim: 0 }
    return null
  }
  function buildConn(c) {
    const col = color(c.stroke?.c || 'tx1', theme), w = c.stroke?.w || 3
    let path = connectorPath(c)
    const pts = path.pts
    const n = pts.length
    const hs = headShape(c.head, pts[0], pts[1], w, col)
    const ts = headShape(c.tail, pts[n - 1], pts[n - 2], w, col)
    // trim line ends so they do not poke through arrow tips
    const trimmed = pts.map((p) => ({ ...p }))
    const trimEnd = (i, j, amt) => { const dx = trimmed[j].x - trimmed[i].x, dy = trimmed[j].y - trimmed[i].y, L = Math.hypot(dx, dy) || 1; trimmed[i].x += (dx / L) * Math.min(amt, L * 0.9); trimmed[i].y += (dy / L) * Math.min(amt, L * 0.9) }
    if (hs && hs.trim) trimEnd(0, 1, hs.trim)
    if (ts && ts.trim) trimEnd(n - 1, n - 2, ts.trim)
    let d
    if (c.kind === 'curve') d = `M${trimmed[0].x} ${trimmed[0].y}C${trimmed[1].x} ${trimmed[1].y} ${trimmed[2].x} ${trimmed[2].y} ${trimmed[3].x} ${trimmed[3].y}`
    else d = 'M' + trimmed.map((p) => `${p.x} ${p.y}`).join('L')
    return { d, hs, ts, col, w }
  }
</script>

{#if el.type === 'connector'}
  <div class="el conn" class:top data-id={el.id} data-top={top ? 1 : undefined} data-type="connector" style="left:0;top:0;width:0;height:0;{el.opacity !== undefined && el.opacity < 1 ? `opacity:${el.opacity};` : ''}{el.shadow ? `filter:${shadowCss(el.shadow)};` : ''}">
    <svg width="1" height="1" style="overflow:visible;position:absolute;left:0;top:0">
      <path d={conn.d} fill="none" stroke={conn.col} stroke-width={conn.w} stroke-dasharray={dash(el.stroke?.dash, conn.w)} stroke-linejoin="round" />
      {#each [conn.hs, conn.ts] as h}
        {#if h}
          {#if h.k === 'poly'}<polygon points={h.pts} fill={h.col} />
          {:else if h.k === 'circle'}<circle cx={h.x} cy={h.y} r={h.r} fill={h.col} />
          {:else if h.k === 'line2'}<polyline points="{h.a} {h.t} {h.b}" fill="none" stroke={h.col} stroke-width={conn.w} stroke-linejoin="round" stroke-linecap="round" />{/if}
        {/if}
      {/each}
      {#if ctx.mode === 'edit'}<path class="hit" d={conn.d} fill="none" stroke="transparent" stroke-width="16" />{/if}
    </svg>
  </div>
{:else}
  <div class="el {el.type}" class:top class:ph={isPh} data-id={el.id} data-top={top ? 1 : undefined} data-type={el.type} style={boxStyle}>
    {#if el.type === 'shape'}
      <svg class="shp" width={el.w} height={el.h} viewBox="0 0 {el.w} {el.h}" style="overflow:visible;{el.shadow ? `filter:${shadowCss(el.shadow)};` : ''}">
        {#if el.fill && el.fill.t === 'grad'}
          <defs>
            <linearGradient id="g{el.id}" gradientTransform="rotate({(el.fill.a ?? 90) - 90} .5 .5)">
              <stop offset="0" stop-color={color(el.fill.c, theme)} />
              <stop offset="1" stop-color={color(el.fill.c2, theme)} />
            </linearGradient>
          </defs>
        {/if}
        <path
          d={shapePath(el.shape, el.w, el.h, el.adj)}
          fill-rule="evenodd"
          fill={!el.fill ? 'none' : el.fill.t === 'grad' ? `url(#g${el.id})` : color(el.fill.c, theme)}
          stroke={el.stroke ? color(el.stroke.c, theme) : 'none'}
          stroke-width={el.stroke ? el.stroke.w : 0}
          stroke-dasharray={el.stroke ? dash(el.stroke.dash, el.stroke.w) : 'none'}
          stroke-linejoin="round"
        />
      </svg>
    {/if}

    {#if hasText}
      <div class="tx" style="{txStyle(st)}{el.type === 'text' ? `background:${fillCss(el.fill, theme)};` : ''}{el.type === 'text' && el.stroke ? `border:${el.stroke.w}px ${el.stroke.dash === 'dash' ? 'dashed' : el.stroke.dash === 'dot' ? 'dotted' : 'solid'} ${color(el.stroke.c, theme)};` : ''}">
        {#if editingText}
          <div class="tx-in editing" contenteditable="true" spellcheck="true" data-list={st.list} use:editable={{ html: el.html }}></div>
        {:else}
          <div class="tx-in" class:empty class:isph={isPh} data-list={st.list} data-prompt={empty ? prompt : ''}>{@html empty && !prompt ? '' : html}</div>
        {/if}
      </div>
    {/if}

    {#if el.type === 'image'}
      {@const c = el.crop || { l: 0, t: 0, r: 0, b: 0 }}
      {@const fw = el.w / Math.max(0.02, 1 - c.l - c.r)}
      {@const fh = el.h / Math.max(0.02, 1 - c.t - c.b)}
      <div class="imgwrap" style="border-radius:{el.shape === 'ellipse' ? '50%' : el.shape === 'roundRect' ? '28px' : '0'};{el.shadow ? `filter:${shadowCss(el.shadow)};` : ''}">
        <div class="imgclip" style="border-radius:inherit">
          {#key app.av}
            <img draggable="false" decoding="async" loading={ctx.mode === 'thumb' ? 'lazy' : 'eager'} alt={el.alt || ''} src={displaySrc(el.asset)} style="position:absolute;left:{-c.l * fw}px;top:{-c.t * fh}px;width:{fw}px;height:{fh}px;max-width:none;{el.filter ? `filter:${el.filter};` : ''}" />
          {/key}
        </div>
        {#if el.stroke}<div class="imgborder" style="border:{el.stroke.w}px solid {color(el.stroke.c, theme)};border-radius:inherit"></div>{/if}
      </div>
    {/if}

    {#if el.type === 'table'}
      <table class="tbl" style="font-family:{fontCss('body', theme)};font-size:{el.size}px;{el.shadow ? `filter:${shadowCss(el.shadow)};` : ''}">
        <colgroup>{#each el.cols as cw}<col style="width:{cw}px" />{/each}</colgroup>
        <tbody>
          {#each el.cells as row, r}
            <tr style="height:{el.rows[r]}px">
              {#each row as cell, c}
                <td style={cellStyle(r, c)} data-r={r} data-c={c}>
                  {#if cellEditing(r, c)}
                    <div class="tx-in editing" contenteditable="true" use:editable={{ html: cell.html, cell: { r, c } }}></div>
                  {:else}
                    <div class="tx-in">{@html cell.html}</div>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}

    {#if el.type === 'chart'}
      <div style="width:100%;height:100%;{el.shadow ? `filter:${shadowCss(el.shadow)};` : ''}">
        <ChartView {el} {theme} prog={ctx.chartProg ?? 1} />
      </div>
    {/if}

    {#if el.type === 'group'}
      {#each el.children as ch (ch.id)}
        <ElementView el={ch} {ctx} />
      {/each}
    {/if}
  </div>
{/if}
