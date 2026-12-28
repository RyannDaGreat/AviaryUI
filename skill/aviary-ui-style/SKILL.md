---
name: aviary-ui-style
description: The UI style of the Aviary apps (Sparrow and Albatross) - square button unit, strict grid, single-stroke one-pixel borders, theme tokens, pixel-level verification. Use when the user says "Aviary UI style", "button unit", "square grid UI", "single stroke UI", or asks to build, restyle or review UI in the same style as Sparrow or Albatross.
---

# Aviary UI style

Sparrow and Albatross look like a bento box. One outer frame. Squares on a grid. One-pixel shared lines. Follow these rules for any new UI.

**Rule number one: everything is in units of button widths.** Every control in every bar spans whole squares. Zoom far into every joint and intersection: nothing misaligned, no double-width lines, no horseshoe or L-shaped outline when you hover a button. If you forget this, write it down. (User, 2026-12-18.)

Source of truth: `AGENTS.md`, `Sparrow/claude_instructions.md` ("UI junctions and visual verification"), `shared/themes/requirements.md`, `shared/themes/themes.css`.

**These rules are strong defaults, not laws.** You may break one only when the result is clearly better for this case. Write the reason in a comment beside the code and say it in your report. "It looked fine" or "it was easier" is not a reason. If you cannot write the reason, follow the rule.

## 0. Start from the kit: templates, copied into the project

The kit is a set of templates for Svelte apps: themes, menus, dialogs, panes, tabs, tooltips and bar layout. **It is designed to be copied into the project, not installed**, because many projects need to customize it.

- Copy `kit/` once into the project's own library folder (for example `src/aviary/`). Every component imports from that folder.
- Never install the kit as a package. Never paste kit code into a component.
- The project owns its copy. Customize it there, and record each change in the project's manifest.
- A fix that every project needs also goes back into `kit/` in this skill.
- Start every new Aviary UI by copying the kit, mockups too: the kit already passes the audit.
- Read `kit/SOURCE.md` for the contents, the npm packages it needs, and the imports to add to `main.js`.
- `gallery/Gallery.svelte` shows every kit control in every state. Mount it on a dev-only route and audit it with `checks/` (see How to verify).

**Command palette and shortcut bar** (`CommandPalette.svelte`, `ShortcutBar.svelte`, both fed by the `commands.js` registry). Both are optional; not every app needs them. An app with many menus or tools benefits from the palette: every command becomes searchable in one place, with its shortcut beside it. The shortcut bar, at the bottom, teaches the shortcuts that work in the current context. Register each command once in the registry, so its key, palette row and hint never disagree.

