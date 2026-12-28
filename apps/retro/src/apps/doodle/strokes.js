/*
  What each tool does with the pointer. startStroke() makes a controller for a press on the picture:

    controller = {
      move(p, event)   pointer moved while pressed
      up(p, event)     pointer released
      down?(p, event)  a further press, for tools that take several (curve, polygon) while `waiting` is true
      hover?(p, event) pointer moved without a press while `waiting` (the polygon's rubber band)
      finish()         complete a waiting tool as it stands (tool change, save...)
      cancel()         abandon it (Escape)
      waiting          true while the tool expects another press
    }

  p is a picture pixel [x, y] (may lie outside the picture while dragging). Controllers draw through `api`, which
  Doodle.svelte builds: api.picture (Picture), api.fore(button) / api.back(button) (RGBA drawing colours: the right
  button swaps them), api.fillPaint(button) (colour or pattern for fills, brushes and sprays), api.shapePaints(button)
  ({outline, inside} paints for the fill style), api.opt (current tool options, resolved), api.setMarquee(m),
  api.setDragSize(text), api.makeSelection(sel), api.pickColor(rgba, button), api.magnify(p, button),
  api.openText(p), api.done() (the stroke ended; tools like the picker go back to the previous tool).
*/
import {
  linePoints, pathPoints, snapLine, snapSquare, rectFromPoints, bezierPoints, stampMask, brushOffsets, shapeMasks,
  polygonMask, floodMask, paintMask, sprayPoints, getPixel,
} from "./raster.js";
import {ROUND_RADIUS} from "./tools.js";

const SPRAY_MS = 30;               // airbrush tick: paint keeps building up while the button is held still
const SPRAY_DOTS_PER_AREA = 0.06;  // dots per tick per square pixel of the spray disc
const CLOSE_PX = 4;                // a polygon click this close to its first corner closes it
const DOUBLE_CLICK_MS = 500;       // two polygon clicks this close in time (and CLOSE_PX in space) close the shape

/**
 * Command (the controller draws). A controller for a press with `tool` at picture pixel p.
 *
 * Args:
 *   tool (string): tool id (tools.js)
 *   p ([x, y]): pressed pixel
 *   event (PointerEvent): the press (button 0 left, 2 right; shiftKey)
 *   api (object): drawing services, see the top of this file
 */
export function startStroke(tool, p, event, api) {
  const make = {
    pencil: () => freehand(api, p, event, [[0, 0]], {color: api.fore(event.button)}),
    brush: () => freehand(api, p, event, brushOffsets(api.opt.brush.shape, api.opt.brush.size), api.fillPaint(event.button)),
    eraser: () => freehand(api, p, event, brushOffsets("square", api.opt.eraser), {color: api.back(0)}, event.button === 2 ? api.fore(0) : null),
    airbrush: () => airbrush(api, p, event),
    fill: () => fill(api, p, event),
    picker: () => picker(api, p, event),
    zoom: () => magnifier(api, p, event),
    line: () => line(api, p, event),
    curve: () => curve(api, p, event),
    rect: () => box(api, p, event, "rect"),
    ellipse: () => box(api, p, event, "ellipse"),
    "round-rect": () => box(api, p, event, "round"),
    polygon: () => polygon(api, p, event),
    "select-rect": () => selectRect(api, p),
    "select-free": () => selectFree(api, p),
    text: () => text(api, p),
  }[tool];
  if (!make) throw new Error(`No stroke for tool "${tool}"`);
  return make();
}

/** Pure function. A controller's no-op pieces, so each tool lists only what it does. */
function base() {
  return {move() {}, up() {}, finish() {}, cancel() {}, waiting: false};
}

/** Command. Pencil, brush and eraser: stamp a tip along the pointer's path. `only` limits painting to one colour. */
function freehand(api, p, event, offsets, paint, only = null) {
  const work = api.picture.edit();
  let last = p;
  const stamp = points => api.picture.show(paintMask(work, stampMask(points, offsets), paint, only));
  stamp([p]);
  return {...base(),
    move(q) { stamp(linePoints(last, q)); last = q; },
    up() { api.picture.commit(); api.done(); },
  };
}

