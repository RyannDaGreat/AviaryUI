<script>
  import { app, selEls, setProps, setGeom, setStyle, checkpoint, curSlide, toast } from '../lib/store.svelte.js'
  import * as S from '../lib/store.svelte.js'
  import { fmtApply, toolbarFmt } from '../lib/format.js'
  import { FONTS } from '../lib/themes.js'
  import { SHAPES } from '../lib/resolve.js'
  import { A } from '../lib/actions.js'
  import { round } from '../lib/geom.js'
  import Icon from './Icon.svelte'
  import ColorPicker from './ColorPicker.svelte'

  const els = $derived(selEls())
  const el = $derived(els[0])
  const one = $derived(els.length === 1)
  const f = $derived(toolbarFmt())
  const isText = $derived(!!el && (el.type === 'text' || el.type === 'shape' || (app.view === 'master' && !['image', 'chart', 'table', 'connector', 'group'].includes(el.type))))
  const hasFill = $derived(!!el && (el.type === 'shape' || el.type === 'text'))

  const num = (v) => (Number.isFinite(+v) ? +v : 0)
  const g = (k) => (one ? round(el[k] ?? 0, 1) : '')
  function geom(k, v) { if (one) setGeom({ [k]: num(v) }) }

  // fill helpers
  const fillT = $derived(!el?.fill ? 'none' : el.fill.t)
  function setFillType(t) {
    if (t === 'none') setProps({ fill: null })
    else if (t === 'solid') setProps({ fill: { t: 'solid', c: el.fill?.c || 'accent1' } })
    else setProps({ fill: { t: 'grad', c: el.fill?.c || 'accent1', c2: el.fill?.c2 || 'accent2', a: el.fill?.a ?? 90 } })
  }
  const patchFill = (p) => setProps({ fill: { ...el.fill, ...p } })
  const hasStroke = $derived(!!el?.stroke)
  const patchStroke = (p) => setProps({ stroke: { c: 'tx1', w: 2, dash: 'solid', ...(el.stroke || {}), ...p } })
  const hasShadow = $derived(!!el?.shadow)
  const patchShadow = (p) => setProps({ shadow: { c: 'rgba(0,0,0,0.35)', blur: 16, x: 0, y: 8, ...(el.shadow || {}), ...p } })

  // table
  function tableOp(op) {
    const t = el
    checkpoint()
    const rows = t.rows.length, cols = t.cols.length
    if (op === 'addRow') { t.cells.push(Array.from({ length: cols }, () => ({ html: '<p></p>' }))); t.rows.push(t.rows[rows - 1]); t.h += t.rows[rows - 1] }
    if (op === 'delRow' && rows > 1) { t.h -= t.rows.pop(); t.cells.pop() }
    if (op === 'addCol') { const w = t.cols[cols - 1]; t.cols.push(w); t.cells.forEach((r) => r.push({ html: '<p></p>' })); t.w += w }
    if (op === 'delCol' && cols > 1) { t.w -= t.cols.pop(); t.cells.forEach((r) => r.pop()) }
  }

  // chart
  const CT = [['column', 'Column'], ['bar', 'Bar'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['donut', 'Donut']]
  const patch = (p) => setProps(p)

  const CROPS = [['Free', null], ['1:1', 1], ['16:9', 16 / 9], ['4:3', 4 / 3], ['3:4', 3 / 4]]
  function cropTo(r) {
    checkpoint()
    const c = { l: 0, t: 0, r: 0, b: 0 }
    const cur = el.crop || c
    const fw = el.w / (1 - cur.l - cur.r), fh = el.h / (1 - cur.t - cur.b)
    if (r) {
      let w = fw, h = fw / r
      if (h > fh) { h = fh; w = fh * r }
      c.l = c.r = (fw - w) / 2 / fw; c.t = c.b = (fh - h) / 2 / fh
      const cx = el.x + el.w / 2, cy = el.y + el.h / 2
      el.w = w; el.h = h; el.x = cx - w / 2; el.y = cy - h / 2
    } else {
      const cx = el.x + el.w / 2, cy = el.y + el.h / 2
      el.w = fw; el.h = fh; el.x = cx - fw / 2; el.y = cy - fh / 2
    }
    el.crop = c
  }
</script>

{#if !els.length}
  <div class="empty-hint">
    <Icon n="shape" size={30} /><br />
    Select an object on the slide to format it.<br />
    <span style="font-size:12px">Tip: double-click text to edit, drag to move, hold <b>Shift</b> to select several objects.</span>
  </div>
{:else}
  <div class="pbody" data-keep>
    <div class="sec">
      <h4>Arrange</h4>
      {#if one}
        <div class="row">
          <label>X</label><input class="fld n" type="number" value={g('x')} onchange={(e) => geom('x', e.target.value)} data-testid="f-x" />
          <label style="width:auto">Y</label><input class="fld n" type="number" value={g('y')} onchange={(e) => geom('y', e.target.value)} data-testid="f-y" />
        </div>
        {#if el.type !== 'connector'}
          <div class="row">
            <label>W</label><input class="fld n" type="number" value={g('w')} onchange={(e) => geom('w', e.target.value)} data-testid="f-w" />
            <label style="width:auto">H</label><input class="fld n" type="number" value={g('h')} onchange={(e) => geom('h', e.target.value)} data-testid="f-h" />
          </div>
          <div class="row">
            <label>Rotate</label><input class="fld n" type="number" value={round(el.rot || 0, 1)} onchange={(e) => geom('rot', e.target.value)} />°
            <button class="tb" title="Flip horizontal" onclick={() => S.flip('h')}><Icon n="flipH" /></button>
            <button class="tb" title="Flip vertical" onclick={() => S.flip('v')}><Icon n="flipV" /></button>
          </div>
        {/if}
      {/if}
      <div class="row" title="Align">
        {#each [['left', 'aL'], ['center', 'aC'], ['right', 'aR'], ['top', 'aT'], ['middle', 'aM'], ['bottom', 'aB']] as [m, ic]}
          <button class="tb" title={'Align ' + m + (els.length === 1 ? ' (to slide)' : '')} onclick={() => S.align(m)} data-testid="al-{m}"><Icon n={ic} /></button>
        {/each}
        <button class="tb" title="Distribute horizontally" onclick={() => S.distribute('h')}><Icon n="dH" /></button>
        <button class="tb" title="Distribute vertically" onclick={() => S.distribute('v')}><Icon n="dV" /></button>
      </div>
      <div class="row">
        <button class="tb" title="Bring to front" onclick={A['arr.front'].run}><Icon n="front" /></button>
        <button class="tb" title="Bring forward" onclick={A['arr.forward'].run}><Icon n="forward" /></button>
        <button class="tb" title="Send backward" onclick={A['arr.backward'].run}><Icon n="backward" /></button>
        <button class="tb" title="Send to back" onclick={A['arr.back'].run}><Icon n="back" /></button>
        <button class="tb" title="Group (Ctrl+G)" onclick={A['arr.group'].run} disabled={els.length < 2}><Icon n="group" /></button>
        <button class="tb" title="Ungroup" onclick={A['arr.ungroup'].run} disabled={!(one && el.type === 'group')}><Icon n="ungroup" /></button>
      </div>
    </div>

    {#if isText && f}
      <div class="sec">
        <h4>Text</h4>
        <div class="row">
          <select class="fld w" value={FONTS.find((x) => x.name === f.font) ? f.font : ''} onchange={(e) => fmtApply('font', e.target.value)}>
            {#if !FONTS.find((x) => x.name === f.font)}<option value="">{f.font}</option>{/if}
            {#each FONTS as o}<option value={o.name} style="font-family:'{o.name}'">{o.label}</option>{/each}
          </select>
          <input class="fld n" type="number" min="6" max="400" value={Math.round(f.size)} onchange={(e) => fmtApply('size', +e.target.value)} data-testid="f-size" />
        </div>
        <div class="row">
          <div class="seg">
            <button class:on={f.bold} onclick={() => fmtApply('bold')} title="Bold"><Icon n="bold" /></button>
            <button class:on={f.italic} onclick={() => fmtApply('italic')} title="Italic"><Icon n="italic" /></button>
            <button class:on={f.underline} onclick={() => fmtApply('underline')} title="Underline"><Icon n="underline" /></button>
          </div>
          <ColorPicker label="text" value={f.token || f.color} onpick={(c) => fmtApply('color', c)} />
        </div>
        <div class="row">
          <div class="seg">
            {#each [['left', 'alignL'], ['center', 'alignC'], ['right', 'alignR'], ['justify', 'alignJ']] as [a, ic]}
              <button class:on={f.align === a} onclick={() => fmtApply('align', a)} title="Align {a}"><Icon n={ic} /></button>
            {/each}
          </div>
          <div class="seg">
            {#each [['top', 'valT'], ['middle', 'valM'], ['bottom', 'valB']] as [a, ic]}
              <button class:on={f.valign === a} onclick={() => fmtApply('valign', a)} title="Vertical {a}"><Icon n={ic} /></button>
            {/each}
          </div>
        </div>
        <div class="row">
          <div class="seg">
            <button class:on={f.list === 'bullet'} onclick={() => fmtApply('list', 'bullet')} title="Bullets"><Icon n="bullets" /></button>
            <button class:on={f.list === 'number'} onclick={() => fmtApply('list', 'number')} title="Numbering"><Icon n="numbers" /></button>
            <button onclick={() => fmtApply('indent', -1)} title="Decrease indent"><Icon n="outdent" /></button>
            <button onclick={() => fmtApply('indent', 1)} title="Increase indent"><Icon n="indent" /></button>
          </div>
        </div>
        <div class="row">
          <label>Line</label><input type="range" min="0.8" max="2.2" step="0.05" value={f.lh} oninput={(e) => fmtApply('lh', +e.target.value)} /><span style="width:30px">{round(f.lh || 1.2, 2)}</span>
        </div>
      </div>
    {/if}

    {#if hasFill && one}
      <div class="sec">
        <h4>Fill</h4>
        <div class="row">
          <div class="seg">
            {#each [['none', 'None'], ['solid', 'Solid'], ['grad', 'Gradient']] as [t, l]}<button class:on={fillT === t} onclick={() => setFillType(t)}>{l}</button>{/each}
          </div>
        </div>
        {#if fillT !== 'none'}
          <div class="row">
            <label>Color</label><ColorPicker kind="field" label="fill" value={el.fill.c} onpick={(c) => patchFill({ c })} />
            {#if fillT === 'grad'}<ColorPicker kind="field" label="fill2" value={el.fill.c2} onpick={(c) => patchFill({ c2: c })} />{/if}
          </div>
          {#if fillT === 'grad'}
            <div class="row"><label>Angle</label><input type="range" min="0" max="360" value={el.fill.a ?? 90} oninput={(e) => patchFill({ a: +e.target.value })} /></div>
          {/if}
        {/if}
      </div>
    {/if}

    {#if (el.type === 'shape' || el.type === 'text' || el.type === 'image' || el.type === 'connector') && one}
      <div class="sec">
        <h4>{el.type === 'connector' ? 'Line' : 'Outline'}
          {#if el.type !== 'connector'}<input type="checkbox" checked={hasStroke} onchange={(e) => (e.target.checked ? patchStroke({}) : setProps({ stroke: null }))} />{/if}
        </h4>
        {#if hasStroke || el.type === 'connector'}
          <div class="row">
            <label>Color</label><ColorPicker kind="field" label="stroke" value={el.stroke?.c} onpick={(c) => patchStroke({ c })} />
            <input class="fld n" type="number" min="0.5" max="40" step="0.5" value={el.stroke?.w ?? 2} onchange={(e) => patchStroke({ w: +e.target.value })} title="Width" />
          </div>
          <div class="row">
            <label>Style</label>
            <select class="fld w" value={el.stroke?.dash || 'solid'} onchange={(e) => patchStroke({ dash: e.target.value })}>
              <option value="solid">Solid</option><option value="dash">Dashed</option><option value="dot">Dotted</option>
            </select>
          </div>
        {/if}
      </div>
    {/if}

    {#if el.type === 'shape' && one}
      <div class="sec">
        <h4>Shape</h4>
        <div class="row">
          <label>Type</label>
          <select class="fld w" value={el.shape} onchange={(e) => patch({ shape: e.target.value })} data-testid="f-shape">
            {#each SHAPES as s}<option value={s.id}>{s.label}</option>{/each}
          </select>
        </div>
        {#if ['roundRect', 'parallelogram', 'trapezoid', 'star5', 'star6', 'arrowRight', 'arrowLeft', 'arrowUp', 'arrowDown', 'chevron', 'plus', 'donut', 'hexagon', 'octagon', 'homePlate'].includes(el.shape)}
          <div class="row"><label>Adjust</label><input type="range" min="0.02" max="0.9" step="0.01" value={el.adj ?? 0.25} oninput={(e) => patch({ adj: +e.target.value })} /></div>
        {/if}
      </div>
    {/if}

    {#if (el.type === 'shape' || el.type === 'image' || el.type === 'text' || el.type === 'chart' || el.type === 'table') && one}
      <div class="sec">
        <h4>Effects</h4>
        <div class="row"><label>Opacity</label><input type="range" min="0.05" max="1" step="0.05" value={el.opacity ?? 1} oninput={(e) => patch({ opacity: +e.target.value })} /><span style="width:34px">{Math.round((el.opacity ?? 1) * 100)}%</span></div>
        <div class="row"><label>Shadow</label><input type="checkbox" checked={hasShadow} onchange={(e) => (e.target.checked ? patchShadow({}) : setProps({ shadow: null }))} data-testid="f-shadow" /></div>
        {#if hasShadow}
          <div class="row"><label>Blur</label><input type="range" min="0" max="60" value={el.shadow.blur} oninput={(e) => patchShadow({ blur: +e.target.value })} /></div>
          <div class="row"><label>Offset</label><input class="fld n" type="number" value={el.shadow.x} onchange={(e) => patchShadow({ x: +e.target.value })} /><input class="fld n" type="number" value={el.shadow.y} onchange={(e) => patchShadow({ y: +e.target.value })} /></div>
          <div class="row"><label>Color</label><ColorPicker kind="field" label="shadow" value={el.shadow.c} onpick={(c) => patchShadow({ c })} /></div>
        {/if}
      </div>
    {/if}

    {#if el.type === 'image' && one}
      <div class="sec">
        <h4>Picture</h4>
        <div class="row"><button class="btn sm" onclick={() => (app.cropping = el.id)} data-testid="crop-btn"><Icon n="crop" size={15} /> Crop</button>
          <button class="btn sm" onclick={() => { checkpoint(); el.crop = { l: 0, t: 0, r: 0, b: 0 } }}>Reset crop</button></div>
        <div class="row"><label>Aspect</label><div class="chips">{#each CROPS as [l, r]}<button class="chip" onclick={() => cropTo(r)}>{l}</button>{/each}</div></div>
        <div class="row"><label>Mask</label>
          <div class="seg">{#each [['rect', 'Square'], ['roundRect', 'Round'], ['ellipse', 'Circle']] as [s, l]}<button class:on={(el.shape || 'rect') === s} onclick={() => patch({ shape: s })}>{l}</button>{/each}</div>
        </div>
        <div class="row"><label>Alt text</label><input class="fld w" value={el.alt || ''} onchange={(e) => patch({ alt: e.target.value })} /></div>
      </div>
    {/if}

    {#if el.type === 'table' && one}
      <div class="sec">
        <h4>Table</h4>
        <div class="row"><button class="btn sm" onclick={() => tableOp('addRow')}>+ Row</button><button class="btn sm" onclick={() => tableOp('delRow')}>− Row</button>
          <button class="btn sm" onclick={() => tableOp('addCol')}>+ Column</button><button class="btn sm" onclick={() => tableOp('delCol')}>− Column</button></div>
        <div class="row"><label>Header</label><input type="checkbox" checked={el.header} onchange={(e) => patch({ header: e.target.checked })} /><label style="margin-left:10px">Banded</label><input type="checkbox" checked={el.banded} onchange={(e) => patch({ banded: e.target.checked })} /></div>
        <div class="row"><label>Font size</label><input class="fld n" type="number" value={el.size} onchange={(e) => patch({ size: +e.target.value })} /></div>
        <div class="hint" style="color:var(--muted);font-size:12px">Double-click a cell to edit it.</div>
      </div>
    {/if}

    {#if el.type === 'chart' && one}
      <div class="sec">
        <h4>Chart</h4>
        <div class="row"><button class="btn sm primary" onclick={() => (app.dialog = 'chart')} data-testid="chart-edit"><Icon n="table" size={15} /> Edit data</button></div>
        <div class="row"><label>Type</label>
          <div class="chips">{#each CT as [t, l]}<button class="chip" class:on={el.ctype === t} onclick={() => patch({ ctype: t })} data-testid="ct-{t}">{l}</button>{/each}</div></div>
        <div class="row"><label>Title</label><input class="fld w" value={el.title || ''} oninput={(e) => setProps({ title: e.target.value }, 'ctitle')} /></div>
        <div class="row"><label>Stacked</label><input type="checkbox" checked={el.stacked} onchange={(e) => patch({ stacked: e.target.checked })} />
          <label style="margin-left:8px">Smooth</label><input type="checkbox" checked={el.smooth} onchange={(e) => patch({ smooth: e.target.checked })} /></div>
        <div class="row"><label>Legend</label><input type="checkbox" checked={el.legend} onchange={(e) => patch({ legend: e.target.checked })} />
          <label style="margin-left:8px">Labels</label><input type="checkbox" checked={el.labels} onchange={(e) => patch({ labels: e.target.checked })} />
          <label style="margin-left:8px">Grid</label><input type="checkbox" checked={el.grid} onchange={(e) => patch({ grid: e.target.checked })} /></div>
        <div class="row"><label>Font size</label><input class="fld n" type="number" value={el.size} onchange={(e) => patch({ size: +e.target.value })} /></div>
      </div>
    {/if}

    {#if el.type === 'connector' && one}
      <div class="sec">
        <h4>Connector</h4>
        <div class="row"><label>Route</label>
          <div class="seg">{#each [['straight', 'Straight'], ['elbow', 'Elbow'], ['curve', 'Curved']] as [k, l]}<button class:on={el.kind === k} onclick={() => patch({ kind: k })} data-testid="ck-{k}">{l}</button>{/each}</div></div>
        <div class="row"><label>Start</label>
          <select class="fld w" value={el.head} onchange={(e) => patch({ head: e.target.value })}>{#each ['none', 'arrow', 'dot', 'diamond', 'open'] as h}<option value={h}>{h}</option>{/each}</select></div>
        <div class="row"><label>End</label>
          <select class="fld w" value={el.tail} onchange={(e) => patch({ tail: e.target.value })}>{#each ['none', 'arrow', 'dot', 'diamond', 'open'] as h}<option value={h}>{h}</option>{/each}</select></div>
        <div class="hint" style="color:var(--muted);font-size:12px">Drag an end onto a shape’s connection dot to attach; attached connectors follow the shape.</div>
      </div>
    {/if}
  </div>
{/if}
