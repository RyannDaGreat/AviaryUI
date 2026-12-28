/**
 * The built-in demo projects. Each demo module exports `meta` ({id, name, description}) and a default `build()` that
 * returns ProjectData (see ../lib/composite.js). Building happens when a demo is opened, not at start-up.
 */
import * as penguin from "./penguin_hero.js";
import * as meadow from "./meadow_tiles.js";
import * as effects from "./effects_sheet.js";
import * as harbor from "./harbor_dusk.js";

export const DEMOS = [penguin, meadow, effects, harbor].map(module => ({...module.meta, build: module.default}));

/**
 * Query. A demo by id; throws for an unknown id so a bad ?demo= URL is reported, not ignored.
 *
 * @param {string} id
 * @returns {{id: string, name: string, description: string, build: () => object}}
 *
 * @example demoById("penguin_hero").name // "Pip the Penguin"
 */
export function demoById(id) {
  const found = DEMOS.find(demo => demo.id === id);
  if (!found) throw new Error(`No demo "${id}". Demos: ${DEMOS.map(demo => demo.id).join(", ")}`);
  return found;
}
