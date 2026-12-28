/**
 * Demo projects: a model (or several) plus the settings that show off a slicer feature. The UI lists DEMO_PROJECTS, builds the objects with
 * buildDemoObjects and merges `settings` (overrides of the flat settings object) over the user's profile.
 */
import {DEMO_MODELS, generateModel} from "./models.js";
import {matMultiply, matRotationZ, matScale, matTranslation, transformTriangles} from "../formats/mesh.js";

/** The bed the item positions are written for (the default 220 x 220 printer); other beds shift everything to stay centred. */
export const DEMO_BED_MM = 220;
const BED_CENTER = DEMO_BED_MM / 2;

/**
 * @typedef {{model: string, x: number, y: number, rotZ?: number, scale?: number, args?: any[], name?: string}} DemoItem
 *   model: key of DEMO_MODELS; x, y: bed coordinates (mm) of the object's XY centre on a 220 mm bed; rotZ in degrees (counter-clockwise);
 *   scale uniform; args: passed to the generator (e.g. [20] for the gear's tooth count).
 */

/** @type {{id: string, title: string, blurb: string, settings: Record<string, any>, items: DemoItem[]}[]} */
export const DEMO_PROJECTS = [
  {
    id: "calibration-cube",
    title: "Calibration cube",
    blurb: "A chamfered 20 mm cube with a hole through it, sliced with gyroid infill and three walls. The quickest way to see every layer type.",
    settings: {layerHeight: 0.2, wallCount: 3, topLayers: 5, bottomLayers: 4, infillPattern: "gyroid", infillDensity: 15, adhesion: "skirt"},
    items: [{model: "cube", x: BED_CENTER, y: BED_CENTER}],
  },
  {
    id: "spiral-vase",
    title: "Spiral vase",
    blurb: "A 70 mm vase of revolution printed in vase mode: one continuous spiral outer wall, solid bottom, no infill, no seams.",
    settings: {vaseMode: true, layerHeight: 0.24, firstLayerHeight: 0.28, lineWidth: 0.45, bottomLayers: 4, adhesion: "none", speedOuterWall: 35},
    items: [{model: "vase", x: BED_CENTER, y: BED_CENTER}],
  },
  {
    id: "support-bracket",
    title: "Support bracket",
    blurb: "A shelf bracket whose arm hangs 54 mm into the air. Support, interface layers and a brim keep it standing and sticking.",
    settings: {supportEnabled: true, supportType: "buildplate", supportAngle: 45, supportDensity: 15, supportRoofLayers: 2, adhesion: "brim", brimWidth: 5, infillPattern: "triangles", infillDensity: 25},
    items: [{model: "bracket", x: BED_CENTER, y: BED_CENTER}],
  },
  {
    id: "multi-object-plate",
    title: "Multi-object plate",
    blurb: "Four different parts printed layer by layer together: honeycomb infill, travel between islands, retraction, a skirt around everything.",
    settings: {layerHeight: 0.2, infillPattern: "honeycomb", infillDensity: 18, adhesion: "skirt", skirtLoops: 2, retractDistance: 4.5},
    items: [
      {model: "gear", x: 55, y: 85},
      {model: "torus", x: 115, y: 85},
      {model: "cube", x: 165, y: 85},
      {model: "plaque", x: BED_CENTER, y: 150},
    ],
  },
  {
    id: "gear-and-tug",
    title: "Gear and tugboat",
    blurb: "A spur gear next to a small tugboat at fine layer height with a brim: curved walls, stepped decks, lots of small islands.",
    settings: {layerHeight: 0.16, firstLayerHeight: 0.2, wallCount: 3, infillPattern: "lines", infillDensity: 20, adhesion: "brim", brimWidth: 4},
    items: [
      {model: "gear", x: 65, y: BED_CENTER},
      {model: "tugboat", x: 140, y: BED_CENTER, rotZ: 20},
    ],
  },
];

/**
 * Pure function. Looks a demo project up by id; throws for an unknown id.
 * @param {string} id
 * @returns {object} the project
 * @example getDemoProject("spiral-vase").settings.vaseMode // true
 */
export function getDemoProject(id) {
  const project = DEMO_PROJECTS.find(p => p.id === id);
  if (!project) throw new Error(`unknown demo "${id}" (known: ${DEMO_PROJECTS.map(p => p.id).join(", ")})`);
  return project;
}

/**
 * Pure function. Builds the printable objects of a demo, placed in bed coordinates (rotation about the model's own centre, uniform scale,
 * then the XY centre moved to the item position; the model already stands on z = 0).
 * @param {{items: DemoItem[]}} project
 * @param {{bedX?: number, bedY?: number}} [bed] actual bed size, mm (items are shifted so the layout stays centred)
 * @returns {{name: string, triangles: Float32Array}[]}
 * @example buildDemoObjects(getDemoProject("calibration-cube"))[0].name // "Calibration cube"
 */
export function buildDemoObjects(project, {bedX = DEMO_BED_MM, bedY = DEMO_BED_MM} = {}) {
  const shiftX = (bedX - DEMO_BED_MM) / 2, shiftY = (bedY - DEMO_BED_MM) / 2;
  return project.items.map(item => {
    if (!(item.model in DEMO_MODELS)) throw new Error(`demo item uses unknown model "${item.model}"`);
    const scale = item.scale ?? 1;
    const rotation = ((item.rotZ ?? 0) * Math.PI) / 180;
    const matrix = matMultiply(matTranslation(item.x + shiftX, item.y + shiftY, 0), matMultiply(matRotationZ(rotation), matScale(scale, scale, scale)));
    return {name: item.name ?? DEMO_MODELS[item.model].title, triangles: transformTriangles(generateModel(item.model, ...(item.args ?? [])), matrix)};
  });
}
