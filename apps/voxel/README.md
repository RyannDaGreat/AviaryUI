# Penguin Voxel

An endless voxel sandbox in the browser: seeded terrain with ten biomes, canyons, caves and floating islands, villages,
bridges, towers, ruins and a castle, nine creatures, guns and gadgets, crafting, trading, music and sound made at run time.
Everything is bundled. No servers, no files to download, works over plain http.

Read `DESIGN.md` for the engine layout and the rules of the world.

## Run

```
npm install
npx vite --host 0.0.0.0 --port 49320 --strictPort     # dev
npx vite build                                         # writes ../../docs/voxel
```

URL parameters (for tests and links): `theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone`,
`demo=<id>`, `seed=<text>&mode=survival|creative`, `view=pack|settings|help`, `scripted=1` (drive the game without
pointer lock), `backdrop=off` (still start screen, for UI checks in a software renderer).

## Aviary kit

`src/aviary/` is a copy of the kit from the skill. Changes to the copy (pixel theme, 2026-12-22): `svelte/Dropdown.svelte` and
`SearchableDropdown.svelte` use the `mdi:chevron-down` icon (pixel twin) instead of lucide, `--line-width` and `--space-*` instead of
bare `px`, and a menu height of twelve rows; `javascript/tooltips.js` rounds the tooltip position to whole pixels; `SearchableDropdown.svelte` also takes an optional `filter(items, query)` prop that replaces the fuzzy search (the Demos menu uses the Warp matcher); `javascript/commands.js` lets F1 to F24 shortcuts run while a text field has the focus (those keys never type text); `themes/loam.css`
is a new colour family; the four Futura PT `@font-face` rules in `themes/themes-base.css` are removed (the pixel faces replace them, so the build ships no dead font files). The game adds its own rules in `src/ui/voxel.css`
(a dialog taller than the window scrolls its body and keeps the footer; joined-button rows outside a bar get the bar
height; a menu inside a joined row shares its trigger's edges; the "Penguin Suite" back link is an anchor, so it
is styled like a bar button there because the kit only styles `button.theme-control`). Those rules live in the app, not in the kit copy.

## Pixel theme

`src/ui/pixel.css` is the theme. One art pixel is `--px` (2 px; Settings, Interface size, picks 2 to 6 whole device pixels per art pixel).
Line width, the square (`--toolbar-height`, 20 art pixels), spacing and icon size all derive from it, so the kit's rules
(whole squares, one-line seams, four-edge hover, aligned menus) hold at every size. Faces: Micro 5 for text (crisp at 11 x `--px`),
Jersey 10 for titles (crisp at 56/3 x `--px`), bundled through `@fontsource`. Icons: `src/ui/pixel-icons.json` replaces the app's
`mdi:` icons with pixelarticons twins and two hand-drawn sprites (penguin, drumstick); regenerate it with
`agents/.scratchpad/voxel2/ui/make_assets.py`, which also writes the arrow and hand cursors in `src/ui/cursors/`. Dialogs, cards, HUD
pills and tooltips use a stepped corner (`--frame-notch`) and a lit and shaded row (`--frame-bevel`); bars and bar buttons stay
flat, one line. The `loam` colour family (soil and moss, paper and grass) is the default; the other families still work, flattened.

## Tests

`tests/play.cjs` drives the real game with scripted input: mining, crafting, placing, creatures, guns, the block
simulation, gadgets, crates, sleeping, trading, saving and loading. `tests/ui.cjs` drives the interface: title tiles,
hub link, menus, shortcuts, command palette, settings, help, saving to a file and opening it, and all demos. See the
file headers for the commands.
