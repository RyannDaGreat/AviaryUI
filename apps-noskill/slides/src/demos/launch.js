import { registerDemo } from './index.js'
import { DeckBuilder, b } from './kit.js'

// ---------------------------------------------------------------------------
// "Dayloom" - an invented product launch pitch (all figures are fictional).
// ---------------------------------------------------------------------------
const GLASS = 'rgba(255,255,255,0.07)'
const EDGE = { c: 'rgba(255,255,255,0.15)', w: 1.5 }

const eyebrow = (s, t, c = 'accent2') => s.text(80, 58, 800, 30, t, { size: 15, bold: true, color: c, ls: 4, font: 'head' })
const card = (s, x, y, w, h, o = {}) => s.shape('roundRect', x, y, w, h, { fill: o.fill || GLASS, stroke: o.stroke || EDGE, adj: o.adj ?? 0.07, shadow: o.shadow ?? true, grad: o.grad })
const foot = (s, t) => s.text(80, 640, 1000, 26, t, { size: 14, color: 'tx2' })

/** the Dayloom lamp: a glowing disc in a thin ring on a slim stem. Returns {glow, body} groups. */
function lamp(s, cx, top, k = 1) {
  const D = 260 * k, cy = top + D / 2
  const glowEls = [
    s.shape('ellipse', cx - D * 1.1, cy - D * 1.1, D * 2.2, D * 2.2, { fill: 'accent4', opacity: 0.06 }),
    s.shape('ellipse', cx - D * 0.82, cy - D * 0.82, D * 1.64, D * 1.64, { fill: 'accent4', opacity: 0.09 }),
    s.shape('ellipse', cx - D * 0.62, cy - D * 0.62, D * 1.24, D * 1.24, { fill: 'accent4', opacity: 0.12 }),
    s.shape('ellipse', cx - D * 0.44, cy - D * 0.44, D * 0.88, D * 0.88, { grad: { c: '#fff6d6', c2: '#ffb35c', a: 135 } })
  ]
  const glow = s.group(glowEls, { name: 'Lamp glow' })
  const bodyEls = [
    s.shape('rect', cx - 7 * k, top + D - 4 * k, 14 * k, 172 * k, { fill: '#cfcaf2' }),
    s.shape('roundRect', cx - 96 * k, top + D + 164 * k, 192 * k, 26 * k, { fill: '#ece9ff', adj: 0.5, shadow: true }),
    s.shape('donut', cx - D / 2, top, D, D, { fill: '#ece9ff', adj: 0.07, shadow: { c: 'rgba(0,0,0,0.35)', blur: 22, x: 0, y: 10 } }),
    s.shape('ellipse', cx - 8 * k, top + D - 24 * k, 16 * k, 16 * k, { fill: 'accent2' })
  ]
  const body = s.group(bodyEls, { name: 'Lamp body' })
  return { glow, body }
}

