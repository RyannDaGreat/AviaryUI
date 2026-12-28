# Penguin Code — report

Penguin Code is a small in-browser code playground. You edit a multi-file HTML/CSS/JS project and see it run live in a sandboxed preview, with a console underneath. It is a static site built with Vite and Svelte 5. `vite.config.js` sets `base: './'` and builds to `./dist`. Everything is bundled: no CDN, no web fonts, no network calls at runtime.

## What the app does

- **Editor**
  - Tabs for each project file. Add with `+` or Alt+N, rename with F2 or a double-click, delete with the × (asks first).
  - Syntax highlighting for HTML (with embedded `<script>` and `<style>`), CSS, JS and JSON. It is a hand-written highlighter drawn under a transparent textarea.
  - Line numbers, current-line highlight, 2-space indent, Tab and Shift+Tab on selections, and auto-indent that keeps or deepens indentation.
  - Auto-closing and skip-over for brackets and quotes, and wrap-selection on an opening bracket or quote.
  - Alt+↑/↓ moves lines, Ctrl+D duplicates a line, Ctrl+/ toggles a comment (`//`, `/* */` or `<!-- -->` by file type), Ctrl+G goes to a line.
  - Find, replace and replace-all with match case, regex, a match counter and inline match highlighting.
- **Undo/redo**
  - One history covers typing (coalesced per pause), editor commands, find/replace, file add/rename/delete, project rename, and loading a demo or project.
  - Loading a demo is therefore reversible with Ctrl+Z.
  - Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) work, as do toolbar buttons and the Edit menu.
- **Live preview**
  - The project is inlined into one document and shown in `<iframe sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock">`. It has no same-origin access, so it cannot touch the app's storage.
  - Auto-run is debounced and can be switched off. Ctrl+Enter runs on demand. A width switcher offers full, tablet and phone.
  - Console panel: `console.*`, uncaught errors with `file:line`, and unhandled rejections are forwarded to it. It has error and warning badges, and a REPL line that evaluates JS inside the preview.
- **Command palette** (Ctrl+Shift+P or F1) lists every action with its shortcut. The keyboard shortcut sheet is under `?`, and all shortcuts also appear in the menus.
- **Other**
  - Light and dark themes.
  - Side-by-side or stacked layout, with a draggable splitter that also works from the keyboard. Stacked layout is forced on phone widths.
  - Font zoom.
  - The draft, settings and layout persist in `localStorage`.
  - Files can be dropped onto the page.
- **Save and load** (File menu)
  - Project files are `*.penguin.json`.
  - Save (Ctrl+S), Save As, Open project (Ctrl+O), Import files (adds .html/.css/.js/.json/.md/.txt/.svg as tabs), Export as a single HTML page, and Download the current file.
  - **Direct access:** where the File System Access API exists *and* the page is a secure context, Save writes to the chosen file and later saves reuse the handle without asking again.
  - **Fallback:** otherwise Save is a download link (a Blob with `<a download>`) and Open is an `<input type=file>`.
  - **Insecure http (a LAN IP):** the app detects `isSecureContext === false` and tells the user in three places: a dismissible banner, the start screen, and a status-bar chip that shows an explanation when clicked. The message says that direct saving needs https:// or http://localhost, and what Save and Open do instead.
  - Cancelled pickers are reported ("Save cancelled"). Failures show a toast. If a direct write fails, it falls back to a download and says so. Invalid project files give an error message.
  - Nothing is silent. No crypto or clipboard APIs are used, so the app has no other secure-context dependency.
- **"Penguin Suite"**: a link in the top-right of the header, `href="../../"`.
- **Not in the app**: no payments, accounts or passwords. All names, art and demo content are original.

## Demos

All five are real multi-file projects, bundled as raw text from `src/demos/*`. They can be opened from the Demos menu or the start-screen cards, or with Alt+Shift+1…5.

1. **Aurora Flow**: canvas flow-field with thousands of glowing particles, seeded value noise, sliders for count, speed, turbulence, hue and trail fade, mouse repulsion, and pause, clear and reseed.
2. **Fish Dash**: canvas arcade game with a penguin drawn from paths. Inertial movement, falling fish, golden fish and icicles, levels, lives, high score, pause, touch buttons, and keyboard play (←/→, A/D, P).
3. **Task Board**: kanban with drag and drop and arrow buttons, add, inline edit, delete, tag and text filters, progress bar and clear-done.
4. **Chart Studio**: hand-written SVG bar, line and donut charts, deterministic seeded datasets with noise, tooltips, legend toggles, stats cards and a sortable table.
5. **Synth Keys**: WebAudio piano playable by mouse or computer keys, waveform and ADSR controls, an oscilloscope, and a 16-step drum sequencer.

