// "Penguin Slides tour" - a feature tour that is itself a deck built with the editor's own features.
import { registerDemo } from './index.js'
import { DeckBuilder, bullets, numbered } from './kit.js'
import { THEMES } from '../lib/themes.js'
import art from './art.js'

const AL = art.ASPECT_L

registerDemo(
  { id: 'tour', name: 'Penguin Slides tour', blurb: 'A 12-slide guided tour of every feature: themes, rich text, shapes, connectors, tables, charts, grouping, images, animation, transitions, notes and export.', tags: 'tour features how-to' },
  () => {
    const D = new DeckBuilder({ title: 'Penguin Slides tour', theme: 'Arctic', master: 'clean' })
    const dawnP = D.asset(art.dawnRidge(5, { portrait: true }))
    const light = D.asset(art.lighthouse(2))

    /** create a slide on another master (0 clean, 1 bold band, 2 frame, 3 soft gradient) */
    const slideOn = (m, layout, o) => {
      const prev = D.master
      D.master = D.deck.masters[m]
      try { return D.slide(layout, o) } finally { D.master = prev }
    }
    const tag = (s, x, y, w, t, fill = 'bg2', color = 'tx2') => s.shape('roundRect', x, y, w, 30, { fill, text: t, size: 14, color, adj: 0.5, bold: true })
    const card = (s, x, y, w, h, fill = 'bg2') => s.shape('roundRect', x, y, w, h, { fill, adj: 0.08, stroke: { c: '#d3deeb', w: 1.5 } })

    // ---- 1. title -------------------------------------------------------------------------------
    {
      const s = slideOn(1, 'Title Slide', {
        transition: { type: 'fade', dur: 700 },
        notes: 'Welcome to the Penguin Slides tour. This deck is made with the editor itself, so every slide is also a worked example: click any object to see how it is built.\n\nHow to use the tour: press F5 to present it from the start, or Shift+F5 from the current slide. In the editor, open the notes pane (View > Speaker notes pane) - every slide has notes that say how to try the feature in front of you.\n\nThis slide uses the Bold Band master and the Title Slide layout. The penguin is a group of eleven shapes - select it and press Ctrl+Shift+G to take it apart. It is animated with the Teeter emphasis effect, which plays when you click through the slide in a slideshow.'
      })
      s.ph('title', 'Penguin Slides tour', { size: 74, w: 600, h: 230, y: 150 })
      s.ph('subtitle', 'A twelve-slide guided tour of everything the editor can do', { size: 26, w: 560, y: 400 })
      tag(s, 150, 520, 120, '12 slides', 'accent1', 'bg1')
      tag(s, 284, 520, 150, 'about 10 min', 'accent2', 'bg1')
      tag(s, 448, 520, 160, 'all features', 'accent3', 'bg1')
      s.image(dawnP, 800, 70, 400, 560, { crop: { l: 0, t: 0, r: 0, b: 0 }, shape: 'roundRect', shadow: { c: 'rgba(18,38,63,0.35)', blur: 30, x: 0, y: 16 }, alt: 'A misty mountain dawn: layered ridges under a peach and violet sky.' })
      // penguin mascot, built from simple shapes and grouped
      const px = 690, py = 440
      const parts = [
        s.shape('ellipse', px - 18, py + 70, 34, 100, { fill: 'tx1', rot: 14 }),
        s.shape('ellipse', px + 112, py + 70, 34, 100, { fill: 'tx1', rot: -14 }),
        s.shape('ellipse', px, py, 130, 190, { fill: 'tx1' }),
        s.shape('ellipse', px + 24, py + 62, 82, 120, { fill: 'bg1' }),
        s.shape('ellipse', px + 34, py + 30, 26, 30, { fill: 'bg1' }),
        s.shape('ellipse', px + 70, py + 30, 26, 30, { fill: 'bg1' }),
        s.shape('ellipse', px + 42, py + 40, 11, 14, { fill: 'tx1' }),
        s.shape('ellipse', px + 76, py + 40, 11, 14, { fill: 'tx1' }),
        s.shape('triangle', px + 50, py + 60, 30, 22, { fill: 'accent3', rot: 180 }),
        s.shape('roundRect', px + 12, py + 88, 106, 22, { fill: 'accent4', rot: -4, adj: 0.5 }),
        s.shape('ellipse', px + 14, py + 176, 48, 20, { fill: 'accent3' }),
        s.shape('ellipse', px + 68, py + 176, 48, 20, { fill: 'accent3' })
      ]
      const peng = s.group(parts, { name: 'Penguin mascot' })
      s.anim(peng, 'emph', 'teeter', { trigger: 'click', dur: 900 })
    }

    // ---- 2. themes & masters ---------------------------------------------------------------------
    {
      const s = D.slide('Title and Content', {
        transition: { type: 'fade', dur: 500 },
        notes: 'Themes, masters and layouts keep a deck consistent.\n\nHow to try it: select the Slide tab in the right-hand panel. Under Theme, click any of the eight themes - colours and fonts change everywhere at once, because shapes and text refer to theme colours (accent1, tx1, ...) instead of fixed values. Open Colours to tweak individual theme colours or change the heading and body fonts.\n\nMasters: the Master drop-down in the same panel switches this slide between Clean, Bold Band, Frame and Soft Gradient. Layouts (Title Slide, Title and Content, Two Content, Comparison, Title Only, Big Statement, Blank) are listed above it.\n\nTo edit a master itself use View > Slide master: change the title style or add a logo once and every slide using that layout follows.\n\nThe swatches on the right are ordinary shapes - the first row shows the eight themes, the second row sketches the four masters.'
      })
      s.ph('title', 'Themes, masters and layouts')
      s.ph('body', bullets([
        '<b>Eight themes</b> - colours and fonts in one click',
        '<b>Four masters</b> - Clean, Bold Band, Frame, Soft Gradient',
        '<b>Layouts</b> - title, content, two columns, comparison, statement ...',
        'Edit once in the <b>slide master</b>; every slide follows',
        'Where? <b>Slide tab</b> in the right panel, and <b>View &gt; Slide master</b>'
      ]), { w: 570, size: 26 })
      THEMES.forEach((t, i) => {
        const c = t.colors, x = 690 + (i % 4) * 134, y = 190 + Math.floor(i / 4) * 128
        const bg = s.shape('roundRect', x, y, 120, 112, { fill: c.bg1, stroke: { c: '#c5d1df', w: 1.5 }, adj: 0.1, shadow: { c: 'rgba(18,38,63,0.16)', blur: 10, x: 0, y: 4 } })
        const bar = s.shape('rect', x + 12, y + 16, 44, 8, { fill: c.tx1 })
        const nm = s.text(x + 6, y + 30, 108, 28, t.name, { size: 15, bold: true, color: c.tx1, font: t.fonts.head })
        const dots = [1, 2, 3, 4].map((k) => s.shape('ellipse', x + 12 + (k - 1) * 24, y + 76, 18, 18, { fill: c['accent' + k] }))
        s.group([bg, bar, nm, ...dots], { name: 'Theme ' + t.name })
      })
      s.text(690, 458, 520, 28, 'MASTERS', { size: 14, bold: true, color: 'tx2', ls: 3 })
      const mini = (i, label, fn) => {
        const x = 690 + i * 134, y = 494
        s.shape('rect', x, y, 120, 68, { fill: 'bg1', stroke: { c: '#c5d1df', w: 1.5 } })
        fn(x, y)
        s.text(x - 6, y + 72, 132, 26, label, { size: 14, color: 'tx2', align: 'center' })
      }
      mini(0, 'Clean', (x, y) => s.shape('rect', x, y, 120, 6, { fill: 'accent1' }))
      mini(1, 'Bold Band', (x, y) => { s.shape('rect', x, y, 18, 68, { fill: 'accent1' }); s.shape('rect', x + 18, y, 3, 68, { fill: 'accent2' }) })
      mini(2, 'Frame', (x, y) => s.shape('rect', x + 6, y + 6, 108, 56, { fill: null, stroke: { c: 'accent1', w: 2 } }))
      mini(3, 'Soft Gradient', (x, y) => s.shape('rect', x, y, 120, 68, { fill: null, grad: { c: 'bg1', c2: 'accent1', a: 160 }, opacity: 0.35 }))
    }

    // ---- 3. rich text ---------------------------------------------------------------------------
    {
      const s = D.slide('Two Content', {
        transition: { type: 'push', dir: 'left', dur: 600 },
        notes: 'Rich text works the way you expect.\n\nHow to try it: double-click any text box (or select it and press Enter) to edit. Select words and press Ctrl+B, Ctrl+I or Ctrl+U - or use the formatting toolbar for font, size, colour, bullets and numbering. Ctrl+L / Ctrl+E / Ctrl+R align left, centre and right.\n\nLists: the bullet and numbered-list buttons in the toolbar switch a paragraph between plain, bulleted and numbered. Press Tab inside a list to indent a level (the nested bullets on the left) and Shift+Tab to outdent.\n\nThe left column shows inline formatting (bold, italic, underline, strike-through, colour and font size) and nested bullets; the right column is a numbered list.'
      })
      s.ph('title', 'Rich text, lists and numbering')
      s.ph('body', bullets([
        '<b>Bold</b>, <i>italic</i>, <u>underline</u> and <s>strike</s>',
        'Colour and size: <span style="color:#ef476f"><b>warm</b></span>, <span style="color:#14b8a6"><b>cool</b></span>, <span style="font-size:32px">big</span>',
        'Lists can nest:',
        ['second level', ['third level, still readable']],
        'Fonts, spacing and alignment per paragraph'
      ]), { size: 26 })
      s.ph('body', numbered([
        'Select the text',
        'Press <b>Ctrl+B</b>, <b>Ctrl+I</b> or <b>Ctrl+U</b>',
        'Use the toolbar for bullets, numbers, colour and font',
        '<b>Tab</b> / <b>Shift+Tab</b> indent and outdent list items'
      ]), { n: 1, size: 26 })
      s.shape('roundRect', 80, 586, 1120, 56, { fill: 'bg2', adj: 0.3, text: 'Tip: Ctrl+L, Ctrl+E and Ctrl+R align text left, centre and right', size: 20, color: 'tx2' })
    }

    // ---- 4. shapes ------------------------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'wipe', dir: 'right', dur: 600 },
        notes: 'Shapes carry their own fill, outline, shadow and text.\n\nHow to try it: click a shape on the toolbar (or Insert > Shapes) and drag on the slide. With it selected, the Format tab on the right sets the fill (solid or gradient), outline colour, width and dash style, the drop shadow and the rotation; type to put text inside any shape.\n\nOn this slide: a gradient rounded rectangle, an ellipse with a dashed outline and no fill, a star with a soft shadow, a hexagon, an arrow, a speech bubble, a heart and a cloud with a thick border - the heart is rotated. All colours are theme colours, so switching theme on the previous slide restyles them.'
      })
      s.ph('title', 'Shapes: fill, outline, shadow, gradient')
      const cells = [
        ['roundRect', { grad: { c: 'accent1', c2: 'accent5', a: 135 }, text: 'Gradient', shadow: true }, 'Gradient fill'],
        ['ellipse', { fill: null, stroke: { c: 'accent2', w: 5, dash: 'dash' }, text: 'Dashed', color: 'tx1' }, 'Dashed outline, no fill'],
        ['star5', { fill: 'accent3', shadow: { c: 'rgba(245,158,11,0.55)', blur: 24, x: 0, y: 10 } }, 'Soft coloured shadow'],
        ['hexagon', { fill: 'accent4', text: 'Hexagon' }, 'Text inside shapes'],
        ['arrowRight', { fill: 'accent2', shadow: true }, 'Arrows and blocks'],
        ['speech', { fill: 'accent5', text: 'Hello!', size: 28 }, 'Callouts'],
        ['heart', { fill: 'accent4', rot: -10, shadow: true }, 'Rotate with the handle'],
        ['cloud', { fill: 'bg2', stroke: { c: 'accent1', w: 5 }, text: 'Cloud', color: 'accent1' }, 'Thick border']
      ]
      cells.forEach(([kind, o, cap], i) => {
        const x = 90 + (i % 4) * 280, y = 190 + Math.floor(i / 4) * 230
        s.shape(kind, x + 15, y, 220, 150, { size: 26, ...o })
        s.text(x, y + 160, 250, 32, cap, { size: 18, color: 'tx2', align: 'center' })
      })
    }

    // ---- 5. connectors --------------------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'zoom', dur: 600 },
        notes: 'Connectors are lines that stay glued to shapes.\n\nHow to try it: choose Insert > Straight arrow, Elbow connector or Curved connector (or the connector tool on the toolbar). Drag from one shape - the four connection points (top, right, bottom, left) light up - and drop on a point of another shape. Now drag either shape: the connector follows. The Format tab sets colour, width, dash style and arrowheads for either end.\n\nOn this slide: the curved connector from Idea to Draft, the elbow connector from Draft to Review, and straight ones for the rest. They have different arrowheads (arrow, dot, diamond) and one is dashed. Try dragging the Draft box and watch every connector re-route.'
      })
      s.ph('title', 'Connectors that stay attached')
      const node = (x, y, t, fill) => s.shape('roundRect', x, y, 200, 80, { fill, text: t, size: 26, bold: true, shadow: true, adj: 0.25 })
      const A = node(100, 200, 'Idea', 'accent1'), B = node(500, 360, 'Draft', 'accent2'), C = node(940, 200, 'Review', 'accent5')
      const Dn = node(100, 510, 'Notes', 'accent3'), E = node(940, 510, 'Ship', 'accent4')
      s.conn(A, 1, B, 3, { kind: 'curve', color: 'accent1', w: 4, tail: 'arrow' })
      s.conn(B, 1, C, 3, { kind: 'elbow', color: 'accent5', w: 4, tail: 'arrow' })
      s.conn(A, 2, Dn, 0, { kind: 'straight', color: 'tx2', w: 3, head: 'dot', tail: 'arrow', dash: 'dash' })
      s.conn(Dn, 1, B, 2, { kind: 'straight', color: 'accent3', w: 4, head: 'diamond', tail: 'arrow' })
      s.conn(C, 2, E, 0, { kind: 'straight', color: 'accent4', w: 4, tail: 'arrow' })
      const pill = (x, y, t) => s.shape('roundRect', x, y, 92, 30, { fill: 'bg1', stroke: { c: '#c5d1df', w: 1.5 }, text: t, size: 14, color: 'tx2', adj: 0.5 })
      pill(334, 296, 'curved')
      pill(764, 304, 'elbow')
      pill(154, 384, 'dashed')
      pill(994, 384, 'straight')
      s.text(440, 586, 440, 40, 'Drag a shape: the connectors follow.', { size: 22, color: 'tx2', italic: true, align: 'center' })
    }

    // ---- 6. table + shortcut cheat sheet ---------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'push', dir: 'up', dur: 600 },
        notes: 'Tables are real tables: each cell holds rich text, the first row can be a header and rows can be banded.\n\nHow to try it: Insert > Table adds a 4 x 4 table. Double-click a cell to type; the Format tab has + Row, - Row, + Column and - Column buttons, plus header and banding toggles, the font size and a shadow. Drag the table to move it.\n\nThis table is a handy cheat sheet of the keyboard shortcuts you will use most. Press ? anywhere in the editor to see all of them. In a slideshow the arrow keys, Space and PageDown go forward, Backspace and PageUp go back, B blanks the screen, L is a laser pointer, P is a pen and S opens the presenter view.'
      })
      s.ph('title', 'Tables - and a shortcut cheat sheet')
      s.table([
        ['Action', 'Shortcut', 'Menu'],
        ['Start the slideshow', 'F5', 'Present'],
        ['Presenter view', 'Alt+F5', 'Present'],
        ['Group / ungroup', 'Ctrl+G / Ctrl+Shift+G', 'Arrange'],
        ['Bring forward / send backward', 'Ctrl+] / Ctrl+[', 'Arrange'],
        ['Duplicate', 'Ctrl+D', 'Edit'],
        ['Zoom to fit', 'Ctrl+0', 'View'],
        ['Show all shortcuts', '?', 'Help']
      ], 80, 184, 760, 416, { size: 20, colW: [330, 290, 140] })
      s.text(880, 190, 320, 36, 'Good to know', { size: 22, bold: true, font: 'head', color: 'accent1' })
      s.text(880, 232, 320, 360, bullets(['Insert &gt; Table adds a 4 x 4 grid', 'Double-click a cell to type', '+ Row / + Column live in the Format tab', 'Header row and banding are toggles']), { size: 19, list: 'bullet', lh: 1.4 })
    }

    // ---- 7. charts ------------------------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'fade', dur: 600 },
        notes: 'Charts are live objects driven by a small data table - not pictures.\n\nHow to try it: Insert > Chart adds a column chart and opens the data editor. Click a chart and press Enter (or the Edit data button in the Format tab) to change categories, series, values and the chart type: column, bar, line, area, pie and donut, stacked or not, with optional data labels, legend and gridlines. Colours come from the theme.\n\nThe four charts here: a horizontal bar chart, a smooth line chart with two series, a pie chart and a donut. The data is invented for the demo.'
      })
      s.ph('title', 'Charts: bar, line, pie and donut', { size: 40 })
      const cw = 540, ch = 238
      s.chart({ ctype: 'bar', title: 'Slides built this week', cats: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], series: [{ name: 'Slides', vals: [8, 14, 11, 19, 16] }], legend: false, labels: true, size: 14 }, 70, 160, cw, ch)
      s.chart({ ctype: 'line', title: 'Audience attention (%)', cats: ['0', '5', '10', '15', '20', '25'], series: [{ name: 'Plain slides', vals: [92, 74, 58, 44, 36, 30] }, { name: 'With visuals', vals: [95, 88, 82, 80, 77, 75] }], smooth: true, size: 14 }, 670, 160, cw, ch)
      s.chart({ ctype: 'pie', title: 'Where the time goes', cats: ['Writing', 'Design', 'Rehearsal', 'Tea'], series: [{ name: 'Share', vals: [35, 30, 25, 10] }], labels: true, size: 14 }, 70, 410, cw, ch)
      s.chart({ ctype: 'donut', title: 'Deck size by media', cats: ['Photos', 'Charts', 'Text', 'Shapes'], series: [{ name: 'Share', vals: [40, 20, 25, 15] }], size: 14 }, 670, 410, cw, ch)
    }

    // ---- 8. grouping and z-order ----------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'cover', dir: 'left', dur: 600 },
        notes: 'Stacking order and grouping.\n\nLeft: three cards overlap. Whatever is later in the stack is on top. Select a card and use Arrange > Bring to front (Ctrl+Shift+]), Bring forward (Ctrl+]), Send backward (Ctrl+[) or Send to back (Ctrl+Shift+[) to reshuffle - try putting the Back card on top.\n\nRight: a little landscape icon made of five shapes, grouped. Click it once and the whole group is selected; move, resize or rotate it as one object (this one is tilted a few degrees and pulses when you click through). Select it and press Ctrl+Shift+G to ungroup, Ctrl+G to group again. To select several objects drag a rectangle round them or Shift-click, and Arrange also offers align and distribute.\n\nDouble-clicking a group lets you select one child at a time.'
      })
      s.ph('title', 'Layers and groups')
      const cardAt = (x, y, fill, t) => s.shape('roundRect', x, y, 300, 190, { fill, adj: 0.1, shadow: { c: 'rgba(18,38,63,0.3)', blur: 22, x: 0, y: 10 }, text: t, size: 28, bold: true, valign: 'top', pad: 18, align: 'left' })
      cardAt(90, 200, 'accent5', '1  Back')
      cardAt(190, 280, 'accent2', '2  Middle')
      cardAt(290, 360, 'accent1', '3  Front')
      s.text(90, 580, 520, 60, 'Later in the stack = further to the front. Ctrl+] and Ctrl+[ reorder.', { size: 18, color: 'tx2', lh: 1.35 })
      // grouped icon
      const gx = 760, gy = 210
      const parts = [
        s.shape('roundRect', gx, gy, 380, 260, { fill: 'bg2', stroke: { c: 'accent1', w: 4 }, adj: 0.06 }),
        s.shape('ellipse', gx + 270, gy + 36, 70, 70, { fill: 'accent3' }),
        s.shape('triangle', gx + 20, gy + 100, 220, 150, { fill: 'accent2' }),
        s.shape('triangle', gx + 150, gy + 130, 210, 120, { fill: 'accent1' }),
        s.shape('rect', gx + 20, gy + 236, 340, 14, { fill: 'accent6', opacity: 0.4 })
      ]
      const grp = s.group(parts, { name: 'Landscape icon', rot: 4 })
      s.text(760, 500, 400, 100, '<p><b>Group = one object.</b></p><p>Move, resize and rotate five shapes together. Ctrl+G / Ctrl+Shift+G.</p>', { size: 18, color: 'tx2', lh: 1.35 })
      s.anim(grp, 'emph', 'pulse', { trigger: 'click', dur: 700 })
    }

    // ---- 9. images and crop ---------------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'dissolve', dur: 700 },
        notes: 'Images: crop, mask, border and shadow.\n\nHow to try it: Insert > Image... (Ctrl+Alt+I) places a picture from your computer. Select it and press Enter, or double-click, to enter crop mode: drag the picture inside its frame and pull the handles to trim. In the Format tab you can change the shape to a rounded rectangle or an ellipse, add a border and a drop shadow, and rotate it. Alt text for accessibility is stored with the image.\n\nAll four pictures here are the same generated lighthouse photograph: the original, a tight crop on the tower, an ellipse mask on the setting sun, and a rounded frame with border and shadow. The picture is stored once in the deck and re-used.'
      })
      s.ph('title', 'Images: crop, mask, border, shadow')
      const w = 300, h = 188
      const img = (x, yy, ww, hh, c, o = {}) => s.image(light, x, yy, ww, hh, { crop: art.crop(AL, ww, hh, c[0], c[1], c[2]), ...o })
      const cell = (i, t, sub) => {
        const x = 80 + (i % 2) * 570, y = 192 + Math.floor(i / 2) * 212
        s.text(x + 330, y + 40, 230, 36, t, { size: 22, bold: true, font: 'head' })
        s.text(x + 330, y + 82, 220, 90, sub, { size: 17, color: 'tx2', lh: 1.35 })
        return [x, y]
      }
      let [x, y] = cell(0, 'Original', 'No crop, plain rectangle.')
      img(x, y, w, h, [0.5, 0.5, 1], { alt: 'The whole lighthouse scene: striped tower on a cliff above a golden sea.' })
      ;[x, y] = cell(1, 'Cropped', 'Select it, press Enter, then drag the picture inside its frame.')
      img(x, y, w, h, [0.77, 0.36, 2.8], { alt: 'Crop on the lighthouse tower and lantern.' })
      ;[x, y] = cell(2, 'Ellipse mask', 'Pick a shape in the Format tab: rectangle, rounded or ellipse.')
      img(x + 56, y, h, h, [0.3, 0.6, 2], { shape: 'ellipse', alt: 'Circle crop of the low sun over the sea.' })
      ;[x, y] = cell(3, 'Border + shadow', 'Outline colour, width and a soft drop shadow, per picture.')
      img(x, y, w, h, [0.6, 0.65, 1.5], { shape: 'roundRect', stroke: { c: '#1f7ae0', w: 5 }, shadow: { c: 'rgba(18,38,63,0.35)', blur: 20, x: 0, y: 10 }, alt: 'Rounded frame with a blue border around part of the cliff.' })
      s.text(80, 616, 1120, 34, 'Insert > Image... (Ctrl+Alt+I) adds your own pictures. One stored copy can appear many times with different crops.', { size: 17, color: 'tx2', italic: true })
    }

    // ---- 10. animation --------------------------------------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'split', dur: 700 },
        notes: 'Animations: entrance, emphasis and exit effects chained with Click, With and After triggers.\n\nHow to try it: select an object and open the Animate tab in the right-hand panel. Click an effect under Entrance (Appear, Fade, Fly in, Zoom, Wipe, Spin, Bounce, Float up), Emphasis (Pulse, Grow, Spin, Teeter, Flash) or Exit. In the list below you can change the trigger (On click, With previous, After previous), direction, duration and delay, reorder and preview. View > Animation timing pane shows the same chain as a timeline.\n\nOn this slide, present it and click: (1) the card flies in on click, the badge zooms in with it, then the star bounces in and pulses and the speech bubble wipes in - all automatic, one after another. (2) Click: the star spins. (3) Click: the card flies out, the badge zooms out and the bubble fades away.'
      })
      s.ph('title', 'Animations: in, emphasis and out')
      s.text(80, 190, 540, 40, 'Present this slide and click:', { size: 22, bold: true, font: 'head', color: 'accent1' })
      s.text(80, 236, 540, 370, numbered([
        '<b>Click</b> - the card <b>flies in</b> (entrance); the badge zooms in <b>with</b> it',
        '<b>After</b> that - the star bounces in, then <b>pulses</b> (emphasis), then the bubble wipes in',
        '<b>Click</b> - the star <b>spins</b> (emphasis)',
        '<b>Click</b> - card, badge and bubble <b>leave</b> (exit)'
      ]), { size: 22, list: 'number', lh: 1.4 })
      s.shape('roundRect', 690, 190, 510, 440, { fill: 'bg2', adj: 0.04, stroke: { c: '#d3deeb', w: 1.5 } })
      const cardEl = s.shape('roundRect', 730, 250, 300, 150, { fill: 'accent1', text: 'New feature!', size: 32, bold: true, adj: 0.12, shadow: true })
      const badge = s.shape('ellipse', 1000, 214, 100, 100, { fill: 'accent4', text: 'NEW', size: 24, bold: true, shadow: true, rot: 12 })
      const star = s.shape('star5', 1050, 410, 120, 120, { fill: 'accent3', shadow: true })
      const bubble = s.shape('speech', 740, 440, 270, 140, { fill: 'accent2', text: 'Hello!', size: 32, bold: true })
      s.anim(cardEl, 'in', 'fly', { trigger: 'click', dir: 'right', dur: 700 })
      s.anim(badge, 'in', 'zoom', { trigger: 'with', dur: 500, delay: 300 })
      s.anim(star, 'in', 'bounce', { trigger: 'after', dur: 800 })
      s.anim(star, 'emph', 'pulse', { trigger: 'after', dur: 700 })
      s.anim(bubble, 'in', 'wipe', { trigger: 'after', dir: 'left', dur: 600 })
      s.anim(star, 'emph', 'spin', { trigger: 'click', dur: 900 })
      s.anim(cardEl, 'out', 'fly', { trigger: 'click', dir: 'left', dur: 600 })
      s.anim(badge, 'out', 'zoom', { trigger: 'with', dur: 400 })
      s.anim(bubble, 'out', 'fade', { trigger: 'after', dur: 500 })
    }

    // ---- 11. transitions, notes and presenter view ----------------------------------------------
    {
      const s = D.slide('Title Only', {
        transition: { type: 'cover', dir: 'up', dur: 700 },
        notes: 'Transitions, speaker notes and the presenter view.\n\nTransitions: select a slide and open the Slide tab; under Transition pick one of ten (None, Fade, Push, Wipe, Cover, Uncover, Zoom, Flip, Split, Dissolve), then the direction and the duration. Every slide in this tour uses a different one - this slide arrives with Cover, moving up.\n\nSpeaker notes: View > Speaker notes pane opens a notes area under the slide. Whatever you type is only for you.\n\nPresenter view: Present > Presenter view (Alt+F5, or press S during a slideshow) shows the current slide, the next slide, your notes, a timer and the clock. The Open audience window button opens a second window for the projector; it stays in sync as you click through. Escape ends the show.'
      })
      s.ph('title', 'Transitions, notes and presenter view')
      const names = ['None', 'Fade', 'Push', 'Wipe', 'Cover', 'Uncover', 'Zoom', 'Flip', 'Split', 'Dissolve']
      const cols = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5']
      names.forEach((n, i) => {
        const x = 80 + (i % 5) * 228, y = 190 + Math.floor(i / 5) * 70
        s.shape('roundRect', x, y, 208, 54, { fill: i === 4 ? cols[i % 5] : 'bg2', stroke: { c: i === 4 ? cols[i % 5] : '#d3deeb', w: 1.5 }, text: n, size: 20, bold: true, color: i === 4 ? 'bg1' : 'tx1', adj: 0.3 })
      })
      s.text(80, 336, 1120, 28, 'Ten transitions with direction and duration - this slide arrives with Cover.', { size: 16, color: 'tx2', italic: true })
      const feat = (i, head, col, lines) => {
        const x = 80 + i * 380
        card(s, x, 392, 360, 238)
        s.shape('rect', x, 392, 360, 8, { fill: col })
        s.text(x + 22, 414, 320, 36, head, { size: 22, bold: true, font: 'head' })
        s.text(x + 22, 462, 320, 160, bullets(lines), { size: 20, list: 'bullet', lh: 1.4 })
      }
      feat(0, 'Speaker notes', 'accent1', ['View &gt; Speaker notes pane', 'Private text for every slide', 'Shown in presenter view'])
      feat(1, 'Presenter view', 'accent2', ['Alt+F5, or S while presenting', 'Current + next slide, timer, clock', 'Your notes, large and readable'])
      feat(2, 'Audience window', 'accent4', ['Open it from presenter view', 'Drag it to the projector', 'Stays in sync with you'])
    }

    // ---- 12. export and wrap-up -----------------------------------------------------------------
    {
      const s = slideOn(1, 'Title Only', {
        transition: { type: 'fade', dur: 800 },
        notes: 'Getting your deck out of the editor.\n\nPowerPoint: File > Export PowerPoint (.pptx) writes a standard file with real text boxes, shapes, tables, charts, notes and images; generated pictures are rasterised on the way out. PDF: File > Export PDF (Ctrl+P) opens the browser print dialog with one slide per page - choose Save as PDF as the destination. Your own copy: File > Save (Ctrl+S) stores a .pslides file you can open again with File > Open (Ctrl+O); the editor also autosaves in the browser.\n\nNothing leaves your computer: there is no account and no upload.\n\nThat is the tour. Press Escape to leave the slideshow, then try it yourself: File > New deck, or edit this one - everything here is made from the same tools. Press ? at any time for the shortcut list.'
      })
      s.ph('title', 'Take it with you')
      const opts = [
        ['PPTX', 'accent1', 'File > Export PowerPoint', 'Editable text, shapes, tables, charts and notes open in PowerPoint and friends.'],
        ['PDF', 'accent4', 'File > Export PDF (Ctrl+P)', 'One slide per page through the print dialog: choose Save as PDF.'],
        ['.pslides', 'accent2', 'File > Save (Ctrl+S)', 'Your own file, images included. Reopen it with Ctrl+O. Autosaves too.']
      ]
      opts.forEach(([big, col, where, desc], i) => {
        const x = 150 + i * 350
        card(s, x, 190, 320, 320)
        s.shape('rect', x, 190, 320, 10, { fill: col })
        s.text(x + 24, 222, 280, 70, big, { size: 52, bold: true, font: 'head', color: col })
        s.text(x + 24, 304, 280, 30, where, { size: 17, bold: true, color: 'tx2' })
        s.text(x + 24, 350, 276, 150, desc, { size: 21, lh: 1.4 })
      })
      s.shape('roundRect', 150, 548, 1050, 70, { fill: 'tx1', adj: 0.3, text: 'Press ? in the editor for every keyboard shortcut. Now go build something.', size: 21, color: 'bg1', bold: true })
    }

    return D.build()
  }
)
