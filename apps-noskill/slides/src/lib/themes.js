import { uid, newShape, newText } from './model.js'

export const FONTS = [
  { name: 'Inter', label: 'Inter' },
  { name: 'Space Grotesk', label: 'Space Grotesk' },
  { name: 'Poppins', label: 'Poppins' },
  { name: 'Playfair Display', label: 'Playfair Display' },
  { name: 'Lora', label: 'Lora' },
  { name: 'Bebas Neue', label: 'Bebas Neue' },
  { name: 'Caveat', label: 'Caveat' },
  { name: 'JetBrains Mono', label: 'JetBrains Mono' }
]

const T = (name, fonts, c) => ({ name, fonts, colors: c })
export const THEMES = [
  T('Arctic', { head: 'Space Grotesk', body: 'Inter' }, { bg1: '#ffffff', bg2: '#eaf1f9', tx1: '#12263f', tx2: '#5b6b7f', accent1: '#1f7ae0', accent2: '#14b8a6', accent3: '#f59e0b', accent4: '#ef476f', accent5: '#8b5cf6', accent6: '#64748b' }),
  T('Midnight', { head: 'Space Grotesk', body: 'Inter' }, { bg1: '#0e1628', bg2: '#18233f', tx1: '#f1f5f9', tx2: '#9fb0c8', accent1: '#5eead4', accent2: '#60a5fa', accent3: '#fbbf24', accent4: '#fb7185', accent5: '#a78bfa', accent6: '#34d399' }),
  T('Paper', { head: 'Playfair Display', body: 'Lora' }, { bg1: '#fbf7f0', bg2: '#efe5d3', tx1: '#2b2118', tx2: '#7a6a58', accent1: '#b5502c', accent2: '#d49a2a', accent3: '#4f7a5a', accent4: '#3b6e8f', accent5: '#8c4a6b', accent6: '#6f6a63' }),
  T('Aurora', { head: 'Poppins', body: 'Inter' }, { bg1: '#0b1020', bg2: '#1b1447', tx1: '#f4f4ff', tx2: '#a9a8d8', accent1: '#7c5cff', accent2: '#19e3c4', accent3: '#ff5ca8', accent4: '#ffd166', accent5: '#4cc9f0', accent6: '#9bff7a' }),
  T('Forest', { head: 'Poppins', body: 'Inter' }, { bg1: '#f5f8f2', bg2: '#e0ebd8', tx1: '#1b2b21', tx2: '#5e7466', accent1: '#2f7a53', accent2: '#e0a526', accent3: '#3b82a0', accent4: '#c8553d', accent5: '#7a5c99', accent6: '#7b8b7f' }),
  T('Sunset', { head: 'Bebas Neue', body: 'Inter' }, { bg1: '#fff6ee', bg2: '#ffe3cf', tx1: '#35192a', tx2: '#86596b', accent1: '#e4572e', accent2: '#f3a712', accent3: '#7ea03f', accent4: '#29335c', accent5: '#a23b72', accent6: '#2e86ab' }),
  T('Graphite', { head: 'Inter', body: 'Inter' }, { bg1: '#fafafa', bg2: '#e9e9ec', tx1: '#141416', tx2: '#6c6c76', accent1: '#e11d48', accent2: '#3f3f46', accent3: '#71717a', accent4: '#f59e0b', accent5: '#2563eb', accent6: '#a1a1aa' }),
  T('Noir', { head: 'Playfair Display', body: 'Inter' }, { bg1: '#121212', bg2: '#1f1f1f', tx1: '#f6f3ec', tx2: '#a39e92', accent1: '#e8b53a', accent2: '#c9663f', accent3: '#7fb7a4', accent4: '#9a8cc9', accent5: '#d9d4c7', accent6: '#7a766c' })
]

export const TOKENS = ['bg1', 'bg2', 'tx1', 'tx2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6']

const solid = (c) => ({ t: 'solid', c })

