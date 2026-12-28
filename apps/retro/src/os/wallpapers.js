/*
  Built-in wallpapers, all generated at runtime (no image files). A wallpaper setting is
  `os.settings.wallpaper = {id, mode: "center"|"tile"|"stretch", image?, bits?, fg?, bg?}` (see settings.js).

  WALLPAPERS entries: {id, name, skins?, kind}. kind:
    "color"    a plain colour: `color`, or the desktop colour (var(--r-desktop)) when it has none
    "pattern"  a small tile, always tiled (Floe tiles 1:1; Pebble 8 x 8 one-bit patterns drawn 2 px per bit)
    "image"    a picture, painted at the size it shows (so it stays crisp); mode centres, tiles or stretches it
  Special ids: "none" (plain desktop colour), "image" (the picture file at `image`, read from the virtual disk) and
  "pebble-custom" (a Pebble pattern from the setting's own `bits`, `fg`, `bg`: the pattern editor's result).

  wallpaperLayer() turns a setting into CSS for Wallpaper.svelte; drawWallpaperPreview() paints a small preview of
  any setting for the control panel.
*/
import {mapToCanvas} from "./icons/pixel.js";
import {
  FLOE_TILES, floeTileMap, paintIceShelf, paintAurora, paintIceberg,
  paintGlacierBay, paintAuroraNight, paintEmperorDawn, paintBlueIce, paintPebbleBeach,
} from "./wallpaper-art.js";

const FLOE = ["floe95", "floe98"];
const PEBBLE_BIT_PX = 2;                       // screen pixels per pattern bit (the brief's 2 px-scaled tiles)
const FLOE_PICTURE = {w: 640, h: 480};         // a centred or tiled Floe picture keeps the period's 640 x 480 size
const PICTURE_TYPE = {dither: "image/png", photo: "image/jpeg"};  // dithered art stays exact; XB photos compress well
const PHOTO_QUALITY = 0.92;

/**
 * Classic 8 x 8 one-bit desktop patterns: 64 "0"/"1" characters, row by row, "1" in the foreground colour.
 * The control panel's pattern editor starts from these.
 */
export const PEBBLE_PATTERNS = {
  "pebble-dither": {name: "Pebble Grey", fg: "#5d5d6e", bg: "#9a9aab", bits: "1010101001010101101010100101010110101010010101011010101001010101"},
  "pebble-diagonal": {name: "Diagonal", fg: "#000000", bg: "#ffffff", bits: "1000100001000100001000100001000110001000010001000010001000010001"},
  "pebble-pebbles": {name: "Pebbles", fg: "#55556a", bg: "#c8c8d4", bits: "0000000000111000011111000111110000111000000000000000001100000011"},
  "pebble-fish": {name: "Tiny Fish", fg: "#1d3f8a", bg: "#a8c8f0", bits: "0000000000011100101111100111101010111110000111000000000000000000"},
  "pebble-waves": {name: "Waves", fg: "#2a4f9a", bg: "#ffffff", bits: "0000000000011000001001001100001100000000000000000000000000000000"},
  "pebble-ice": {name: "Ice", fg: "#3a6ea5", bg: "#cfe6ff", bits: "0001000001010100001110001111111000111000010101000001000000000000"},
  "pebble-bricks": {name: "Bricks", fg: "#7a3020", bg: "#d8a080", bits: "1111111110000000100000001000000011111111000010000000100000001000"},
  "pebble-stripes": {name: "Stripes", fg: "#404040", bg: "#e0e0e0", bits: "1111000011100001110000111000011100001111000111100011110001111000"},
};

const PICTURES = {
  "floe-shelf": {paint: paintIceShelf, type: "dither"},
  "floe-aurora": {paint: paintAurora, type: "dither"},
  "floe-iceberg": {paint: paintIceberg, type: "dither"},
  "xb-glacier-bay": {paint: paintGlacierBay, type: "photo"},
  "xb-aurora-night": {paint: paintAuroraNight, type: "photo"},
  "xb-emperor-dawn": {paint: paintEmperorDawn, type: "photo"},
  "xb-blue-ice": {paint: paintBlueIce, type: "photo"},
  "xb-pebble-beach": {paint: paintPebbleBeach, type: "photo"},
};

