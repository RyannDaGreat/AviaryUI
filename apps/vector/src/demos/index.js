/**
 * The built-in demo documents. Each module default-exports a function that builds a fresh Document (new ids every
 * time), so opening a demo twice gives two independent copies.
 */
export const DEMOS = [
  {id: "logos", name: "Logo exploration sheet", load: () => import("./logos.js")},
  {id: "poster", name: "Poster", load: () => import("./poster.js")},
  {id: "icons", name: "Icon set", load: () => import("./icons.js")},
  {id: "scene", name: "Illustrated scene", load: () => import("./scene.js")},
];

/**
 * Command (loads a module). Builds the demo document with this id. Throws for an unknown id.
 *
 * Examples:
 *     >>> // (await buildDemo("poster")).artboards.length → 2
 */
export async function buildDemo(id) {
  const demo = DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`Unknown demo "${id}".`);
  return (await demo.load()).default();
}
