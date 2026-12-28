/**
 * The terrain generators the belt texture worker (sampler.worker.js) holds between jobs. A generator keeps what it has sampled (regions, profiles): the cube worlds
 * are six fixed places, so theirs stay; the home cube is sampled round a new launch anchor again and again (a climbing ship, each landing), each anchor touches new
 * ground, and a home generator kept for good grew by about 30 MB per anchor until the worker ran out of memory and took the whole page down (owner msg 293: "the
 * website crashed entirely when going from space back down into a world"). The home generator is made for the job and let go after it.
 */
export class TerrainCache {
  /** @param {(seed: string) => object} make - makes a terrain generator for a seed */
  constructor(make) { this.make = make; this.kept = new Map(); }

  /**
   * Command (may remember a generator). Runs `job` with the generator of a seed.
   *
   * @param {string} seed
   * @param {boolean} keep - remember the generator for later jobs (false: it is dropped when the job is done)
   * @param {(terrain: object) => any} job
   * @returns {any} what `job` returns
   * @example // new TerrainCache(createTerrain).use("age:moon:penguin", true, t => t.heightAt) keeps the Moon's generator; use("penguin", false, ...) does not keep home's
   */
  use(seed, keep, job) {
    const terrain = this.kept.get(seed) ?? this.make(seed);
    if (keep) this.kept.set(seed, terrain);
    try { return job(terrain); } finally { if (!keep) this.kept.delete(seed); }
  }

  /** Command. Lets go of every kept generator (the worker's heap shrinks at its next garbage collection). */
  clear() { this.kept.clear(); }
}
