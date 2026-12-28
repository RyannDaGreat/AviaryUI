/**
 * The Lantern Atlas: the list of regions the player has charted. Relighting a dark Lantern Shrine charts the region it stands in:
 * the shrine block becomes a lit one (a normal world edit, so it is saved with the world) and the region joins the atlas.
 * The atlas itself is stored in the save file as a plain list of entries.
 */
import {ID} from "./blocks.js";
import {BIOMES} from "./biomes.js";
import {SEASONS} from "./seasons.js";

export class Atlas {
  /**
   * Query. Creates an atlas on a terrain.
   *
   * @param {object} terrain - terrain generator (regionAt, regionName)
   * @param {Array<{id: number, name: string, biome: string, x: number, z: number}>} [entries] - charted regions from a save
   */
  constructor(terrain, entries = []) {
    this.terrain = terrain;
    this.entries = entries.map(e => ({...e}));
  }

  /** Query. The region record under a world position: {id, name, biome, size, season}; season is the season's name, "" in a world without seasons (seasons.js). */
  regionOf(x, z) {
    const {region} = this.terrain.regionAt(x, z);
    return {id: region.id, name: this.terrain.regionName(region), biome: BIOMES[region.biome].key, size: region.size, season: region.season ? SEASONS[region.season].name : ""};
  }

  /** Query. Whether the region at a position is charted. */
  charted(x, z) { return this.entries.some(e => e.id === this.regionOf(x, z).id); }

  /**
   * Command. Relights the dark shrine block at (x, y, z): swaps it for the lit block and charts its region (once).
   *
   * @param {object} world - World (setBlock)
   * @returns {{name: string, fresh: boolean, count: number}} the region name, whether it was newly charted, and how many regions are charted now
   */
  light(world, x, y, z) {
    const r = this.regionOf(x, z);
    world.setBlock(x, y, z, ID.shrine_lit);
    const fresh = !this.entries.some(e => e.id === r.id);
    if (fresh) this.entries.push({id: r.id, name: r.name, biome: r.biome, x, z});
    return {name: r.name, fresh, count: this.entries.length};
  }

  /** Query. The entries as plain data for the save file. */
  toJSON() { return this.entries.map(e => ({...e})); }
}
