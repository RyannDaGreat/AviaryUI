import { registerDemo } from './index.js'
import { DeckBuilder, b } from './kit.js'

// ---------------------------------------------------------------------------
// "The Carbon Cycle" - a science explainer with charts, a stepwise diagram,
// click-to-reveal lists and a mix of transitions. Figures are rounded
// approximations (see slide footnotes).
// ---------------------------------------------------------------------------
const OCEAN = '#1f5f99'
const WHITE = '#ffffff'
const SOFT = { c: 'rgba(0,0,0,0.12)', blur: 20, x: 0, y: 7 }
const LINE = { c: 'rgba(27,43,33,0.10)', w: 1.5 }

const eyebrow = (s, t, c = 'accent1') => s.text(80, 58, 800, 30, t, { size: 15, bold: true, color: c, ls: 4, font: 'head' })
const card = (s, x, y, w, h, o = {}) => s.shape('roundRect', x, y, w, h, { fill: o.fill || WHITE, stroke: o.stroke === undefined ? LINE : o.stroke, adj: o.adj ?? 0.07, shadow: o.shadow === undefined ? SOFT : o.shadow })
const foot = (s, t, x = 80, w = 1040) => s.text(x, 634, w, 26, t, { size: 14, color: 'tx2' })
const node = (s, x, y, w, h, fill, tc, head, sub, hs = 26) =>
  s.shape('roundRect', x, y, w, h, { fill, adj: 0.2, shadow: SOFT, color: tc, size: 17, lh: 1.3, text: `<p><span style="font-size:${hs}px">${b(head)}</span></p><p>${sub}</p>` })
const tag = (s, x, y, w, t, col, align = 'center') => s.text(x, y, w, 32, t, { size: 17, bold: true, color: col, align, valign: 'middle' })

