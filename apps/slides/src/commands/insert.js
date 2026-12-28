/**
 * Insert commands (shapes, lines, text box, image, table, chart, icons, slide number, date) and the table and chart
 * commands that act on a selected table or chart. Shapes and lines arm a drawing tool: the next drag on the canvas
 * draws it (Escape cancels). They have no keys of their own.
 */
import {app, currentSlide, selectedElements} from "../lib/state/app.svelte.js";
import {GEOMS} from "../lib/model/shapes.js";
import {CHART_TYPES} from "../lib/model/chart.js";
import {insertImagesFromComputer} from "../io/assets.js";
import {insertTable, insertChart, insertFooter, elementDialogs, armTool, toolIs} from "../elements/insert.svelte.js";
import {selectedTable, insertRowAt, insertColAt, deleteRows, deleteCols, deleteTable, mergeSelection, splitSelection, canMerge, canSplit, distribute,
  setTableStyle, tableEdit} from "../elements/table-edit.svelte.js";
import {slug} from "./predicates.js";

const inCanvas = c => c.canvas;
const tableOn = () => Boolean(selectedTable());
const TABLE_PRESETS = [[2, 2], [3, 3], [4, 4], [5, 3], [6, 4]];  // [rows, columns]; the ribbon's picker takes any size
const LINES = [
  ["line", "Line", "mdi:vector-line", {type: "connector", route: "straight", headEnd: "none", tailEnd: "none"}],
  ["arrow", "Arrow", "mdi:arrow-top-right", {type: "connector", route: "straight", headEnd: "none", tailEnd: "triangle"}],
  ["elbow", "Elbow connector", "mdi:vector-polyline", {type: "connector", route: "elbow", headEnd: "none", tailEnd: "triangle"}],
  ["curved", "Curved connector", "mdi:vector-curve", {type: "connector", route: "curved", headEnd: "none", tailEnd: "triangle"}],
];
const TABLE_TOGGLES = [["header", "Header row", "mdi:page-layout-header"], ["banded", "Banded rows", "mdi:view-sequential"], ["firstCol", "First column", "mdi:page-layout-sidebar-left"]];

const TEXT_BOX = {type: "textbox"};
const shapeTool = geom => ({type: "shape", geom});

// A geom with no group (the icon) is not a drawn shape: Icon… inserts it, so it has no Shape row.
export const INSERT = [
  {id: "insert-text-box", label: "Text box", icon: "mdi:format-text-variant-outline", when: inCanvas, state: () => toolIs(TEXT_BOX), run: () => armTool(TEXT_BOX)},
  ...Object.entries(GEOMS).filter(([, info]) => info.group !== null).map(([geom, info]) => ({id: `insert-shape-${slug(geom)}`, label: `Shape: ${info.name}`, icon: "mdi:shape-outline", when: inCanvas,
    state: () => toolIs(shapeTool(geom)), run: () => armTool(shapeTool(geom))})),
  ...LINES.map(([id, label, icon, tool]) => ({id: `insert-${id}`, label, icon, when: inCanvas, state: () => toolIs(tool), run: () => armTool(tool)})),
  {id: "insert-image", label: "Image from this computer…", icon: "mdi:image-outline", when: inCanvas, run: insertImagesFromComputer},
  ...TABLE_PRESETS.map(([rows, cols]) => ({id: `insert-table-${rows}x${cols}`, label: `Table ${rows} × ${cols}`, icon: "mdi:table-large-plus", when: inCanvas, run: () => insertTable(rows, cols)})),
  ...CHART_TYPES.map(type => ({id: `insert-chart-${slug(type.value)}`, label: `${type.label} chart`, icon: type.icon, when: inCanvas, run: () => insertChart(type.value)})),
  {id: "insert-icon", label: "Icon…", icon: "mdi:emoticon-happy-outline", when: inCanvas, run: () => { elementDialogs.icons = true; }},
  {id: "insert-slide-number", label: "Slide number", icon: "mdi:pound-box-outline", when: c => c.view === "normal" && Boolean(currentSlide()), run: () => insertFooter("number")},
  {id: "insert-date", label: "Date", icon: "mdi:calendar-today", when: inCanvas, run: () => insertFooter("date")},
];

export const TABLE = [
  {id: "table-row-above", label: "Insert row above", icon: "mdi:table-row-plus-before", when: inCanvas, enabled: tableOn, run: () => insertRowAt("above")},
  {id: "table-row-below", label: "Insert row below", icon: "mdi:table-row-plus-after", when: inCanvas, enabled: tableOn, run: () => insertRowAt("below")},
  {id: "table-column-left", label: "Insert column left", icon: "mdi:table-column-plus-before", when: inCanvas, enabled: tableOn, run: () => insertColAt("left")},
  {id: "table-column-right", label: "Insert column right", icon: "mdi:table-column-plus-after", when: inCanvas, enabled: tableOn, run: () => insertColAt("right")},
  {id: "table-delete-rows", label: "Delete rows", icon: "mdi:table-row-remove", when: inCanvas, enabled: c => tableOn(c) && Boolean(tableEdit.range || tableEdit.cell), run: deleteRows},
  {id: "table-delete-columns", label: "Delete columns", icon: "mdi:table-column-remove", when: inCanvas, enabled: c => tableOn(c) && Boolean(tableEdit.range || tableEdit.cell), run: deleteCols},
  {id: "table-distribute-rows", label: "Distribute rows", icon: "mdi:table-row-height", when: inCanvas, enabled: tableOn, run: () => distribute("rows")},
  {id: "table-distribute-columns", label: "Distribute columns", icon: "mdi:table-column-width", when: inCanvas, enabled: tableOn, run: () => distribute("cols")},
  {id: "table-merge-cells", label: "Merge cells", icon: "mdi:table-merge-cells", when: inCanvas, enabled: () => canMerge(), run: mergeSelection},
  {id: "table-split-cell", label: "Split cell", icon: "mdi:table-split-cell", when: inCanvas, enabled: () => canSplit(), run: splitSelection},
  {id: "table-delete", label: "Delete table", icon: "mdi:table-remove", when: inCanvas, enabled: tableOn, run: deleteTable},
  ...TABLE_TOGGLES.map(([key, label, icon]) => ({id: `table-${slug(key)}`, label, icon, when: inCanvas, enabled: tableOn, state: () => Boolean(selectedTable()?.style?.[key]),
    run: () => setTableStyle(label, key, !selectedTable().style?.[key])})),
  {id: "chart-edit-data", label: "Edit chart data…", icon: "mdi:table-edit", when: inCanvas, enabled: c => c.selected === 1 && selectedElements()[0]?.type === "chart",
    run: () => { elementDialogs.chart = app.selection[0]; }},
];
