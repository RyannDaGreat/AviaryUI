/*
  Elevation profiles. A track from a GPX file brings its own elevations; a route or a drawn line is sampled from the public Terrarium
  elevation tiles (the same ones the hillshade and 3D terrain use). Terrarium encodes metres in a PNG pixel: R*256 + G + B/256 - 32768.
*/
import {cumulative, pathLength, positionAt, metresPerPixel} from "./geo.js";

export const TERRARIUM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const TILE_SIZE = 256;
const TERRARIUM_MAX_ZOOM = 15;  // the tile set has no deeper level
const TERRARIUM_MIN_ZOOM = 3;
const TERRARIUM_OFFSET = 32768;
const BLUE_DIVISOR = 256;
const MIN_SPACING_M = 20;  // finer than the DEM's own pixels would only repeat values
const MAX_SAMPLES = 800;  // a profile chart cannot show more points than it has pixels; also bounds the tile fetches
const ASCENT_NOISE_M = 3;  // elevation wobble (DEM pixels, GPS) smaller than this is not counted as climbing
const SMOOTH_HALF_WINDOW = 1;  // sampled elevations are averaged with one neighbour each side: DEM tiles are stepped

const tileCache = new Map();  // "z/x/y" -> Promise<Float32Array of TILE_SIZE*TILE_SIZE metres>

/**
 * Pure function. The global pixel position of a position at a zoom level, in a world of 256 px tiles (Web Mercator).
 * @param {number[]} position [lng, lat]
 * @param {number} zoom integer
 * @returns {{x: number, y: number}}
 * @example worldPixel([0, 0], 0) // {x: 128, y: 128}
 * @example worldPixel([-180, 0], 1).x // 0
 */
export function worldPixel([lng, lat], zoom) {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin(lat * Math.PI / 180);
  return {x: (lng + 180) / 360 * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale};
}

/**
 * Pure function. The elevation tile zoom whose pixels are about as wide as the sample spacing (never finer than the tile set).
 * @param {number} spacingMetres
 * @param {number} lat
 * @returns {number} integer zoom
 * @example demZoom(10, 0) // 14
 * @example demZoom(800, 40) // 7
 */
export function demZoom(spacingMetres, lat) {
  const zoom512 = Math.log2(metresPerPixel(lat, 0) * 2 / spacingMetres);  // MapLibre zoom counts 512 px tiles; these have 256: one more level
  return Math.max(TERRARIUM_MIN_ZOOM, Math.min(TERRARIUM_MAX_ZOOM, Math.round(zoom512)));
}

/**
 * Query. One elevation tile as metres (cached; fetches over the network the first time).
 * @param {number} zoom
 * @param {number} x tile column
 * @param {number} y tile row
 * @param {AbortSignal} [signal]
 * @returns {Promise<Float32Array>} TILE_SIZE*TILE_SIZE elevations, row by row
 */
export function elevationTile(zoom, x, y, signal) {
  const key = `${zoom}/${x}/${y}`;
  if (!tileCache.has(key)) {
    const load = fetchTile(zoom, x, y, signal).catch(error => { tileCache.delete(key); throw error; });  // a failed tile may be retried
    tileCache.set(key, load);
  }
  return tileCache.get(key);
}

/** Query. Downloads and decodes one Terrarium tile. */
async function fetchTile(zoom, x, y, signal) {
  const response = await fetch(TERRARIUM_URL.replace("{z}", zoom).replace("{x}", x).replace("{y}", y), {signal});
  if (!response.ok) throw new Error(`Elevation tile ${zoom}/${x}/${y} answered ${response.status}.`);
  const bitmap = await createImageBitmap(await response.blob(), {colorSpaceConversion: "none"});
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
  const context = canvas.getContext("2d", {willReadFrequently: true});
  context.drawImage(bitmap, 0, 0);
  const {data} = context.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
  const metres = new Float32Array(TILE_SIZE * TILE_SIZE);
  for (let pixel = 0; pixel < metres.length; pixel++) metres[pixel] = data[pixel * 4] * 256 + data[pixel * 4 + 1] + data[pixel * 4 + 2] / BLUE_DIVISOR - TERRARIUM_OFFSET;
  return metres;
}

/**
 * Query. Elevations at positions, interpolated between DEM pixels (fetches the tiles it needs).
 * @param {number[][]} positions [[lng, lat], ...]
 * @param {number} zoom DEM zoom (see demZoom)
 * @param {AbortSignal} [signal]
 * @returns {Promise<number[]>} metres, one per position
 */
