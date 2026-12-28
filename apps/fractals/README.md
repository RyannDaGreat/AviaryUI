# Penguin Fractals

A real-time explorer for 3D fractals, drawn by ray marching distance estimates on the GPU (WebGPU, with WebGL2 as the fallback).

Run it: `npm install`, then `npm run dev` (port 49370) or `npm run build` (writes `../../docs/fractals/`).

## What it does

- Nine fractal kinds: Mandelbulb, Mandelbox, Menger sponge, Sierpinski tetrahedron, Kaleidoscopic IFS, Quaternion Julia, Apollonian gasket, Kleinian (pseudo), Burning Ship 3D. Mandelbulb, Mandelbox, Menger, Sierpinski, KIFS and Burning Ship can be hybridised with a second formula, alternating every N steps or switching after the first N.
- Soft shadows, ambient occlusion, glow, fog, orbit-trap colouring with 12 palettes, 8 lighting presets, depth of field with autofocus, tone mapping.
- Progressive refinement when the view is still; adaptive resolution while it moves.
- Orbit and fly cameras, level horizon, bookmarks with thumbnails, keyframe animation with smooth interpolation.
- Export a still of any size (drawn in tiles) as PNG, or the animation as WebM. Save and open scenes and animations as `.fractal.json`.

## Controls

| Input | Action |
|---|---|
| Drag | Orbit (orbit mode) or turn (fly mode) |
| Right-drag or Shift-drag | Pan |
| Wheel, pinch | Zoom in orbit mode, move forward and back in fly mode |
| W A S D, R F, Q E | Move, up and down, roll (fly mode; Shift is faster) |
| Double-click | Focus on the point under the pointer |
| C | Switch orbit and fly |
| L, Home | Level the horizon, home view |
| K | Add a keyframe at the playhead |
| Space | Play or pause |
| B | Bookmark this view |
| T | Show or hide the timeline |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Ctrl+O, Ctrl+S, Ctrl+Shift+S | Open, save scene, save animation |
| Ctrl+E, Ctrl+Shift+E | Export image, export video |
| Ctrl+K | Command palette |

## Page address options

`?demo=<id>` (bulb, menger, box, tetra, kifs, julia, apollo, klein, ship, flythrough), `theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone|loam`, `tab=fractal|colour|light|camera|render|bookmarks`, `timeline=0`, `export=image|video`, `commands=1`, and view overrides: `eye=x,y,z`, `target=x,y,z`, `mode=orbit|fly`, `lighting=<preset>`, `palette=<key>`, `trap=<key>`, `deMode=<0-3>`, `n.<number>=…`, `pa.<param>=…`, `pb.<param>=…`.

`?bare` (dev server only) shows the renderer with no interface, for shader checks.

## Plain http and secure contexts

WebGPU, the WebCodecs video encoder and the file save picker exist only on https or localhost. On a plain http address (for example a LAN IP) the app says so in the status bar, draws with WebGL2, saves files through a download link, opens them through a file input, and builds the WebM from WebP frames (exact timing, larger files).

## Aviary kit changes

The kit is copied into `src/aviary/`. Changes to the copy:

- `svelte/Modal.svelte`: Escape closes only an open dropdown menu inside the dialog (the capture-phase handler used to close the whole dialog first).
- `svelte/SearchableDropdown.svelte`: new props `searchable` (false: a plain menu with no search field and no input focus, sized from the row height) and `wide` (menu width in whole squares). Used by the Files and Demos menus and by dropdown rows that have few items.

Deviations from the skill: the timeline is its own component (a keyframe track, not a zoomable strip), and the slider rows are app components (`src/ui/Slider.svelte`) because the kit has no slider.
