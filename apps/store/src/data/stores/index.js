/**
 * The demo stores. Each folder holds store.js (the catalogue as plain JSON), art.js (2D art by kind, the backdrop,
 * the hero banner and the logo) and models.js (3D builders by kind, loaded only when a 3D view opens).
 * Art modules are big (procedural drawings), so they load as their own chunks before the app mounts (loadArt).
 */
import cairn from "./cairn/store.js";
import ember from "./ember/store.js";
import voltage from "./voltage/store.js";

/** The demo catalogues in menu order (deep copies are made before editing). */
export const DEMO_STORES = [cairn, ember, voltage];

/** Art modules by store id; filled by loadArt() before the app mounts. */
export const ART = {};

/**
 * Command. Load every store's art module into ART (separate chunks, fetched in parallel).
 */
export async function loadArt() {
  const [c, e, v] = await Promise.all([import("./cairn/art.js"), import("./ember/art.js"), import("./voltage/art.js")]);
  Object.assign(ART, {cairn: c, ember: e, voltage: v});
}

/** 3D model modules by store id, loaded on demand (they build with the three.js module passed in). */
export const MODELS = {
  cairn: () => import("./cairn/models.js"),
  ember: () => import("./ember/models.js"),
  voltage: () => import("./voltage/models.js"),
};