**Pan/zoom, dividers and other widgets: copy from SvelteLib** (https://github.com/RyannDaGreat/SvelteLib, `src/lib/`). This is how the user wants these to work. Clone it, copy the component into the project's library the same way as the kit, and restyle it to these rules.
- Pan and zoom of a canvas, image, graph or map: `PanZoom.svelte` (headless: wheel and trackpad pinch zoom about the pointer, two-finger pan, touch pinch, animated reset and zoom-to-fit, screen/world conversion) with `MiniMap.svelte` (overview with the visible rectangle).
- A zoomable 1-D strip (timeline, waveform, sequence): `HorizontalViewport.svelte`; label regions on a timeline: `AnnotateBar.svelte`.
- Dividers and drag-to-reorder: `SplitView.svelte` / `SplitPane.svelte` (the kit's copies already add whole-square seams), `AxisReorder.svelte`.
- Video: `SyncPlayer.svelte` (synced players) with `ScrubBar.svelte`.
- Look in `src/lib/` for anything else before writing a new widget.

## Glossary

- **Square unit**: the toolbar height, token `--toolbar-height`. Its current value is 40px. That is a default, not a fixed number. Every bar and every control in a bar has this height.
- **Step**: `--toolbar-step` = toolbar height minus line width. Joined squares share their one-pixel edge, so each extra square adds one step.
- **Single stroke**: where two controls meet, there is one one-pixel line, not two.
- **Junction**: a point where lines meet (corner, seam between buttons, divider end).
- **Anchored overlay**: a menu, dropdown list or popover that opens from a control (its trigger) and stays attached to it.

## 1. Square button unit

- Every control has a clear, simple relationship to the configurable square unit. Toolbar controls and dropdowns use whole squares; other controls may use deliberate simple fractions. Do not turn an approximate screenshot ratio into a requirement.
- Icon-only buttons are one square. Use the shared square-button class for all of them.
- Every toolbar button and dropdown spans a whole number of squares. Width for N squares = N x (toolbar height - line width) + line width.
- Derive every chrome size from the unit token (`calc()` from `--toolbar-height` or `--toolbar-step`). Never copy its pixel value. If the unit changes, every bar, button, dropdown and menu must follow it.
- Bars and the controls in them use whole squares. Other sizes may use a simple fraction of the unit (1/2, 1/3, 2/3) when a whole square is too big. Use this only where it helps alignment. It is an option, not a rule.
- Examples from Sparrow: Run spans 3 squares. Query dropdowns span 8 (`--preset-control-width`). Page-size and match-mode dropdowns span 2.
- A prefix label (ROWS, PAGE) is part of its control. It spans whole squares. It is not spare space.
- Labelled buttons, dropdowns and fixed text tabs (SQL, SYSTEM, RUN) round up to whole squares too. (User, 2026-12-18: "why are they not both button width?")
- A control that fills the rest of a resizable pane or bar (a sidebar's namespace dropdown, a search field) takes the free space. The pane edge sets its width, not the grid.
- A control on the window edge keeps its outer border on screen. No negative margin that pushes an edge off the window: its hover outline loses that side.
- Exception: tab-strip tabs (query tabs, Albatross views) are at least `--tab-readable` wide and keep room for their hover tools, so a short name sits left of centre and opening a tab never moves its neighbours.
- Icons are small inside the square. Use the same icon size as the existing buttons (`--icon-size`, `--button-icon-scale`). Never big or chunky.
- Icons come from the bundled Iconify set. No runtime API requests.

## 2. Strict grid

- Rows line up in columns. The eye must read straight down a column.
- No item at a random x position.
- Controls sit next to what they control. Table controls go in the table's own bar, not in a distant toolbar.
- Layouts go border to border. Areas are separated by movable dividers. Wrapping and movable dividers are not defects by themselves.
- Every empty area needs a purpose: it separates groups, keeps text off an edge, or holds space for content that will come (a hint, a count). Remove all other empty space. Dense, quiet and legible.
- Controls stay put. A control never moves because other content grew or shrank. Each bar anchors its control groups to its ends. Only a growing list (tabs) changes size, in the free space between them. It scrolls when the space runs out.
- Controls also stay put when the state changes: switching a tab, view or mode; hover, focus, press or selection; loading, empty, error or result. No bar changes height. No control moves, resizes or changes its label width.
- Dialogs do not jump while the user types. Reserve space for hints.

## 3. Single stroke

- One outer frame. Shared one-pixel dividers. No nested control borders (no box inside a box).
- Neighbouring controls share one border at each seam. Use full borders with one-pixel overlap. This includes wrapped rows. Two one-pixel borders never become two pixels.
- Stacked bars overlap by one line (`margin-top: calc(-1 * var(--line-width))`): bar on bar, and bar on pane, read as one line.
- Dividers are one pixel thin. They may have a larger invisible hit area. Idle dividers stay visible in the normal line colour.
- Hover and focus outline all four edges of the control, shared edges included, accent-filled controls (RUN) too. An L-shaped, horseshoe or notched outline is not enough. Inspect every junction enlarged, including the unhighlighted seam beside an active underline. Only the hovered or focused control goes on top of its neighbours.
- Focus looks the same by mouse or keyboard. Do not use `:focus-visible` (any key press, Shift too, turns it on).
- One edge colour per toolbar. Disabled opacity does not dim borders.
- Active-tab underline: draw it as its own layer, not as the tab's bottom border, so that its ends are square, not diagonal. It fills the whole space between the tab's two side borders and touches each of them. No gap and no notch at either end. Both ends look the same. The side borders keep their own colour to the bottom.
- Search in a menu is a borderless section of that menu, not another framed box.
- Every app-owned menu uses the shared Dropdown. Menu surfaces are opaque. No glass.
- Chamfers and rounding go on controls, dialogs and palettes only. Docked panes keep straight seams.
- Keep justified exceptions: the rounded floating command-palette shell separates it from docked panes; compact inline checkbox groups can have unequal label widths. Neither requires square-grid resizing.
- Full-row highlights meet their containing edges. Do not add an inset stripe or smaller inner focus box. Search clear hover fills the field height; icon-only close controls stay square.

## 4. Anchored overlays

- An anchored overlay is attached to its trigger. Its outer edges align with the trigger's outer edges (or with whole squares from them). It shares one line with the trigger: no gap, no double line, no offset.
- While it is open, the trigger shows its open state. The trigger and the overlay read as one shape. The line where they meet uses the same colour as the rest of that shape's outline. No part of the shared outline is drawn in a different state colour.
- It closes one way (shared Dropdown `closeOnOutside`): press or key outside, Escape, focus leaving.
- It never slides a few pixels to fit the window. That puts it off its trigger. If it does not fit, it flips to another edge-aligned placement: above the trigger, or with right edges aligned. With floating-ui: no `shift()`, window padding above and below only, and `flip` with `fallbackPlacements`.
- Menu rows are half a square. A list's height is a whole number of rows.
- A list the user must scan (namespaces, tables, models) has search: use the shared searchable dropdown.

## 5. Tokens, no magic values

- Every size, space and colour comes from a token in `shared/themes/themes.css`. Do not write bare `px` or colour values in component CSS.
- Core tokens: `--toolbar-height`, `--toolbar-step`, `--line-width`, `--icon-size`, `--space-small/medium/large`, `--font-size-small/normal`, `--tab-readable`, `--tooltip-*`.
- Shared files use only generic `.theme-*` hooks. One theme styles both apps.
- Reuse shared controls. Do not write a new control if a shared one exists.
- Scope each page's stylesheet under that page's root. An unscoped rule such as `.modal .body {display: flex}` changes every dialog in the app.
- Text never touches the edge of its field. Content is centred in its row.

## 6. Typography

- Every text treatment has a reason. Face, size, weight, case, letter spacing, colour and italic each say something (a label, a value, code, a heading, a muted note). If you cannot say what a treatment means, do not use it.
- Same role, same treatment, everywhere in both apps. Do not add a new size or weight for one place.
- Use the type tokens (`--font-size-*`, `--letter-spacing`, theme font families). Never a bare value.
- Faces come from the theme's font tokens (`--font-interface`, `--font-code`). Bundle font files with the app; no font CDN.

## 7. Component families

- Fix the whole family, not only the screenshot case. Check hover, focus, disabled, empty and wrapped states.
- Check both selected and unselected neighbours.
- Check open dropdowns, light and dark mode, and fractional browser zoom.
- Albatross parity: every feature and check covers Sparrow and Albatross.

## 8. Tooltips

- Never repeat what is already on screen (a label, a cell text, a size shown beside it).
- Only for controls whose meaning or shortcut is not visible.
- One to three words. Never a sentence.
- Use `title` or the aria-label of an icon-only `button.theme-control`. `shared/javascript/tooltips.js` shows them. Never rely on the browser's native tooltip.

## 9. Dialogs

- Build from the shared modal. One form, one dimming source.
- No title bar. The title is only the accessible name. Never a monospace title.
- Small dialogs fit their content (`class="fit"`). Choices are square tiles with an icon and a word, in a grid. Equal inter-tile and outer gaps use one token. Half or third units are options, not mandatory values.
- Footer is one row. Cancel or Back at the far left. Actions at the right. Main action last.
- An app's manifest can record a different choice for one dialog, with the user's reason. Follow the manifest there and do not report it as a defect. Example: Sparrow's agent picker has icon-only logo tiles and Cancel at the right, so that Enter cancels and never turns the sandbox off.
- Dialogs that show DTAB are large (wide, about 60vh). Splits use shared one-pixel dividers.
- Escape and an outside click always close. Errors show on top of the modal.
- Use themed shared controls inside, never plain native text boxes or dropdowns.

## 10. Accessibility markup

- Keep it. AI agents that drive the browser use it, and so do screen readers. Sparrow and Albatross are single-user tools, so the agents are the main reason here.
- Give each control a name. Expose its state (for example `aria-pressed`).
- Fix every build warning, accessibility warnings too. No warning filters.

## 11. Themes

- A theme is a whole design, not a recolour. Each has light and dark modes.
- Follow `shared/themes/requirements.md`. It lists the hard rules. Add new user requirements there with a short quote and date.
- Take decisions from reference images you have looked at. Do not style from memory.
- Text stays readable in every theme and mode. No white text on a light surface.

## 12. Restyling an existing app

- Same function in roughly the same place, so its users are not lost.
- Keep every piece of real information (counts, badges, branch numbers, status, timings). Move it if you must; never drop it. Only visual junk goes. Keep an audit table of each item: present, moved, missing.
- Remove the old app's arbitrary limits. Keep a limit only for a hard technical reason (for example, the server rejects larger values), and write the reason beside it.
- Borrow the shared parts: the zoom/pan table grid, draggable split panes and code views.

## How to verify

Many defects break a rule that is already here (single stroke, four-edge outlines). They get through because nobody checked that state. So check every state, not only the default one.

Choose the level first:

- **Mockup**: the user wants to see an idea fast. Build from the shared controls and tokens, look at normal screenshots once, and fix what you see. Say that it is a mockup and is not audited.
- **Perfection**: the user wants it finished. Run the automatic audit below after each round of changes, then do the manual checks. You are done when the audit is clean, or when each remaining item is a recorded user choice or a confirmed judge mistake.

### Automatic audit (perfection level)

Three layers. Each one catches what the layer before it misses.

1. **Measure** (scripts in `checks/`, a few minutes, no judges). A browser script opens every page, menu, dialog and drawer, in light and dark mode. For each visible control it records the box. It checks that the width is N whole squares, that the height is the bar height, and that the box does not change between states. It hovers each bar control by a real pointer path and tests the pixels of all four edges. At rest it tests that each seam between bordered items is exactly one line. It opens each overlay and checks two things: one side edge equals the trigger's, and the overlap is exactly one line. A measured failure is a defect. No discussion needed. After each change, also take before and after screenshots and pixel-diff them; read every changed region. Only the diff catches a lost colour or a label that moved.
2. **Crop farm** (Sonnet judges, about one hour). The same script saves a strip for each control: 4x nearest-neighbour crops of REST, HOVER, FOCUS and PRESSED. Each crop includes half a square of the neighbours, so shared seams show. Reach hover by a real pointer path from outside the bar. The script also saves a 4x crop centred on each junction where three or more line ends meet. Sample at most three members of a repeated family (list rows, cells). Fresh Sonnet subprocesses (`claude -p --model sonnet`) each Read about six strips. Each one replies with JSON defects against a numbered checklist made from this skill. Breaks of sections 1, 3 and 4 (squares, single stroke, overlays) are high severity. Group the defects by owner, component and rule, high first. Compare the total with the previous run to see the trend.
3. **Look yourself.** In each round, open 4x crops of the top-left junctions and of one hovered control. Judges make mistakes, so before you change code for a high item, confirm it with a measurement or a crop of your own.

Give the judges the out-of-scope list: menu rows, grid internals, 1px split handles, tooltips, and every choice recorded in the app's manifest. Keep judge parallelism low (about five). Many parallel judges, together with other agents, hit API rate limits (429) and return nothing. Audit a dev server. Serve users a separate built copy, and update it only after the audit passes.

Usability is a separate check. An agentic user study, in which weak-model participants do real tasks, finds controls that are correct but hard to find.

### Manual checks

Identify the requested implementation target. Other apps are calibration evidence only when the task says so; a demo can itself be the target. Separate observations from inferred causes, ratios and proposed fixes. Later captures can show a different build.

1. Run the relevant build. Check the served asset names. State whether the data is a fixture, a replay or a live Project. Bound startup and selector waits. Capture states independently and record failures, so one missing fixture does not block the rest. Capture normal-size renders and 3x to 4x nearest-neighbour crops. Enlarge saved pixels without moving browser focus; opening a crop tab can close the menu under test. Change the unit token and measure the result; pixels alone do not prove token tracking.
2. Inspect every view, dialog, menu, control state, corner, junction and button seam. Both apps. Both modes.
3. Hover controls on both sides of a shared edge. Move the pointer there along a real path from outside the bar: a jump straight onto a control can miss hover rules on the bar. Leave focus in an adjacent bar and repeat the hover check. Check both ends of every active underline, disabled neighbours, open dropdowns and wrapped rows. Test typing, arrows, Tab, Shift+Tab, Enter, Escape and focus return after a focus-style change.
4. Open every anchored overlay. Check its attachment and the line it shares with its trigger.
5. Switch every tab, view and mode, and go through loading, empty, error and result. Record the bounding box of each control in each state with a script. Unexpected movement or resizing is a defect; user-driven resizing and justified responsive wrapping are not.
6. Look at each empty area and each text style. Name the purpose of each one. Anything with no purpose is a defect. Before you report a defect, read the app's manifest: a recorded user choice is not a defect.
7. Check geometry and pixel colours with a script. Then look at the screenshots yourself. Check columns by pixel crop: items must align down the column.
8. Report fixed, not reproducible and still open separately, with crop paths and exact build identity. A successful build is not visual verification. State whether changes are only in a snapshot, in a worktree, or in the running app. If the task is only to review, change nothing.
9. Keep scripts and crops in `.scratchpad/ui-junctions/`.
