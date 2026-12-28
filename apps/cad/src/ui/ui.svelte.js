/**
 * View state that is not part of the document: display mode, section, measure, picking, the sketch tool, dialogs.
 */

export const DISPLAY_MODES = [
  {value: "shaded-edges", label: "Shaded + edges"},
  {value: "shaded", label: "Shaded"},
  {value: "wireframe", label: "Wireframe"},
  {value: "xray", label: "X-ray"},
];
export const AXES = [{value: "X", label: "X"}, {value: "Y", label: "Y"}, {value: "Z", label: "Z"}];
export const VIEWS = [
  {value: "iso", label: "Isometric"}, {value: "front", label: "Front"}, {value: "back", label: "Back"}, {value: "top", label: "Top"},
  {value: "bottom", label: "Bottom"}, {value: "left", label: "Left"}, {value: "right", label: "Right"},
];

class Ui {
  displayMode = $state("shaded-edges");
  projection = $state("perspective");
  showGrid = $state(true);
  /** Show every sketch in 3D, not only the ones no feature uses yet. */
  showAllSketches = $state(false);
  section = $state({enabled: false, axis: "Y", offset: 0, flip: false});
  /** Measure tool on, and its last result ({text, value}) for the status bar. */
  measuring = $state(false);
  measure = $state(null);
  /** What a click in the 3D view picks into: null, "edges", "faces" (fields of the open feature). */
  pick = $state(null);
  /** Choosing a sketch plane: null, "new" (a new sketch), or the id of the sketch that moves to the chosen plane. */
  planeTarget = $state(null);
  /** The sketch tool (see SketchCanvas) and the sketcher's last status. */
  tool = $state("select");
  sketchStatus = $state(null);
  sketchSelection = $state([]);
  /** What the 3D view hovers (a pick object) and what is selected on the model ({faces, edges}). */
  hover = $state(null);
  modelSelection = $state({faces: [], edges: [], bodies: []});
  /** Id of the feature whose name field is open in the tree (F2, the pencil, a command), or null. */
  renaming = $state(null);
  /** Which dialog is open: null, "shortcuts". */
  dialog = $state(null);
  /** The latest sketch view ({zoom, panX, panY, width, height}), handed to the 3D view as its locked camera. */
  sketchView = $state(null);
}

export const ui = new Ui();
