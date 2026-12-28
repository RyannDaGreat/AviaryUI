# Aviary checks

Deterministic checks, no AI judges. Run them from the project folder (they use the project's `puppeteer`) against a dev server.
Python needs `pillow`, `numpy`, `scipy`, `fire`.

A states file lists what to open: `[{"id": "main", "url": "/page", "open": "<selector to click first>", "scope": "dialog[open]"}]`.
`../gallery/states.json` is the one for the kit gallery.

| Command | Finds |
|---|---|
| `node hover_capture.cjs <url> <states.json> <dir>` then `python3 hover_check.py <dir>` | hover outline missing an edge; seams that are not one line; bar controls not whole squares |
| `node dropalign.cjs <url> <states.json> [width]` | menus not on their trigger's edge (run at 1600 and at a narrow width) |
| `node shots.cjs <url> <states.json> <dir>` twice, then `python3 pixdiff.py <before> <after> <out>` | every pixel region that changed; open each with `pair.py` and look |

The first two prove the rules; the pixel diff catches what they cannot (a lost accent colour, a label that moved). Look at
every changed region before you accept a change.
