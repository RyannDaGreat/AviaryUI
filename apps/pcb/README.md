# Penguin Circuit

Schematic capture, board layout, 3D preview, breadboard view and factory files, in one page. Draw a circuit, lay it out on a board, check it, and download the Gerber and drill files, the bill of materials and the placement file.

Run it:

```
npm install
npx vite --host 0.0.0.0 --port <port> --strictPort     # development
npx vite build                                         # writes ../../docs/pcb/
```

Open the page with `?demo=blinker`, `?demo=usbc-mcu`, `?demo=audio-amp` or `?demo=macropad` to load a demo. Other parameters: `view=breadboard|schematic|board|3d|footprints|output`, `dialog=welcome|demos|setup|help`, `palette=1`, `theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone`, `footprint=<id>`, and `debug=1` (exposes `window.__pcb.app` for browser checks).

## Layout of the source

| Folder | What is in it |
|---|---|
| `src/core` | Pure modules that run in Node: project model, symbols, footprints, geometry, netlist and ERC, DRC, copper pours, connectivity, drawing primitives (one source for Gerber, SVG and 3D) |
| `src/route` | Autorouter (maze search on a grid, two or more layers), runs in a Web Worker (`worker.js`) |
| `src/output` | Gerber RS-274X, Excellon drill, zip packages, BOM, placement files, PDF and SVG prints, Gerber read-back check |
| `src/view3d` | three.js board viewer |
| `src/breadboard` | Breadboard model and 3D editor |
| `src/editor` | Editing operations for the schematic, board and footprint views (pure functions) |
| `src/state` | The project store with undo, commands, derived values |
| `src/views`, `src/components` | Svelte views and parts |
| `src/aviary` | The Aviary UI kit, copied from the skill |
| `src/demos` | The four demo projects (JSON) |

## Changes to the Aviary kit copy

- `PanZoom`: new props `wheelMode` (`pan` or `zoom`), `oncontainer` and `onactions`; wheel notches are damped (`WHEEL_NOTCH_DAMPING`).
- `MiniMap`: colours come from tokens; accepts a `children` snippet to draw the world.
- Icon buttons also work on `<a>` (the first control links back to the Penguin Suite).
- Menus can be wider than their trigger (`--menu-width`).

## Notes

- `@tracespace/parser` is installed at 5.0.0-next.0 but the renderer needs the alpha.0 one, so `src/output/gerberCheck.js` imports the parser from the plotter's nested folder. Move it to a bare import when both are on alpha.0.
- `vite.config.js` aliases `node:fs/promises` and `node:path` to `src/lib/nodeStub.js`: `@tracespace/core` imports them to read files from disk, which the browser never does.
- The autorouter is basic and says so in the interface. Push-aside routing is not built.
