# Penguin Slides

A presentation editor in the browser (Vite + Svelte 5, static). Part of Penguin Suite; built only from the
`aviary-ui-style` skill. Dev server: `npx vite --host 0.0.0.0 --port 49100 --strictPort`. Build: `npx vite build`
(writes `../../docs/slides/`).

## Architecture

| Path | What |
|---|---|
| `src/aviary/` | Copy of the skill's kit (themes, bar CSS, Dropdown, Modal, SplitPane, TabStrip, tooltips). See "Kit changes". |
| `src/lib/sveltelib/` | Copies from SvelteLib: `PanZoom.svelte`, `MiniMap.svelte`, `AxisReorder.svelte`. |
| `src/lib/model/` | The deck data model. Pure functions only (plus id generation). `deck.js` (factories, resolveSlide), `themes.js`, `masters.js` (masters + layouts), `shapes.js` (shape presets), `connectors.js`, `text.js`, `fonts.js` (bundled slide fonts). |
| `src/lib/state/app.svelte.js` | The one editor state object `app` and undo history: `edit(label, fn)`, `beginGesture/endGesture`, `undo/redo`, `loadDeck`, `currentSlide`, `selectedElements`, `editableElements`, `goToSlide`, `toast`. |
| `src/commands/` | The one command list (palette, shortcut bar, every key, tooltips, the context menu and the Shortcuts dialog all read it). `registry.svelte.js`: the kit registry, the `context` getters the predicates read, `define`, `runCommand`, `titleOf`, `shortcutText`, `registerGroup` (a component registers its own commands while mounted: the presenter view), `installCommands()` (the window keydown listener and focus-region tracking). One file per area lists its commands: `slides.js`, `edit.js` (edit and arrange), `text.js`, `insert.js` (insert and table), `design.js` (design, transition, animation), `show.js` (start and running show), `shell.js` (view, file, help, demos, colours, ribbon tabs). `index.svelte.js` registers them in palette order. A key is written once, on its command. Two commands may share a key only when their `when`, `enabled` or `keyWhen` never hold together (the registry throws at startup otherwise). |
| `src/lib/render/` | `SlideView.svelte` draws a slide at any width (editor, thumbnails, show, print). `ElementView` dispatches to `ShapeView`, `ImageView`, `TableView`, `ChartView`, `ConnectorView`; `TextBody` draws text. `paint.js` fills/strokes/shadows. |
| `src/canvas/` | The editing canvas: pan/zoom, selection, handles, guides, snapping, crop mode, context menu, drawing tools, text editing hook-up. `view.svelte.js` shares the viewport, `guides` (snap, grid, gridSize, rulers) and `canvasMode` (crop, entered group). `commands.svelte.js` holds every selection action (delete, duplicate, group, order, align, distribute, rotate, flip, start/stop text editing) for the ribbon, panes and menus; `clipboard.svelte.js` copy/cut/paste; The canvas keys are commands in `src/commands/`. Pure geometry is in `src/lib/model/geometry.js`. |
| `src/ribbon/*Tab.svelte` | One component per ribbon tab, listed in `src/components/ribbon-tabs.js`. A tab renders its controls as direct children of the ribbon bar (no wrapper), so kit bar rules apply. |
| `src/panes/` | Side pane: `FormatPane.svelte` composes `format/*Section.svelte`; `AnimationPane.svelte` is the animation timing pane. |
| `src/components/` | Shell: `TopBar`, `RibbonBar`, `StatusBar`, `SidePane`, `SlideRail`, `SorterView`, `NotesPane`, `StartScreen`; `ui/ColorPicker`, `ui/NumberField`; `actions.js` (openDemo, startShow, confirmDiscard). |
| `src/show/` | Slideshow, presenter view, animation + transition engine. |
| `src/elements/` | (agent-elements) Shapes, tables, charts and icons beyond drawing them: `ShapeGallery` (searchable preset grid, used by the Insert tab and "Change shape"), `ElementOverlays` (the canvas's yellow adjustment diamond, table caret cell, cell block and border drags), `CellEditor` (typing in a table cell, mounted by the canvas next to the text editor), `table-model.js` (pure: style presets, merged-cell layout, grid lines, row/column/merge operations), `table-edit.svelte.js` (cell state and every table command), `insert.svelte.js` (insert table/chart/icon/symbol/footer; which element dialog is open), `ChartDataDialog`, `IconPicker`, `TablePicker`, `styles.js` (pure: quick styles, shadow presets, fill conversions). `src/lib/model/chart.js` is the pure chart layout. |
| `src/io/` | Save/load `.pslides`, PPTX export, print/PDF, image import, File menu (`file-menu.js`). |
| `src/lib/demos/` | Built-in demo decks (`index.js` lists them). |

### Rules every module follows

- Every deck change goes through `edit(label, deck => …)` or a gesture, so it can be undone. Never mutate `app.deck`
  outside them (exception: live updates inside an open gesture).
- Colours in the model are theme slot names (`accent1`, `text`, `muted`, `background`, `surface`, `accent1/40` with
  opacity) or `#rrggbb`. Resolve with `resolveColor(color, theme)`. Fonts are `heading`, `body` or a family from `fonts.js`.
- UI follows the aviary-ui-style skill: everything in whole squares (`.sq-N`, `use:squares`, `.icon-button`), single
  one-pixel seams, tokens only (no bare px/colours in component CSS), every menu is the kit `Dropdown`, every dialog the
  kit `Modal`, tooltips via `title`/`aria-label`, no `:focus-visible`.
- Side pane sections are stacks of bars: a `.theme-toolbar.pane-title` heading bar, then `.theme-toolbar` rows of
  `.bar-label` (3 squares) + controls in whole squares (`NumberField`, `ColorPicker`, kit `Dropdown` in `.bar-slot`).
- Functions carry docstrings with the CQS label (Pure function / Query / Command) and examples for pure functions.
  No magic numbers (name them, with the reason). No silent failures.

## Deck format (`.pslides`, JSON)

```
deck   = {format: "penguin-slides", version: 1, title, size: {w: 1280, h: 720}, theme, masters: [master], slides: [slide], assets: {id: {mime, name, data}}}
theme  = {id, name, decor, fonts: {heading, body}, colors: {background, surface, text, muted, accent1..accent6}}
master = {id, name, background: fill, elements: [element], layouts: [layout]}
layout = {id, name, background: fill|null, hideMaster?, elements: [element]}   // elements with `placeholder` are placeholders
slide  = {id, layoutId, background: fill|null, elements: [element], notes: string, hidden: bool,
          transition: {effect, duration, direction}, animations: [animation], advance: {onClick: bool, after: seconds|null}}
```

Slide units: 1280 x 720 (96 per inch). Angles in degrees clockwise.

Theme, master and view fields (agent-design, all optional; decks without them load as before):
- `theme.variant`: the id of the built-in colour variant the deck uses (`variantsOf(theme.id)` in themes.js), or
  `"custom"` once a colour slot was edited in Design > Theme colours. `theme.colors` always holds the colours in use.
  `theme.baseVariant`: while `variant` is `"custom"`, the built-in variant it was edited from (Theme colours > Reset goes
  back to it; picking a built-in variant removes it).
- `layout.base`: the standard layout a layout comes from (`"Title"`, `"Section Header"`…; masters.js). Applying a theme
  redraws a layout's art and placeholders from its base, so a renamed or duplicated layout keeps its design. A layout
  without a base keeps its own content. `layout.hideMaster: true`: the layout does not show the master's elements.
- `slide.hideMasterGraphics: true`: the slide shows neither the master's elements nor its layout's non-placeholder
  elements (Format pane > Hide background graphics). resolveSlide honours it.
- `element.themeDecor: true`: a master or layout element drawn by the theme (decorations). Applying another theme
  replaces these and keeps every element without the flag (the user's own). Old decks mark them by an id starting `deco-`.
- A layout placeholder's text formatting (its empty prompt run's style, set in master view) is the default for the
  slides' placeholders of that kind, next to `text.defaults` (resolveElement).
- `app.reading` (editor state, not saved): the slideshow runs inside the window instead of full screen (View > Reading).

PPTX export (`src/io/pptx.js`, `pptx-map.js`; agent-design2): one presentation-file slide per deck slide, at the deck's
size. Backgrounds (solid, gradients as native gradients, pictures and patterns painted to an image), the master's and
layout's graphics as ordinary shapes on each slide, shapes (presets when the adjustment is the preset's default, else the
exact outline as custom geometry; icons as custom geometry), gradient fills, lines, shadows, rotation, flips, text (runs,
fields as their value, lists with bullet colours, levels, spacing, columns, insets, anchors, the measured shrink-to-fit
scale), pictures (crop, rounded corners, outline, opacity), tables (style preset colours, merged cells, borders), native
charts, connectors (straight lines, elbow and curved paths, arrow heads), groups (flattened), speaker notes, hidden
slides and transitions (2010 extensions with a fade fallback for flip, cube and morph). Animations are not exported.

