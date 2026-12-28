// ---------------------------------------------------------------------------
// Penguin Slides - document model (the contract shared by editor, demos, PPTX)
//
// Deck   = { v:1, title, w:1280, h:720, theme, masters:[Master], slides:[Slide], assets:{id:dataURL} }
// theme  = { name, colors:{bg1,bg2,tx1,tx2,accent1..accent6}, fonts:{head,body} }
// Color  = '#rrggbb' | 'rgba(r,g,b,a)' | theme token: bg1 bg2 tx1 tx2 accent1..accent6 | 'transparent'
// Fill   = null | {t:'solid', c} | {t:'grad', c, c2, a:angleDeg}
// Stroke = null | {c, w, dash:'solid'|'dash'|'dot'}
// Shadow = null | {c, blur, x, y}
// Master = { id, name, bg:Fill, elements:[El], layouts:[Layout] }
// Layout = { id, name, bg:Fill|null, elements:[El] (decor), placeholders:[Ph] }
// Ph     = { id, type:'title'|'body'|'subtitle'|'text', x,y,w,h, prompt, style, list? }
// Slide  = { id, layout:layoutId, bg:Fill|null, elements:[El], notes:'', transition:{type,dir,dur}, anims:[Anim], hidden? }
// El (common): { id, type, x,y,w,h, rot, opacity, name?, flipH?, flipV?, moved? }
//   text:      { type:'text', html, style, fill?, stroke?, shadow?, ph?:phId, pad?:number, field?:'slideNum' }
//   shape:     { type:'shape', shape, adj?, fill, stroke, shadow, html?, style }
//   image:     { type:'image', asset:assetId, crop:{l,t,r,b}, stroke?, shadow?, shape?:'rect'|'roundRect'|'ellipse', alt }
//   table:     { type:'table', rows:[heightPx], cols:[widthPx], cells:[[{html}]], header:bool, banded:bool, size, borderC, shadow? }
//   chart:     { type:'chart', ctype:'column'|'bar'|'line'|'area'|'pie'|'donut', stacked, cats:[], series:[{name,vals:[],color?}],
//                title, legend:bool, labels:bool, grid:bool, size, smooth }
//   connector: { type:'connector', p1:{x,y}, p2:{x,y}, from:{id,site}|null, to:{id,site}|null,
//                kind:'straight'|'elbow'|'curve', stroke, head:'none'|'arrow'|'dot'|'diamond', tail:..., x,y,w,h = bbox of p1,p2 }
//   group:     { type:'group', children:[El]  (child coords are RELATIVE to the group's top-left, in group units) }
// style = { font:'head'|'body'|'Family', size, color, align:'left'|'center'|'right'|'justify', bold, italic, underline,
//           valign:'top'|'middle'|'bottom', lh (line-height multiple), list:'none'|'bullet'|'number', ls (letter spacing px) }
// Rich html (text/shape/table cells): only <p data-l="bullet|number|none" data-lvl="0..4" style="text-align:..">, <br>,
//   <b>,<i>,<u>,<s>, <span style="color;font-size(px);font-family;"> .
// Anim   = { id, el:elementId, kind:'in'|'emph'|'out', fx, dir, trigger:'click'|'with'|'after', dur:ms, delay:ms }
//   in fx:   appear fade fly zoom wipe spin bounce float
//   emph fx: pulse grow spin teeter flash
//   out fx:  disappear fade fly zoom wipe
// Transition = { type:'none'|'fade'|'push'|'wipe'|'cover'|'uncover'|'zoom'|'flip'|'split'|'dissolve', dir:'left'|'right'|'up'|'down', dur:ms }
// Slide size unit: 1 unit = 1 px @96dpi (1280x720 == 13.333in x 7.5in). Font sizes are in the same px (pt = px*0.75).
// ---------------------------------------------------------------------------

export const SW = 1280
export const SH = 720

let counter = 0
export function uid(p = 'e') {
  counter++
  return p + Math.random().toString(36).slice(2, 7) + counter.toString(36)
}

export const clone = (o) => JSON.parse(JSON.stringify(o))

export function newText(o = {}) {
  return {
    id: uid(), type: 'text', x: 200, y: 200, w: 500, h: 80, rot: 0,
    html: '<p>Text</p>', style: {}, ...o
  }
}

export function newShape(shape = 'rect', o = {}) {
  return {
    id: uid(), type: 'shape', shape, x: 300, y: 200, w: 240, h: 160, rot: 0,
    fill: { t: 'solid', c: 'accent1' }, stroke: null, shadow: null, html: '', style: { align: 'center', valign: 'middle', color: 'bg1', size: 26 },
    ...o
  }
}

export function newImage(asset, w, h, o = {}) {
  return { id: uid(), type: 'image', asset, x: 300, y: 150, w, h, rot: 0, crop: { l: 0, t: 0, r: 0, b: 0 }, alt: '', ...o }
}

export function newConnector(p1, p2, o = {}) {
  const c = {
    id: uid(), type: 'connector', p1, p2, from: null, to: null, kind: 'straight', rot: 0,
    stroke: { c: 'tx1', w: 3, dash: 'solid' }, head: 'none', tail: 'arrow', ...o
  }
  fixConnectorBox(c)
  return c
}
export function fixConnectorBox(c) {
  c.x = Math.min(c.p1.x, c.p2.x); c.y = Math.min(c.p1.y, c.p2.y)
  c.w = Math.abs(c.p1.x - c.p2.x); c.h = Math.abs(c.p1.y - c.p2.y)
  return c
}

export function newTable(rows = 4, cols = 4, o = {}) {
  const w = o.w || 800, h = o.h || rows * 56
  const cells = []
  for (let r = 0; r < rows; r++) {
    const row = []
    for (let c = 0; c < cols; c++) row.push({ html: r === 0 ? `<p>Header ${c + 1}</p>` : '<p></p>' })
    cells.push(row)
  }
  return {
    id: uid(), type: 'table', x: 240, y: 200, w, h, rot: 0,
    rows: Array(rows).fill(h / rows), cols: Array(cols).fill(w / cols), cells,
    header: true, banded: true, size: 22, borderC: 'bg2', ...o
  }
}

export function newChart(ctype = 'column', o = {}) {
  return {
    id: uid(), type: 'chart', x: 240, y: 160, w: 760, h: 440, rot: 0, ctype, stacked: false,
    cats: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [{ name: 'North', vals: [12, 19, 15, 24] }, { name: 'South', vals: [8, 11, 17, 14] }],
    title: '', legend: true, labels: false, grid: true, size: 16, smooth: false, ...o
  }
}

export function newGroup(children, o = {}) {
  return { id: uid(), type: 'group', x: 0, y: 0, w: 10, h: 10, rot: 0, children, ...o }
}

export function newSlide(layout, o = {}) {
  return { id: uid('s'), layout, bg: null, elements: [], notes: '', transition: { type: 'none', dir: 'left', dur: 600 }, anims: [], ...o }
}

export function findLayout(deck, id) {
  for (const m of deck.masters) for (const l of m.layouts) if (l.id === id) return { master: m, layout: l }
  const m = deck.masters[0]
  return { master: m, layout: m.layouts[0] }
}

// walk helpers ---------------------------------------------------------------
export function walk(els, fn, parent = null) {
  for (const e of els) {
    fn(e, parent)
    if (e.type === 'group') walk(e.children, fn, e)
  }
}
export function findEl(els, id) {
  let hit = null
  walk(els, (e) => { if (e.id === id) hit = e })
  return hit
}
