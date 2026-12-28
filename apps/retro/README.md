# Penguin Retro

A simulator of old desktop computers. A boot manager starts one of four original systems — **Floe 95** (95-style),
**Floe 98** (98-style), **Pebble System 7** (classic-Mac-style) and **Floe XB** (2000s-style) — each with boot and
startup screens, a window manager, a shell (taskbar and Begin menu, or a global menu bar), and working programs over a
virtual disk that saves to and loads from your computer as one `.pdisk` file. All names, icons, sounds, wallpapers
and music are original.

Run: `npx vite --host 0.0.0.0 --port 49200 --strictPort`. Build: `npx vite build` (writes `../../docs/retro`).

## Layout

| Path | What it is |
|---|---|
| `src/App.svelte` | Outer Aviary chrome: top bar, System / Disk / Demos / View menus, dialogs, scaled monitor |
| `src/chrome/` | Real-computer files (`files.js`), the bundled mdi icon subset (`mdi-subset.json`, from `scripts/mdi-subset.mjs`) |
| `src/aviary/` | Copy of the aviary-ui-style kit (changes below) |
| `src/os/machine.svelte.js` | The machine: phases, disk, window manager, `os.fs`, dialogs. **The program API.** |
| `src/os/vfs.js` | Virtual file system (plain JSON tree), pure path helpers |
| `src/os/skins.js` | The four systems: names, resolutions, shell type, insets |
| `src/os/apps.js` | Program registry |
| `src/os/menus.js` | Menu model and shortcut matching |
| `src/os/settings.js`, `schemes.js`, `wallpapers.js` | Per-system settings, colour schemes, wallpapers |
| `src/os/sfx.js` | Synthesized system sounds |
| `src/os/icons/` | Icon set: `iconUrl(name, size, skin)` |
| `src/os/Screen.svelte`, `Window.svelte` | Screen (phases, overlays) and window frame (move, resize, focus) |
| `src/os/ui/` | Shared period widgets: `retro.css` (the `r-` class vocabulary), PopupMenu, MenuBar, MessageBox, Wallpaper, tooltips |
| `src/skins/<skin>/` | Each skin's Shell, TitleBar and CSS; `skins/index.js` maps skins to them |
| `src/boot/` | Boot manager, boot sequences, shutdown, power-off |
| `src/apps/<program>/` | The programs: explorer (+ FileDialog), jotter, doodle, calc, games (crevasse, toboggan, patience), player (synth + tune format), control (applets), prompt, navigator |
| `src/apps/shared/` | `document.svelte.js` (New/Open/Save/"Save changes?" life cycle), `history.js` (undo/redo) |
| `src/os/screensavers/` | Snowfield, Penguin Flight, Aurora Lines, Marquee |
| `src/content/` | Factory disk (`factory.js`): documents, painted pictures (`pictures.js`), tunes (`tunes.js`), offline web (`web.js`); the outer Demos (`demos.js`) |
| `src/fonts/` | Original pixel fonts (built by `scripts/build-fonts.mjs` from `scripts/font-glyphs.mjs`) |

## Programs

| Program | Pebble name | Opens | What it does |
|---|---|---|---|
| Explorer | Finder | folders | Back/Forward/Up, address bar, folder tree, 4 views, sort, rename, cut/copy/paste, drag and drop, bin; spatial windows on Pebble; task pane on XB |
| Jotter | ScribbleText | .txt .htm .tune | Text editor: undo/redo, find/replace, time stamp, word wrap, fonts, status bar |
| Doodle | PebblePaint | pictures | Paint program: 16 tools, selections, zoom, colours / one-bit patterns, image transforms, set as wallpaper, export |
| Calculator | | | Standard and scientific, memory, keyboard |
| Crevasse, Toboggan, Patience | | | Minesweeper-like, downhill slider, Klondike |
| Tune Player | | .tune | Synthesized songs (plain-text tracker scores), visualizer, playlist |
| Control Panel | Control Panels | | Display (wallpaper, screensaver, colour schemes, resolution), Desktop Pattern editor (Pebble), Sounds, Date & Time, Users, System |
| Floe Prompt | (not on Pebble) | | Text-mode shell: DIR, CD, TYPE, COPY, MOVE, TREE, COLOR, PENGUIN... |
| Waddle Navigator | | .htm | Browser for the offline web in /Web: favorites, search, a guestbook you can sign |

