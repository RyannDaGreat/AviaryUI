<!--
  Doodle (PebblePaint on Pebble): the period paint program. A tool box, the picture in a sunken scrolling well with a
  resize handle, the colour box (or the one-bit pattern box on Pebble), menus, a status bar; zoom with a pixel grid,
  selections that float and move, the clipboard, flips, rotations, stretch and skew, custom colours, deep undo.

  Modules: raster.js (pixel algorithms), strokes.js (what each tool does), picture.svelte.js (canvases + undo),
  tools.js / colors.js / icons.js (data), ToolBox / ColorBox / PatternBox (panels), dialogs/ (dialog boxes).
-->
<script>
  import {untrack, tick} from "svelte";
  import {Document} from "../shared/document.svelte.js";
  import {Picture} from "./picture.svelte.js";
  import {startStroke} from "./strokes.js";
  import ToolBox from "./ToolBox.svelte";
  import ColorBox from "./ColorBox.svelte";
  import PatternBox from "./PatternBox.svelte";
  import {openDialog} from "./dialogs/open.js";
  import {
    TOOLS, toolById, BRUSHES, ERASER_SIZES, SPRAY_SIZES, LINE_WIDTHS, ZOOMS, GRID_MIN_ZOOM, DEFAULT_SIZE, FONTS, FONT_SIZES,
    defaultOptions,
  } from "./tools.js";
  import {PALETTE, PATTERNS, hexToRgba, rgbaToHex, patternBits, isSolid} from "./colors.js";
  import {
    makeBitmap, cloneBitmap, cropBitmap, blit, fillRect, resizeBitmap, flipH, flipV, rotate, stretch, skew, invert,
    rectMask, polygonMask, stampMask, brushOffsets, paintMask, clearOutside, alphaMask, subtractMask, insetRect,
  } from "./raster.js";
  import {saveFile} from "../../chrome/files.js";
  import {extOf, stem} from "../../os/vfs.js";

  let {os, win} = $props();

  const WHITE = "#ffffff", BLACK = "#000000";
  const CUSTOM_SLOTS = 16;          // the Edit Colors dialog's custom colour slots
  const TEXT_INK_ALPHA = 128;       // text pixels at least half covered become ink: crisp one-bit lettering
  const LINE_HEIGHT = 1.25;         // text tool line spacing, in font sizes
  const TEXT_ROOM_EM = 1;           // the text box keeps one em free after the longest line for the caret
  const TRANSPARENT = [0, 0, 0, 0];
  const PNG = {description: "PNG picture", accept: {"image/png": [".png"]}};

  const appName = $derived(os.appName(win.appId));
  const pebble = $derived(os.skin === "pebble");

  let tool = $state("pencil"), lastTool = "pencil";
  let fg = $state(BLACK), bg = $state(WHITE);
  let palette = $state([...PALETTE]), paletteSlot = 0;
  let customs = $state(Array(CUSTOM_SLOTS).fill(WHITE));
  let pattern = $state(0);
  let options = $state(defaultOptions());
  let zoom = $state(1), grid = $state(true);
  let show = $state(untrack(() => ({tools: true, colors: os.skin !== "pebble", patterns: os.skin === "pebble", status: true, fonts: true})));
  let pointer = $state(null), dragSize = $state(""), message = $state("");
  let marquee = $state(null);     // {rect} or {points} while a selection is being drawn
  let sel = $state(null);         // {x, y, w, h, points (relative to x, y) or null, floating}
  let floatBitmap = null;         // the floating selection's pixels
  let floatVersion = $state(0);   // bumped when floatBitmap changes, to repaint it
  let textBox = $state(null);     // {x, y, value} while typing text
  let resizing = $state(null);    // {w, h} while dragging the canvas resize handle
  let root = $state(), well = $state(), stage = $state(), floatCanvas = $state(), textArea = $state();
  let stroke = null, pressed = false, moving = null, restoreAfter = false;
  let clipboard = null, clipboardShared = true;

  const picture = new Picture(() => doc.markDirty());
  const doc = untrack(() => new Document({os, win, types: ["image"], ext: "png", dir: "/Pictures",
    read: data => openData(data), write: path => encode(path), blank: () => blank(),
    changedMessage: name => `Save changes to ${name}?`}));

  // ---- opening, saving ---------------------------------------------------------------------------------------

  /** Command (attachment). Connects the canvases, then shows the launch file or a blank picture. */
  function attachCanvases(canvas) {
    picture.attach(canvas, canvas.nextElementSibling);
    untrack(() => { if (!win.args.path || !doc.load(win.args.path)) blank(); });
  }

  /** Command. A new white picture of the default size. */
  function blank() {
    resetSession();
    picture.load(makeBitmap(DEFAULT_SIZE.w, DEFAULT_SIZE.h, hexToRgba(WHITE)));
  }

  /** Command. Forgets the selection, text box and any stroke in progress (a new picture replaces them). */
  function resetSession() {
    stroke?.cancel(); stroke = null; pressed = false; moving = null;
    sel = null; floatBitmap = null; textBox = null; marquee = null;
  }

  /** Command. Shows a picture file's data URL; on a bad file, says so and leaves a blank picture. */
  function openData(url) {
    resetSession();
    decodeImage(url).then(bitmap => { picture.load(bitmap); setZoom(1); }, error => {
      os.alert({title: appName, message: `${doc.name} is not a picture ${appName} can open.\n\n${error.message}`, icon: "error", owner: win});
      doc.path = null;
      blank();
    });
  }

  /** Query. Decodes an image URL (data: or blob:) into a bitmap. */
  function decodeImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = Object.assign(document.createElement("canvas"), {width: image.naturalWidth, height: image.naturalHeight});
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
      };
      image.onerror = () => reject(new Error("The picture data could not be decoded."));
      image.src = url;
    });
  }

  /** Query. A bitmap on a new canvas (for encoding). */
  function bitmapCanvas(bitmap) {
    const canvas = Object.assign(document.createElement("canvas"), {width: bitmap.width, height: bitmap.height});
    canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(bitmap.data), bitmap.width, bitmap.height), 0, 0);
    return canvas;
  }

  /** Query. A canvas as a PNG Blob. */
  function canvasBlob(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The picture could not be encoded.")), "image/png"));
  }

  /** Command. The picture's data URL for saving at `path`: JPEG for .jpg names, PNG otherwise. */
  function encode(path) {
    finishAll();
    const ext = extOf(path).toLowerCase();
    return picture.toDataUrl(ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/png");
  }

  /** Command. Saves the picture (asking for a name if untitled or changed) and makes it the desktop wallpaper. */
  async function setWallpaper(mode) {
    finishAll();
    if ((!doc.path || doc.dirty) && !(await doc.save())) return;
    os.settings.wallpaper = {id: "image", mode, image: doc.path};
  }

  /** Command. Downloads the picture as a PNG to the real computer. */
  async function exportPng() {
    finishAll();
    await saveFile(`${stem(doc.name)}.png`, await canvasBlob(picture.canvas), PNG);
  }

  // ---- tools and colours ---------------------------------------------------------------------------------------

  /** Command. Selects a tool, finishing whatever the previous one had in progress. */
  function setTool(id) {
    finishAll();
    if (id !== "picker" && id !== "zoom") lastTool = id;
    else if (tool !== "picker" && tool !== "zoom") lastTool = tool;
    tool = id;
    picture.clearPreview();
  }

  /** Command. Takes a palette colour: left button foreground, right button background. */
  function pickPalette(i, button) {
    if (button === 2) bg = palette[i];
    else { fg = palette[i]; paletteSlot = i; }
  }

  /** Command. Swaps the foreground and background colours. */
  function swapColors() { [fg, bg] = [bg, fg]; }

  /** Command. Opens Edit Colors; the answer becomes the foreground and replaces palette cell `slot`. */
  async function editColors(slot = paletteSlot) {
    finishAll();
    const answer = await openDialog(os, win, {title: "Edit Colors", load: () => import("./dialogs/EditColors.svelte"),
      args: {color: slot >= 0 ? palette[slot] : fg, palette: [...palette], customs: [...customs]}});
    if (!answer) return;
    fg = answer.color; customs = answer.customs;
    if (slot >= 0) { palette[slot] = answer.color; paletteSlot = slot; }
  }

  /** Query. The drawing services strokes.js uses (see the top of that file). */
  const api = {
    picture,
    get opt() {
      return {brush: BRUSHES[options.brush], eraser: ERASER_SIZES[options.eraser], spray: SPRAY_SIZES[options.spray], width: LINE_WIDTHS[options.width]};
    },
    fore: button => hexToRgba(button === 2 ? bg : fg),
    back: button => hexToRgba(button === 2 ? fg : bg),
    fillPaint(button) {
      const bits = PATTERNS[pattern].bits;
      return isSolid(bits) ? {color: api.fore(button)} : {color: api.fore(button), back: api.back(button), pattern: patternBits(bits)};
    },
    shapePaints(button) {
      const style = options.fill, solid = isSolid(PATTERNS[pattern].bits);
      const inside = style === "outline" ? null : solid ? {color: style === "fill" ? api.fore(button) : api.back(button)} : api.fillPaint(button);
      return {outline: style === "fill" ? null : {color: api.fore(button)}, inside};
    },
    setMarquee: m => { marquee = m; },
    setDragSize: text => { dragSize = text; },
    makeSelection(rect) {
      sel = {x: rect.x, y: rect.y, w: rect.w, h: rect.h, floating: false, points: rect.points?.map(([x, y]) => [x - rect.x, y - rect.y]) ?? null};
    },
    pickColor: (rgba, button) => { if (button === 2) bg = rgbaToHex(rgba); else fg = rgbaToHex(rgba); },
    magnify: (p, button) => setZoom(button === 2 || zoom > 1 ? 1 : ZOOMS[options.magnify], p),
    openText,
    done: (restore = false) => { restoreAfter = restore; },
  };

  // ---- pointer on the picture ----------------------------------------------------------------------------------

  /** Query. The picture pixel under a pointer event (the screen is CSS-scaled, so measure the canvas itself). */
  function toPixel(event) {
    const box = picture.canvas.getBoundingClientRect();
    return [Math.floor((event.clientX - box.left) / box.width * picture.width), Math.floor((event.clientY - box.top) / box.height * picture.height)];
  }

  /** Pure function. True if pixel p is inside the selection's box. Example: inside({x: 0, y: 0, w: 2, h: 2}, [1, 1]) // true */
  function inside(box, [x, y]) {
    return x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h;
  }

  /** Command. A press on the picture: continues a waiting tool, moves the selection, or starts a stroke. */
  function pointerdown(event) {
    if (event.button !== 0 && event.button !== 2) return;
    root.focus({preventScroll: true});
    const p = toPixel(event);
    if (textBox) { commitText(); if (tool === "text") return; }
    if (event.button === 2 && sel && inside(sel, p) && tool.startsWith("select")) return openContextMenu(event);
    stage.setPointerCapture(event.pointerId);
    pressed = true;
    if (stroke?.waiting) return stroke.down?.(p, event);
    if (sel && inside(sel, p) && event.button === 0 && tool.startsWith("select")) return startMove(event, p);
    if (sel) dropSelection();
    picture.clearPreview();
    stroke = startStroke(tool, p, event, api);
  }

  /** Command. Pointer moves: drag the stroke or selection, preview the brush tip, update the coordinates. */
  function pointermove(event) {
    const p = toPixel(event);
    pointer = inside({x: 0, y: 0, w: picture.width, h: picture.height}, p) ? p : null;
    if (moving) return moveSelection(p, event);
    if (pressed) return stroke?.move(p, event);
    if (stroke?.waiting) return stroke.hover?.(p, event);
    hoverTip(p);
  }

  /** Command. Ends a press. */
  function pointerup(event) {
    if (!pressed) return;
    pressed = false;
    if (moving) { moving = null; return; }
    const current = stroke;
    current?.up(toPixel(event), event);
    if (current && !current.waiting && stroke === current) stroke = null;
    dragSize = "";
    if (restoreAfter) { restoreAfter = false; tool = lastTool; }
  }

  /** Command. Shows the brush or eraser tip under the pointer, as the period programs did. */
  function hoverTip(p) {
    if (tool === "brush") {
      const {shape, size} = api.opt.brush;
      picture.preview([{mask: stampMask([p], brushOffsets(shape, size)), paint: {color: api.fore(0)}}]);
    } else if (tool === "eraser") {
      const size = api.opt.eraser, half = Math.floor((size - 1) / 2), box = {x: p[0] - half, y: p[1] - half, w: size, h: size};
      picture.preview([{mask: rectMask(box), paint: {color: api.back(0)}}, {mask: subtractMask(rectMask(box), rectMask(insetRect(box, 1))), paint: {color: hexToRgba(BLACK)}}]);
    }
  }

  /** Command. The pointer left the picture: hide the tip preview and coordinates. */
  function pointerleave() {
    pointer = null;
    if (!pressed && !stroke) picture.clearPreview();
  }

  // ---- selection -----------------------------------------------------------------------------------------------

  /** Query. The selection's shape as a mask in picture pixels. */
  function selectionMask(s) {
    return s.points ? polygonMask(s.points.map(([x, y]) => [x + s.x, y + s.y])) : rectMask(s);
  }

  /** Command. Lifts the selected pixels into a floating selection; unless copying, leaves background colour behind. */
  function lift(copy) {
    const work = picture.edit(), mask = selectionMask(sel);
    floatBitmap = cropBitmap(work, sel);
    if (sel.points) clearOutside(floatBitmap, {...mask, x: mask.x - sel.x, y: mask.y - sel.y});
    if (!copy) picture.show(paintMask(work, mask, {color: hexToRgba(bg)}));
    sel = {...sel, floating: true};
    floatVersion++;
  }

  /** Query. The colour a transparent paste leaves out (the background), or null when drawing opaque. */
  function skipColor() { return options.transparent ? hexToRgba(bg) : null; }

  /** Command. Prints the floating selection onto the picture where it is (it keeps floating). */
  function stampFloat() {
    picture.show(blit(picture.edit(), floatBitmap, sel.x, sel.y, skipColor()));
  }

  /** Command. Starts dragging the selection; Ctrl drags a copy, Shift smears copies along the way. */
  function startMove(event, p) {
    if (!sel.floating) lift(event.ctrlKey);
    else if (event.ctrlKey) stampFloat();
    moving = {from: p, x: sel.x, y: sel.y, smear: event.shiftKey};
  }

  /** Command. Follows a selection drag. */
  function moveSelection(p) {
    sel = {...sel, x: moving.x + p[0] - moving.from[0], y: moving.y + p[1] - moving.from[1]};
    if (moving.smear) stampFloat();
  }

  /** Command. Moves the selection by a few pixels (arrow keys). */
  function nudge(dx, dy) {
    if (!sel.floating) lift(false);
    sel = {...sel, x: sel.x + dx, y: sel.y + dy};
  }

  /** Command. Puts a floating selection down for good (one undo step) and ends the selection. */
  function dropSelection() {
    if (sel?.floating) { stampFloat(); picture.commit(); }
    sel = null; floatBitmap = null;
  }

  /** Command. Delete: clears the selected area to the background colour (or throws away a floating selection). */
  function clearSelection() {
    if (!sel) return;
    if (!sel.floating) picture.show(paintMask(picture.edit(), selectionMask(sel), {color: hexToRgba(bg)}));
    picture.commit();
    sel = null; floatBitmap = null;
  }

  /** Command. Selects the whole picture. */
  function selectAll() {
    finishAll();
    setTool("select-rect");
    sel = {x: 0, y: 0, w: picture.width, h: picture.height, points: null, floating: false};
  }

  /** Query. The selected pixels as a bitmap (free-form selections are transparent outside their outline). */
  function selectionBitmap() {
    if (sel.floating) return cloneBitmap(floatBitmap);
    const bitmap = cropBitmap(picture.read(), sel), mask = selectionMask(sel);
    return sel.points ? clearOutside(bitmap, {...mask, x: mask.x - sel.x, y: mask.y - sel.y}) : bitmap;
  }

  /** Query. The picture pixel at the top-left of the visible part of the well. */
  function viewOrigin() {
    return [Math.max(0, Math.floor((well.scrollLeft - stage.offsetLeft) / zoom)), Math.max(0, Math.floor((well.scrollTop - stage.offsetTop) / zoom))];
  }

  /** Command. Pastes a bitmap as a floating selection at the top-left of the view (offering to enlarge the picture). */
  async function placeFloating(bitmap) {
    finishAll();
    if (bitmap.width > picture.width || bitmap.height > picture.height) {
      const answer = await os.alert({title: appName, icon: "question", owner: win, buttons: ["Yes", "No", "Cancel"],
        message: "The picture on the clipboard is larger than this one.\nWould you like this picture enlarged to fit it?"});
      if (answer === 2) return;
      if (answer === 0) picture.replace(resizeBitmap(picture.read(), Math.max(bitmap.width, picture.width), Math.max(bitmap.height, picture.height), hexToRgba(bg)));
    }
    if (!tool.startsWith("select")) setTool("select-rect");
    const [x, y] = viewOrigin();
    picture.edit();
    floatBitmap = cloneBitmap(bitmap);
    sel = {x, y, w: bitmap.width, h: bitmap.height, points: null, floating: true};
    floatVersion++;
  }

  /** Command. Copies the selection to Doodle's clipboard and, where the browser allows, the system clipboard. */
  async function copy(cut = false) {
    finishStroke(); commitText();
    if (!sel) return;
    const bitmap = selectionBitmap();
    clipboard = bitmap;
    if (cut) clearSelection();
    try {
      await navigator.clipboard.write([new ClipboardItem({"image/png": canvasBlob(bitmapCanvas(bitmap))})]);
      clipboardShared = true;
    } catch (error) {
      clipboardShared = false;
      const why = navigator.clipboard ? `the browser refused the system clipboard (${error.message})` : "this page is not on https, so the browser has no system clipboard";
      message = `Copied inside ${appName} only: ${why}.`;
    }
  }

  /** Command. Pastes the system clipboard's picture, or Doodle's own clipboard where the browser does not allow reading it. */
  async function paste() {
    let bitmap = null;
    if (clipboardShared) {
      try {
        bitmap = await readClipboardImage();
      } catch (error) {
        message = `The browser did not allow reading the clipboard (${error.message}); pasted ${appName}'s own copy.`;
      }
    }
    bitmap ??= clipboard;
    if (!bitmap) { os.sound("error"); message = "There is no picture on the clipboard."; return; }
    await placeFloating(bitmap);
  }

  /** Query. The first picture on the system clipboard as a bitmap, or null if it holds none. Throws if not allowed. */
  async function readClipboardImage() {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find(t => t.startsWith("image/"));
      if (!type) continue;
      const url = URL.createObjectURL(await item.getType(type));
      try { return await decodeImage(url); } finally { URL.revokeObjectURL(url); }
    }
    return null;
  }

  /** Command. Edit > Copy To: saves the selection as a picture file on the virtual disk. */
  async function copyTo() {
    if (!sel) return;
    const bitmap = selectionBitmap();
    const path = await os.pickFile({mode: "save", types: ["image"], dir: "/Pictures", name: "Selection.png", owner: win});
    if (!path) return;
    os.fs.write(extOf(path) ? path : `${path}.png`, bitmapCanvas(bitmap).toDataURL("image/png"));
  }

  /** Command. Edit > Paste From: pastes a picture file from the virtual disk as a floating selection. */
  async function pasteFrom() {
    const path = await os.pickFile({mode: "open", types: ["image"], dir: "/Pictures", owner: win});
    if (!path) return;
    const bitmap = await decodeImage(os.fs.readText(path)).catch(error => {
      os.alert({title: appName, message: `${os.fs.display(path)} cannot be pasted.\n\n${error.message}`, icon: "error", owner: win});
      return null;
    });
    if (bitmap) await placeFloating(bitmap);
  }

  /** Command. Draws the floating selection's canvas (transparent mode hides the background colour). */
  function paintFloat() {
    if (!floatCanvas || !floatBitmap) return;
    const shown = cloneBitmap(floatBitmap), skip = skipColor();
    if (skip) {
      const px = new Uint32Array(shown.data.buffer), key = ((255 << 24) | (skip[2] << 16) | (skip[1] << 8) | skip[0]) >>> 0;
      for (let i = 0; i < px.length; i++) if (px[i] === key) px[i] = 0;
    }
    floatCanvas.width = shown.width; floatCanvas.height = shown.height;
    floatCanvas.getContext("2d").putImageData(new ImageData(shown.data, shown.width, shown.height), 0, 0);
  }
  $effect(() => { floatVersion; floatCanvas; options.transparent; bg; sel?.floating; untrack(paintFloat); });

  // ---- text ----------------------------------------------------------------------------------------------------

  const font = $derived(options.font);
  const fontCss = $derived(scale => `${font.italic ? "italic " : ""}${font.bold ? "bold " : ""}${font.size * scale}px ${FONTS[font.family].css}`);

  /** Command. Opens the text box at picture pixel p. */
  async function openText(p) {
    textBox = {x: p[0], y: p[1], value: ""};
    await tick();
    textArea?.focus();
  }

  /** Query. Size of text lines in a CSS font, in pixels: {w, h}. */
  function measureText(lines, cssFont, size) {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = cssFont;
    return {w: Math.ceil(Math.max(0, ...lines.map(line => ctx.measureText(line).width))), h: Math.ceil(lines.length * size * LINE_HEIGHT)};
  }

  const textSize = $derived(textBox ? measureText(textBox.value.split("\n"), fontCss(zoom), font.size * zoom) : null);

  /** Command. Prints the text box's text into the picture as crisp lettering (one undo step), and closes the box. */
  function commitText() {
    if (!textBox) return;
    const {x, y, value} = textBox;
    textBox = null;
    root?.focus({preventScroll: true});
    if (!value.trim()) return;
    const lines = value.split("\n"), size = font.size, lineH = size * LINE_HEIGHT, {w, h} = measureText(lines, fontCss(1), size);
    const canvas = Object.assign(document.createElement("canvas"), {width: Math.max(1, w), height: Math.max(1, h)}), ctx = canvas.getContext("2d");
    ctx.font = fontCss(1); ctx.textBaseline = "middle"; ctx.fillStyle = BLACK;
    lines.forEach((line, i) => ctx.fillText(line, 0, i * lineH + lineH / 2));
    const ink = alphaMask(ctx.getImageData(0, 0, canvas.width, canvas.height), x, y, TEXT_INK_ALPHA), work = picture.edit();
    if (!options.transparent) picture.show(fillRect(work, {x, y, w: canvas.width, h: canvas.height}, hexToRgba(bg)));
    picture.show(paintMask(work, ink, {color: hexToRgba(fg)}));
    picture.commit();
  }

  // ---- whole-picture and selection operations -----------------------------------------------------------------

  /** Command. Completes a waiting tool (curve, polygon) as it stands. */
  function finishStroke() {
    const current = stroke;
    stroke = null; pressed = false;
    current?.finish();
    picture.clearPreview();
  }

  /** Command. Finishes everything in progress (before saving, undoing, or whole-picture commands). */
  function finishAll() {
    finishStroke();
    commitText();
    dropSelection();
  }

  /**
   * Command. Applies a bitmap transform to the selection (lifting it first) or else to the whole picture.
   * fn(bitmap, fill) returns the new bitmap; fill is the colour for uncovered areas (transparent for selections).
   */
  function transform(fn) {
    finishStroke(); commitText();
    if (sel) {
      if (!sel.floating) lift(false);
      floatBitmap = fn(floatBitmap, TRANSPARENT);
      sel = {...sel, w: floatBitmap.width, h: floatBitmap.height, points: null};
      floatVersion++;
      return;
    }
    picture.replace(fn(picture.read(), hexToRgba(bg)));
  }

  /** Command. Image > Flip/Rotate. */
  async function flipRotate() {
    const answer = await openDialog(os, win, {title: "Flip and Rotate", load: () => import("./dialogs/FlipRotate.svelte"), args: {}});
    if (!answer) return;
    transform(b => answer.op === "flipH" ? flipH(b) : answer.op === "flipV" ? flipV(b) : rotate(b, answer.turns));
  }

  /** Command. Image > Stretch/Skew. */
  async function stretchSkew() {
    const answer = await openDialog(os, win, {title: "Stretch and Skew", load: () => import("./dialogs/StretchSkew.svelte"), args: {}});
    if (!answer) return;
    transform((b, fill) => {
      const stretched = stretch(b, Math.max(1, Math.round(b.width * answer.sx / 100)), Math.max(1, Math.round(b.height * answer.sy / 100)));
      return answer.kx || answer.ky ? skew(stretched, answer.kx, answer.ky, fill) : stretched;
    });
  }

  /** Command. Image > Attributes: the picture's size. */
  async function attributes() {
    finishAll();
    const answer = await openDialog(os, win, {title: "Attributes", load: () => import("./dialogs/Attributes.svelte"),
      args: {w: picture.width, h: picture.height, defaultSize: DEFAULT_SIZE}});
    if (answer && (answer.w !== picture.width || answer.h !== picture.height)) resizePicture(answer.w, answer.h);
  }

  /** Command. Changes the picture size, keeping its top-left; new area in the background colour. */
  function resizePicture(w, h) {
    finishAll();
    picture.replace(resizeBitmap(picture.read(), w, h, hexToRgba(bg)));
  }

  /** Command. Image > Clear Image: the selection, or else the whole picture, to the background colour. */
  function clearImage() {
    if (sel) return clearSelection();
    finishAll();
    picture.replace(makeBitmap(picture.width, picture.height, hexToRgba(bg)));
  }

  /** Command. Undo (or redo: direction 1), after finishing what is in progress. */
  function travel(direction) {
    finishAll();
    if (direction < 0) picture.undo(); else picture.redo();
  }

  // ---- zoom and canvas size --------------------------------------------------------------------------------------

  /** Command. Sets the magnification, keeping picture pixel `focus` (default: the view's centre) in the middle. */
  async function setZoom(next, focus = null) {
    if (!well) { zoom = next; return; }
    const center = focus ?? [(well.scrollLeft + well.clientWidth / 2 - stage.offsetLeft) / zoom, (well.scrollTop + well.clientHeight / 2 - stage.offsetTop) / zoom];
    zoom = next;
    await tick();
    well.scrollLeft = stage.offsetLeft + center[0] * zoom - well.clientWidth / 2;
    well.scrollTop = stage.offsetTop + center[1] * zoom - well.clientHeight / 2;
  }

  /** Command. One zoom step in (direction 1) or out (-1). */
  function zoomStep(direction) {
    const i = ZOOMS.indexOf(zoom) + direction;
    if (i >= 0 && i < ZOOMS.length) setZoom(ZOOMS[i]);
  }

  /** Command. Drags a canvas resize handle (edge "e", "s" or "se"); releasing resizes the picture. */
  function startResize(event, edge) {
    if (event.button !== 0) return;
    event.stopPropagation();
    finishAll();
    const target = event.currentTarget, box = picture.canvas.getBoundingClientRect(), scale = box.width / picture.width;
    target.setPointerCapture(event.pointerId);
    const sizeAt = e => ({
      w: edge.includes("e") ? Math.max(1, Math.round((e.clientX - box.left) / scale)) : picture.width,
      h: edge.includes("s") ? Math.max(1, Math.round((e.clientY - box.top) / scale)) : picture.height,
    });
    target.onpointermove = e => { resizing = sizeAt(e); dragSize = `${resizing.w} x ${resizing.h}`; };
    target.onpointerup = e => {
      target.onpointermove = target.onpointerup = null;
      const size = sizeAt(e);
      resizing = null; dragSize = "";
      if (size.w !== picture.width || size.h !== picture.height) resizePicture(size.w, size.h);
    };
  }

  // ---- keyboard, menus --------------------------------------------------------------------------------------------

  const ARROWS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};

  /** Command. Keys the menus do not handle: Escape, Enter, arrows (nudge the selection), Ctrl+Shift+= (zoom in). */
  function keydown(event) {
    if (event.target === textArea) {
      if (event.key === "Escape") { event.preventDefault(); commitText(); }
      return;
    }
    if (event.key === "Escape") {
      if (stroke) { stroke.cancel(); stroke = null; pressed = false; marquee = null; dragSize = ""; }
      else if (sel) dropSelection();
    } else if (event.key === "Enter" && stroke?.waiting) finishStroke();
    else if (ARROWS[event.key] && sel) { event.preventDefault(); nudge(...ARROWS[event.key]); }
    else if (event.key === "+" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); zoomStep(1); }
    else return;
    event.stopPropagation();
  }

  /** Query. The Edit menu's selection commands (also the selection's context menu). */
  function selectionItems() {
    const typing = !!textBox, none = !sel;
    return [
      {label: "Cu&t", shortcut: "Ctrl+X", native: typing, disabled: none && !typing, action: () => copy(true)},
      {label: "&Copy", shortcut: "Ctrl+C", native: typing, disabled: none && !typing, action: () => copy()},
      {label: "&Paste", shortcut: "Ctrl+V", native: typing, action: paste},
      {label: "C&lear Selection", shortcut: "Del", native: typing, disabled: none, action: clearSelection},
      {label: "Select &All", shortcut: "Ctrl+A", native: typing, action: selectAll},
    ];
  }

  /** Query. The Image menu's transform commands (also on the selection's context menu). */
  function imageItems() {
    return [
      {label: "&Flip/Rotate...", shortcut: "Ctrl+R", action: flipRotate},
      {label: "&Stretch/Skew...", action: stretchSkew},
      {label: "&Invert Colors", shortcut: "Ctrl+I", action: () => transform(invert)},
    ];
  }

  /** Command. Right-click on the selection: its context menu. */
  function openContextMenu(event) {
    const at = os.toScreen(event.clientX, event.clientY);
    os.openMenu([...selectionItems(), {sep: true}, ...imageItems()], at.x, at.y);
  }

  $effect(() => {
    const typing = !!textBox;
    os.setMenus(win, [
      {label: "&File", items: [
        {label: "&New", shortcut: "Ctrl+N", action: () => { finishAll(); doc.newDoc(); }},
        {label: "&Open...", shortcut: "Ctrl+O", action: () => { finishAll(); doc.open(); }},
        {label: "&Save", shortcut: "Ctrl+S", action: () => doc.save()},
        {label: "Save &As...", action: () => doc.saveAs()},
        {sep: true},
        {label: "Set As &Wallpaper (Tiled)", action: () => setWallpaper("tile")},
        {label: "Set As Wa&llpaper (Centered)", action: () => setWallpaper("center")},
        {label: "&Export to My Computer...", action: exportPng},
        {sep: true},
        {label: "E&xit", action: () => os.close(win.id)},
      ]},
      {label: "&Edit", items: [
        {label: "&Undo", shortcut: "Ctrl+Z", native: typing, disabled: !typing && picture.undoSteps === 0 && !sel?.floating, action: () => travel(-1)},
        {label: "&Repeat", shortcut: "Ctrl+Y", native: typing, disabled: !typing && picture.redoSteps === 0, action: () => travel(1)},
        {sep: true},
        ...selectionItems(),
        {sep: true},
        {label: "C&opy To...", disabled: !sel, action: copyTo},
        {label: "Paste &From...", action: pasteFrom},
      ]},
      {label: "&View", items: [
        {label: "&Tool Box", checked: show.tools, action: () => { show.tools = !show.tools; }},
        {label: "&Color Box", shortcut: "Ctrl+L", checked: show.colors, action: () => { show.colors = !show.colors; }},
        {label: "&Pattern Box", checked: show.patterns, action: () => { show.patterns = !show.patterns; }},
        {label: "&Status Bar", checked: show.status, action: () => { show.status = !show.status; }},
        {label: "Te&xt Toolbar", checked: show.fonts, action: () => { show.fonts = !show.fonts; }},
        {sep: true},
        {label: "&Zoom", items: [
          ...ZOOMS.map(z => ({label: z === 1 ? "&Normal Size" : `&${z}x`, radio: true, checked: zoom === z, action: () => setZoom(z)})),
          {sep: true},
          {label: "Zoom &In", shortcut: "Ctrl+=", disabled: zoom === ZOOMS.at(-1), action: () => zoomStep(1)},
          {label: "Zoom &Out", shortcut: "Ctrl+-", disabled: zoom === ZOOMS[0], action: () => zoomStep(-1)},
          {sep: true},
          {label: "Show &Grid", shortcut: "Ctrl+G", checked: grid, disabled: zoom < GRID_MIN_ZOOM, action: () => { grid = !grid; }},
        ]},
      ]},
      {label: "&Image", items: [
        ...imageItems(),
        {label: "&Attributes...", shortcut: "Ctrl+E", action: attributes},
        {label: "&Clear Image", shortcut: "Ctrl+Shift+Del", action: clearImage},
        {sep: true},
        {label: "&Draw Opaque", checked: !options.transparent, action: () => { options.transparent = !options.transparent; }},
      ]},
      {label: "&Colors", items: [
        {label: "&Edit Colors...", action: () => editColors()},
        {label: "&Swap Colors", action: swapColors},
        {label: "&Black on White", action: () => { fg = BLACK; bg = WHITE; }},
      ]},
      {label: "&Help", items: [
        {label: `&About ${appName}`, action: () => os.alert({title: `About ${appName}`, owner: win,
          message: `${appName} for ${os.def.name}\nA paint program for pictures, pixel art and doodles.\n\nPicture: ${picture.width} x ${picture.height} pixels.`})},
      ]},
    ]);
  });

  $effect(() => { tool; untrack(() => { message = ""; }); });  // a new tool shows its own hint again

  const toolHint = $derived(message || toolById(tool).hint);
  const selSize = $derived(dragSize || (sel ? `${sel.w} x ${sel.h}` : ""));
  const showGrid = $derived(grid && zoom >= GRID_MIN_ZOOM);
  const W = $derived(picture.width * zoom), H = $derived(picture.height * zoom);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (keys for the picture: Escape, Enter, arrows; every command is also in the menus) -->
