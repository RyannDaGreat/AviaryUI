/**
 * Story threads and wizards as natural kinds of the structure generator (structures/kinds.js). A "story" cell (512 blocks) holds at most one
 * thread: a chain of note stops and an end stop where a person waits, spread across the cell. Each stop is its own part of the plan, so
 * a column only draws the stop it touches. The plan keeps the notes' text with the compass direction of the next stop filled in.
 */
import {rng, hash3} from "../noise.js";
import {makeScene, viewSpot} from "../vignettes/scene.js";
import {surveyOf, Survey} from "../vignettes/probe.js";
import {blocked, weightedOrder, withKeep, BLOCKERS} from "../vignettes/plan.js";
import {makeField} from "../vignettes/rarity.js";
import {STORY} from "../vignettes/rules.js";
import {THREADS} from "./threads.js";
import {layoutStops} from "./layout.js";
import {drawNoteStop, drawEndStop} from "./stops.js";
import {directionText} from "./compass.js";
import {WIZARD_KIND, forcedWizard} from "./wizards.js";

/**
 * Story cells: size, chance a cell holds a thread, the margin kept clear at the cell edge (so stops stay inside), salt. A thread of one kind
 * stands in at most one cell within STORY.cells cells of any other (rules.js), and a region (4 x 4 cells) holds at most `max` threads.
 */
export const STORY_GRID = {cell: 512, chance: 1, margin: 40, salt: 7800, region: {size: 2048, max: 6}};
/** The threads' own anchor field (rarity.js): spacing.any is 0, so only the budget and the per-thread distance apply. */
export const STORY_FIELD = makeField({salt: STORY_GRID.salt, cell: STORY_GRID.cell, chance: STORY_GRID.chance, inset: STORY_GRID.margin, region: STORY_GRID.region, spacing: {any: 0}});
/** Half size of the part of the plan around each stop (blocks), for a note stop and the end stop (the end stop's is also the space kept clear of other structures for every stop). */
const NOTE_REACH = 5, END_REACH = 9;
/** Kinds a story stop keeps clear of: all the earlier structures and the vignettes and secrets. */
const STORY_BLOCKERS = [...BLOCKERS, "vignette", "secret"];
/** View of the first stop for the Places menu: where the visitor stands in front of it, and the pitch. */
const FIRST_VIEW = [0, -6], VIEW_PITCH = 0.1;

/**
 * Pure function. The note text with `{next}` replaced.
 *
 * @example fillNext("Go {next}.", "north, about 50 steps") // "Go north, about 50 steps."
 */
export const fillNext = (text, next) => text.replaceAll("{next}", next);

/** Pure function. The kinds of stop of a thread in order: the notes, then the end. @example stopKinds({notes: [{site: "land"}], end: {site: "hill"}}) // ["land", "hill"] */
export const stopKinds = thread => [...thread.notes.map(n => n.site), thread.end.site];

/**
 * Query. Builds the plan of a thread at laid-out stops.
 *
 * @param {object} gen @param {object} thread @param {Array<{x: number, z: number, L: number, rot: number}>} stops
 */
export function makeStoryPlan(gen, thread, stops) {
  const parts = [], entities = [], last = stops.length - 1;
  stops.forEach((site, i) => {
    const reach = i === last ? END_REACH : NOTE_REACH, seed = hash3(gen.seed, site.x, site.z, 7850);
    const draw = s => {
      if (i === last) drawEndStop(s, thread.end);
      else {
        const note = thread.notes[i], next = stops[i + 1], target = {x: next.x + 0.5, z: next.z + 0.5};
        drawNoteStop(s, note, {thread: thread.id, index: i, text: fillNext(note.text, directionText(site, next)), target});
      }
    };
    const scene = (b) => makeScene({gen, b, ox: site.x, oz: site.z, rot: site.rot, L: site.L, seed});
    const planning = scene(null);
    draw(planning);
    entities.push(...planning.entities);
    parts.push({rect: [site.x - reach, site.z - reach, site.x + reach, site.z + reach], draw: b => draw(scene(b))});
  });
  const xs = stops.map(p => p.x), zs = stops.map(p => p.z), pad = END_REACH, first = stops[0];
  const rect = [Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad];
  const eye = viewSpot(first, FIRST_VIEW);
  return {
    kind: "story", type: thread.id, name: thread.title, rect, centre: [first.x, first.z], radius: Math.hypot(rect[2] - rect[0], rect[3] - rect[1]) / 2,
    spec: {thread: thread.id, stops}, entities, parts,
    view: {x: eye.x, y: gen.surfaceY(Math.floor(eye.x), Math.floor(eye.z)) + 1, z: eye.z, yaw: eye.yaw, pitch: VIEW_PITCH},
  };
}

/**
 * Query. The plan of one story cell: threads are tried in a weighted order until one fits the cell's ground and keeps clear of other structures.
 *
 * @param {object} gen @param {number} ix @param {number} iz @param {Function} near
 */
function planStoryCell(gen, ix, iz, near) {
  const a = STORY_FIELD.kept(gen.seed, ix, iz);
  if (!a) return null;
  const rnd = rng(hash3(gen.seed, ix, iz, STORY_GRID.salt + 9));
  const {cell, margin} = STORY_GRID, bounds = [ix * cell + margin, iz * cell + margin, (ix + 1) * cell - margin - 1, (iz + 1) * cell - margin - 1], sv = surveyOf(gen, bounds);
  const clear = site => !blocked(withKeep(near), [site.x - END_REACH, site.z - END_REACH, site.x + END_REACH, site.z + END_REACH], END_REACH, site.x, site.z, STORY_BLOCKERS);
  const allowed = THREADS.filter(t => STORY_FIELD.free(gen.seed, a, `story:${t.id}`, STORY.cells * STORY_GRID.cell));
  for (const thread of weightedOrder(allowed, t => t.weight, rnd, allowed.length)) {
    const kinds = stopKinds(thread), stops = layoutStops(sv, kinds, rnd, clear);
    if (stops) { const plan = makeStoryPlan(gen, thread, stops); plan.spec.anchor = {ix, iz, x: a.x, z: a.z}; return plan; }
  }
  return null;
}
/** Natural kinds to add to the list in ../structures/kinds.js (after the vignettes, so stops keep clear of those). */
export const STORY_KINDS = [{name: "story", cell: STORY_GRID.cell, plan: planStoryCell}, WIZARD_KIND];

/**
 * Query. The plan of a forced request {kind: "story", type: threadId, x, z}: the first stop is the nearest fitting ground to (x, z) and the
 * others follow as in the world. Or {kind: "wizard", type, x, z}.
 *
 * @throws {Error} for an unknown type, or when the thread does not fit around (x, z)
 */
export function forcedStory(gen, req) {
  if (req.kind === "wizard") return forcedWizard(gen, req);
  const thread = THREADS.find(t => t.id === req.type);
  if (!thread) throw new Error(`unknown story thread "${req.type}"`);
  const half = STORY_GRID.cell / 2, sv = new Survey(gen, [req.x - half, req.z - half, req.x + half, req.z + half]);
  const stops = layoutStops(sv, stopKinds(thread), rng(hash3(gen.seed, req.x, req.z, STORY_GRID.salt)), () => true, {x: req.x, z: req.z});
  if (!stops) throw new Error(`story thread "${req.type}" does not fit around ${req.x}, ${req.z}`);
  return makeStoryPlan(gen, thread, stops);
}
