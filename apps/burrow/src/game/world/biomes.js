/**
 * Biome lookup for any tile, computed from `world.meta` (surface biome spans, zone rectangles, depth layers, surface heights).
 * Cheap enough to call per tile: a few comparisons and short list scans.
 */

const SURFACE_SOIL_DEPTH = 10;  // tiles under the surface that still count as the surface biome (grass, soil, roots)

/** Biome keys in `biomeAt` results. */
export const BIOMES = ["shore", "meadow", "dunes", "frost", "bog", "sky", "dirt", "caverns", "glowcap", "frost_caverns", "sand_caverns", "amberhive", "glimmerdeep", "cinderdeep", "vault"];

/** Tags per biome, used by the spawner (where creatures appear) and the music system. */
export const BIOME_TAGS = {
  shore: ["surface", "water", "sand"], meadow: ["surface", "green"], dunes: ["surface", "hot", "sand"], frost: ["surface", "cold", "snow"], bog: ["surface", "wet", "mud"],
  sky: ["sky", "wind", "high"], dirt: ["underground", "shallow"], caverns: ["underground", "cave"], glowcap: ["underground", "cave", "glow", "spores"],
  frost_caverns: ["underground", "cave", "cold", "ice"], sand_caverns: ["underground", "cave", "hot", "sand", "traps"], amberhive: ["underground", "cave", "hive", "sunsap"],
  glimmerdeep: ["underground", "deep", "gems"], cinderdeep: ["underground", "deep", "hot", "lava", "ash"], vault: ["underground", "dungeon", "traps"],
};

/** Query. Surface biome key at column x (the span of `meta.surfaceBiomes` that contains it). */
function surfaceBiomeAt(meta, x) {
  for (const span of meta.surfaceBiomes) if (x >= span.x0 && x <= span.x1) return span.key;
  return meta.surfaceBiomes[meta.surfaceBiomes.length - 1].key;
}

/**
 * Query. Biome key at tile (x, y).
 * Order: vault zones, Cinderdeep, other zones (glowcap, frost caverns, sand caverns, Amberhive), the Glimmerdeep band, caverns, soil
 * (`dirt`), then the sky band above the cloud line, else the surface biome of the column.
 * @returns {string} one of `BIOMES`
 * @example biomeAt(world, world.meta.spawn.x, world.meta.spawn.y) // "meadow"
 */
export function biomeAt(world, x, y) {
  const meta = world.meta, layers = meta.layers;
  x = Math.max(0, Math.min(world.width - 1, x));
  if (y < layers.sky1) return "sky";
  const surface = meta.surface[x];
  if (y < surface + SURFACE_SOIL_DEPTH) return surfaceBiomeAt(meta, x);
  if (y < layers.cavern) return "dirt";
  for (const z of meta.zones) if (z.key === "vault" && x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return "vault";
  if (y >= layers.cinder) return "cinderdeep";
  for (const z of meta.zones) if (z.key !== "vault" && x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return z.key;
  return y >= layers.deep ? "glimmerdeep" : "caverns";
}