Elements (common keys: `id, type, x, y, w, h, rot, flipH, flipV, opacity, name?, hidden?, locked?, placeholder?, lockAspect?`). `lockAspect` (agent-canvas): resize keeps the width/height ratio (default true for images, false otherwise; Shift while dragging inverts it):

- `shape`: `geom` (key of `GEOMS` in shapes.js), `adj?`, `fill`, `stroke`, `shadow`, `text?` (text body), `textbox?` (a
  text box: transparent rect that grows to fit), `link?`.
  (agent-elements) `adj` is 0–1; its meaning is per preset (corner radius, arrow shaft, star depth, callout tail…), and
  the preset's `knob(w, h)` maps it to the yellow handle. Unset means the preset's default. Each preset names its PPTX
  preset in `pptx` (pptxgenjs ShapeType key; null for icons) and may give a `textInset` (box fractions) so text stays
  inside its outline. `geom: "icon"` is a vector icon: `iconPath` (SVG path data in a 24 x 24 box, from the bundled mdi
  set) and `icon` (its mdi name); it scales with the box and takes the fill.
- `image`: `assetId`, `crop: {l, t, r, b}` (fractions trimmed off each side), `radius`, `stroke`, `shadow`, `alt?`.
- `table`: `cols: [width]`, `rows: [{h, cells: [{text, fill, colSpan?, rowSpan?}]}]`, `style: {header, banded, firstCol, accent, border}`.
  (agent-elements) `style.preset?` is one of `banded` (default) `lined grid bold soft dark outline minimal`
  (`TABLE_STYLES` in src/elements/table-model.js); `accent` and `border` colour it. A cell's `fill` is a fill object or
  null (the style's). Every row keeps one cell per column: a cell with colSpan/rowSpan covers the cells right of and
  below it, which stay in the arrays but are not drawn. Column widths and row heights are drawn scaled to the box.
- `chart`: `chartType` (`bar` horizontal, `column`, `line`, `area`, `pie`, `donut`), `data: {categories, series: [{name, values, color?}]}`,
  `options: {title, legend, labels, gridlines, stacked, smooth, axisMin, axisMax, numberFormat, fontSize}`.
  (agent-elements) `legend`: `bottom|top|right|left|none`; `numberFormat`: `""` (auto) `0 0.0 0.00 0% 0.0% $0 $0.00 k`
  ("%" appends a sign, values are not scaled); `markers?` (line charts, default true); axisMin/axisMax null = automatic.
  Series take `accent1..accent6` in turn unless they name a `color`; a pie or donut draws the first series.
- `connector`: `start/end: {x, y, elementId?, site?}`, `route` (`straight|elbow|curved`), `stroke`, `headEnd/tailEnd`
  (`none|arrow|triangle|oval|diamond`). No box of its own.
- `group`: `children` (absolute slide coordinates); its x/y/w/h are the children's bounds.

Fill: `{type: "none"}`, `{type: "solid", color}`, `{type: "gradient", angle, stops: [{pos, color}]}`, `{type: "radial", cx?, cy?, stops}`,
`{type: "image", assetId, fit: "cover"|"contain"}`, `{type: "pattern", pattern: "grid", color, spacing}`.
Stroke: `{color, width, dash: "solid"|"dash"|"dot"|"dashdot"|"longdash"}`. Shadow: `{color, blur, dx, dy}`.

Text body: `{paragraphs: [paragraph], vAlign: top|middle|bottom, padding: [t, r, b, l], autofit: none|shrink|resize, columns?, wrap?, defaults: {font, size, color, b, i}}`.
(agent-text) `wrap: false` turns word wrap off. Shapes that are not boxes (ellipse, diamond, triangles) add a geometry inset to the
padding (`geomInsets` in text.js), so their text stays inside the outline.
Paragraph: `{align: left|center|right|justify, list: null|bullet|number, level: 0-8, lineHeight, spaceBefore, spaceAfter, bullet?, bulletColor?, start?, runs: [run]}`.
Run: `{text, b, i, u, s, color, size, font, highlight, baseline: sup|sub, spacing, caps, link, field?}` (unset keys inherit the defaults; `field: "slideNumber"|"slideCount"` shows the live value outside the editor, `text` is the fallback).
A slide placeholder may omit x/y/w/h and text defaults; `resolveElement` takes them from the layout placeholder of the same kind.

Animation: `{id, elementId, kind: entrance|emphasis|exit, effect, trigger: click|with|after, delay, duration, direction?, repeat?, byParagraph?}`.
Effects — entrance: `appear fade fly-in float-in wipe split zoom grow-turn rise bounce`; emphasis: `pulse spin grow teeter
flash color-pulse`; exit: `disappear fade fly-out float-out wipe zoom shrink-turn sink`.
Transition effects: `none fade push wipe split cover uncover zoom flip cube morph`; direction `left|right|up|down`.
(agent-show) Animation `direction` is the slide edge an entrance comes in from or an exit leaves to (`up` = top edge,
`down` = bottom edge); `delay`, `duration` in seconds; `repeat` whole plays (default 1); `byParagraph` animates a text
shape's non-empty paragraphs one by one (later paragraphs follow on click when the trigger is click, else one after
another). Transition `direction` is the edge the new slide comes in from (default `right`); `duration` in seconds.
`advance.after` (seconds or null): the slide plays its click steps by itself and moves on that long after it appeared.
Morph matches elements across the two slides by id, then `name`, then placeholder kind (same type), and interpolates box,
rotation, opacity and solid colours; the rest fade.
Optional `deck.show = {loop, slideNumbers}` (agent-show): loop the show until Escape; draw "n / m" in the show's corner.
SlideView's `anim[elementId]` may carry `paragraphs: {[index]: {visible, opacity, transform, clipPath, filter}}`, which
TextBody applies to its drawn paragraphs (src/show/paragraphs.js). The engine lives in `src/show/`: see the headers of
`timeline.js`, `effects.js`, `transitions.js` and `player.svelte.js`.

