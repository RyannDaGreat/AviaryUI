// Editor settings that outlive the sprite and map editors themselves (the shell re-creates an editor on every tab switch):
// tools, colours, sizes, toggles, the brush, the clipboards and the map's viewport. Not part of the cart; not saved.

export const spritePrefs = $state({
  tool: "pencil",  // pencil | line | rect | rectf | ellipse | ellipsef | fill | pick | select
  colourA: 7,  // left button
  colourB: 0,  // right button
  size: 1,  // edit 1x1, 2x2 or 4x4 tiles
  grid: true,
  clipboard: null,  // {data: Uint8Array, w, h} in pixels
});

export const mapPrefs = $state({
  tool: "pencil",  // pencil | rect | fill | pick | erase | select
  grid: false,
  screens: true,  // the 20x15-cell screen guide
  flag: -1,  // highlight cells whose tile has this flag; -1 = none
  brush: {w: 1, h: 1, data: Uint8Array.of(1), sheet: {x: 1, y: 0, w: 1, h: 1}, sprite: 1},  // tile numbers row-major; sheet: its block on the sheet (null when picked off the map); sprite: app.selectedSprite when it was set
  clipboard: null,  // {data: Uint8Array, w, h} in cells
  viewport: null,  // {zoom, panX, panY}, restored when the map tab opens again; null = zoom to fit
});
