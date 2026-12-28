# Penguin Code

A code editor that runs entirely in the browser. Monaco editor, a virtual file system kept in the browser (IndexedDB), a
real local folder through the File System Access API, an integrated terminal (JavaScript, TypeScript and Python through
Pyodide), a live preview of HTML pages, a Markdown preview, search and replace, diff, command palette.

- Dev: `npx vite --host 0.0.0.0 --port 49160 --strictPort` (port 49160).
- Build: `npx vite build` writes `../../docs/code` (static, relative paths, `base: './'`, no network at run time).
- URL parameters: `?demo=<welcome|penguin-dash|field-notes|krill-census|language-tour>`, `?theme=dark|light`, `?family=nocturne|whiteboard|graphite|tide|sandstone`.

## Layout of `src/`

| Folder | What |
|---|---|
| `aviary/` | the Aviary UI kit, copied in (see "Kit changes") |
| `lib/` | state and pure helpers: `vfs`, `paths`, `tree`, `search`, `workspace`, `layout`, `commands`, `app-commands`, `menus`, `file-ops`, `disk`, `settings`, `theme`, `ui`, `notify` |
| `lib/editor/` | Monaco setup, languages, themes, models and dirty buffers, problems |
| `lib/terminal/` | the shell, its parser, the xterm view |
| `lib/runtime/` | JavaScript and Python (Pyodide) runtimes, each in a worker |
| `lib/preview/` | sandboxed live preview: one self-contained srcdoc, import map of data URLs, in-frame runtime |
| `lib/markdown/` | Markdown preview (marked + DOMPurify) |
| `components/` | the app shell: bars, explorer, editor groups, panel, palette, dialogs |
| `demos/` | the demo projects (each its own lazy chunk) |
| `dev/` | dev-only harness pages for the terminal and the demos (not in the build) |

`vite-pyodide.js` copies Pyodide into the build. `vite-icons.js` serves the Material Design Icons collection in dev and only the
icons the source mentions in the build (the full collection was 3.4 MB of the main chunk, the subset is small).

## Kit changes (record, per the skill)

- `aviary/svelte/Dropdown.svelte`: rows can carry `checked` (a check column, used by the View menu toggles), `divider` (a group line
  before the row) and `hint` (the shortcut, right aligned); a `menuSquares` prop sets the menu's width in whole squares
  independently of the trigger (menus are wider than the 2-square File/Edit buttons).
- Penguin-specific tokens in `src/app.css` (syntax hue palette, modified/added/error inks, tree indent) are defined once for
  light and dark and used instead of bare colours.
- Svelte is pinned to 5.61.0: later versions warn about the kit's `class:` and `use:` directives.

## Deviations from the skill (with the reason)

- `ContextMenu.svelte` (explorer right click) is not an anchored Dropdown: a context menu opens at the pointer, not at a
  trigger. It uses the kit's menu look (opaque, half-square rows, one line) and flips at the window edges.
- Status-bar and top-bar items that do not fit are dropped by media queries at fixed viewport widths (a media query cannot
  read a custom property). Each is reachable by the palette or a shortcut.
- The Tide theme draws bars on a gradient; the automatic seam check reads its low-contrast seams as missing (see the report).
