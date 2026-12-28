# Penguin Retro: report

A static Vite + Svelte 5 app for running friendly team retrospectives on sticky notes. Everything runs in the browser. Nothing is sent anywhere, there are no payments and no accounts, and no CDN or web fonts are used. Fonts are the system stack and every icon and the penguin logo are inline SVG drawn for this app.

Build: `npx vite build` writes to `./dist` with `base: './'`. It finishes with no warnings. Asset URLs in `dist/index.html` are relative (`./assets/...`).

## What the app does

- **Start screen.** It shows four demo boards, six blank templates, "Open a file…", "Resume draft" (when an automatic draft exists) and "Continue" (when a board is already open). A saved file can also be dropped anywhere on the page.
- **Board.** Columns hold sticky notes.
  - Add a note in a column's box (Enter adds, Shift+Enter inserts a newline).
  - Double-click, F2 or Enter edits a note. Enter saves, Escape cancels.
  - Vote with ▲ and take a vote back with −.
  - Drag notes between columns, with a drop marker and highlighted column. They can also be moved with Alt+arrows or the note's "…" menu.
  - Mark notes as discussed.
  - Turn a note into an action item.
  - Delete notes.
  - Double-click a column title to rename it.
- **Phases.** Write → Vote → Discuss → Closed.
  - Voting is only allowed in Vote and Discuss. Closed locks adding, editing and voting. Each refusal shows a message that says why.
  - Each board has a total pool of vote dots ("7 / 30 votes left"). The pool is configurable.
- **Timer.** Start/pause, +1 minute, reset and presets of 1, 3, 5, 10 or 15 minutes. It shows a toast when time is up and beeps if audio is available.
- **Action items panel.** Each item has text, an owner and a done checkbox. Items can be added, edited and deleted.
- **Summary view.** It shows counters, an SVG bar chart of notes and votes per column, the top-voted notes, the action items, and a Markdown export that can be copied or downloaded. A print stylesheet is included.
- **Settings.** Subtitle, vote budget, your name, and columns (rename, hint, colour, reorder, add up to 8, delete).
- **Light and dark theme.** The preference is remembered.
- **Undo/redo.** It covers every edit to the board: notes, votes, moves, phases, action items, column and settings changes, and the title. The history is 200 steps deep and resets when a different board is loaded.
- **Keyboard.**
  - Ctrl/⌘+Z undo.
  - Ctrl/⌘+Shift+Z or Ctrl/⌘+Y redo.
  - Ctrl/⌘+S save (Shift for Save as).
  - Ctrl/⌘+O open.
  - Ctrl/⌘+E download Markdown.
  - N or 1–9 focus a column's add box.
  - P and Shift+P step the phase.
  - T timer.
  - G summary.
  - A action panel.
  - S sort by votes.
  - ? help.
  - On a focused note: arrows, Enter/F2, +/−, D, Alt+arrows, Delete.
  - Inside a text field, Ctrl+Z is the browser's own text undo. If the field is empty it falls through to the board undo.
- **Penguin Suite.** The top-left link is labelled "Penguin Suite" and has `href="../../"`.

### Saving and loading

- **File System Access API available** (secure contexts such as https or localhost): Save writes to the same chosen file, Save as asks for a new one, and Open uses the picker.
- **Otherwise** (including plain http from a LAN IP): Save downloads `<title>.penguinretro.json`, and Open uses a hidden file input. Dropping a file also works.
- If the picker throws an unexpected error, the board is downloaded instead and a toast says so. A cancelled dialog is silent, because the user chose that.
- Files are validated and sanitised on load (size limit, schema, column ids, unknown fields dropped). A bad file shows an error toast and the open board is kept.
- The board is also kept as an automatic draft in `localStorage`. If storage is blocked, a warning toast says so once. A "this page is unsaved" dot and a `beforeunload` warning protect unsaved work.

### Plain http / LAN access

On a non-secure origin the browser removes `showSaveFilePicker` and the async clipboard API. The app detects this and:

- shows a dismissible banner: "Plain http page (not a secure context). The file picker and clipboard need https, so Save downloads a file and Open uses a file chooser";
- falls back to download and file input;
- tries `execCommand('copy')` for the Markdown copy, and if that fails switches to the Summary view with a message telling the user to select the text and press Ctrl+C;
- explains all of this again in the Help dialog.

## The demos (all original, invented content)

1. **Sprint 42 · Iceberg Inventory.** Start / Stop / Continue, 14 notes, 23 of 30 votes cast, 4 action items. Starts in the Vote phase.
2. **Colony Launch Post-mortem.** Mad / Sad / Glad, 15 notes, sorted by votes, some already discussed, 5 action items. Starts in the Discuss phase.
3. **Ice-Floe Expedition.** Tailwind / Anchors / Cracks / Destination (4 columns), 14 notes, no votes yet. Starts in the Write phase, so it shows the voting gate.
4. **Hatchery Offsite · 4 Ls.** Liked / Learned / Lacked / Longed for (4 columns), 13 notes, 28 of 32 votes cast, 2 action items.

They open from the Demos menu or the start screen. Nothing is saved unless the user saves. Opening a demo over unsaved work asks first.

## What was tested