// -------- layouts ----------------------------------------------------------
function mkLayouts(mid, kind) {
  const P = (lid, type, x, y, w, h, prompt, style = {}, extra = {}) => ({ id: `${mid}-${lid}-${type}${extra.n || ''}`, type, x, y, w, h, prompt, style, ...extra })
  const titleStyle = { font: 'head', size: 46, bold: true, color: 'tx1', valign: 'bottom', align: 'left', lh: 1.05 }
  const bodyStyle = { font: 'body', size: 28, color: 'tx1', valign: 'top', align: 'left', list: 'bullet', lh: 1.25 }
  const L = (id, name, placeholders, extra = {}) => ({ id: `${mid}-${id}`, name, bg: null, elements: [], placeholders, ...extra })
  const bold = kind === 'bold'
  const tx = bold ? 150 : 80
  const tw = bold ? 1050 : 1120
  return [
    L('title', 'Title Slide', [
      P('title', 'title', tx, 200, tw, 190, 'Click to add title', { ...titleStyle, size: 72, valign: 'bottom', lh: 1 }),
      P('title', 'subtitle', tx, 410, tw, 110, 'Click to add subtitle', { font: 'body', size: 28, color: 'tx2', valign: 'top', align: 'left' })
    ]),
    L('content', 'Title and Content', [
      P('content', 'title', tx, 48, tw, 110, 'Click to add title', titleStyle),
      P('content', 'body', tx, 184, tw, 470, 'Click to add text', bodyStyle)
    ]),
    L('section', 'Section Header', [
      P('section', 'title', tx, 230, tw, 160, 'Section title', { ...titleStyle, size: 64, valign: 'bottom' }),
      P('section', 'body', tx, 410, tw, 90, 'Section description', { font: 'body', size: 26, color: 'tx2', valign: 'top', list: 'none' })
    ], { bg: { t: 'solid', c: 'bg2' } }),
    L('two', 'Two Content', [
      P('two', 'title', tx, 48, tw, 110, 'Click to add title', titleStyle),
      P('two', 'body', tx, 184, tw / 2 - 20, 470, 'Left content', bodyStyle, { n: 1 }),
      P('two', 'body', tx + tw / 2 + 20, 184, tw / 2 - 20, 470, 'Right content', bodyStyle, { n: 2 })
    ]),
    L('compare', 'Comparison', [
      P('compare', 'title', tx, 48, tw, 110, 'Click to add title', titleStyle),
      P('compare', 'text', tx, 180, tw / 2 - 20, 60, 'Heading', { font: 'head', size: 28, bold: true, color: 'accent1', valign: 'middle' }, { n: 1 }),
      P('compare', 'body', tx, 250, tw / 2 - 20, 400, 'Left content', { ...bodyStyle, size: 26 }, { n: 2 }),
      P('compare', 'text', tx + tw / 2 + 20, 180, tw / 2 - 20, 60, 'Heading', { font: 'head', size: 28, bold: true, color: 'accent2', valign: 'middle' }, { n: 3 }),
      P('compare', 'body', tx + tw / 2 + 20, 250, tw / 2 - 20, 400, 'Right content', { ...bodyStyle, size: 26 }, { n: 4 })
    ]),
    L('titleonly', 'Title Only', [P('titleonly', 'title', tx, 48, tw, 110, 'Click to add title', titleStyle)]),
    L('statement', 'Big Statement', [
      P('statement', 'title', 140, 160, 1000, 400, 'A single bold idea', { font: 'head', size: 80, bold: true, color: 'tx1', valign: 'middle', align: 'center', lh: 1.05 })
    ]),
    L('blank', 'Blank', [])
  ]
}

// -------- masters ------------------------------------------------------------
export function buildMaster(kind = 'clean', id = uid('m'), name) {
  const els = []
  const slideNum = (x, y, color = 'tx2') => newText({
    id: uid(), x, y, w: 80, h: 36, html: '<p>1</p>', field: 'slideNum', locked: true,
    style: { size: 16, color, align: 'right', font: 'body' }
  })
  let bg = solid('bg1')
  if (kind === 'clean') {
    els.push(newShape('rect', { id: uid(), x: 0, y: 0, w: 1280, h: 10, fill: solid('accent1'), locked: true, name: 'Top bar' }))
    els.push(slideNum(1160, 668))
    els.push(newShape('rect', { id: uid(), x: 80, y: 676, w: 40, h: 4, fill: solid('accent1'), locked: true, name: 'Footer tick' }))
  } else if (kind === 'bold') {
    els.push(newShape('rect', { id: uid(), x: 0, y: 0, w: 70, h: 720, fill: solid('accent1'), locked: true, name: 'Side band' }))
    els.push(newShape('rect', { id: uid(), x: 70, y: 0, w: 10, h: 720, fill: solid('accent2'), locked: true, name: 'Side band 2' }))
    els.push(slideNum(1160, 668))
  } else if (kind === 'frame') {
    els.push(newShape('rect', { id: uid(), x: 28, y: 28, w: 1224, h: 664, fill: null, stroke: { c: 'accent1', w: 2, dash: 'solid' }, locked: true, name: 'Frame' }))
    els.push(slideNum(1140, 652))
  } else {
    bg = { t: 'grad', c: 'bg1', c2: 'bg2', a: 160 }
    els.push(slideNum(1160, 668))
  }
  return { id, name: name || ({ clean: 'Clean', bold: 'Bold Band', frame: 'Frame', plain: 'Soft Gradient' }[kind]), bg, elements: els, layouts: mkLayouts(id, kind) }
}

export function defaultTheme() {
  return JSON.parse(JSON.stringify(THEMES[0]))
}