/** Command. Airbrush: sprays dots round the pointer on a timer while pressed. */
function airbrush(api, p, event) {
  const work = api.picture.edit(), size = api.opt.spray, paint = api.fillPaint(event.button);
  const dots = Math.max(1, Math.round(Math.PI * (size / 2) ** 2 * SPRAY_DOTS_PER_AREA));
  let at = p;
  const spray = () => api.picture.show(paintMask(work, stampMask(sprayPoints(at[0], at[1], size, dots), [[0, 0]]), paint));
  spray();
  const timer = setInterval(spray, SPRAY_MS);
  return {...base(),
    move(q) { at = q; spray(); },
    up() { clearInterval(timer); api.picture.commit(); api.done(); },
    cancel() { clearInterval(timer); api.picture.cancel(); },
  };
}

/** Command. Fill: floods the clicked area of one colour (tolerance 0) with the colour or pattern. */
function fill(api, p, event) {
  const work = api.picture.edit(), region = floodMask(work, p[0], p[1]);
  if (region) api.picture.show(paintMask(work, region, api.fillPaint(event.button)));
  api.picture.commit();
  api.done();
  return base();
}

/** Command. Colour picker: takes the pixel's colour as foreground (right button: background), then hands back. */
function picker(api, p, event) {
  const colour = getPixel(api.picture.read(), p[0], p[1]);
  if (colour) api.pickColor([colour[0], colour[1], colour[2], 255], event.button);
  return {...base(), up() { api.done(true); }};
}

/** Command. Magnifier: zooms in on the clicked point (right button, or choosing the Magnifier again while zoomed: back out). */
function magnifier(api, p, event) {
  api.magnify(p, event.button);
  return {...base(), up() { api.done(true); }};
}

/** Pure function. The stroke mask of a pixel path drawn with the current line width (round tip). */
function widthMask(api, points) {
  return stampMask(points, brushOffsets("round", api.opt.width));
}

/** Command. Line: rubber-band preview while dragging; Shift snaps to 45°. */
function line(api, p, event) {
  const paint = {color: api.fore(event.button)};
  let end = p;
  const mask = () => widthMask(api, linePoints(p, end));
  const track = (q, e) => {
    end = e.shiftKey ? snapLine(p, q) : q;
    api.picture.preview([{mask: mask(), paint}]);
    api.setDragSize(`${end[0] - p[0]} x ${end[1] - p[1]}`);
  };
  track(p, event);
  return {...base(),
    move: track,
    up(q, e) {
      track(q, e);
      api.picture.clearPreview();
      api.picture.show(paintMask(api.picture.edit(), mask(), paint));
      api.picture.commit();
      api.done();
    },
    cancel() { api.picture.clearPreview(); },
  };
}

/** Command. Curve: drag the straight line, then drag twice more to pull it into a curve (period two-bend curve). */
function curve(api, p, event) {
  const paint = {color: api.fore(event.button)};
  let start = p, end = p, c1 = null, c2 = null, stage = 0;  // 0 line, 1 first bend, 2 second bend
  const points = () => c1 ? bezierPoints(start, c1, c2, end) : linePoints(start, end);
  const draw = () => api.picture.preview([{mask: widthMask(api, points()), paint}]);
  const commit = () => {
    api.picture.clearPreview();
    api.picture.show(paintMask(api.picture.edit(), widthMask(api, points()), paint));
    api.picture.commit();
  };
  draw();
  const controller = {...base(),
    move(q) {
      if (stage === 0) end = q;
      else if (stage === 1) c1 = c2 = q;
      else c2 = q;
      draw();
    },
    up() {
      stage++;
      controller.waiting = stage < 3;
      if (stage === 3) { commit(); api.done(); }
    },
    down(q) {
      if (stage === 1) c1 = c2 = q;
      else c2 = q;
      draw();
    },
    finish() { if (stage > 0) commit(); else api.picture.clearPreview(); },
    cancel() { api.picture.clearPreview(); },
  };
  return controller;
}