## What I tested

All tests drive the app with Puppeteer, headless, `--no-sandbox` plus the swiftshader flags, one browser at a time. They are in `tests/`:

- `tests/e2e-ui.mjs`, 92 checks:
  - Start screen and the Suite link.
  - All five demos, each driven through its own controls. This includes real key presses in Fish Dash, a synthetic drag-drop in Task Board, chart-type switching, a sortable table, and starting the sequencer in Synth Keys.
  - Editing and shortcuts, undo/redo, find/replace with regex and case modes, file add/rename/delete with undo, the menus, the palette, the shortcut sheet, theme and layout toggles, splitter drag, the console, and draft persistence across reload.
- `tests/e2e-io.mjs`, 49 checks:
  - **Direct file access:** an in-memory stub of `showSaveFilePicker` and `showOpenFilePicker`. Real native pickers cannot be driven headless. The stub covers save, handle reuse, Save As, user-cancel, write failure with download fallback, open, invalid and malformed JSON, import, name clashes, unsupported types, and export.
  - **Download and file-input fallback:** a real browser download captured via CDP, a real `<input type=file>` driven through `waitForFileChooser`, drag-and-drop, and "download current file".
  - **Plain http over the machine's LAN IP:** `isSecureContext` is false and `showSaveFilePicker` is undefined. The test checks the banner and messages, and that save and open work through download and file input.
- `tests/dist-test.mjs`, 9 checks:
  - The production build is served from `/hub/apps/penguin-code/`.
  - Demos run, the Suite link resolves to `/hub/`, and there are no external requests or errors.
  - A 390px phone viewport has a usable preview height and no horizontal overflow.
- I looked at the screenshots in `tests/shots/` and fixed what I found. A first pass showed:
  - Opened projects landed scrolled to the end.
  - A glyph with no font rendered as a box.
  - Toasts covered the console input.
  - The preview was too short on phones.
- During testing I also found and fixed a stale-selection bug, a test race, and a `beforeunload` prompt that blocked leaving through the Suite link.
- Final state: all three suites pass and `npx vite build` completes with **no warnings**. The dev server on port 49650 was stopped afterwards.

## Known gaps

- Highlighting is regex-based, not a full parser. Edge cases such as JS regex literals after `)` or nested template literals can colour wrongly. The text is always correct.
- Single textarea editor: no multi-cursor, no code folding, no autocomplete, no word wrap. Very large files (>1 MB) will feel slow because the whole file is re-highlighted.
- The undo history stores whole-project snapshots (capped at 300). That is fine for small projects but heavy for big ones.
- Projects are flat: no folders, and only text files. There are no image or binary assets.
- The preview iframe is sandboxed without same-origin, so a page that uses `localStorage`, cookies or `fetch` to its own origin will throw. This is intentional, and the demos avoid those.
- Native file pickers cannot be driven headless, so the real File System Access API was tested with a stub. The feature-detection and fallback paths use real browser behaviour.
- Firefox and Safari have no File System Access API, so they use the download/upload path. They were not run in my tests, since only Chromium was available.
- The page-leave warning only appears if browser storage is unavailable, because the draft is autosaved. Unsaved work is restored on return, but it is not written to disk until you Save.

## Design choices

- **Dark "arctic night" palette with an ice-blue accent.** The theme suits a penguin brand and a code tool, and keeps contrast high around the editor. A light theme is one click away, using the same CSS variables.
- **Familiar editor layout.** Menu bar, file tabs, editor on the left, preview and console on the right, and a blue status bar with cursor position, save state and storage mode. People who have used other code editors can find things immediately. The top bar keeps "Penguin Suite" visible as a clear way back to the hub.
- **Tabs instead of a file tree.** Projects are small and flat, so tabs save horizontal space and make switching one click.
- **Start screen with big demo cards.** The first thing a new user sees is something to run. Each card has a gradient and an icon, a one-line description and tags. The status footer on that screen also shows the storage mode, so the http limitation is visible from the start.
- **One action registry.** Menus, the palette, the shortcut sheet and the keyboard handler all read from `actions.js`. Every action has the same label and shortcut everywhere, and adding an action needs only one edit.
- **Custom modals and toasts instead of `alert`/`prompt`.** They are styled to match, keyboard-friendly, testable and never block the page. Destructive actions are undoable, so most need no confirmation.
- **System fonts only.** Mono and UI stacks are listed in CSS, so there is nothing to load and no layout shift.
- **Responsive by default.** Below 820px the layout stacks. The console starts collapsed on phones to leave room for the preview, and non-essential status items hide.
