// "Salt & Stone" - a photo-story deck built from procedural art (see art.js).
import { registerDemo } from './index.js'
import { DeckBuilder } from './kit.js'
import art from './art.js'

const W = 1280, H = 720
const AL = art.ASPECT_L, AP = art.ASPECT_P
const INK = '#f6f3ec'
const shade = (a) => `rgba(8,10,18,${a})`

registerDemo(
  { id: 'photos', name: 'Salt & Stone - photo essay', blurb: 'A week on the northern coast: full-bleed photos, collages, polaroids, a filmstrip, a route map and cinematic transitions.', tags: 'photos travel transitions crop' },
  () => {
    const D = new DeckBuilder({ title: 'Salt & Stone - a week on the coast', theme: 'Noir', master: 'plain' })

    // ---- the pictures (each asset id may be re-used with different crops) ----
    const seaStacks = D.asset(art.seaStacks(8))
    const dawn = D.asset(art.dawnRidge(11))
    const forestP = D.asset(art.pineFog(6, { portrait: true }))
    const forest = D.asset(art.pineFog(6))
    const light = D.asset(art.lighthouse(4))
    const harbor = D.asset(art.harbor(5))
    const stacks2 = D.asset(art.seaStacks(14))
    const dunes = D.asset(art.dunes(2))
    const aurora = D.asset(art.aurora(3))
    const dawn2 = D.asset(art.dawnRidge(33))

    /** place a (cropped) photo: the frame is w x h, centred on (cx,cy) of the picture, optionally zoomed */
    const photo = (s, asset, x, y, w, h, o = {}) => {
      const { cx = 0.5, cy = 0.5, zoom = 1, ar = AL, ...rest } = o
      return s.image(asset, x, y, w, h, { crop: art.crop(ar, w, h, cx, cy, zoom), ...rest })
    }
    const full = (s, asset, o = {}) => photo(s, asset, 0, 0, W, H, o)
    const kicker = (s, x, y, w, t, color = 'accent1') => s.text(x, y, w, 30, t, { size: 15, color, bold: true, ls: 4, font: 'body' })
    const head = (s, x, y, w, h, t, size = 54, extra = {}) => s.text(x, y, w, h, t, { size, font: 'head', color: 'tx1', bold: true, lh: 1.05, valign: 'top', ...extra })
    const body = (s, x, y, w, h, t, size = 20, extra = {}) => s.text(x, y, w, h, t, { size, font: 'body', color: INK, lh: 1.5, valign: 'top', ...extra })
    const grad = (s, x, y, w, h, c, c2, a) => s.shape('rect', x, y, w, h, { fill: null, grad: { c, c2, a } })

    // ---- 1. title -------------------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'fade', dur: 1200 },
        notes: 'Open slowly. This deck is a photo essay, not a report: the pictures carry it and the words stay short.\n\nThe story: seven days along a northern coast, one stop per day. Say the working title out loud - "Salt and Stone" - because that is what the week was made of: the salt of the sea air and the stone of the headlands and sea stacks.\n\nTry it: the photo is already on screen; click once and the title wipes across. Transitions live in the Slide tab of the right-hand panel and entrance effects in the Animate tab.'
      })
      full(s, seaStacks, { alt: 'Four tall sea stacks rising out of a calm, misty grey sea at first light.' })
      const g = grad(s, 0, 160, W, 560, shade(0), shade(0.93), 180)
      const k = kicker(s, 80, 390, 700, 'A PHOTO ESSAY  \u00b7  SEVEN DAYS')
      const t = s.text(72, 420, 900, 170, 'Salt & Stone', { size: 138, font: 'head', color: 'tx1', bold: true, lh: 1, valign: 'middle' }, { shadow: { c: 'rgba(0,0,0,0.5)', blur: 24, x: 0, y: 4 } })
      const sub = s.text(80, 590, 900, 56, 'A week on the northern coast', { size: 36, font: 'head', italic: true, color: 'tx1' })
      const rule = s.shape('rect', 84, 660, 120, 3, { fill: 'accent1' })
      // the picture is on screen from the first frame; one click brings the title in
      s.anim(g, 'in', 'fade', { trigger: 'click', dur: 900 })
      s.anim(k, 'in', 'fade', { trigger: 'with', dur: 600, delay: 300 })
      s.anim(t, 'in', 'wipe', { trigger: 'with', dur: 1100, dir: 'left', delay: 300 })
      s.anim(sub, 'in', 'fade', { trigger: 'after', dur: 800 })
      s.anim(rule, 'in', 'wipe', { trigger: 'with', dur: 700, dir: 'left' })
    }

    // ---- 2. Monday -----------------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'push', dir: 'left', dur: 800 },
        notes: 'Monday, 05:40. We left the car park before the light and drove inland over the first ridge to catch sunrise from the top.\n\nWhat to say: the ridges look soft because each is a little further away, and the air between them is full of mist. Photographers call this atmospheric perspective - every layer is paler than the one in front. You do not need to do anything clever to get it; you need to be in the right place before the sun.\n\nThe caption slides in on its own; the photo stays still so the audience can just look for a moment.'
      })
      full(s, dawn, { alt: 'Layers of misty blue and mauve mountain ridges under a peach and violet dawn sky, with the sun just above the farthest ridge.' })
      grad(s, 0, 300, W, 420, shade(0), shade(0.82), 180)
      const k = kicker(s, 80, 488, 600, 'MONDAY  \u00b7  05:40  \u00b7  ASHKELD RIDGE')
      const h = head(s, 76, 520, 900, 80, 'Mist before the first light', 56)
      const b = body(s, 80, 598, 700, 90, 'Seven ridges, one sun. Every layer a shade paler than the one in front of it.', 22, { color: 'tx2' })
      s.anim(k, 'in', 'fade', { trigger: 'after', dur: 500, delay: 300 })
      s.anim(h, 'in', 'wipe', { trigger: 'with', dir: 'left', dur: 900 })
      s.anim(b, 'in', 'fade', { trigger: 'after', dur: 700 })
    }

    // ---- 3. Tuesday: tall photo + text ---------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'wipe', dir: 'right', dur: 900 },
        notes: 'Tuesday. Fog all morning in the Fenwood pines, which is exactly what we hoped for.\n\nThis is the classic photo-plus-text layout: a tall portrait frame on the left (the same scene is a landscape crop somewhere else) and a narrow column of text on the right. Note the big numeral - it is just a large, low-contrast text box that tells the audience which day they are on without any extra words.\n\nTalking point: fog is a free diffuser. Shafts of sun only show up when there is something in the air to catch them.'
      })
      photo(s, forestP, 0, 0, 540, H, { ar: AP, alt: 'A tall view into a foggy pine forest with soft beams of sunlight coming down through the trees.' })
      s.shape('rect', 540, 0, 740, H, { fill: 'bg1' })
      s.shape('rect', 540, 0, 6, H, { fill: 'accent1' })
      s.text(600, 30, 300, 220, '02', { size: 190, font: 'head', bold: true, color: 'accent6', lh: 1 }, { opacity: 0.5 })
      kicker(s, 612, 250, 500, 'TUESDAY  \u00b7  FENWOOD')
      head(s, 606, 284, 640, 80, 'The forest holds its breath', 48)
      body(s, 612, 400, 560, 220, 'We walked the old logging track for three hours and met nobody. Fog turns a forest into a drawing: a handful of dark trunks up close, then ghosts, then nothing.\n\nI stopped shooting around noon and just listened.', 20)
    }

    // ---- 4. Wednesday: lighthouse, full-bleed ---------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'zoom', dur: 1000 },
        notes: 'Wednesday, golden hour at Merrow Head. This is the hero image of the week, so it gets the whole slide.\n\nPoints to make: the lighthouse is small in the frame on purpose - the sea and the sky are the subject, the tower is the full stop at the end of the sentence. The sun is low enough that its reflection makes a path straight to the lens.\n\nThe zoom transition is meant to feel like stepping closer to the picture. The caption elements fly in from the left once the slide has arrived.'
      })
      full(s, light, { alt: 'A red-and-white striped lighthouse on a sea cliff at golden hour, with a low sun and a glittering path on the water.' })
      grad(s, 0, 0, 680, H, shade(0.72), shade(0), 90)
      const k = kicker(s, 72, 78, 520, 'WEDNESDAY  \u00b7  GOLDEN HOUR')
      const h = head(s, 68, 108, 640, 100, 'The light at Merrow Head', 52)
      const b = body(s, 72, 190, 440, 150, 'Built to be seen from twenty miles out. We watched it from a cliff path as the sea went from pewter to gold.', 21)
      const tag = s.shape('roundRect', 72, 350, 214, 44, { fill: null, stroke: { c: 'accent1', w: 2 }, text: 'f/8  \u00b7  1/250  \u00b7  ISO 100', size: 15, color: 'accent1', adj: 0.5 })
      s.anim(k, 'in', 'fly', { trigger: 'after', dir: 'left', dur: 600, delay: 300 })
      s.anim(h, 'in', 'fly', { trigger: 'with', dir: 'left', dur: 800, delay: 120 })
      s.anim(b, 'in', 'fade', { trigger: 'after', dur: 700 })
      s.anim(tag, 'in', 'zoom', { trigger: 'after', dur: 500 })
    }

    // ---- 5. collage: three frames of the same picture --------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'dissolve', dur: 1000 },
        notes: 'Same hour, three different pictures. All three frames are the very same image placed three times with different crops - in the editor, double-click a picture (or select it and press Enter) to enter crop mode and drag the image inside its frame.\n\nLeft: the sun and the path of light. Top right: the tower and lantern, cropped tight. Bottom right: the cliff and the foam. Cropping is a cheap way to find more than one photograph inside a single frame.\n\nThe three frames arrive automatically one after another: fade, fly, zoom - three different entrance effects.'
      })
      s.text(60, 36, 700, 56, 'Wednesday, again', { size: 40, font: 'head', bold: true, color: 'tx1' })
      s.text(62, 90, 700, 30, 'Three frames cut from one golden hour', { size: 18, color: 'tx2', italic: true })
      const shadow = { c: 'rgba(0,0,0,0.55)', blur: 24, x: 0, y: 10 }
      const a = photo(s, light, 60, 140, 640, 500, { cx: 0.38, cy: 0.62, zoom: 1.55, shadow, alt: 'Wide crop: the low sun and its reflection on the sea.' })
      const b = photo(s, light, 730, 140, 490, 240, { cx: 0.77, cy: 0.38, zoom: 2.6, shadow, alt: 'Tight crop on the striped lighthouse tower and its lantern.' })
      const c = photo(s, light, 730, 400, 490, 240, { cx: 0.62, cy: 0.8, zoom: 1.9, shadow, alt: 'Crop of the dark cliff edge, grass and breaking foam.' })
      s.text(60, 650, 400, 26, 'I  \u00b7  the path of light', { size: 14, color: 'tx2', ls: 1 })
      s.text(730, 650, 240, 26, 'II  \u00b7  the lantern', { size: 14, color: 'tx2', ls: 1 })
      s.text(980, 650, 240, 26, 'III  \u00b7  the edge', { size: 14, color: 'tx2', ls: 1 })
      s.anim(a, 'in', 'fade', { trigger: 'after', dur: 900 })
      s.anim(b, 'in', 'fly', { trigger: 'after', dir: 'right', dur: 700 })
      s.anim(c, 'in', 'zoom', { trigger: 'after', dur: 700 })
    }

    // ---- 6. circular masked images --------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'split', dur: 900 },
        bg: { t: 'grad', c: '#0b1220', c2: '#1d2740', a: 135 },
        notes: 'The keeper\'s light. Two round pictures: in the editor an image can be given an ellipse shape in the Format tab, and a stroke ring finishes it off.\n\nStory: the lantern is lit every evening by a volunteer rota now, not by a resident keeper, but the habit survives - someone climbs the 112 steps at dusk. The little circle is the sea they are lighting for.\n\nThe paragraph floats in on click, so you can let the circles sit on screen while you tell the story before revealing the text.'
      })
      const big = photo(s, light, 70, 110, 460, 460, { shape: 'ellipse', cx: 0.77, cy: 0.3, zoom: 3.4, stroke: { c: '#e8b53a', w: 4 }, shadow: { c: 'rgba(0,0,0,0.6)', blur: 30, x: 0, y: 14 }, alt: 'Circular close-up of the lighthouse lantern glowing at the top of the tower.' })
      const small = photo(s, light, 400, 440, 210, 210, { shape: 'ellipse', cx: 0.3, cy: 0.64, zoom: 2.6, stroke: { c: '#f6f3ec', w: 5 }, shadow: { c: 'rgba(0,0,0,0.6)', blur: 24, x: 0, y: 10 }, alt: 'Circular crop of the calm sea and the setting sun.' })
      kicker(s, 700, 130, 500, 'THE KEEPER\u2019S LIGHT')
      head(s, 694, 164, 540, 80, 'One lamp, 112 steps', 52)
      const p = body(s, 700, 270, 480, 280, 'Nobody lives in the keeper\u2019s house now. A rota of volunteers climbs the tower each dusk, wipes the glass and switches on the lamp \u2013 not because the ships need it, but because the coast would feel wrong without it.\n\nWe were allowed up on Wednesday evening. The view is mostly sky.', 20)
      s.anim(big, 'in', 'zoom', { trigger: 'after', dur: 800 })
      s.anim(small, 'in', 'zoom', { trigger: 'after', dur: 600 })
      s.anim(p, 'in', 'float', { trigger: 'click', dur: 800 })
    }

    // ---- 7. Thursday: harbour, full-bleed -------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'cover', dir: 'left', dur: 900 },
        notes: 'Thursday, Tarn Quay. After four days of empty landscapes the harbour town felt almost loud. We arrived at dusk, just as the windows started to light up.\n\nThe reflections do half the work in this picture: every lit window and quay lamp gets a rippled twin in the water. If you want to take a similar photo, wait for the blue hour - the sky is still bright enough to hold detail while the lamps are already on.\n\nThe cover transition slides this picture over the previous slide like a card being dealt.'
      })
      full(s, harbor, { alt: 'A hillside harbour town at dusk with hundreds of lit windows, a church tower, moored boats and rippled reflections on the water.' })
      grad(s, 0, 0, W, 270, shade(0.62), shade(0), 180)
      kicker(s, 72, 36, 640, 'THURSDAY  \u00b7  BLUE HOUR  \u00b7  TARN QUAY')
      head(s, 68, 66, 380, 110, 'A town switches\non its windows', 44)
      s.shape('rect', 74, 198, 90, 3, { fill: 'accent1' })
    }

    // ---- 8. polaroids ---------------------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'flip', dir: 'left', dur: 1000 },
        bg: { t: 'grad', c: '#2d241d', c2: '#16110e', a: 160 },
        notes: 'Four snapshots from Thursday night, pinned like polaroids. Each one is a group of a white frame, a cropped photo, a bit of tape and a handwritten caption in the Caveat font, rotated as a unit - select a polaroid and use Arrange > Ungroup (Ctrl+Shift+G) to see how it is built.\n\nThe four pictures are crops of the harbour photograph: the church tower, the lamps along the quay, the boats and the moon. A good trick when you only have one strong picture is to look for the small stories inside it.\n\nThey pop in one after another by themselves.'
      })
      s.ph('title', 'Four stops on the quay', { size: 40, color: 'tx1', valign: 'middle', x: 70, y: 30, w: 800, h: 90 })
      const pol = (x, y, rot, label, o, tapeC) => {
        const shadow = { c: 'rgba(0,0,0,0.5)', blur: 22, x: 0, y: 12 }
        const frame = s.shape('rect', x, y, 250, 300, { fill: '#fbf8f1', shadow })
        const pic = photo(s, harbor, x + 18, y + 18, 214, 214, o)
        const cap = s.text(x + 8, y + 236, 234, 54, label, { size: 30, font: 'Caveat', color: '#33281f', align: 'center', valign: 'middle', bold: true })
        const tape = s.shape('rect', x + 80, y - 14, 90, 28, { fill: tapeC, opacity: 0.8, rot: -4 })
        return s.group([frame, pic, cap, tape], { rot })
      }
      const g1 = pol(80, 170, -6, 'the old bell tower', { cx: 0.36, cy: 0.3, zoom: 3.6, alt: 'Close-up of the church tower above the rooftops, dusk sky behind.' }, '#e8b53a')
      const g2 = pol(360, 210, 4, 'lamps come on at 8', { cx: 0.62, cy: 0.66, zoom: 3.4, alt: 'Quay lamps glowing along the harbour wall.' }, '#7fb7a4')
      const g3 = pol(650, 170, -3, 'boats, asleep', { cx: 0.3, cy: 0.8, zoom: 3, alt: 'Moored boats with tall masts on rippled water.' }, '#c9663f')
      const g4 = pol(940, 215, 6, 'crescent over the hill', { cx: 0.82, cy: 0.16, zoom: 3.8, alt: 'A thin crescent moon in a violet evening sky.' }, '#9a8cc9')
      ;[g1, g2, g3, g4].forEach((g, i) => s.anim(g, 'in', 'zoom', { trigger: 'after', dur: 500, delay: i ? 100 : 300 }))
      s.text(70, 660, 800, 30, 'Tarn Quay, Thursday, 20:10 - 20:50', { size: 16, color: 'tx2', italic: true })
    }

    // ---- 9. Friday: quote -----------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'fade', dur: 1200 },
        notes: 'Friday, Greystacks. Mist so thick the sea stacks appeared and vanished like thoughts. I wrote this line in the notebook while waiting for a gap in the cloud.\n\nA quote slide needs three things: a calm picture, enough darkness behind the words, and room to breathe. The photograph is darkened with a single semi-transparent rectangle - nothing is baked into the image - so you can change the mood by changing that rectangle\'s opacity in the Format tab.\n\nPause here for a few seconds before moving on. Silence is part of the design.'
      })
      full(s, stacks2, { cx: 0.5, cy: 0.5, zoom: 1.1, alt: 'Sea stacks fading into soft mist over a still grey sea.' })
      s.shape('rect', 0, 0, W, H, { fill: 'rgba(8,10,18,0.55)' })
      s.text(120, 70, 200, 160, '\u201c', { size: 220, font: 'head', color: 'accent1', lh: 1 })
      const q = s.text(170, 200, 940, 260, 'The sea does not keep the shape of things. Only the stones remember.', { size: 56, font: 'head', italic: true, color: 'tx1', align: 'center', valign: 'middle', lh: 1.2 })
      const rule = s.shape('rect', 600, 500, 80, 3, { fill: 'accent1' })
      const at = s.text(340, 520, 600, 40, 'FIELD NOTEBOOK  \u00b7  FRIDAY, GREYSTACKS', { size: 16, color: 'tx2', align: 'center', ls: 4, bold: true })
      s.anim(q, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 1600, delay: 300 })
      s.anim(rule, 'in', 'zoom', { trigger: 'after', dur: 500 })
      s.anim(at, 'in', 'fade', { trigger: 'with', dur: 900 })
    }

    // ---- 10. filmstrip --------------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'push', dir: 'up', dur: 900 },
        bg: { t: 'grad', c: '#15130f', c2: '#0a0908', a: 180 },
        notes: 'The contact sheet: five frames from the week on a strip of film. The strip is built from plain shapes - a black band, rows of little rounded "sprocket holes" and five cropped pictures with frame numbers - then grouped so it can fly in as one object.\n\nFrom left to right: dune light (Saturday, which we will get to), sea stacks, the aurora we had not planned for, forest fog and a dawn ridge. Use this slide as a chapter break: it lets the audience see the whole week as a rhythm of colours - gold, grey, green, pale, violet.\n\nTry it: select the filmstrip and press Ctrl+Shift+G to ungroup it.'
      })
      head(s, 70, 54, 900, 70, 'Contact sheet', 50)
      s.text(72, 118, 900, 30, 'Five days, five colours, one roll of imaginary film', { size: 19, color: 'tx2', italic: true })
      const parts = []
      parts.push(s.shape('rect', 0, 230, W, 300, { fill: '#050505' }))
      for (let i = 0; i < 17; i++) {
        parts.push(s.shape('roundRect', 22 + i * 72, 244, 34, 22, { fill: '#e9e4d8', opacity: 0.9, adj: 0.3 }))
        parts.push(s.shape('roundRect', 22 + i * 72, 494, 34, 22, { fill: '#e9e4d8', opacity: 0.9, adj: 0.3 }))
      }
      const frames = [
        [dunes, 0.35, 0.6, 1.6, '12A', 'Dune light'],
        [seaStacks, 0.4, 0.5, 1.5, '13A', 'Greystacks'],
        [aurora, 0.5, 0.35, 1.5, '14A', 'Green sky'],
        [forest, 0.5, 0.55, 1.5, '15A', 'Fenwood'],
        [dawn, 0.5, 0.55, 1.4, '16A', 'Ashkeld']
      ]
      frames.forEach(([a, cx, cy, zoom, no, label], i) => {
        const x = 40 + i * 240
        parts.push(photo(s, a, x, 276, 220, 188, { cx, cy, zoom, alt: label + ' (film frame ' + no + ')' }))
        parts.push(s.text(x, 466, 120, 22, no, { size: 12, color: '#ffb02e', font: 'JetBrains Mono', bold: true }))
        parts.push(s.text(x + 100, 466, 120, 22, label.toUpperCase(), { size: 11, color: '#e9e4d8', font: 'body', align: 'right', ls: 2 }))
      })
      const strip = s.group(parts, { name: 'Filmstrip' })
      s.text(70, 580, 760, 60, 'Shot on nothing. Every frame is drawn from numbers \u2013 which is the only reason the horizon is so level.', { size: 18, color: 'tx2', lh: 1.5 })
      s.anim(strip, 'in', 'fly', { trigger: 'after', dir: 'right', dur: 1000, delay: 200 })
    }

    // ---- 11. Saturday: letterbox + caption band --------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'uncover', dir: 'left', dur: 900 },
        notes: 'Saturday. Sandmere is where the coast gives up and the dunes begin. This slide uses a letterbox: a wide crop of the photo on top and a dark caption band underneath with three short facts.\n\nThe wide crop is the same 8:5 picture cut down to roughly 2.5:1 - the crop drops the empty top of the sky.\n\nThe small dark line on the middle crest is our caravan: four camels and a very patient guide.\n\nIf you are short on time this is a good slide to skip - in a slideshow, type the number of the slide you want and press Enter.'
      })
      photo(s, dunes, 0, 0, W, 500, { cx: 0.5, cy: 0.58, zoom: 1, alt: 'Layers of golden desert dunes with long shadows and a small caravan of camels walking along a crest.' })
      s.shape('rect', 0, 500, W, 220, { fill: 'bg1' })
      s.shape('rect', 0, 500, W, 4, { fill: 'accent1' })
      kicker(s, 72, 530, 400, 'SATURDAY  \u00b7  SANDMERE')
      head(s, 68, 560, 520, 120, 'Where the coast turns to sand', 34, { lh: 1.15 })
      const col = (x, big, small) => {
        s.text(x, 536, 200, 70, big, { size: 56, font: 'head', bold: true, color: 'accent1' })
        s.text(x, 614, 190, 70, small, { size: 15, color: 'tx2', lh: 1.4 })
      }
      col(660, '31 m', 'height of the tallest dune we climbed')
      col(880, '4', 'camels, all of them unimpressed')
      col(1080, 'none', 'clouds all day, hence the long shadows')
    }

    // ---- 12. Sunday: aurora --------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'fade', dur: 1600 },
        notes: 'Sunday night, Lake Ila. We had packed the cameras and were boiling water when the sky turned green. The tent glow in the corner is a real detail from the night: the lamp stayed on because nobody wanted to move.\n\nThis slide is deliberately almost silent: one line of text, bottom left, floating in after the slow fade. The long transition (1.6 seconds) is the only dramatic gesture.\n\nTechnical note for the curious: a couple of seconds of exposure at f/2.8 is enough for a picture like this, and a tripod made of two rocks and a rucksack did the job.'
      })
      full(s, aurora, { alt: 'Green and violet aurora curtains over a still mountain lake at night; a tiny glowing tent sits on the shore and the sky is reflected in the water.' })
      grad(s, 0, 480, W, 240, shade(0), shade(0.78), 180)
      const k = kicker(s, 72, 598, 600, 'SUNDAY  \u00b7  LAKE ILA  \u00b7  23:40', 'accent3')
      const h = head(s, 68, 626, 800, 70, 'The sky was not on the schedule', 40)
      s.anim(k, 'in', 'fade', { trigger: 'after', dur: 800, delay: 1200 })
      s.anim(h, 'in', 'float', { trigger: 'with', dur: 1000, delay: 200 })
    }

    // ---- 13. route map -------------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'wipe', dir: 'up', dur: 900 },
        bg: { t: 'grad', c: '#0d1823', c2: '#13273a', a: 160 },
        notes: 'The route at a glance: seven stops and 212 kilometres.\n\nThe map is not a map - it is a diagram: soft cloud shapes stand in for the land, numbered circles are the stops and curved dashed connectors are the road. The connectors are glued to the circles (try dragging a circle: the line follows), and each little round photo hangs from its stop on a straight dotted connector.\n\nThe route draws itself: each stop pops in and the road wipes on to the next one. Walk the audience through it west to east, one day per circle.'
      })
      // land masses
      s.shape('cloud', -80, 300, 520, 330, { fill: '#1b2b2a', stroke: { c: '#2a403c', w: 2 } })
      s.shape('cloud', 300, 330, 640, 380, { fill: '#1b2b2a', stroke: { c: '#2a403c', w: 2 } })
      s.shape('cloud', 840, 210, 520, 330, { fill: '#1b2b2a', stroke: { c: '#2a403c', w: 2 } })
      kicker(s, 64, 40, 400, 'THE ROUTE')
      head(s, 60, 66, 760, 70, '212 kilometres, seven stops', 42)
      const stops = [
        [150, 560, 'Ashkeld', 'Mon \u00b7 ridge', 'accent2'],
        [300, 470, 'Fenwood', 'Tue \u00b7 pines', 'accent3'],
        [470, 540, 'Merrow Head', 'Wed \u00b7 lighthouse', 'accent1'],
        [650, 430, 'Tarn Quay', 'Thu \u00b7 harbour', 'accent4'],
        [830, 510, 'Greystacks', 'Fri \u00b7 sea stacks', 'accent5'],
        [1000, 390, 'Sandmere', 'Sat \u00b7 dunes', 'accent1'],
        [1150, 470, 'Lake Ila', 'Sun \u00b7 aurora', 'accent3']
      ]
      const dots = [], conns = [], labels = [], thumbEls = []
      stops.forEach(([x, y, name, sub, c], i) => {
        const d = s.shape('ellipse', x - 22, y - 22, 44, 44, { fill: c, stroke: { c: '#0d1823', w: 4 }, text: String(i + 1), size: 20, color: '#10161c', bold: true, shadow: { c: 'rgba(0,0,0,0.5)', blur: 12, x: 0, y: 4 } })
        dots.push(d)
        const up = i % 2 === 1
        labels.push(s.text(x - 85, up ? y - 82 : y + 28, 170, 56, `<p style="text-align:center"><b>${name}</b></p><p style="text-align:center"><span style="color:#a39e92;font-size:14px">${sub}</span></p>`, { size: 18, color: 'tx1', align: 'center', lh: 1.25 }))
      })
      for (let i = 0; i < dots.length - 1; i++) conns.push(s.conn(dots[i], 1, dots[i + 1], 3, { kind: 'curve', color: 'accent1', w: 3, dash: 'dash', tail: 'arrow' }))
      // round photographs hanging from three stops
      const thumbs = [[0, dawn, 0.5, 0.55, 150, 390, 1], [3, harbor, 0.4, 0.4, 650, 590, 0], [5, dunes, 0.5, 0.62, 1000, 550, 0]]
      thumbs.forEach(([si, a, cx, cy, tx, ty, above]) => {
        const t = photo(s, a, tx - 52, ty - 52, 104, 104, { shape: 'ellipse', cx, cy, zoom: 1.8, stroke: { c: '#f6f3ec', w: 3 }, shadow: { c: 'rgba(0,0,0,0.5)', blur: 14, x: 0, y: 6 }, alt: stops[si][2] })
        const tc = s.conn(t, above ? 2 : 0, dots[si], above ? 0 : 2, { color: 'tx2', w: 1.5, dash: 'dot', tail: 'dot' })
        thumbEls[si] = [t, tc]
      })
      // compass
      s.shape('arrowUp', 1190, 40, 30, 54, { fill: 'accent1', adj: 0.35 })
      s.text(1175, 96, 60, 30, 'N', { size: 20, font: 'head', bold: true, color: 'tx1', align: 'center' })
      // legend
      s.line(70, 668, 140, 668, { kind: 'straight', color: 'accent1', w: 3, dash: 'dash', tail: 'none' })
      s.text(152, 652, 500, 32, 'the road, west to east', { size: 15, color: 'tx2', italic: true, valign: 'middle' })
      dots.forEach((d, i) => {
        s.anim(d, 'in', 'zoom', { trigger: 'after', dur: 300 })
        s.anim(labels[i], 'in', 'fade', { trigger: 'with', dur: 300 })
        if (thumbEls[i]) thumbEls[i].forEach((e) => s.anim(e, 'in', 'fade', { trigger: 'with', dur: 400 }))
        if (i < conns.length) s.anim(conns[i], 'in', 'wipe', { trigger: 'with', dir: 'right', dur: 500, delay: 100 })
      })
    }

    // ---- 14. closing ---------------------------------------------------------------------------
    {
      const s = D.slide('Blank', {
        transition: { type: 'fade', dur: 1400 },
        notes: 'Close on dawn again - the week began in mist and ends in it. Thank the audience, then stop talking and let the picture hold.\n\nA closing slide for a photo story should feel like the last page of a book: one line, one picture, no bullet points. If someone asks about the technical side: every picture in this deck is generated by a small program - there is no camera involved, which is the joke behind the "Shot on nothing" line on the contact sheet.\n\nPress Escape to leave the slideshow.'
      })
      full(s, dawn2, { cx: 0.5, cy: 0.5, zoom: 1, alt: 'A quiet dawn over layered blue ridges, the sun a pale disc above the farthest hills.' })
      s.shape('rect', 0, 0, W, H, { fill: 'rgba(8,10,18,0.42)' })
      grad(s, 0, 380, W, 340, shade(0), shade(0.7), 180)
      const t = s.text(140, 250, 1000, 130, 'Until the next tide', { size: 92, font: 'head', color: 'tx1', bold: true, align: 'center', valign: 'middle' }, { shadow: { c: 'rgba(0,0,0,0.5)', blur: 24, x: 0, y: 4 } })
      const r = s.shape('rect', 600, 400, 80, 3, { fill: 'accent1' })
      s.text(240, 424, 800, 40, 'Thank you for travelling along.', { size: 26, font: 'head', italic: true, color: 'tx1', align: 'center' })
      s.text(240, 640, 800, 28, 'SALT & STONE  \u00b7  all pictures in this deck are drawn procedurally', { size: 13, color: 'tx2', align: 'center', ls: 3 })
      s.anim(t, 'in', 'fade', { trigger: 'after', dur: 1400, delay: 400 })
      s.anim(r, 'in', 'wipe', { trigger: 'after', dur: 600, dir: 'left' })
    }

    return D.build()
  }
)