export const WALLPAPERS = [
  {id: "none", name: "(None)", kind: "color"},
  {id: "floe-teal", name: "Teal", skins: FLOE, kind: "color", color: "#008080"},
  {id: "floe-bricks", name: "Bricks", skins: FLOE, kind: "pattern"},
  {id: "floe-waves", name: "Waves", skins: FLOE, kind: "pattern"},
  {id: "floe-cracks", name: "Ice Cracks", skins: FLOE, kind: "pattern"},
  {id: "floe-snowflakes", name: "Snowflakes", skins: FLOE, kind: "pattern"},
  {id: "floe-scales", name: "Fish Scales", skins: FLOE, kind: "pattern"},
  {id: "floe-penguins", name: "Penguin Party", skins: FLOE, kind: "pattern"},
  {id: "floe-shelf", name: "Ice Shelf", skins: FLOE, kind: "image"},
  {id: "floe-aurora", name: "Aurora", skins: FLOE, kind: "image"},
  {id: "floe-iceberg", name: "Iceberg", skins: FLOE, kind: "image"},
  ...Object.entries(PEBBLE_PATTERNS).map(([id, {name}]) => ({id, name, skins: ["pebble"], kind: "pattern"})),
  {id: "pebble-custom", name: "Custom Pattern", skins: ["pebble"], kind: "pattern"},
  {id: "xb-glacier-bay", name: "Glacier Bay", skins: ["floexb"], kind: "image"},
  {id: "xb-aurora-night", name: "Aurora Night", skins: ["floexb"], kind: "image"},
  {id: "xb-emperor-dawn", name: "Emperor Dawn", skins: ["floexb"], kind: "image"},
  {id: "xb-blue-ice", name: "Blue Ice", skins: ["floexb"], kind: "image"},
  {id: "xb-pebble-beach", name: "Pebble Beach", skins: ["floexb"], kind: "image"},
];

/** Pure function. A wallpaper by id, or undefined. Example: wallpaperById("floe-teal").name // "Teal" */
export function wallpaperById(id) {
  return WALLPAPERS.find(w => w.id === id);
}

/** Pure function. Wallpapers a skin offers. Example: wallpapersFor("pebble").some(w => w.id === "floe-shelf") // false */
export function wallpapersFor(skin) {
  return WALLPAPERS.filter(w => !w.skins || w.skins.includes(skin));
}

/**
 * Pure function. A Pebble pattern's pixel map ("k" ink on "w"), the bits checked.
 *
 * Examples:
 *   patternRows("1".repeat(64)).length // 8
 *   patternRows("10")                  // throws: a pattern needs 64 bits
 */
export function patternRows(bits) {
  if (!/^[01]{64}$/.test(bits)) throw new Error(`A pattern needs 64 bits of 0/1, got "${bits}"`);
  return Array.from({length: 8}, (_, r) => bits.slice(r * 8, r * 8 + 8).replaceAll("1", "k").replaceAll("0", "w"));
}

/** Near-pure function (creates a canvas). A Pebble pattern tile, PEBBLE_BIT_PX screen pixels per bit, in fg and bg. */
function patternCanvas(bits, fg, bg) {
  const canvas = mapToCanvas(patternRows(bits), 8 * PEBBLE_BIT_PX, 8 * PEBBLE_BIT_PX, PEBBLE_BIT_PX), ctx = canvas.getContext("2d");
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height), [f, b] = [hexRgb(fg), hexRgb(bg)];
  for (let i = 0; i < image.data.length; i += 4) image.data.set(image.data[i] === 0 ? f : b, i);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Pure function. "#rrggbb" to [r, g, b]. Example: hexRgb("#ff8000") // [255, 128, 0] */
