// The menu bar's contents: command ids (see commands/*.js) and {header} group headings, in menu order.
import {ADJUSTMENT_IDS} from "../engine/adjustments.js";
import {FILTERS} from "../engine/filters.js";
import {DEMOS} from "../demos/index.js";
import {FAMILIES} from "../commands/view.js";

/** Each menu: its label, its width in squares, and its rows. */
export const MENUS = [
  {label: "File", width: 10, items: [
    "file.new", "file.open", "file.paste", {header: "Save"}, "file.save", "file.saveAs", "file.export", "file.exportPng", "file.close"]},
  {label: "Edit", width: 10, items: [
    "edit.undo", "edit.redo", {header: "Clipboard"}, "edit.cut", "edit.copy", "edit.copyMerged", "edit.paste", {header: "Fill"}, "edit.fillFg", "edit.fillBg", "edit.clear", {header: "Transform"}, "edit.transform", "edit.flipLayerH", "edit.flipLayerV"]},
  {label: "Image", width: 10, items: [
    "image.canvasSize", "image.imageSize", "image.cropToSelection", "image.trim", {header: "Rotate canvas"}, "image.rotateCw", "image.rotateCcw", "image.rotate180", "image.flipH", "image.flipV", {header: "Pixels"}, "image.invert", "image.desaturate", "layer.flatten"]},
  {label: "Layer", width: 11, items: [
    "layer.new", "layer.newGroup", "layer.newFill", "layer.duplicate", "layer.delete",
    {header: "New adjustment layer"}, ...ADJUSTMENT_IDS.map(type => `adjust.add.${type}`),
    {header: "Mask"}, "layer.maskReveal", "layer.maskHide", "layer.maskSelection", "layer.maskMode", "layer.maskToggle", "layer.maskApply", "layer.maskDelete",
    {header: "Arrange"}, "layer.group", "layer.ungroup", "layer.clip", "layer.forward", "layer.backward", "layer.front", "layer.back", "layer.lock",
    {header: "Combine"}, "layer.viaCopy", "layer.viaCut", "layer.mergeDown", "layer.mergeVisible", "layer.rasterize"]},
  {label: "Select", width: 10, items: [
    "select.all", "select.deselect", "select.reselect", "select.inverse", {header: "Refine"}, "select.feather", "select.grow", "select.shrink", "select.border", "select.colorRange", "select.layerPixels",
    {header: "Saved selections"}, "select.save", "select.load", "view.quickMask"]},
  {label: "Filter", width: 10, items: ["filter.repeat", {header: "Filters"}, ...Object.entries(FILTERS).filter(([, filter]) => !filter.quick).map(([id]) => `filter.${id}`)]},
  {label: "View", width: 10, items: [
    "view.zoomIn", "view.zoomOut", "view.fit", "view.actual", "view.double", "view.half", "view.grid", "view.quickMask", {header: "Mode"}, "view.theme",
    {header: "Colours"}, ...FAMILIES.map(family => `view.family.${family}`), {header: "Panels"}, "view.panel.layers", "view.panel.adjust", "view.panel.history", "view.panel.navigator"]},
  {label: "Demos", width: 12, items: DEMOS.map(demo => `demo.${demo.id}`)},
];