<div class="doodle" bind:this={root} tabindex="-1" onkeydown={keydown}>
  {#if tool === "text" && show.fonts}
    <div class="fontbar" role="toolbar" aria-label="Fonts">
      <select class="r-select face" aria-label="Font" bind:value={options.font.family} onchange={() => textArea?.focus()}>
        {#each FONTS as face, i}<option value={i}>{face.name}</option>{/each}
      </select>
      <select class="r-select size" aria-label="Font size" bind:value={options.font.size} onchange={() => textArea?.focus()}>
        {#each FONT_SIZES as size}<option value={size}>{size}</option>{/each}
      </select>
      <button type="button" class={["r-tool", "style", "bold", {on: font.bold}]} aria-label="Bold" aria-pressed={font.bold} data-tip="Bold"
        onclick={() => { options.font.bold = !font.bold; textArea?.focus(); }}>B</button>
      <button type="button" class={["r-tool", "style", "italic", {on: font.italic}]} aria-label="Italic" aria-pressed={font.italic} data-tip="Italic"
        onclick={() => { options.font.italic = !font.italic; textArea?.focus(); }}>I</button>
    </div>
  {/if}
  <div class="main">
    {#if show.tools}
      <ToolBox {tool} {options} oneBit={pebble} onpick={setTool} onoption={(key, value) => { options[key] = value; }} />
    {/if}
    <div class="well" bind:this={well}>
      <!-- svelte-ignore a11y_no_static_element_interactions (the picture is drawn on with the pointer; the menus offer every command) -->
      <div class={["stage", `tool-${tool}`]} style="width:{W}px;height:{H}px" bind:this={stage}
        onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup}
        onpointerleave={pointerleave} oncontextmenu={event => event.preventDefault()}>
        <canvas class="picture" style="width:{W}px;height:{H}px" {@attach attachCanvases}></canvas>
        <canvas class="overlay" style="width:{W}px;height:{H}px"></canvas>
        {#if showGrid}<div class="grid" style="--z:{zoom}px" aria-hidden="true"></div>{/if}
        {#if sel?.floating}
          <canvas class="float" bind:this={floatCanvas} style="left:{sel.x * zoom}px;top:{sel.y * zoom}px;width:{sel.w * zoom}px;height:{sel.h * zoom}px"></canvas>
        {/if}
        <svg class="ants" width={W} height={H} aria-hidden="true">
          {#if sel}
            {#if sel.points}
              {const outline = $derived(sel.points.map(([x, y]) => `${(x + sel.x + 0.5) * zoom},${(y + sel.y + 0.5) * zoom}`).join(" "))}
              <polygon class="ant-under" points={outline} /><polygon class="ant-over" points={outline} />
            {:else}
              <rect class="ant-under" x={sel.x * zoom + 0.5} y={sel.y * zoom + 0.5} width={sel.w * zoom - 1} height={sel.h * zoom - 1} />
              <rect class="ant-over" x={sel.x * zoom + 0.5} y={sel.y * zoom + 0.5} width={sel.w * zoom - 1} height={sel.h * zoom - 1} />
            {/if}
          {/if}
          {#if marquee?.rect}
            <rect class="ant-under" x={marquee.rect.x * zoom + 0.5} y={marquee.rect.y * zoom + 0.5} width={marquee.rect.w * zoom - 1} height={marquee.rect.h * zoom - 1} />
            <rect class="ant-over" x={marquee.rect.x * zoom + 0.5} y={marquee.rect.y * zoom + 0.5} width={marquee.rect.w * zoom - 1} height={marquee.rect.h * zoom - 1} />
          {:else if marquee?.points}
            {const trail = $derived(marquee.points.map(([x, y]) => `${(x + 0.5) * zoom},${(y + 0.5) * zoom}`).join(" "))}
            <polyline class="ant-under" points={trail} /><polyline class="ant-over" points={trail} />
          {/if}
        </svg>
        {#if textBox}
          <textarea class="textbox" bind:this={textArea} bind:value={textBox.value} aria-label="Text" spellcheck="false" wrap="off"
            onpointerdown={event => event.stopPropagation()}
            style="left:{textBox.x * zoom}px;top:{textBox.y * zoom}px;width:{textSize.w + font.size * zoom * TEXT_ROOM_EM}px;height:{Math.max(textSize.h, font.size * zoom * LINE_HEIGHT)}px;font:{fontCss(zoom)};line-height:{LINE_HEIGHT};color:{fg};background:{options.transparent ? 'transparent' : bg}"></textarea>
        {/if}
        {#if resizing}<div class="resize-outline" style="width:{resizing.w * zoom}px;height:{resizing.h * zoom}px" aria-hidden="true"></div>{/if}
        {#each ["e", "s", "se"] as edge}
          <div class={["handle", `handle-${edge}`]} aria-hidden="true" onpointerdown={event => startResize(event, edge)}></div>
        {/each}
      </div>
    </div>
  </div>
  {#if show.colors}
    <ColorBox {fg} {bg} {palette} onpick={pickPalette} onedit={editColors} onswap={swapColors} />
  {/if}
  {#if show.patterns}
    <PatternBox {fg} {bg} selected={pattern} onpick={i => { pattern = i; }} onswap={swapColors} />
  {/if}
  {#if show.status}
    <div class="r-statusbar">
      <span class="r-status">{toolHint}</span>
      <span class="r-status cell">{pointer ? `${pointer[0]}, ${pointer[1]}` : ""}</span>
      <span class="r-status cell">{selSize}</span>
    </div>
  {/if}
</div>

<style>
  .doodle {
    --well: var(--r-shadow); --margin: 4px; --handle: 3px; --handle-hit: 7px; --handle-color: var(--r-select);
    --grid-line: rgba(128, 128, 128, 0.55); --cell-w: 72px; --ant-dash: 4px; --ant-ms: 400ms;
    --fontbar-gap: 3px; --face-w: 120px; --size-w: 48px;
    display: flex; flex-direction: column; height: 100%; background: var(--r-face); outline: none;
  }
  .fontbar { display: flex; align-items: center; gap: var(--fontbar-gap); padding: var(--fontbar-gap); flex: none; }
  .face { width: var(--face-w); }
  .size { width: var(--size-w); }
  .style { font-family: Georgia, serif; font-size: 1.2em; }
  .bold { font-weight: 700; }
  .italic { font-style: italic; }
  .main { flex: 1; min-height: 0; display: flex; }
  .well { flex: 1; min-width: 0; overflow: auto; display: flex; align-items: flex-start; background: var(--well); box-shadow: var(--r-bevel-in); padding: var(--margin);
    /* room for the resize handles at the far edges */ padding-right: calc(var(--margin) + var(--handle-hit)); padding-bottom: calc(var(--margin) + var(--handle-hit)); }
  .stage { position: relative; flex: none; cursor: crosshair; touch-action: none; }
  .stage.tool-text { cursor: text; }
  .stage.tool-zoom { cursor: zoom-in; }
  .stage.tool-picker, .stage.tool-fill { cursor: cell; }
  .picture, .overlay, .float { position: absolute; left: 0; top: 0; image-rendering: pixelated; display: block; }
  .picture { background: #fff; }
  .overlay, .grid, .ants { pointer-events: none; }
  .grid { position: absolute; inset: 0;
    background-image: linear-gradient(to right, var(--grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
    background-size: var(--z) var(--z); }
  .float { cursor: move; }
  .ants { position: absolute; left: 0; top: 0; overflow: visible; }
  .ants :is(rect, polygon, polyline) { fill: none; stroke-width: 1px; shape-rendering: crispEdges; }
  .ant-under { stroke: #fff; }
  .ant-over { stroke: #000; stroke-dasharray: var(--ant-dash) var(--ant-dash); animation: ants var(--ant-ms) linear infinite; }
  @keyframes ants { to { stroke-dashoffset: calc(var(--ant-dash) * -2); } }
  .textbox { position: absolute; margin: 0; padding: 0; border: 0; outline: 1px dashed var(--r-select); resize: none; overflow: hidden; white-space: pre;
    -webkit-font-smoothing: none; }
  .resize-outline { position: absolute; left: 0; top: 0; pointer-events: none; outline: 1px dashed #000; }
  .handle { position: absolute; width: var(--handle-hit); height: var(--handle-hit); }
  .handle::after { content: ""; position: absolute; left: 0; top: 0; width: var(--handle); height: var(--handle); background: var(--handle-color); }
  .handle-e { left: 100%; top: calc(50% - var(--handle) / 2); cursor: ew-resize; }
  .handle-s { top: 100%; left: calc(50% - var(--handle) / 2); cursor: ns-resize; }
  .handle-se { left: 100%; top: 100%; cursor: nwse-resize; }
  .cell { flex: none; width: var(--cell-w); }

  /* Pebble: one-bit look — black handles, a plain grey desk behind the page. */
  :global(.os[data-skin="pebble"]) .doodle { --handle-color: #000; --well: repeating-conic-gradient(#808080 0 25%, #a0a0a0 0 50%) 0 0 / 2px 2px; }
</style>