## Program API

A program is a Svelte component in `src/apps/<name>/`, registered in `src/os/apps.js`. It gets two props:

- `win` — its window (reactive; **read only**: change it with `os.patch(win, {...})`). `win.args` holds launch
  arguments; `win.args.path` is the file to open, if any.
- `os` — the machine. What programs use:

| Call | Does |
|---|---|
| `os.fs.read(path)` / `readText` / `exists` / `list(dir)` | Read the virtual disk (paths like `/Documents/a.txt`) |
| `os.fs.write(path, data)` / `mkdir(dir, name)` / `rename` / `move` / `copy` / `remove` (to bin) / `restore` / `emptyBin` / `destroy` | Change it; methods throw `Error`s with messages fit for `os.alert` |
| `os.fs.display(path)` | The path as the system shows it (`C:\Documents\a.txt`, `Pebble HD:Documents:a.txt`) |
| `os.open(path)` / `os.launch(appId, args)` | Open a file with its program / start a program |
| `os.close(win.id)` | Close the window. Set `os.patch(win, {beforeClose: async () => boolean})` to ask "Save changes?" first |
| `os.setTitle(win, text)` / `os.setStatus(win, text)` | Title bar / status text |
| `os.setMenus(win, menus)` | The window's menus (see `menus.js`); call from an `$effect`. Shortcuts in menus work as keys automatically |
| `await os.alert({title, message, icon, buttons, owner: win})` | Message box; resolves with the button index |
| `await os.pickFile({mode: "open"\|"save", types: ["text"], dir, name, owner: win})` | File dialog; resolves with a path or null |
| `os.openMenu(items, x, y)` | Context menu at screen coordinates (`os.toScreen(event.clientX, event.clientY)`) |
| `os.sound(name)` | System sound (`sfx.js` names) |
| `os.icon(name, size)` | Icon URL for the running skin |
| `os.skin`, `os.def`, `os.settings`, `os.now`, `os.screenSize`, `os.workArea` | State to read |

Rules for programs:

- Markup uses the `r-` classes from `src/os/ui/retro.css` (`.r-btn`, `.r-field`, `.r-list`, `.r-tabs`…); skins restyle
  them, so one program looks right on every system. Colours come from the `--r-*` tokens.
- Component CSS names its period pixel metrics once as custom properties at the component root (`--pad: 8px`) and uses
  `var()` everywhere else.
- Tooltips inside the simulated systems use `data-tip="…"` (OsTooltip), never `title`.
- Svelte 5.63: no `class:` directives (use `class={["a", {b: cond}]}`), no `use:` actions (use `{@attach}`), no
  `{@const}` (use declaration tags: `{const x = $derived(…)}`). The build must stay warning-free.
- `npx vite build` must print no warnings.

## Changes to the kit copy (`src/aviary/`)

- `svelte/Dropdown.svelte`: `actions` prop (an action menu: runs `onchange`, keeps no selected row) and `menuWidth`
  prop (a menu wider than its trigger, in whole squares, left edges aligned) — for the outer System / Disk / Demos / View
  menus, whose rows are longer than a 2–3 square trigger. `class:` directives rewritten as `class={[...]}` (Svelte 5.63
  deprecates them and the build must have no warnings).
- `svelte/Modal.svelte`, `svelte/Ask.svelte`: `use:squares` → `{@attach snapSquares(...)}` (Svelte 5.63 deprecates
  actions); Ask's answer buttons are now whole squares too, like the Modal's own footer buttons.
- `bar/squares.js`: adds `snapSquares(options)`, the attachment form of `squares`.
- `main.js` registers only the mdi icons the chrome uses (`chrome/mdi-subset.json`), not the whole set (3 MB).