registerDemo({
  id: 'launch',
  name: 'Dayloom product launch',
  blurb: 'A 14-slide keynote-style investor pitch for an invented smart desk lamp: diagrams, a chart, pricing table and roadmap.',
  tags: 'pitch startup keynote dark charts diagram'
}, () => {
  const D = new DeckBuilder({ title: 'Dayloom - product launch', theme: 'Aurora', master: 'plain' })

  // 1 ---------------------------------------------------------------- title
  {
    const s = D.slide('Title Slide', {
      notes: 'Open with the one-line idea: Dayloom is a desk lamp that follows the sun. Say that today you will cover the problem, the product, early traction and the seed round. Keep this slide up for ten seconds while the lamp "switches on" behind you.'
    })
    s.ph('title', 'Dayloom', { size: 112, y: 236, h: 150, color: 'tx1' })
    s.ph('subtitle', 'The desk lamp that follows the sun.', { w: 620, size: 32, y: 408, h: 60 })
    eyebrow(s, 'PRODUCT LAUNCH  ·  SEED BRIEFING', 'accent4').y = 216
    s.text(80, 500, 620, 30, 'Dayloom Labs  ·  2027', { size: 18, color: 'tx2' })
    const { glow, body } = lamp(s, 950, 120, 1.05)
    s.anim(body, 'in', 'float', { trigger: 'after', dur: 800 })
    s.anim(glow, 'in', 'fade', { trigger: 'after', dur: 1100 })
    s.anim(glow, 'emph', 'pulse', { trigger: 'after', dur: 1400 })
  }

  // 2 -------------------------------------------------------------- problem
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 700 },
      notes: 'Set up the gap. People spend most of their time indoors, and indoor light is dramatically dimmer and flatter than daylight. Our own survey of home workers found that two in three are unhappy with their desk light, but nobody tells them what to change. The numbers on the next slides are all drawn from this gap.'
    })
    eyebrow(s, 'THE PROBLEM')
    s.ph('title', 'Indoor light is stuck on one setting')
    const mk = (x, big, col, head, desc) => {
      const bg = card(s, x, 196, 352, 380)
      const t1 = s.text(x + 32, 232, 288, 110, big, { size: 96, bold: true, color: col, font: 'head', lh: 1 })
      const t2 = s.text(x + 32, 362, 288, 70, head, { size: 26, bold: true, font: 'head', lh: 1.2 })
      const t3 = s.text(x + 32, 450, 288, 110, desc, { size: 20, color: 'tx2', lh: 1.35 })
      return s.group([bg, t1, t2, t3])
    }
    const a = mk(80, '90%', 'accent4', 'of our time is spent indoors', 'Daylight sets our body clock, yet most of us barely see it while we work.')
    const c = mk(464, '25×', 'accent2', 'brighter outdoors than at your desk', 'An overcast sky delivers 10,000+ lux. A typical desk gets 300 to 500.')
    const d = mk(848, '68%', 'accent3', 'call their desk light flat or harsh', 'In our survey of 1,200 home workers, two in three wanted better light.')
    s.anim(a, 'in', 'float', { trigger: 'click', dur: 600 })
    s.anim(c, 'in', 'float', { trigger: 'after', dur: 600 })
    s.anim(d, 'in', 'float', { trigger: 'after', dur: 600 })
    foot(s, 'Indoor-time and lux figures are widely cited estimates. Survey: Dayloom home-worker panel, n = 1,200 (illustrative).')
  }

  // 3 ------------------------------------------------------------ statement
  {
    const s = D.slide('Big Statement', {
      bg: { t: 'grad', c: '#34208f', c2: 'bg1', a: 140 },
      transition: { type: 'zoom', dur: 800 },
      notes: 'Pause here. This is the pivot from problem to solution. Let the question hang for a beat before you answer it on the next slide: yes, a lamp can know what time it is, and it can do something about it.'
    })
    // decorative clock face
    const ring = s.shape('donut', 330, 20, 620, 620, { fill: 'rgba(255,255,255,0.06)', adj: 0.02 })
    for (let i = 0; i < 12; i++) {
      if (i === 3 || i === 9) continue
      const ang = (i / 12) * Math.PI * 2
      s.shape('ellipse', 640 + Math.sin(ang) * 300 - 7, 330 - Math.cos(ang) * 300 - 7, 14, 14, { fill: i % 3 === 0 ? 'accent4' : 'rgba(255,255,255,0.35)' })
    }
    const ti = s.ph('title', '<p>What if your lamp knew what <span style="color:#ffd166">time</span> it was?</p>')
    s.slide.elements.push(s.slide.elements.splice(s.slide.elements.indexOf(ti), 1)[0])
    s.anim(ring, 'in', 'zoom', { trigger: 'after', dur: 900 })
  }

  // 4 --------------------------------------------------------------- reveal
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 1000 },
      notes: 'This is the product reveal. Describe it in one breath: a ring of tunable white light that shifts color and brightness through the day, so a desk feels like it sits next to a window. Mention the three headline specs on the left, then move to how it actually works.'
    })
    eyebrow(s, 'INTRODUCING', 'accent4')
    s.ph('title', 'Meet Dayloom', { w: 640, size: 66, y: 76, h: 110 })
    const lead = s.text(80, 216, 580, 130, 'A ring of tunable light that shifts color and brightness through the day, so your desk feels like it sits next to a window.', { size: 26, color: 'tx2', lh: 1.35 })
    const chip = (y, icon, col, t) => {
      const bg = s.shape('roundRect', 80, y, 560, 64, { fill: GLASS, stroke: EDGE, adj: 0.5 })
      const ic = s.shape(icon, 94, y + 12, 40, 40, { fill: col })
      const tx = s.text(152, y + 14, 470, 36, t, { size: 21, valign: 'middle' })
      return s.group([bg, ic, tx])
    }
    const c1 = chip(392, 'star6', 'accent4', b('2,200 to 6,500 K') + ' tunable white')
    const c2 = chip(472, 'donut', 'accent2', b('Ambient sensor') + ' reads your room')
    const c3 = chip(552, 'hexagon', 'accent3', b('Works with') + ' your smart home')
    const { glow, body } = lamp(s, 960, 130, 1.1)
    s.anim(body, 'in', 'float', { trigger: 'after', dur: 800 })
    s.anim(glow, 'in', 'fade', { trigger: 'after', dur: 900 })
    s.anim(lead, 'in', 'wipe', { trigger: 'after', dur: 700, dir: 'left' })
    s.anim(c1, 'in', 'fly', { trigger: 'click', dir: 'left', dur: 500 })
    s.anim(c2, 'in', 'fly', { trigger: 'after', dir: 'left', dur: 500 })
    s.anim(c3, 'in', 'fly', { trigger: 'after', dir: 'left', dur: 500 })
  }

  // 5 ---------------------------------------------------------- how it works
  {
    const s = D.slide('Title Only', {
      transition: { type: 'push', dir: 'left', dur: 650 },
      notes: 'Walk the diagram left to right. The ring senses light in the room, the on-board engine decides what the light should be using the time, calendar and weather, the LEDs shine, and you get better light without touching anything. Emphasize that the core loop runs on the lamp itself, so it still works when the Wi-Fi does not.'
    })
    eyebrow(s, 'HOW IT WORKS')
    s.ph('title', 'Sense, decide, shine')
    const node = (i, x, col, tc, head, sub) =>
      s.shape('roundRect', x, 210, 220, 160, { fill: col, adj: 0.14, shadow: true, color: tc, text: `<p><span style="font-size:32px">${b(head)}</span></p><p>${sub}</p>`, size: 17, lh: 1.3 })
    const n1 = node(0, 80, 'accent2', 'bg1', 'Sense', 'Ambient light and color')
    const n2 = node(1, 380, 'accent1', 'tx1', 'Decide', 'Time, calendar and weather')
    const n3 = node(2, 680, 'accent4', 'bg1', 'Shine', 'Tunable LED ring')
    const n4 = node(3, 980, 'accent3', 'bg1', 'You', 'Calmer eyes, steadier energy')
    const k1 = s.conn(n1, 1, n2, 3, { w: 4, color: 'tx1' })
    const k2 = s.conn(n2, 1, n3, 3, { w: 4, color: 'tx1' })
    const k3 = s.conn(n3, 1, n4, 3, { w: 4, color: 'tx1' })
    const pill = (x, t, col) => s.shape('roundRect', x, 480, 200, 64, { fill: GLASS, stroke: { c: col, w: 2.5 }, adj: 0.5, color: 'tx1', size: 19, text: t })
    const i1 = pill(270, 'Your calendar', 'accent4')
    const i2 = pill(510, 'Sunrise, weather', 'accent5')
    const l1 = s.conn(i1, 0, n2, 2, { kind: 'curve', color: 'accent4', w: 3, dash: 'dash' })
    const l2 = s.conn(i2, 0, n2, 2, { kind: 'curve', color: 'accent5', w: 3, dash: 'dash' })
    const cap = s.text(80, 590, 1120, 40, 'The whole loop runs on the lamp, so it keeps working when Wi-Fi does not.', { size: 20, color: 'tx2', align: 'center' })
    s.anim(n1, 'in', 'zoom', { trigger: 'click', dur: 450 })
    s.anim(k1, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 350 })
    s.anim(n2, 'in', 'zoom', { trigger: 'after', dur: 450 })
    s.anim(k2, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 350 })
    s.anim(n3, 'in', 'zoom', { trigger: 'after', dur: 450 })
    s.anim(k3, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 350 })
    s.anim(n4, 'in', 'zoom', { trigger: 'after', dur: 450 })
    s.anim(i1, 'in', 'fly', { trigger: 'click', dir: 'down', dur: 500 })
    s.anim(l1, 'in', 'fade', { trigger: 'with', dur: 500, delay: 300 })
    s.anim(i2, 'in', 'fly', { trigger: 'with', dir: 'down', dur: 500, delay: 150 })
    s.anim(l2, 'in', 'fade', { trigger: 'with', dur: 500, delay: 300 })
    s.anim(cap, 'in', 'fade', { trigger: 'after', dur: 600 })
  }

  // 6 ---------------------------------------------------------- feature grid
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 600 },
      notes: 'Six features, but you only need to land two: circadian color and glare-free optics. Everything else makes the lamp fit into a real home. If asked about the open API, say that a local API ships at launch and a developer program follows in 2028.'
    })
    eyebrow(s, 'FEATURES')
    s.ph('title', 'Built for the way you work')
    const feats = [
      ['star6', 'accent4', 'bg1', 'Circadian color', 'Warm mornings, bright noons, calm evenings. Tuned to the sun.'],
      ['donut', 'accent3', 'bg1', 'Glare-free optics', 'A diffused ring spreads light evenly with no hotspots on your screen.'],
      ['moon', 'accent1', 'tx1', 'Focus mode', 'One tap dims the room and warms the edges for deep work.'],
      ['cloud', 'accent5', 'bg1', 'Weather aware', 'Sees a gray afternoon coming and lifts brightness to match.'],
      ['lightning', 'accent6', 'bg1', 'Low power', '9 W at full brightness, with LEDs rated for 10 years of daily use.'],
      ['hexagon', 'accent2', 'bg1', 'Open by design', 'A local API and smart-home support let it join your routines.']
    ]
    feats.forEach(([ic, col, gc, head, desc], i) => {
      const x = 80 + (i % 3) * 384, y = 190 + Math.floor(i / 3) * 232
      const bg = card(s, x, y, 352, 204)
      const dot = s.shape('ellipse', x + 28, y + 24, 56, 56, { fill: col })
      const gl = s.shape(ic, x + 42, y + 38, 28, 28, { fill: gc })
      const t1 = s.text(x + 28, y + 94, 300, 36, head, { size: 24, bold: true, font: 'head' })
      const t2 = s.text(x + 28, y + 134, 300, 60, desc, { size: 17, color: 'tx2', lh: 1.3 })
      const g = s.group([bg, dot, gl, t1, t2])
      s.anim(g, 'in', 'zoom', { trigger: i === 0 ? 'click' : 'with', dur: 450, delay: i === 0 ? 0 : i * 140 })
    })
  }

  // 7 ------------------------------------------------------------ day timeline
  {
    const s = D.slide('Title Only', {
      transition: { type: 'wipe', dir: 'left', dur: 700 },
      notes: 'This is the "feel" slide. Walk through one workday: warm and gentle to wake up, crisp and cool for focus, bright through the afternoon, then warm again as you wind down. The sleep number comes from our private beta and is self-reported, so present it as an early signal, not a clinical result.'
    })
    eyebrow(s, 'A DAY WITH DAYLOOM')
    s.ph('title', 'Light that keeps time')
    const segs = [
      ['Wake', '2,700 K', '#ffb36b', '#ffd9a3', '6 AM', 'Soft amber to ease you in.'],
      ['Focus', '5,000 K', '#ffd9a3', '#fff7e6', '9 AM', 'Clear, neutral light for deep work.'],
      ['Peak', '6,500 K', '#fff7e6', '#d6ecff', '12 PM', 'Daylight white at its brightest.'],
      ['Steady', '4,500 K', '#d6ecff', '#ffe9bf', '3 PM', 'Eases back to avoid glare fatigue.'],
      ['Wind down', '2,200 K', '#ffe9bf', '#ff8f5c', '6 PM', 'Deep amber, no blue, ready for sleep.']
    ]
    segs.forEach(([name, kel, c1, c2, time, desc], i) => {
      const x = 80 + i * 224
      const t1 = s.text(x, 196, 224, 34, name, { size: 24, bold: true, font: 'head', color: 'tx1' })
      const t2 = s.text(x, 232, 224, 30, kel, { size: 19, bold: true, color: c1 === '#d6ecff' || c1 === '#fff7e6' ? 'accent5' : 'accent4' })
      const bar = s.shape('rect', x, 280, 224, 64, { grad: { c: c1, c2: c2, a: 90 }, fill: null })
      const tm = s.text(x, 354, 224, 28, time, { size: 17, color: 'tx2', bold: true })
      const ds = s.text(x, 388, 200, 70, desc, { size: 18, color: 'tx2', lh: 1.3 })
      s.anim(bar, 'in', 'wipe', { trigger: i === 0 ? 'click' : 'after', dir: 'left', dur: 450 })
      s.anim(t1, 'in', 'fade', { trigger: 'with', dur: 400 })
      s.anim(t2, 'in', 'fade', { trigger: 'with', dur: 400 })
      s.anim(tm, 'in', 'fade', { trigger: 'with', dur: 400 })
      s.anim(ds, 'in', 'fade', { trigger: 'with', dur: 400, delay: 150 })
    })
    const call = card(s, 80, 500, 1120, 110, { fill: 'rgba(124,92,255,0.22)', stroke: { c: 'accent1', w: 2 } })
    const big = s.text(112, 514, 260, 80, '~20 min', { size: 52, bold: true, color: 'accent4', font: 'head', valign: 'middle', lh: 1 })
    const txt = s.text(390, 514, 780, 80, 'faster to fall asleep on average, reported by beta testers who used the evening wind-down for four weeks (self-reported, n = 312).', { size: 20, valign: 'middle', lh: 1.35 })
    const g = s.group([call, big, txt])
    s.anim(g, 'in', 'float', { trigger: 'click', dur: 600 })
  }

  // 8 ---------------------------------------------------------------- traction
  {
    const s = D.slide('Title Only', {
      transition: { type: 'push', dir: 'up', dur: 650 },
      notes: 'Traction in one picture: pre-orders opened in July and have grown every month, reaching 14.8 thousand in December, up almost 60 percent on November. Referrals drive the majority of orders, which keeps acquisition cost low. Note that all of these numbers are illustrative placeholders for this sample deck.'
    })
    eyebrow(s, 'TRACTION')
    s.ph('title', 'Pre-orders are compounding')
    const chartBg = card(s, 80, 186, 760, 440)
    const ch = s.chart({ ctype: 'line', cats: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], series: [{ name: 'Pre-orders', vals: [400, 1100, 2600, 5200, 9300, 14800], color: 'accent2' }], labels: true, legend: false, smooth: true, size: 18, title: 'Cumulative pre-orders, 2026' }, 100, 196, 720, 420)
    const stat = (y, big, col, t) => {
      const bg = card(s, 872, y, 328, 136)
      const a = s.text(896, y + 14, 280, 64, big, { size: 48, bold: true, color: col, font: 'head', lh: 1.1, valign: 'middle' })
      const c = s.text(896, y + 82, 290, 44, t, { size: 16, color: 'tx2', lh: 1.25 })
      return s.group([bg, a, c])
    }
    const s1 = stat(186, '14.8k', 'accent2', 'pre-orders, up 59% on Nov')
    const s2 = stat(338, '$2.4M', 'accent4', 'committed revenue ($162 avg.)')
    const s3 = stat(490, '62%', 'accent3', 'of orders came from referrals')
    s.anim(ch, 'in', 'wipe', { trigger: 'click', dir: 'left', dur: 1400 })
    s.anim(s1, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 500 })
    s.anim(s2, 'in', 'fly', { trigger: 'after', dir: 'right', dur: 500 })
    s.anim(s3, 'in', 'fly', { trigger: 'after', dir: 'right', dur: 500 })
    s.anim(s1, 'emph', 'pulse', { trigger: 'after', dur: 700 })
    void chartBg
    s.text(80, 640, 1000, 26, 'Illustrative figures for this demo deck.', { size: 14, color: 'tx2' })
  }

  // 9 ------------------------------------------------------------------ market
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 600 },
      notes: 'Size the opportunity from the top down, then land on what we can realistically reach. The $310 million serviceable-obtainable number is built from our own channels: direct web, two retail partners and workspace resellers. Make clear these are illustrative estimates, and that the plan does not depend on the largest ring.'
    })
    eyebrow(s, 'MARKET')
    s.ph('title', 'A big market, a sharp wedge')
    const tam = s.shape('ellipse', 100, 196, 440, 440, { fill: 'accent1', opacity: 0.28, stroke: { c: 'accent1', w: 2.5 } })
    const sam = s.shape('ellipse', 170, 336, 300, 300, { fill: 'accent2', opacity: 0.4, stroke: { c: 'accent2', w: 2.5 } })
    const som = s.shape('ellipse', 240, 476, 160, 160, { fill: 'accent4', stroke: { c: 'accent4', w: 2.5 }, shadow: true })
    const l1 = s.text(100, 222, 440, 30, 'TAM', { size: 20, bold: true, align: 'center', font: 'head' })
    const l2 = s.text(170, 360, 300, 30, 'SAM', { size: 20, bold: true, align: 'center', font: 'head' })
    const l3 = s.text(240, 530, 160, 30, 'SOM', { size: 20, bold: true, align: 'center', font: 'head', color: 'bg1' })
    const row = (y, col, big, head, desc) => {
      const dot = s.shape('ellipse', 620, y + 14, 20, 20, { fill: col })
      const t1 = s.text(660, y, 540, 56, `<p>${big}  <span style="font-size:22px;color:#a9a8d8">${head}</span></p>`, { size: 44, bold: true, font: 'head', lh: 1.1, valign: 'middle' })
      const t2 = s.text(660, y + 62, 520, 60, desc, { size: 19, color: 'tx2', lh: 1.35 })
      return s.group([dot, t1, t2])
    }
    const r1 = row(214, 'accent1', '$18B', 'TAM', 'Smart and connected lighting for homes, studies and offices worldwide.')
    const r2 = row(354, 'accent2', '$4.2B', 'SAM', 'Premium desk lighting in the markets we will ship to by 2028.')
    const r3 = row(494, 'accent4', '$310M', 'SOM', 'What we can win in three years through direct, retail and workspace channels.')
    s.anim(tam, 'in', 'zoom', { trigger: 'click', dur: 600 })
    s.anim(l1, 'in', 'fade', { trigger: 'with', dur: 400 })
    s.anim(r1, 'in', 'fly', { trigger: 'with', dir: 'right', dur: 500, delay: 200 })
    s.anim(sam, 'in', 'zoom', { trigger: 'click', dur: 600 })
    s.anim(l2, 'in', 'fade', { trigger: 'with', dur: 400 })
    s.anim(r2, 'in', 'fly', { trigger: 'with', dir: 'right', dur: 500, delay: 200 })
    s.anim(som, 'in', 'zoom', { trigger: 'click', dur: 600 })
    s.anim(l3, 'in', 'fade', { trigger: 'with', dur: 400 })
    s.anim(r3, 'in', 'fly', { trigger: 'with', dir: 'right', dur: 500, delay: 200 })
    s.text(620, 640, 560, 26, 'Illustrative estimates for this demo deck.', { size: 14, color: 'tx2' })
  }

  // 10 ------------------------------------------------------------------ pricing
  {
    const s = D.slide('Title Only', {
      transition: { type: 'cover', dir: 'up', dur: 650 },
      notes: 'Three simple tiers, and the middle one is where we expect most buyers. Pre-order prices are about 20 percent below list and expire on launch day, which gives people a reason to commit now. All prices are invented for this sample and there is no payment on this page.'
    })
    eyebrow(s, 'PRICING')
    s.ph('title', 'Simple tiers, fair prices')
    const mid = (t) => `<p style="text-align:center">${t}</p>`
    const rows = [
      ['', mid('Starter'), mid('Standard'), mid('Studio')],
      ['List price', mid('$149'), mid('$189'), mid('$279')],
      ['Pre-order price', mid('<b>$119</b>'), mid('<b>$149</b>'), mid('<b>$229</b>')],
      ['Color range', mid('2,700 to 5,000 K'), mid('2,200 to 6,500 K'), mid('Full color + white')],
      ['Smart features', mid('App and timers'), mid('+ Sensor, weather sync'), mid('+ Calendar sync, API')],
      ['Warranty', mid('2 years'), mid('3 years'), mid('5 years')]
    ]
    const tb = s.table(rows, 80, 222, 1120, 372, { size: 20, colW: [3, 2.5, 2.5, 2.5], borderC: 'rgba(255,255,255,0.12)' })
    const hi = s.shape('roundRect', 80 + 320 + 266.7 - 4, 218, 266.7 + 8, 380, { fill: null, stroke: { c: 'accent4', w: 4 }, adj: 0.04 })
    const badge = s.shape('roundRect', 80 + 320 + 266.7 + 53, 184, 160, 34, { fill: 'accent4', color: 'bg1', size: 15, bold: true, adj: 0.5, text: 'MOST POPULAR' })
    s.anim(tb, 'in', 'wipe', { trigger: 'click', dir: 'up', dur: 800 })
    s.anim(hi, 'in', 'zoom', { trigger: 'click', dur: 500 })
    s.anim(badge, 'in', 'bounce', { trigger: 'after', dur: 700 })
    s.text(80, 612, 1100, 26, 'Illustrative pricing for this demo. Pre-order prices end on launch day. Free shipping in the US.', { size: 14, color: 'tx2' })
  }

  // 11 ------------------------------------------------------------------ roadmap
  {
    const s = D.slide('Title Only', {
      transition: { type: 'push', dir: 'left', dur: 650 },
      notes: 'We are here: design freeze and certification, the last gate before mass production. Everything to the left is done and paid for. The next two milestones, first shipments and the Studio launch with Europe, are exactly what this round funds.'
    })
    eyebrow(s, 'ROADMAP')
    s.ph('title', 'From prototype to your desk')
    const line = s.shape('roundRect', 80, 389, 1120, 6, { fill: 'rgba(255,255,255,0.22)', adj: 0.5 })
    s.anim(line, 'in', 'wipe', { trigger: 'click', dir: 'left', dur: 900 })
    const ms = [
      ['Q1 2026', 'Prototype', 'First working ring, sensor and light engine on the bench.'],
      ['Q2 2026', 'Private beta', '1,200 home workers test units for ten weeks.'],
      ['Q3 2026', 'Pre-orders open', 'Waitlist converts; referrals take off.'],
      ['Q4 2026', 'Design freeze', 'Final tooling sign-off, safety testing under way.'],
      ['Q2 2027', 'First shipments', 'Starter and Standard ship across the US.'],
      ['Q4 2027', 'Studio and EU', 'Studio tier and European launch.']
    ]
    ms.forEach(([date, head, desc], i) => {
      const cx = 230 + i * 164
      const above = i % 2 === 0
      const now = i === 3, done = i < 3
      const col = now ? 'accent4' : done ? 'accent2' : 'accent5'
      const R = now ? 36 : 28
      const dot = s.shape('ellipse', cx - R / 2, 392 - R / 2, R, R, now || done ? { fill: col, shadow: true } : { fill: 'bg1', stroke: { c: col, w: 4 } })
      const y = above ? 200 : 442
      const bg = card(s, cx - 150, y, 300, 134, now ? { stroke: { c: 'accent4', w: 2.5 }, fill: 'rgba(255,209,102,0.12)' } : {})
      const t0 = s.text(cx - 130, y + 12, 260, 24, now ? date + '  ·  WE ARE HERE' : date, { size: 15, bold: true, color: col, ls: 1 })
      const t1 = s.text(cx - 130, y + 38, 260, 34, head, { size: 23, bold: true, font: 'head' })
      const t2 = s.text(cx - 130, y + 74, 262, 54, desc, { size: 15, color: 'tx2', lh: 1.3 })
      const g = s.group([bg, t0, t1, t2])
      const stem = above ? s.line(cx, y + 134, cx, 392 - R / 2, { tail: 'none', color: col, w: 2 }) : s.line(cx, 392 + R / 2, cx, y, { tail: 'none', color: col, w: 2 })
      s.anim(dot, 'in', 'zoom', { trigger: 'after', dur: 350 })
      s.anim(stem, 'in', 'fade', { trigger: 'with', dur: 350, delay: 100 })
      s.anim(g, 'in', 'float', { trigger: 'with', dur: 500, delay: 150 })
      if (now) s.anim(dot, 'emph', 'pulse', { trigger: 'after', dur: 700 })
    })
  }

  // 12 ---------------------------------------------------------------------- team
  {
    const s = D.slide('Title Only', {
      transition: { type: 'fade', dur: 600 },
      notes: 'Introduce each founder by what they have already shipped, not by their title. Between us we have taken three consumer hardware products from sketch to retail, and the team has already built and certified a lighting product. Close by mentioning the advisors for credibility.'
    })
    eyebrow(s, 'TEAM')
    s.ph('title', 'People who ship hardware')
    const people = [
      ['MO', 'Maya Okafor', 'CEO', 'accent4', 'bg1', 'Led product at a smart-home startup. Shipped three consumer devices.'],
      ['JP', 'Jun Park', 'CTO', 'accent2', 'bg1', 'Ten years in LED drivers and firmware. Built a certified lighting line.'],
      ['ER', 'Elena Rossi', 'Design', 'accent3', 'bg1', 'Industrial designer behind award-winning lamps and audio gear.'],
      ['SH', 'Samir Haddad', 'Operations', 'accent5', 'bg1', 'Ran contract manufacturing for two hardware brands, 20k units a month.']
    ]
    people.forEach(([ini, name, role, col, tc, bio], i) => {
      const x = 80 + i * 286
      const bg = card(s, x, 190, 262, 380)
      const av = s.shape('ellipse', x + 71, 216, 120, 120, { fill: col, grad: { c: col, c2: 'accent1', a: 135 }, shadow: true, text: ini, size: 40, bold: true, color: tc, font: 'head' })
      const t1 = s.text(x + 20, 354, 222, 36, name, { size: 24, bold: true, font: 'head', align: 'center' })
      const t2 = s.text(x + 20, 392, 222, 28, role.toUpperCase(), { size: 14, bold: true, color: col, align: 'center', ls: 3 })
      const t3 = s.text(x + 24, 430, 214, 130, bio, { size: 17, color: 'tx2', align: 'center', lh: 1.35 })
      const g = s.group([bg, av, t1, t2, t3])
      s.anim(g, 'in', 'fade', { trigger: i === 0 ? 'click' : 'after', dur: 450 })
    })
    s.text(80, 596, 1120, 30, 'Advised by a sleep researcher, a lighting designer and a manufacturing veteran.', { size: 18, color: 'tx2', align: 'center' })
  }

  // 13 ------------------------------------------------------------------- ask
  {
    const s = D.slide('Title Only', {
      transition: { type: 'cover', dir: 'left', dur: 650 },
      notes: 'State the ask plainly: 4.5 million dollars, seed. Nearly half goes to tooling and the first production run, because that is the single biggest risk to retire. This gets us to first shipments and the Studio launch, with about eighteen months of runway.'
    })
    eyebrow(s, 'THE ASK', 'accent4')
    s.ph('title', 'Raising a $4.5M seed round')
    const bigBg = card(s, 80, 190, 440, 420, { fill: 'rgba(124,92,255,0.25)', stroke: { c: 'accent1', w: 2 } })
    const big = s.text(112, 222, 380, 130, '$4.5M', { size: 100, bold: true, color: 'accent4', font: 'head', lh: 1 })
    const sub = s.text(112, 362, 380, 40, 'Seed round', { size: 28, bold: true, font: 'head' })
    const pts = s.text(112, 420, 380, 180, '<p data-l="bullet">18 months of runway</p><p data-l="bullet">First shipments in the US</p><p data-l="bullet">Studio tier and EU launch</p>', { size: 21, lh: 1.5 })
    const left = s.group([bigBg, big, sub, pts])
    s.anim(left, 'in', 'zoom', { trigger: 'click', dur: 550 })
    s.text(570, 196, 600, 34, 'USE OF FUNDS', { size: 15, bold: true, color: 'accent2', ls: 4, font: 'head' })
    const uses = [['Manufacturing and tooling', 45, 'accent1'], ['Firmware and app', 25, 'accent2'], ['Go to market', 20, 'accent3'], ['Certification and operations', 10, 'accent4']]
    uses.forEach(([label, pct, col], i) => {
      const y = 248 + i * 94
      const lb = s.text(570, y, 460, 32, label, { size: 22, bold: true, font: 'head' })
      const pc = s.text(1060, y, 140, 32, pct + '%', { size: 24, bold: true, color: col, align: 'right', font: 'head' })
      const track = s.shape('roundRect', 570, y + 40, 630, 22, { fill: 'rgba(255,255,255,0.10)', adj: 0.5 })
      const fill = s.shape('roundRect', 570, y + 40, Math.max(30, 630 * pct / 100), 22, { fill: col, adj: 0.5 })
      const g = s.group([lb, pc, track, fill])
      s.anim(g, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 550 })
    })
  }

  // 14 ----------------------------------------------------------------- closing
  {
    const s = D.slide('Big Statement', {
      bg: { t: 'grad', c: '#34208f', c2: 'bg1', a: 200 },
      transition: { type: 'fade', dur: 1200 },
      notes: 'Return to the opening image: a lamp that follows the sun. Thank the audience, repeat the ask in one sentence if you need to, and invite questions. Leave this slide up during Q&A so the contact address stays visible.'
    })
    const h1 = s.shape('ellipse', 340, 20, 600, 600, { fill: 'accent4', opacity: 0.05 })
    const h2 = s.shape('ellipse', 410, 90, 460, 460, { fill: 'accent4', opacity: 0.07 })
    const h3 = s.shape('ellipse', 480, 160, 320, 320, { fill: 'accent4', opacity: 0.1 })
    const ti = s.ph('title', 'Bring daylight indoors.', { y: 170, h: 240, size: 84 })
    s.slide.elements.push(s.slide.elements.splice(s.slide.elements.indexOf(ti), 1)[0])
    s.text(240, 450, 800, 40, 'Thank you. Questions?', { size: 30, color: 'tx2', align: 'center', font: 'head' })
    const pill = s.shape('roundRect', 440, 520, 400, 56, { fill: GLASS, stroke: EDGE, adj: 0.5, color: 'accent2', size: 22, bold: true, text: 'hello@dayloom.example' })
    s.anim(h1, 'in', 'fade', { trigger: 'after', dur: 1200 })
    s.anim(h2, 'in', 'fade', { trigger: 'with', dur: 1200, delay: 300 })
    s.anim(h3, 'in', 'fade', { trigger: 'with', dur: 1200, delay: 600 })
    s.anim(pill, 'in', 'float', { trigger: 'click', dur: 600 })
  }

  return D.build()
})