`tests/e2e.mjs` drives the built `dist/` with Puppeteer. Chrome is headless with `--no-sandbox`, plus `--use-angle=swiftshader --enable-unsafe-swiftshader` (the app doesn't use WebGL, but the flags are on anyway). It uses one browser and closes it at the end. The app is served by `vite preview` on port 49580 and reached through the machine's LAN IP (`http://<lan-ip>:49580/`), which is a non-secure context. The final run had **124 checks passing, 0 failing**, with no console errors or uncaught page errors.

Covered:

- **Plain-http start screen.** Not a secure context, the notice shows, there's no File System Access API, the Penguin Suite link goes to `../../`, and the File menu text is right.
- **All 4 demos.** Each is opened (the first from its start tile, the others from the Demos menu) and checked for title, column count, note count, phase and action items. Each one's Summary view renders the chart and the Markdown export.
- **New-board templates.** Opening a template over a dirty board gives the confirm dialog; the 4 Ls board starts empty.
- **Editing tools.**
  - Adding notes, double-click editing, and the Enter-to-edit, Escape-to-cancel and keyboard focus return.
  - Voting: gated in Write, works in Vote, unvote, +/− keys, and the budget count.
  - Undo and redo through the buttons and through Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y.
  - Mouse drag-and-drop between columns (checked mid-drag and after the drop), undo of the move, Alt+arrow moves, Delete and undo of the delete.
  - The card menu, making an action item, adding, completing, assigning and deleting action items, and the A shortcut.
  - Column rename by double-click, and Settings (add column, budget, Escape to close, undo of settings changes).
  - P and Shift+P phase stepping, discussed ticks, and the Closed phase locking the board with a message.
  - Timer: start, pause, +1 minute. Sort-by-votes, and the shortcuts N and 1–9.
  - Summary on G, copy Markdown (with its outcome message), Markdown download, the Help dialog on ?, and the dark theme.
- **Save and load over plain http.**
  - Ctrl+S downloads a valid JSON file. The saved file is validated for its content, and the dirty marker clears.
  - Ctrl+O with the file chooser reloads it. Undo history resets and the file name is shown.
  - Two invalid files (valid JSON of the wrong shape, and non-JSON) each give an error toast and the board survives.
  - Dropping a file onto the page opens it.
  - After a reload the draft can be resumed.
- **File System Access path.** On `localhost` (a secure context) a mocked `showSaveFilePicker` / `showOpenFilePicker` checks that Save writes through the handle, a second Save reuses it without prompting, and Open reads back through it. The real pickers can't be driven headless.
- **Subfolder.** The built files are served under `/apps/retro/penguin/` through request interception. The app renders, no asset is missing, and the Suite link resolves to `/apps/`.
- **Narrow viewport (420px).** There is no sideways page scroll.
- **Screenshots.** I looked at them in `tests/shots/` and fixed what they showed. Examples: clipped action-item text, an unreadable penguin in dark mode, a crowded 4-column layout beside the sidebar, a sticky header that ate most of a phone screen, and a stack of repeated toasts. They also exposed a real bug: after an undo, focus jumped into a column's add box.

The tests didn't open real file pickers, and I did not run them in Firefox or Safari.

## Known gaps

- **Single-user.** There is no real-time collaboration. The vote budget is a total for the board, and authorship is just the name typed into Settings.
- **Touch dragging.** Touch devices have no drag-and-drop for notes, so moving a note uses the "…" menu instead. Drag is mouse and pen only.
- **Drag auto-scroll.** Dragging doesn't auto-scroll the board horizontally when it overflows.
- **Browsers without the picker.** In browsers without the File System Access API, "Save" always downloads a new file, which the browser may rename (e.g. "(1)").
- **Clipboard fallback.** Copying Markdown relies on a deprecated fallback on http. Where even that fails, the user copies by hand.
- **Draft storage.** The draft is a single slot, shared by every tab of the same origin.
- **Not tested.** Screen readers and non-Chromium browsers.

## Design choices

- **Arctic, calm, a little playful.**
  - Pale ice-blue background and navy ink, with a penguin-beak orange as the only strong accent (primary buttons, selected phase, vote total). It reads as "friendly team ritual" rather than a corporate dashboard, and the contrast stays high.
  - The eight column colours (green, red, blue, orange, violet, teal, gold, pink) are muted and also paired with column titles, so colour is never the only cue.
- **Phase bar as the app's spine.**
  - A retro has a natural order, and showing it as a four-step segmented control in the header makes the app's state obvious.
  - It is soft-gating: rules (vote only in Vote, locked when Closed) come with a clear message and can be undone, instead of silently disabling controls.
- **Sticky notes as cards.** A coloured left edge matches the column. The avatar chip shows initials from the author's name. The vote pill is the one rounded, bordered control on a note so it is easy to find. Tool buttons stay small and quiet until hovered.
- **Everything lives on one board screen.** Columns on the left, action items in a collapsible sidebar on the right, and the header carrying title, phase, vote budget and timer. Nothing needs a modal except settings, help and confirmations. Under 900px the sidebar drops below the board, and under 700px columns stack, so the phone layout is a simple vertical list.
- **Menus instead of a crowded toolbar.** File, Demos and View hold the occasional commands and show their shortcuts. The frequent ones (undo/redo, phase, timer, summary) stay on the bar.
- **Honest about the environment.** A single dismissible banner states what plain http changes and what the app does instead. Every refused action, failed load or fallback produces a toast, so nothing fails silently.
- **Own the data.** The saved file is plain, human-readable JSON with a version number, and Markdown export is a first-class action, so the retro's outcome can be pasted into a wiki or issue tracker.
- **Dark theme.** Offered because retros are often projected, and the preference is remembered.
- **Respect for motion.** Animations are tiny, and `prefers-reduced-motion` turns them off.