export async function elevationsAt(positions, zoom, signal) {
  const pixels = positions.map(position => worldPixel(position, zoom));
  const world = 2 ** zoom * TILE_SIZE;
  const tiles = new Map();
  for (const {x, y} of pixels) {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const tileX = Math.floor((Math.floor(x) + dx) / TILE_SIZE) % 2 ** zoom, tileY = Math.min(2 ** zoom - 1, Math.floor((Math.floor(y) + dy) / TILE_SIZE));
      tiles.set(`${tileX}/${tileY}`, [tileX, tileY]);
    }
  }
  const loaded = new Map(await Promise.all([...tiles].map(async ([key, [tileX, tileY]]) => [key, await elevationTile(zoom, tileX, tileY, signal)])));
  const at = (px, py) => {
    const column = ((px % world) + world) % world, row = Math.min(world - 1, Math.max(0, py));
    return loaded.get(`${Math.floor(column / TILE_SIZE)}/${Math.floor(row / TILE_SIZE)}`)[(row % TILE_SIZE) * TILE_SIZE + (column % TILE_SIZE)];
  };
  return pixels.map(({x, y}) => {
    const [x0, y0] = [Math.floor(x - 0.5), Math.floor(y - 0.5)], [fx, fy] = [x - 0.5 - x0, y - 0.5 - y0];
    const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx, bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  });
}

/**
 * Pure function. Positions spaced evenly along a path (first and last included).
 * @param {number[][]} coords path
 * @param {number} spacingMetres
 * @returns {{positions: number[][], distances: number[]}}
 * @example resample([[0, 0], [0, 1]], 50000).distances.length // 4  (0, 50 km, 100 km, and the end at 111 km)
 */
export function resample(coords, spacingMetres) {
  const total = pathLength(coords);
  const count = Math.max(1, Math.ceil(total / spacingMetres));
  const distances = Array.from({length: count + 1}, (_, index) => Math.min(total, index * spacingMetres));
  distances[count] = total;
  return {positions: distances.map(metres => positionAt(coords, metres)), distances};
}

/**
 * Pure function. Averages each value with its neighbours.
 * @param {number[]} values
 * @param {number} halfWindow neighbours each side
 * @returns {number[]}
 * @example smooth([0, 10, 0, 10, 0], 1).map(Math.round) // [5, 3, 7, 3, 5]
 */
export function smooth(values, halfWindow = SMOOTH_HALF_WINDOW) {
  return values.map((_, index) => {
    const slice = values.slice(Math.max(0, index - halfWindow), index + halfWindow + 1);
    return slice.reduce((sum, value) => sum + value, 0) / slice.length;
  });
}

/**
 * Pure function. Total climbing and descending, ignoring wobble smaller than ASCENT_NOISE_M.
 * @param {number[]} elevations metres
 * @returns {{ascent: number, descent: number, min: number, max: number}}
 * @example elevationStats([0, 10, 5, 20]) // {ascent: 25, descent: 5, min: 0, max: 20}
 * @example elevationStats([0, 1, 0, 1, 0]).ascent // 0
 */
export function elevationStats(elevations) {
  let ascent = 0, descent = 0, anchor = elevations[0];
  for (const value of elevations) {
    if (value - anchor >= ASCENT_NOISE_M) { ascent += value - anchor; anchor = value; }
    else if (anchor - value >= ASCENT_NOISE_M) { descent += anchor - value; anchor = value; }
  }
  return {ascent, descent, min: Math.min(...elevations), max: Math.max(...elevations)};
}

/**
 * Query. An elevation profile for a path: the path's own elevations if it has them, else sampled from the elevation tiles.
 * @param {number[][]} coords path
 * @param {number[]|undefined} ele elevations per position (a GPX track), if known
 * @param {AbortSignal} [signal]
 * @returns {Promise<{distances: number[], elevations: number[], positions: number[][], source: "track"|"terrain"}>}
 */
export async function profileFor(coords, ele, signal) {
  if (ele?.length === coords.length) return {distances: cumulative(coords), elevations: ele, positions: coords, source: "track"};
  const total = pathLength(coords);
  const spacing = Math.max(MIN_SPACING_M, total / MAX_SAMPLES);
  const {positions, distances} = resample(coords, spacing);
  const middle = positions[Math.floor(positions.length / 2)];
  const elevations = smooth(await elevationsAt(positions, demZoom(spacing, middle[1]), signal));
  return {distances, elevations, positions, source: "terrain"};
}

/**
 * Pure function. Percent grade between two samples.
 * @param {number} metres horizontal distance
 * @param {number} rise metres
 * @returns {number}
 * @example grade(100, 5) // 5
 * @example grade(0, 5) // 0
 */
export function grade(metres, rise) {
  return metres > 0 ? rise / metres * 100 : 0;
}