export function hexRgb(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

const sources = new Map();  // key -> {canvas, url}

/**
 * Near-pure function (memoized; paints on a canvas). The generated image of a pattern or picture as {canvas, url}.
 * Pictures paint at w x h; tiles ignore the size.
 */
function source(setting, w, h) {
  const {id} = setting;
  const custom = id === "pebble-custom" || (PEBBLE_PATTERNS[id] && setting.bits);
  const pattern = custom ? {bits: setting.bits, fg: setting.fg, bg: setting.bg} : PEBBLE_PATTERNS[id];
  const key = pattern ? `${pattern.bits}|${pattern.fg}|${pattern.bg}` : PICTURES[id] ? `${id}|${w}|${h}` : id;
  if (!sources.has(key)) {
    let canvas, type = "image/png";
    if (pattern) canvas = patternCanvas(pattern.bits, pattern.fg, pattern.bg);
    else if (FLOE_TILES[id]) canvas = mapToCanvas(floeTileMap(id));
    else if (PICTURES[id]) {
      canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      PICTURES[id].paint(canvas.getContext("2d"), w, h);
      type = PICTURE_TYPE[PICTURES[id].type];
    } else throw new Error(`Wallpaper "${id}" has no image`);
    sources.set(key, {canvas, url: canvas.toDataURL(type, PHOTO_QUALITY)});
  }
  return sources.get(key);
}

/** Pure function. The size a picture is painted at: the screen when stretched, else its native size. */
function pictureSize(id, mode, screen) {
  if (mode === "stretch" || id.startsWith("xb-")) return screen;
  return FLOE_PICTURE;
}

/**
 * Near-pure function (paints and memoizes images). How the desktop shows a wallpaper setting on a screen of `screen`
 * size: {color, url?, repeat, size, position, pixelated}. `readImage(path)` returns a picture file's data URL (or
 * undefined if the file is gone: then the plain desktop colour shows, with a console warning).
 *
 * Examples:
 *   wallpaperLayer({id: "none", mode: "stretch"}, {w: 800, h: 600}).color // "var(--r-desktop)"
 */
export function wallpaperLayer(setting, screen, readImage = () => undefined) {
  const plain = {color: "var(--r-desktop)", url: null, repeat: "no-repeat", size: "auto", position: "center", pixelated: false};
  const {id, mode = "stretch"} = setting;
  if (id === "image") {
    const url = readImage(setting.image);
    if (!url) { console.warn(`Wallpaper picture ${setting.image} is missing; showing the desktop colour`); return plain; }
    return {...plain, url, ...placement(mode), pixelated: false};
  }
  const paper = wallpaperById(id);
  if (!paper) throw new Error(`Unknown wallpaper "${id}"`);
  if (paper.kind === "color") return {...plain, color: paper.color ?? plain.color};
  if (paper.kind === "pattern") return {...plain, url: source(setting, 0, 0).url, repeat: "repeat", position: "0 0", pixelated: true};
  const size = pictureSize(id, mode, screen);
  return {...plain, url: source(setting, size.w, size.h).url, ...placement(mode), pixelated: !id.startsWith("xb-")};
}

/** Pure function. CSS repeat / size / position for a mode. Example: placement("tile").repeat // "repeat" */
function placement(mode) {
  return {
    center: {repeat: "no-repeat", size: "auto", position: "center"},
    tile: {repeat: "repeat", size: "auto", position: "0 0"},
    stretch: {repeat: "no-repeat", size: "100% 100%", position: "0 0"},
  }[mode] ?? (() => { throw new Error(`Unknown wallpaper mode "${mode}"`); })();
}

/**
 * Pure function. Inline CSS for a layer (Wallpaper.svelte's style attribute).
 *
 * Examples:
 *   layerStyle({color: "red", url: null, repeat: "no-repeat", size: "auto", position: "center", pixelated: false})
 *   // "background-color:red;"
 */
export function layerStyle(layer) {
  if (!layer.url) return `background-color:${layer.color};`;
  return `background-color:${layer.color};background-image:url("${layer.url}");background-repeat:${layer.repeat};`
    + `background-size:${layer.size};background-position:${layer.position};${layer.pixelated ? "image-rendering:pixelated;" : ""}`;
}

/**
 * Command (draws on the canvas). Paints a preview of a wallpaper setting as it would look on a screen of `screen`
 * size, scaled to fit the canvas. `desktop` is the desktop colour to show behind it (a CSS colour). Resolves when
 * drawn (a picture file has to load first).
 */
export async function drawWallpaperPreview(canvas, setting, {screen, desktop = "#008080", readImage = () => undefined}) {
  const ctx = canvas.getContext("2d"), scale = canvas.width / screen.w, layer = wallpaperLayer(setting, screen, readImage);
  ctx.imageSmoothingEnabled = !layer.pixelated || scale < 1;  // a shrunken preview needs smoothing, or pixel art aliases into stripes
  ctx.fillStyle = layer.color.startsWith("var(") ? desktop : layer.color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!layer.url) return;
  const image = await loadImage(layer.url);
  ctx.save();
  ctx.scale(scale, screen.h * scale <= canvas.height ? scale : canvas.height / screen.h);
  if (layer.size === "100% 100%") ctx.drawImage(image, 0, 0, screen.w, screen.h);
  else if (layer.repeat === "repeat") { ctx.fillStyle = ctx.createPattern(image, "repeat"); ctx.fillRect(0, 0, screen.w, screen.h); }
  else ctx.drawImage(image, Math.round((screen.w - image.width) / 2), Math.round((screen.h - image.height) / 2));
  ctx.restore();
}

/** Query. Loads an image URL; rejects with a clear error if it cannot be decoded. */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Wallpaper preview: the picture could not be loaded"));
    image.src = url;
  });
}

