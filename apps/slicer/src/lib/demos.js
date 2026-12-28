/**
 * Demo projects in the UI: the list for menus and the start card, and loading one onto the plate.
 */
import {DEMO_PROJECTS, buildDemoObjects, getDemoProject} from "../demos/demoProjects.js";
import {store} from "../store/store.svelte.js";
import {bounds, makeModel} from "./placement.js";
import {startSlice} from "./actions.js";

const ICONS = {"calibration-cube": "mdi:cube-outline", "spiral-vase": "mdi:flower-tulip-outline", "support-bracket": "mdi:wrench-outline", "multi-object-plate": "mdi:view-grid-outline", "gear-and-tug": "mdi:cog-outline"};
const FALLBACK_ICON = "mdi:cube-outline";
const BASE_PROCESS = "process-standard";  // a demo's settings are overrides of this profile, so successive demos never pile up

export const DEMOS = DEMO_PROJECTS.map(project => ({id: project.id, title: project.title, blurb: project.blurb, icon: ICONS[project.id] ?? FALLBACK_ICON}));

/**
 * Command. Puts a demo on the plate (replacing what is there), applies its settings, slices it, and shows the preview
 * when the slice finishes (unless the user has changed something meanwhile, or `preview` is false).
 */
export async function loadDemo(id, {preview = true} = {}) {
  const project = getDemoProject(id);
  const {bedX, bedY} = store.values;
  const models = buildDemoObjects(project, {bedX, bedY}).map(({name, triangles}) => {
    const {min, max} = bounds(triangles);
    return makeModel(name, triangles, (min[0] + max[0]) / 2, (min[1] + max[1]) / 2);
  });
  store.checkpoint();
  store.chooseProfile("process", BASE_PROCESS);
  Object.assign(store.values, project.settings);
  store.setModels(models, null);
  store.persist();
  store.view = "prepare";
  store.setSlice({status: "idle", gcode: null, parsed: null, warnings: []});
  const revision = store.revision;
  await startSlice();
  if (preview && store.slice.status === "done" && store.revision === revision) store.view = "preview";
}
