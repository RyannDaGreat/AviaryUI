/**
 * Belt texture worker: colours the six faces of a body's cube from its terrain generator, off the main thread. A body is 98304 texels; each is the colour the land
 * really has from above (farcolour.js: the far land's own colours, with plants, trees, snow and sea), so the cube seen from space matches the world. Off the main
 * thread because it took 3 ms of every frame for a minute or more after the world started (and again after every launch from home). Messages in:
 *   {bodyId, kind: "cube", seed, world, palette}    a cube world: the far-land colours of its generator
 *   {bodyId, kind: "home", seed, anchor, palette}   the home world: the land round the launch anchor
 * `palette` is the far land's palette (lod/palette.js, built from the renderer's tiles on the main thread). Messages out, one per finished face and one at the end of the body:
 *   {bodyId, face, data}   `data`: RGBA bytes, FACE_TEXELS squared (transferred)
 *   {bodyId, done: true}
 */
import {createTerrain} from "../terrain.js";
import {bodyById, homeFaceOffset} from "./belt.js";
import {cubeWorld, HOME_BODY} from "./worlds.js";
import {FACE_TEXELS} from "./view.js";
import {cubeLinearAt, homeLinearAt, texelColour, blurFace, CUBE_LATTICE} from "./farcolour.js";
import {TerrainCache} from "./samplecache.js";

/** The generators of the cube worlds stay between jobs; the home generator does not (samplecache.js: it grows with every anchor it samples round). */
const terrains = new TerrainCache(createTerrain);

/**
 * After this long with no job (milliseconds) the worker lets go of the cube worlds' generators too: they are a share of the 4 GiB heap the whole process shares (world.js TAB_HEAP_MIB),
 * the worker held 88 MB for as long as the page lived, and a later job (a launch from home samples the home cube, not these) makes them again in a few seconds.
 */
const IDLE_RELEASE_MS = 30000;
let idleTimer = 0;
/** The face that is seen first goes first: the top face (2) of the home cube is the land under a ship that has just left it, and a cube world's arrival face is the one its landing pad is on. */
const FACE_ORDER = [2, 0, 1, 3, 4, 5];

/**
 * Command. Samples the six faces of one body, posting each face as it is done.
 * @param {{bodyId: string, kind: "cube"|"home", seed: string, world?: string, anchor?: number[], palette: object}} job
 */
function sampleJob({bodyId, kind, seed, world, anchor, palette}) {
  const body = bodyById(bodyId), step = body.N / FACE_TEXELS;
  terrains.use(seed, kind === "cube", terrain => {
    const linearAt = kind === "cube" ? cubeLinearAt(terrain, cubeWorld(world), palette) : homeLinearAt(terrain, palette, anchor, homeFaceOffset, HOME_BODY.N), k = kind === "cube" ? CUBE_LATTICE : 1;
    for (const face of FACE_ORDER) {
      const data = new Uint8Array(FACE_TEXELS * FACE_TEXELS * 4).fill(255), at = (u, v) => linearAt(face, u, v); // the colours set r, g, b only: alpha stays opaque
      for (let j = 0; j < FACE_TEXELS; j++) for (let i = 0; i < FACE_TEXELS; i++) data.set(texelColour(at, i * step, j * step, step, k), (j * FACE_TEXELS + i) * 4);
      if (kind === "home") blurFace(data, FACE_TEXELS); // one sample per texel of 256 blocks is noisy; see farcolour.js
      self.postMessage({bodyId, face, data}, [data.buffer]);
    }
  });
  self.postMessage({bodyId, done: true});
}

self.onmessage = e => {
  clearTimeout(idleTimer);
  sampleJob(e.data);
  idleTimer = setTimeout(() => terrains.clear(), IDLE_RELEASE_MS);
};