registerDemo({
  id: 'science',
  name: 'The Carbon Cycle',
  blurb: 'A 14-slide science explainer with pie, bar, line and donut charts, a diagram that builds step by step, a table and click-to-reveal animations.',
  tags: 'science education charts diagram animation light'
}, () => {
  const D = new DeckBuilder({ title: 'The Carbon Cycle', theme: 'Forest', master: 'clean' })

  // 1 ---------------------------------------------------------------- title
  {
    const s = D.slide('Title Slide', {
      bg: { t: 'grad', c: '#14402b', c2: '#2f7a53', a: 135 },
      notes: 'Welcome the class and ask one warm-up question: where was the carbon in your breakfast one year ago? Today the story is how carbon moves between air, plants, soil, the ocean and rock, and how people have recently changed that balance. Let the ring spin while you set up the question.'
    })
    s.ph('title', 'The Carbon Cycle', { size: 84, color: WHITE, w: 640, y: 170, h: 220 })
    s.ph('subtitle', 'How one element travels through air, water, land and life', { color: '#d4ecd9', w: 560, y: 410, h: 120, size: 28 })
    const cx = 960, cy = 360, R = 190
    const ring = s.shape('donut', cx - R, cy - R, R * 2, R * 2, { fill: 'rgba(255,255,255,0.30)', adj: 0.012 })
    const arrows = []
    for (let i = 0; i < 4; i++) {
      const th = -45 + i * 90
      const a = (th * Math.PI) / 180
      arrows.push(s.shape('arrowRight', cx + R * Math.cos(a) - 24, cy + R * Math.sin(a) - 14, 48, 28, { fill: WHITE, rot: th + 90 }))
    }
    const orbit = s.group([ring, ...arrows], { name: 'Orbit' })
    const core = s.shape('ellipse', cx - 78, cy - 78, 156, 156, { fill: WHITE, shadow: true, color: 'accent1', size: 80, bold: true, font: 'head', text: 'C' })
    const mk = (ang, fill, tc, t) => {
      const a = (ang * Math.PI) / 180
      return s.shape('ellipse', cx + R * Math.cos(a) - 50, cy + R * Math.sin(a) - 50, 100, 100, { fill, stroke: { c: WHITE, w: 3 }, shadow: true, color: tc, size: 19, bold: true, text: t })
    }
    const n1 = mk(-90, 'accent3', WHITE, 'Air')
    const n2 = mk(0, OCEAN, WHITE, 'Ocean')
    const n3 = mk(90, 'accent2', 'tx1', 'Soil')
    const n4 = mk(180, '#8fd694', 'tx1', 'Plants')
    s.anim(core, 'in', 'zoom', { trigger: 'after', dur: 700 })
    s.anim(orbit, 'in', 'fade', { trigger: 'after', dur: 600 })
    for (const n of [n1, n2, n3, n4]) s.anim(n, 'in', 'zoom', { trigger: 'after', dur: 350 })
    s.anim(orbit, 'emph', 'spin', { trigger: 'after', dur: 3200 })
  }

  // 2 ------------------------------------------------------------ backbone
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 700 },
      notes: 'Start with why we care. Carbon is the skeleton of every sugar, fat, protein and strand of DNA, which is why about 18 percent of your body mass is carbon. Click through the four reasons one at a time and invite students to add their own example before revealing the next.'
    })
    eyebrow(s, 'WHY CARBON?')
    s.ph('title', 'Carbon is the backbone of life')
    const left = card(s, 80, 190, 380, 420, { fill: 'accent1', shadow: SOFT, stroke: null })
    const big = s.text(112, 224, 316, 130, '18%', { size: 104, bold: true, color: WHITE, font: 'head', lh: 1 })
    const cap = s.text(112, 372, 316, 120, 'of your body mass is carbon, the largest share after oxygen.', { size: 25, color: WHITE, lh: 1.3 })
    const sm = s.text(112, 520, 316, 60, 'Atoms in a cell were once part of air, plants or the sea.', { size: 16, color: '#cfe8d6', lh: 1.35 })
    const lg = s.group([left, big, cap, sm])
    s.anim(lg, 'in', 'zoom', { trigger: 'after', dur: 600 })
    const rows = [
      ['hexagon', 'accent1', 'Builds every organic molecule', 'Sugars, fats, proteins and DNA all have a carbon skeleton.'],
      ['star6', 'accent2', 'Bonds in endless ways', 'Chains, rings and branches give millions of different compounds.'],
      ['ellipse', 'accent3', 'Moves between reservoirs', 'Air, oceans, soils, living things and rock trade carbon constantly.'],
      ['cloud', 'accent4', 'Helps set the thermostat', 'CO₂ and methane trap heat, so the balance of flows matters.']
    ]
    rows.forEach(([ic, col, head, sub], i) => {
      const y = 190 + i * 108
      const bg = card(s, 500, y, 700, 94)
      const dot = s.shape('ellipse', 522, y + 19, 56, 56, { fill: col })
      const gl = s.shape(ic, 538, y + 35, 24, 24, { fill: col === 'accent2' ? 'tx1' : WHITE })
      const t1 = s.text(600, y + 12, 580, 34, head, { size: 24, bold: true, font: 'head' })
      const t2 = s.text(600, y + 50, 580, 36, sub, { size: 17, color: 'tx2' })
      const g = s.group([bg, dot, gl, t1, t2])
      s.anim(g, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 500 })
    })
  }

  // 3 ------------------------------------------------------- air composition
  {
    const s = D.slide('Title Only', {
      transition: { type: 'push', dir: 'left', dur: 650 },
      notes: 'Ask students to guess what most of the air is. Nitrogen is almost four fifths and oxygen about a fifth, so everything else together is under one percent. Carbon dioxide hides in the tiny "other" slice at roughly 0.04 percent, and yet that small amount has a very large effect on temperature.'
    })
    eyebrow(s, 'THE ATMOSPHERE')
    s.ph('title', 'What is the air made of?')
    const pie = s.chart({ ctype: 'pie', cats: ['Nitrogen', 'Oxygen', 'Argon', 'Other gases'], series: [{ name: 'Share', vals: [78.08, 20.95, 0.93, 0.04] }], colors: ['accent3', 'accent1', 'accent2', 'accent4'], legend: false, labels: true, size: 22 }, 70, 176, 470, 450)
    s.anim(pie, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 900 })
    const items = [
      ['accent3', 'Nitrogen (N₂)', '78.08%'],
      ['accent1', 'Oxygen (O₂)', '20.95%'],
      ['accent2', 'Argon (Ar)', '0.93%'],
      ['accent4', 'Other gases', '0.04%']
    ]
    items.forEach(([col, name, val], i) => {
      const y = 196 + i * 62
      const sw = s.shape('roundRect', 600, y + 8, 28, 28, { fill: col, adj: 0.3 })
      const t1 = s.text(644, y, 340, 44, name, { size: 25, valign: 'middle' })
      const t2 = s.text(1000, y, 200, 44, val, { size: 27, bold: true, color: col === 'accent2' ? 'tx1' : col, align: 'right', font: 'head', valign: 'middle' })
      const g = s.group([sw, t1, t2])
      s.anim(g, 'in', 'fly', { trigger: 'after', dir: 'right', dur: 350 })
    })
    const call = card(s, 600, 470, 600, 144, { fill: 'rgba(200,85,61,0.10)', stroke: { c: 'accent4', w: 2 }, shadow: null })
    const c1 = s.text(628, 486, 150, 110, 'CO₂', { size: 46, bold: true, color: 'accent4', font: 'head', valign: 'middle' })
    const c2 = s.text(790, 484, 390, 116, 'is a sliver of the "other" slice: about 0.042%, or 420 parts per million. Small, but it shapes our climate.', { size: 19, valign: 'middle', lh: 1.35 })
    const cg = s.group([call, c1, c2])
    s.anim(cg, 'in', 'zoom', { trigger: 'click', dur: 600 })
    s.anim(cg, 'emph', 'pulse', { trigger: 'after', dur: 800 })
  }

  // 4 ------------------------------------------------------------ reservoirs
  {
    const s = D.slide('Title Only', {
      transition: { type: 'wipe', dir: 'left', dur: 700 },
      notes: 'Compare the stores. If you leave out rock, the deep ocean dwarfs everything else with roughly 37,000 gigatonnes of carbon, more than forty times the atmosphere. The other reservoirs are all in the same range, from about 550 for vegetation to 1,700 for soils. Remind students that these are rounded estimates and sources differ.'
    })
    eyebrow(s, 'RESERVOIRS')
    s.ph('title', 'Where the carbon is stored')
    const ch = s.chart({ ctype: 'bar', cats: ['Soils', 'Fossil fuel reserves', 'Surface ocean', 'Atmosphere', 'Vegetation'], series: [{ name: 'GtC', vals: [1700, 1000, 900, 880, 550], color: 'accent1' }], labels: true, legend: false, grid: true, size: 19, title: 'Carbon stored (gigatonnes of carbon, approx.)' }, 80, 180, 760, 430)
    s.anim(ch, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 1100 })
    const bg = card(s, 880, 190, 320, 420, { fill: OCEAN, stroke: null })
    const t0 = s.text(908, 214, 264, 30, 'NOT ON THE CHART', { size: 14, bold: true, color: '#bcd9f2', ls: 3 })
    const t1 = s.text(908, 250, 264, 90, '37,000', { size: 64, bold: true, color: WHITE, font: 'head', lh: 1 })
    const t2 = s.text(908, 340, 264, 60, 'GtC in the deep ocean', { size: 23, bold: true, color: WHITE, font: 'head', lh: 1.2 })
    const t3 = s.text(908, 420, 264, 150, 'That is more than 40 times the carbon in the atmosphere, locked in dissolved form and cycled over centuries.', { size: 18, color: '#e3f0fb', lh: 1.4 })
    const og = s.group([bg, t0, t1, t2, t3])
    s.anim(og, 'in', 'zoom', { trigger: 'click', dur: 600 })
    s.anim(og, 'emph', 'grow', { trigger: 'after', dur: 500 })
    foot(s, 'Approximate, rounded values in gigatonnes of carbon (GtC); estimates vary by source. Excludes rock, which holds tens of millions of GtC.', 80, 1100)
  }

  // 5 --------------------------------------------------------------- section
  {
    const s = D.slide('Section Header', {
      transition: { type: 'zoom', dur: 800 },
      notes: 'This is the pivot from "where is the carbon" to "how does it move". Tell students that the next slide is a diagram that builds one flow at a time, and ask them to predict the arrows before each click.'
    })
    s.ph('title', 'Carbon on the move')
    s.ph('body', 'Four flows connect air, land, ocean and life', { w: 760 })
    const r1 = s.shape('donut', 860, 40, 560, 560, { fill: 'rgba(47,122,83,0.12)', adj: 0.16 })
    const r2 = s.shape('donut', 960, 140, 360, 360, { fill: 'rgba(59,130,160,0.18)', adj: 0.2 })
    const r3 = s.shape('ellipse', 1040, 220, 200, 200, { fill: 'accent1' })
    const lbl = s.text(1040, 220, 200, 200, 'C', { size: 110, bold: true, color: WHITE, font: 'head', align: 'center', valign: 'middle' })
    s.anim(r1, 'in', 'zoom', { trigger: 'after', dur: 700 })
    s.anim(r2, 'in', 'zoom', { trigger: 'with', dur: 700, delay: 200 })
    s.anim(r3, 'in', 'zoom', { trigger: 'with', dur: 700, delay: 400 })
    s.anim(lbl, 'in', 'fade', { trigger: 'with', dur: 500, delay: 700 })
  }

  // 6 --------------------------------------------------------------- diagram
  {
    const s = D.slide('Title Only', {
      transition: { type: 'dissolve', dur: 800 },
      notes: 'Build this diagram with five clicks. First the atmosphere, then photosynthesis pulling carbon into plants, then eating, respiration and decay returning it, then the two-way exchange with the ocean, and finally combustion adding carbon from fossil fuels. Pause on the last step: that arrow is the one human activity has made much bigger.'
    })
    eyebrow(s, 'THE FAST CYCLE')
    s.ph('title', 'How carbon moves around')
    const fossil = node(s, 80, 190, 230, 84, 'accent4', WHITE, 'Fossil fuels', '≈ 1,000 GtC reserves')
    const atm = node(s, 470, 190, 340, 84, 'accent3', WHITE, 'Atmosphere', '≈ 880 GtC as CO₂')
    const ocean = node(s, 970, 190, 230, 84, OCEAN, WHITE, 'Surface ocean', '≈ 900 GtC')
    const plants = node(s, 260, 470, 260, 96, 'accent1', WHITE, 'Plants', '≈ 550 GtC')
    const soil = node(s, 760, 470, 260, 96, 'accent2', 'tx1', 'Soil and animals', '≈ 1,700 GtC in soils')
    const kPhoto = s.conn(atm, 2, plants, 0, { color: 'accent1', w: 5 })
    const kResp = s.conn(soil, 0, atm, 2, { color: 'accent2', w: 5 })
    const kEat = s.conn(plants, 1, soil, 3, { color: 'accent5', w: 5 })
    const kOcean = s.conn(atm, 1, ocean, 3, { color: OCEAN, w: 5, head: 'arrow' })
    const kComb = s.conn(fossil, 1, atm, 3, { color: 'accent4', w: 5 })
    const lPhoto = s.text(318, 326, 220, 34, 'Photosynthesis', { size: 19, bold: true, color: 'accent1', align: 'right' })
    const lResp = s.text(752, 326, 260, 34, 'Respiration and decay', { size: 19, bold: true, color: '#b07f0e' })
    const lEat = s.text(540, 474, 200, 32, 'Eating', { size: 19, bold: true, color: 'accent5', align: 'center' })
    const lOcean = s.text(810, 196, 160, 30, 'Gas exchange', { size: 17, bold: true, color: OCEAN, align: 'center' })
    const lComb = s.text(310, 196, 160, 30, 'Combustion', { size: 17, bold: true, color: 'accent4', align: 'center' })
    const cap = s.text(80, 596, 1120, 34, 'Fast flows move carbon in years to decades. Fossil fuels kept theirs locked away for millions of years.', { size: 19, color: 'tx2', align: 'center' })
    s.anim(atm, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(plants, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(kPhoto, 'in', 'wipe', { trigger: 'after', dir: 'up', dur: 600 })
    s.anim(lPhoto, 'in', 'fade', { trigger: 'with', dur: 500, delay: 200 })
    s.anim(soil, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(kEat, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 500 })
    s.anim(lEat, 'in', 'fade', { trigger: 'with', dur: 400, delay: 150 })
    s.anim(kResp, 'in', 'wipe', { trigger: 'after', dir: 'down', dur: 600 })
    s.anim(lResp, 'in', 'fade', { trigger: 'with', dur: 500, delay: 200 })
    s.anim(ocean, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(kOcean, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 500 })
    s.anim(lOcean, 'in', 'fade', { trigger: 'with', dur: 400, delay: 150 })
    s.anim(fossil, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(kComb, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 500 })
    s.anim(lComb, 'in', 'fade', { trigger: 'with', dur: 400, delay: 150 })
    s.anim(atm, 'emph', 'pulse', { trigger: 'after', dur: 700 })
    s.anim(cap, 'in', 'float', { trigger: 'click', dur: 600 })
  }

  // 7 -------------------------------------------------- photosynthesis / respiration
  {
    const s = D.slide('Title Only', {
      transition: { type: 'cover', dir: 'left', dur: 650 },
      notes: 'These two reactions are mirror images. Photosynthesis uses sunlight to build sugar from CO₂ and water, and respiration releases that energy again and returns the CO₂. On land each runs at roughly 120 gigatonnes of carbon a year, which is why the cycle is so nearly balanced.'
    })
    eyebrow(s, 'THE ENGINE')
    s.ph('title', 'Two reactions, one loop')
    const panel = (x, col, tc, head, who, eq1, eq2, desc) => {
      const bg = card(s, x, 190, 500, 310)
      const band = s.shape('roundRect', x, 190, 500, 74, { fill: col, adj: 0.3 })
      const cover = s.shape('rect', x, 230, 500, 34, { fill: col })
      const h = s.text(x + 28, 196, 440, 62, `<p>${b(head)}</p>`, { size: 28, color: tc, font: 'head', valign: 'middle' })
      const w = s.text(x + 28, 274, 444, 28, who, { size: 16, color: 'tx2', bold: true, ls: 1 })
      const g = s.group([bg, band, cover, h, w])
      const e = s.text(x + 28, 308, 444, 90, `<p>${eq1}</p><p>${eq2}</p>`, { size: 25, bold: true, lh: 1.3 })
      const d = s.text(x + 28, 412, 444, 80, desc, { size: 18, color: 'tx2', lh: 1.4 })
      return { g, eq: e, d }
    }
    const L = panel(80, 'accent1', WHITE, 'Photosynthesis', 'PLANTS, ALGAE, SOME BACTERIA', '6 CO₂ + 6 H₂O + light', '→ C₆H₁₂O₆ + 6 O₂', 'Sunlight powers the building of sugar from CO₂ and water. Oxygen is released.')
    const R = panel(700, 'accent2', 'tx1', 'Respiration', 'NEARLY ALL LIVING THINGS', 'C₆H₁₂O₆ + 6 O₂', '→ 6 CO₂ + 6 H₂O + energy', 'Cells burn sugar with oxygen to release energy. CO₂ returns to the air.')
    const a1 = s.shape('arrowRight', 600, 276, 80, 56, { fill: 'accent1' })
    const a2 = s.shape('arrowLeft', 600, 356, 80, 56, { fill: 'accent2' })
    const strip = card(s, 80, 524, 1120, 92, { fill: 'rgba(47,122,83,0.10)', stroke: { c: 'accent1', w: 2 }, shadow: null })
    const sb = s.text(110, 530, 250, 80, '≈120 GtC/yr', { size: 36, bold: true, color: 'accent1', font: 'head', valign: 'middle' })
    const st = s.text(380, 530, 790, 80, 'Land plants take up about this much carbon each year. Respiration and decay return almost exactly the same amount.', { size: 20, valign: 'middle', lh: 1.35 })
    const sg = s.group([strip, sb, st])
    s.anim(L.g, 'in', 'wipe', { trigger: 'click', dir: 'left', dur: 700 })
    s.anim(L.eq, 'in', 'fade', { trigger: 'with', dur: 500, delay: 300 })
    s.anim(L.d, 'in', 'fade', { trigger: 'with', dur: 500, delay: 500 })
    s.anim(L.eq, 'emph', 'pulse', { trigger: 'after', dur: 700 })
    s.anim(a1, 'in', 'wipe', { trigger: 'click', dir: 'left', dur: 450 })
    s.anim(R.g, 'in', 'wipe', { trigger: 'after', dir: 'right', dur: 700 })
    s.anim(R.eq, 'in', 'fade', { trigger: 'with', dur: 500, delay: 300 })
    s.anim(R.d, 'in', 'fade', { trigger: 'with', dur: 500, delay: 500 })
    s.anim(a2, 'in', 'wipe', { trigger: 'with', dir: 'right', dur: 450, delay: 200 })
    s.anim(R.eq, 'emph', 'pulse', { trigger: 'after', dur: 700 })
    s.anim(sg, 'in', 'float', { trigger: 'click', dur: 600 })
  }

  // 8 ------------------------------------------------------------ fast vs slow
  {
    const s = D.slide('Title Only', {
      transition: { type: 'split', dur: 750 },
      notes: 'Introduce timescales. The fast cycle runs on days to centuries and is the one we feel. The slow cycle works through rocks over tens of thousands to millions of years. The key idea is the last strip: burning fossil fuels hands the fast cycle carbon that took the slow cycle millions of years to bury, and we do it far faster than volcanoes ever could.'
    })
    eyebrow(s, 'TWO SPEEDS')
    s.ph('title', 'A fast cycle and a slow one')
    const col = (x, c, head, scale, items) => {
      const bg = card(s, x, 190, 540, 310)
      const band = s.shape('roundRect', x, 190, 540, 80, { fill: c, adj: 0.3 })
      const cover = s.shape('rect', x, 230, 540, 40, { fill: c })
      const h = s.text(x + 28, 196, 280, 68, `<p>${b(head)}</p>`, { size: 30, color: WHITE, font: 'head', valign: 'middle' })
      const pill = s.shape('roundRect', x + 300, 214, 216, 34, { fill: 'rgba(255,255,255,0.22)', adj: 0.5, color: WHITE, size: 16, bold: true, text: scale })
      const list = s.text(x + 28, 292, 490, 200, items.map((t) => `<p data-l="bullet">${t}</p>`).join(''), { size: 23, lh: 1.55 })
      return s.group([bg, band, cover, h, pill, list])
    }
    const f = col(80, 'accent1', 'Fast cycle', 'DAYS TO CENTURIES', ['Photosynthesis and respiration', 'Gas exchange at the ocean surface', 'Decay of leaves and wood in soil', 'Mixing of the upper ocean layers'])
    const sl = col(660, 'accent4', 'Slow cycle', 'MILLIONS OF YEARS', ['Rain weathers rock and feeds rivers', 'Shells and plankton settle into limestone', 'Volcanoes return CO₂ to the air', 'Mountain building lifts buried rock'])
    const strip = card(s, 80, 528, 1120, 88, { fill: 'rgba(200,85,61,0.10)', stroke: { c: 'accent4', w: 2 }, shadow: null })
    const st = s.text(112, 532, 1060, 80, `<p>Burning fossil fuels moves carbon from the ${b('slow')} cycle into the ${b('fast')} one, at a rate more than 100 times what volcanoes release each year.</p>`, { size: 21, valign: 'middle', lh: 1.4 })
    const sg = s.group([strip, st])
    s.anim(f, 'in', 'fly', { trigger: 'click', dir: 'left', dur: 600 })
    s.anim(sl, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 600 })
    s.anim(sg, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(sg, 'emph', 'pulse', { trigger: 'after', dur: 700 })
  }

  // 9 ---------------------------------------------------------------- table
  {
    const s = D.slide('Title Only', {
      transition: { type: 'uncover', dir: 'left', dur: 650 },
      notes: 'Use the table to put numbers on the flows. The natural flows between air, land and ocean are each in the tens to hundreds of gigatonnes of carbon a year and are close to balanced. Fossil fuel burning is only about ten, but it is entirely one-directional, which is why it accumulates. Volcanoes are a tiny fraction of that.'
    })
    eyebrow(s, 'THE NUMBERS')
    s.ph('title', 'How big are the flows?')
    const rows = [
      ['Flow', 'What happens', 'Approx. GtC per year'],
      ['Land photosynthesis', 'Plants pull CO₂ out of the air', '≈ 120 in'],
      ['Respiration and decay', 'Roots, microbes and animals release CO₂', '≈ 120 out'],
      ['Ocean surface exchange', 'CO₂ dissolves in and escapes from seawater', '≈ 80 each way'],
      ['Burning fossil fuels', 'Ancient carbon is released as CO₂', '≈ 10 out'],
      ['Volcanoes', 'Slow, natural release from deep inside Earth', '≈ 0.1 out']
    ]
    const tb = s.table(rows, 80, 190, 1120, 384, { size: 21, colW: [3.2, 5, 2.6], borderC: 'rgba(27,43,33,0.12)' })
    const hi = s.shape('roundRect', 74, 190 + 64 * 4 - 3, 1132, 70, { fill: null, stroke: { c: 'accent4', w: 4 }, adj: 0.12 })
    s.anim(tb, 'in', 'wipe', { trigger: 'after', dir: 'up', dur: 900 })
    s.anim(hi, 'in', 'zoom', { trigger: 'click', dur: 450 })
    s.anim(hi, 'emph', 'flash', { trigger: 'after', dur: 900 })
    foot(s, 'Approximate, rounded values; estimates vary by source and year. GtC = gigatonnes of carbon.', 80, 1100).y = 598
  }

  // 10 ---------------------------------------------------------------- CO2 line
  {
    const s = D.slide('Title Only', {
      transition: { type: 'flip', dir: 'left', dur: 800 },
      notes: 'This is the Keeling Curve idea: direct measurements of CO₂ at Mauna Loa. Point out that the axis starts at 280, the approximate pre-industrial level, so the height of the line is the increase we caused. Concentration rose by about 97 parts per million in sixty years, and the yearly rise has grown from under one ppm to about two and a half.'
    })
    eyebrow(s, 'THE RESULT')
    s.ph('title', 'Carbon dioxide keeps climbing')
    const ch = s.chart({ ctype: 'line', cats: ['1960', '1970', '1980', '1990', '2000', '2010', '2020'], series: [{ name: 'CO₂ (ppm)', vals: [317, 326, 339, 354, 369, 389, 414], color: 'accent4' }], labels: true, legend: false, grid: true, size: 19, yMin: 280, smooth: false, yTitle: 'ppm', title: 'Atmospheric CO₂ concentration, annual averages (ppm)' }, 80, 180, 800, 440)
    s.anim(ch, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 1500 })
    const stat = (y, big, col, t) => {
      const bg = card(s, 920, y, 280, 136)
      const a = s.text(944, y + 12, 240, 62, big, { size: 46, bold: true, color: col, font: 'head', valign: 'middle', lh: 1 })
      const c = s.text(944, y + 78, 244, 50, t, { size: 16, color: 'tx2', lh: 1.3 })
      return s.group([bg, a, c])
    }
    const g1 = stat(190, '280', 'accent1', 'ppm before the Industrial Revolution (about 1750)')
    const g2 = stat(338, '+97', 'accent4', 'ppm from 1960 to 2020, a rise of about 31%')
    const g3 = stat(486, '0.9 → 2.5', 'accent3', 'ppm per year, the 1960s versus the 2010s')
    s.anim(g1, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 500 })
    s.anim(g2, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 500 })
    s.anim(g2, 'emph', 'grow', { trigger: 'after', dur: 500 })
    s.anim(g3, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 500 })
    foot(s, 'Rounded annual means, Mauna Loa Observatory record. 1 ppm = one CO₂ molecule per million molecules of air.', 80, 1100).y = 636
  }

  // 11 ------------------------------------------------------------- donut
  {
    const s = D.slide('Title Only', {
      transition: { type: 'push', dir: 'up', dur: 650 },
      notes: 'Of the carbon people add each year, only about half stays in the air. Roughly 30 percent is taken up by land ecosystems and about 25 percent by the ocean. Be clear that these sinks are a service nature provides for free, that they are not guaranteed to keep pace, and that ocean uptake makes seawater more acidic.'
    })
    eyebrow(s, 'WHERE IT GOES')
    s.ph('title', 'Where does our extra CO₂ end up?')
    const dn = s.chart({ ctype: 'donut', cats: ['Atmosphere', 'Land', 'Ocean'], series: [{ name: 'Share', vals: [45, 30, 25] }], colors: ['accent4', 'accent1', OCEAN], legend: false, labels: true, size: 22 }, 80, 178, 450, 450)
    const c1 = s.text(215, 342, 180, 66, '10', { size: 56, bold: true, align: 'center', valign: 'middle', font: 'head', lh: 1 })
    const c2 = s.text(205, 406, 200, 60, 'GtC emitted each year', { size: 17, color: 'tx2', align: 'center', lh: 1.3 })
    const center = s.group([c1, c2])
    s.anim(dn, 'in', 'zoom', { trigger: 'after', dur: 800 })
    s.anim(center, 'in', 'fade', { trigger: 'after', dur: 500 })
    const rows = [
      ['accent4', '≈ 45%', 'stays in the air', 'It builds up, raising CO₂ and trapping more heat.'],
      ['accent1', '≈ 30%', 'absorbed by land', 'Forests and soils grow faster with extra CO₂ and rain.'],
      ['ocean', '≈ 25%', 'absorbed by the ocean', 'CO₂ dissolves in seawater and makes it more acidic.']
    ]
    rows.forEach(([c, big, head, sub], i) => {
      const y = 196 + i * 138
      const col = c === 'ocean' ? OCEAN : c
      const bar = s.shape('roundRect', 590, y, 10, 108, { fill: col, adj: 0.5 })
      const t1 = s.text(620, y - 4, 150, 56, big, { size: 38, bold: true, color: col, font: 'head', valign: 'middle' })
      const t2 = s.text(780, y - 4, 420, 56, head, { size: 25, bold: true, font: 'head', valign: 'middle' })
      const t3 = s.text(620, y + 54, 580, 56, sub, { size: 19, color: 'tx2', lh: 1.35 })
      const g = s.group([bar, t1, t2, t3])
      s.anim(g, 'in', 'wipe', { trigger: 'click', dir: 'left', dur: 550 })
    })
    foot(s, 'Approximate averages for the past decade, rounded; sources and sinks are never exactly equal year to year.', 80, 1100)
  }

  // 12 --------------------------------------------------------------- actions
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 700 },
      notes: 'End the content on agency. There are three levers: emit less, protect the natural sinks that already absorb about half of our emissions, and remove the remainder with technologies that are still small and costly. Stress that removal complements cuts and does not replace them.'
    })
    eyebrow(s, 'WHAT CAN CHANGE')
    s.ph('title', 'Three ways to bend the curve')
    const cols = [
      ['lightning', 'accent4', WHITE, 'Emit less', ['Switch to wind, solar and other clean power', 'Use energy more efficiently', 'Electrify transport and heating']],
      ['triangle', 'accent1', WHITE, 'Protect sinks', ['Stop deforestation', 'Restore forests, wetlands and mangroves', 'Farm in ways that rebuild soil carbon']],
      ['arrowDown', 'accent3', WHITE, 'Remove the rest', ['Direct air capture is still small and costly', 'Underground storage keeps CO₂ locked away', 'Works alongside cuts, not instead of them']]
    ]
    cols.forEach(([ic, c, gc, head, items], i) => {
      const x = 80 + i * 384
      const bg = card(s, x, 190, 352, 410)
      const dot = s.shape('ellipse', x + 28, 216, 76, 76, { fill: c })
      const gl = s.shape(ic, x + 48, 234, 36, 40, { fill: gc })
      const t1 = s.text(x + 20, 306, 310, 44, head, { size: 28, bold: true, font: 'head' })
      const rule = s.shape('rect', x + 28, 362, 60, 4, { fill: c })
      const t2 = s.text(x + 28, 382, 300, 220, items.map((t) => `<p data-l="bullet">${t}</p>`).join(''), { size: 21, lh: 1.45, color: 'tx1' })
      const g = s.group([bg, dot, gl, t1, rule, t2])
      s.anim(g, 'in', 'float', { trigger: i === 0 ? 'after' : 'with', dur: 600, delay: i * 250 })
    })
  }

  // 13 ------------------------------------------------------------------ recap
  {
    const s = D.slide('Title Only', {
      transition: { type: 'wipe', dir: 'down', dur: 700 },
      notes: 'Reveal the four takeaways one by one and ask students to say each in their own words before you click. If time is short, the one sentence to keep is: natural flows are huge and balanced, and burning fossil fuels adds a one-way flow on top of them.'
    })
    eyebrow(s, 'RECAP')
    s.ph('title', 'Four things to remember')
    const pts = [
      ['accent3', 'Carbon moves among air, ocean, land, life and rock.'],
      ['accent1', 'Plants and the ocean take CO₂ in. Respiration, decay and burning put it back.'],
      ['accent2', 'Natural flows are huge and balanced. Fossil fuels add about 10 GtC a year on top.'],
      ['accent4', 'Air CO₂ rose from 317 to 414 ppm since 1960, even though sinks absorb about half.']
    ]
    pts.forEach(([c, t], i) => {
      const y = 190 + i * 112
      const bg = card(s, 80, y, 1120, 96)
      const dot = s.shape('ellipse', 106, y + 18, 60, 60, { fill: c, color: c === 'accent2' ? 'tx1' : WHITE, size: 28, bold: true, font: 'head', text: String(i + 1) })
      const tx = s.text(186, y + 8, 990, 80, t, { size: 26, valign: 'middle', lh: 1.3 })
      const g = s.group([bg, dot, tx])
      s.anim(g, 'in', 'fly', { trigger: 'click', dir: 'left', dur: 500 })
    })
  }

  // 14 ------------------------------------------------------------------- quiz
  {
    const s = D.slide('Title Only', {
      transition: { type: 'dissolve', dur: 900 },
      notes: 'Finish with a quick check for understanding. Read each question, give students a moment to answer, then click to reveal. If the class struggles with the first question, return to the reservoir chart; if they struggle with the third, return to the CO₂ line chart.'
    })
    eyebrow(s, 'CHECK YOURSELF')
    s.ph('title', 'Quick quiz')
    const qs = [
      ['Which reservoir holds the most carbon, leaving out rock?', 'The deep ocean: about 37,000 GtC', 'accent3'],
      ['Which process turns CO₂ and water into sugar?', 'Photosynthesis, powered by sunlight', 'accent1'],
      ['How much did air CO₂ rise between 1960 and 2020?', 'From 317 to 414 ppm, about +97', 'accent4']
    ]
    qs.forEach(([q, a, c], i) => {
      const y = 186 + i * 134
      const bg = card(s, 80, y, 1120, 114)
      const num = s.shape('ellipse', 104, y + 29, 56, 56, { fill: 'tx1', color: WHITE, size: 26, bold: true, font: 'head', text: String(i + 1) })
      const tq = s.text(184, y + 8, 540, 98, q, { size: 24, bold: true, font: 'head', valign: 'middle', lh: 1.25 })
      const g = s.group([bg, num, tq])
      const ans = s.shape('roundRect', 760, y + 17, 416, 80, { fill: c, adj: 0.25, color: WHITE, size: 21, bold: true, text: a })
      s.anim(ans, 'in', 'zoom', { trigger: 'click', dur: 500 })
      void g
    })
    foot(s, 'Figures are rounded approximations drawn from IPCC assessments, the Global Carbon Budget and the Mauna Loa CO₂ record.', 80, 1100)
  }

  return D.build()
})
