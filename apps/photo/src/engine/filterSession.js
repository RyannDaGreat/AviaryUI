// A filter run on the active layer with a live preview: the filtered texture is drawn in place of the layer until the
// session is applied (one history step) or cancelled. See filters.js for the filters themselves.
import {getRenderer} from "../state/render.js";
import {coverDocument, paintTarget} from "../tools/stroke.js";
import {findNode} from "./doc.js";
import {rectIntersect} from "./rect.js";
import {docToUv, multiply, toMat3, translate} from "./affine.js";
import {BLEND_SELECTION, FILTERS, UNPREMULTIPLY, PREMULTIPLY} from "./filters.js";

const RASTERIZABLE_KINDS = new Set(["text", "group", "fill"]);  // layer kinds Layer > Rasterize turns into pixels

export class FilterSession {
  /**
   * Command (GPU, may grow the layer's surface in memory). Prepare to filter the active layer's pixels. Throws an Error
   * whose message tells the user why when the layer cannot be filtered.
   *
   * @param {import("../state/editor.svelte.js").Editor} editor
   * @param {string} filterId - A key of FILTERS
   */
  constructor(editor, filterId) {
    const active = editor.active;
    if (active && active.kind !== "raster") throw new Error(RASTERIZABLE_KINDS.has(active.kind) ? `Filters work on pixel layers: rasterize “${active.name}” first.` : `Filters work on pixel layers, and “${active.name}” is an adjustment layer.`);
    const where = paintTarget(editor);
    if (where.error) throw new Error(where.error);
    this.editor = editor;
    this.filter = FILTERS[filterId];
    this.node = where.node;
    const {doc, surface} = coverDocument(editor, where.node, "pixels");
    this.doc = doc;
    this.surface = surface;
    const {gpu, compositor} = getRenderer();
    this.gpu = gpu;
    this.compositor = compositor;
    const {width: w, height: h} = surface;
    this.original = gpu.acquire(w, h);
    gpu.draw(PREMULTIPLY, this.original, {uSource: compositor.surfaceTexture(surface)});
    this.final = null;
  }

  /** Query. What a filter's map parameter can read: a layer's texture and the matrix from this surface's pixels to its UV. */
  mapLayer = id => {
    const node = findNode(this.editor.doc.layers, id);
    if (!node?.surface) throw new Error("The displacement map layer is gone.");
    const matrix = multiply(docToUv(node.surface.rect), translate(this.surface.x, this.surface.y));
    return {texture: this.compositor.surfaceTexture(node.surface), matrix: toMat3(matrix)};
  };

  /** Command (GPU). Run the filter with these parameters and show the result in place of the layer. */
  update(params) {
    const {gpu, compositor, surface} = this;
    const {width: w, height: h} = surface;
    this.params = params;
    const filtered = this.filter.apply({gpu, source: this.original, w, h, params, aux: {empty: compositor.empty, mapLayer: this.mapLayer}});
    const final = gpu.acquire(w, h);
    const selection = this.doc.selection;
    gpu.draw(BLEND_SELECTION, final, {uOriginal: this.original, uFiltered: filtered, uSel: selection ? compositor.maskTexture(selection) : compositor.empty, uHasSel: Boolean(selection),
      uDocSize: [this.doc.width, this.doc.height], uOffset: [surface.x, surface.y]});
    gpu.release(filtered);
    gpu.release(this.final);
    this.final = final;
    this.editor.setScene({overrides: new Map([[this.node.id, {texture: final, rect: surface.rect, premultiplied: true}]])});
  }

  /** Command (GPU). Write the previewed result into the layer's pixels as one history step. */
  apply(label) {
    const {gpu, surface, editor} = this;
    if (!this.final) this.update(this.params ?? {});
    const bounds = this.doc.selection?.bounds;
    const rect = bounds ? rectIntersect(bounds, surface.rect) : surface.rect;
    if (!rect) return this.cancel();
    const out = gpu.acquire(surface.width, surface.height, "rgba8", true);
    gpu.draw(UNPREMULTIPLY, out, {uSource: this.final});
    const image = gpu.read(out, {x: rect.x - surface.x, y: rect.y - surface.y, w: rect.w, h: rect.h});
    gpu.release(out);
    editor.setScene({overrides: null});
    editor.paint(label, surface, rect, ctx => ctx.putImageData(image, rect.x - surface.x, rect.y - surface.y), {icon: this.filter.icon, doc: this.doc});
    this.dispose();
  }

  /** Command. Drop the preview and leave the layer unchanged. */
  cancel() {
    this.editor.setScene({overrides: null});
    this.dispose();
  }

  /** Command. Free the textures this session holds. */
  dispose() {
    this.gpu.release(this.original);
    this.gpu.release(this.final);
    this.final = null;
  }
}