/** Command. Rectangle, ellipse, rounded rectangle: drag a box; Shift makes it square. Uses the fill style. */
function box(api, p, event, kind) {
  const paints = api.shapePaints(event.button);
  let corner = p;
  const items = () => {
    const rect = rectFromPoints(p, corner);
    const {outline, inside} = shapeMasks(kind, rect, paints.outline ? api.opt.width : 0, ROUND_RADIUS);
    return [paints.inside && {mask: inside, paint: paints.inside}, paints.outline && {mask: outline, paint: paints.outline}].filter(Boolean);
  };
  const track = (q, e) => {
    corner = e.shiftKey ? snapSquare(p, q) : q;
    api.picture.preview(items());
    const rect = rectFromPoints(p, corner);
    api.setDragSize(`${rect.w} x ${rect.h}`);
  };
  track(p, event);
  return {...base(),
    move: track,
    up(q, e) {
      track(q, e);
      api.picture.clearPreview();
      const work = api.picture.edit();
      for (const {mask, paint} of items()) api.picture.show(paintMask(work, mask, paint));
      api.picture.commit();
      api.done();
    },
    cancel() { api.picture.clearPreview(); },
  };
}

/** Command. Polygon: drag the first side, then click each further corner; double-click (or click the start) closes it. */
function polygon(api, p, event) {
  const paints = api.shapePaints(event.button);
  const corners = [p];
  let tip = p, lastUp = {at: -Infinity, p: null};
  const snapped = (q, e) => e.shiftKey ? snapLine(corners.at(-1), q) : q;
  const openPath = () => widthMask(api, pathPoints([...corners, tip]));
  const draw = () => api.picture.preview([{mask: openPath(), paint: paints.outline ?? paints.inside}]);
  const close = () => {
    api.picture.clearPreview();
    const work = api.picture.edit(), ring = [...corners, corners[0]];
    if (paints.inside) api.picture.show(paintMask(work, polygonMask(corners), paints.inside));
    if (paints.outline) api.picture.show(paintMask(work, widthMask(api, pathPoints(ring)), paints.outline));
    api.picture.commit();
    controller.waiting = false;
    api.done();
  };
  draw();
  const controller = {...base(),
    move(q, e) { tip = snapped(q, e); draw(); },
    hover(q, e) { tip = snapped(q, e); draw(); },
    up(q, e) {
      tip = snapped(q, e);
      const [first, last] = [corners[0], corners.at(-1)];
      if (corners.length > 2 && Math.hypot(tip[0] - first[0], tip[1] - first[1]) <= CLOSE_PX) return close();
      const now = performance.now(), double = now - lastUp.at < DOUBLE_CLICK_MS && Math.hypot(tip[0] - lastUp.p[0], tip[1] - lastUp.p[1]) <= CLOSE_PX;
      lastUp = {at: now, p: tip};
      if (double && corners.length > 2) return close();
      if (tip[0] !== last[0] || tip[1] !== last[1]) corners.push(tip);
      controller.waiting = true;
      draw();
    },
    down(q, e) { tip = snapped(q, e); draw(); },
    finish() { if (corners.length > 1) close(); else api.picture.clearPreview(); },
    cancel() { api.picture.clearPreview(); },
  };
  return controller;
}

/** Command. Rectangle select: drag a marquee; releasing makes the selection. */
function selectRect(api, p) {
  let rect = rectFromPoints(p, p);
  const track = q => {
    rect = rectFromPoints(p, q);
    api.setMarquee({rect});
    api.setDragSize(`${rect.w} x ${rect.h}`);
  };
  track(p);
  return {...base(),
    move: track,
    up(q) {
      track(q);
      api.setMarquee(null);
      if (q[0] !== p[0] || q[1] !== p[1]) api.makeSelection(rect);
      api.done();
    },
    cancel() { api.setMarquee(null); },
  };
}

/** Command. Free-form select: draw round an area; releasing closes the loop and makes the selection. */
function selectFree(api, p) {
  const points = [p];
  api.setMarquee({points});
  return {...base(),
    move(q) {
      const last = points.at(-1);
      if (q[0] !== last[0] || q[1] !== last[1]) points.push(q);
      api.setMarquee({points: [...points]});
    },
    up() {
      api.setMarquee(null);
      if (points.length > 2) {
        const mask = polygonMask(points);
        api.makeSelection({x: mask.x, y: mask.y, w: mask.w, h: mask.h, points});
      }
      api.done();
    },
    cancel() { api.setMarquee(null); },
  };
}

/** Command. Text: opens the text box where the pointer is released. */
function text(api, p) {
  return {...base(), up() { api.openText(p); api.done(); }};
}