## Kit changes

- `aviary/svelte/Dropdown.svelte`: `menuSquares` (menu width in whole squares, keeps the trigger's left edge, or right
  edge with `alignRight`), `up` (opens above, for the status bar), `triggerClass`, `title`, `action` (an action menu:
  no selected row, keeps no value), `separator` items (a line above the row).
  (agent-text) Inside a sideways-scrolling row (`.scroll-edges`, e.g. the ribbon bar) the menu is `position: fixed` at the
  trigger's edges (the row would clip it); it follows the trigger on scroll/resize and closes when the trigger scrolls out.

- (agent-audit) `Dropdown.svelte`: a menu that would leave the window flips to the other edge-aligned placement (right
  edges aligned, or above the trigger; never slides); `.dd-trigger-label` is styled globally (no wrap, ellipsis) so caller
  trigger snippets get it too; bare px replaced by tokens (`--line-width`, `--space-small/medium`).
- (agent-audit) `Ask.svelte`: answer buttons are whole squares (`use:squares`, as Modal's own buttons).
- (agent-usertest) `Dropdown.svelte`: with `onchange` the dropdown is controlled: it shows the `value` the caller passes
  back and never keeps a picked row by itself (a cancelled picture picker left "Picture" on the Fill / Background type).
  `bind:value` without `onchange` still updates the bound value.
- (agent-audit) `bar/bar.css`: the one-line overlap rule skips a `dialog` mounted inside a bar (it pinned the Theme colours
  dialog to the left edge).
- (agent-audit) `themes/tide.css` dark `--hover` moved away from `--line` (an open toggle lost its side seams);
  `themes/whiteboard.css` selected menu row also sets `color: var(--text)` (its text was unreadable on the grey).
- (agent-audit2) `bar/squares.js`: one shared probe (one square by one line) watched by a ResizeObserver re-snaps every
  `use:squares` element when the unit token changes without a window resize (a script or theme setting
  `--toolbar-height`). Before, a smaller unit kept the old square counts and labels wrapped ("SLIDE / SHOW") or were cut.
- (agent-qa) `Dropdown.svelte`: a pick with the pointer (a real click on a row) lets go of the trigger's focus instead of
  restoring it; a keyboard pick still restores it. A trigger that kept focus after a mouse pick swallowed the arrow keys and
  Enter, so nudging and Enter-to-edit did nothing until the user clicked the canvas.

- (palette-slides) Command palette and shortcut bar: `aviary/svelte/{CommandPalette,ShortcutBar,KeyCombo}.svelte`,
  `aviary/javascript/{commands,palette-search}.js` are the Penguin Motion copies of the kit (word-match ranking before
  fuzzy, the highlight starts on the top row even if it is disabled, Space/Enter on a focused button left to the button,
  recent commands first on a blank search, `first` prop on the bar), plus these Slides changes:
  - `commands.js`: `activates` values may be a function of the key event; `passthrough` (the command's key is not
    prevented, so the browser's own cut/copy/paste events still fire; the palette still runs `run`); `repeat` (a held key
    repeats only for commands that say so; otherwise a held key runs once and is still prevented); `keyWhen(context)` (a
    condition for the key only, e.g. the focus region, so the palette can still run the command); `all()` (every command,
    for the Shortcuts dialog); Shift is compared exactly for punctuation keys when Mod or Alt is held (Mod+] and
    Mod+Shift+] are different keys); `GESTURE_ICONS.Arrows`.
  - `CommandPalette.svelte`: a text selection inside a contenteditable that had the focus is saved on open and put back on
    close, so a text editor keeps its caret after Escape.
  - `base.css`: the nine palette and key tokens the kit added (`--key-*`, `--palette-*`, `--weight-bold`,
    `--search-underline-offset`).

## Dev state hook (agent-audit)

`src/dev/states.js` (imported by `main.js` only in dev, never built) opens any state from the URL, for the style audit
(`agents/.scratchpad/slides/states.json`, generated by `agents/.scratchpad/slides/checks/make_states.py`):
`?nostart&demo=launch|ocean|coast|lesson&select=shape|table|chart|text&ribbon=<tab id>&pane=format|animations&view=sorter|master|show|presenter&dialog=shortcuts|chart|icons|ask`
plus the chrome's `theme=dark|light&family=<family>`. All optional; `select=text` starts typing into the first text shape.

## Table cell editing (agent-elements)

While a cell is typed into, `app.editingTextId` is the table's id and `tableEdit.cell` (src/elements/table-edit.svelte.js)
the cell: the canvas treats the table like a shape being edited (its keys go to the text, a click elsewhere ends it), the
text commands format the cell through `textSession.editor`, and TableView hides that cell's own text. A click on the
selected table puts the caret in a cell; Tab / Shift+Tab move between cells (Tab in the last adds a row); a drag across
cells or Shift+click selects a block (merge, fill, Delete empties it).
