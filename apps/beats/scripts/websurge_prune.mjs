// Production build step: keeps the third-party preset banks out of the site and points the catalog at WebSurge's own
// GitHub Pages site for them, so the published site stays under GitHub Pages' 1 GB limit (the full set is 55 MB of packs; the
// factory presets, wavetables and engines that stay are about 15 MB).
//
//   node scripts/websurge_prune.mjs <build output dir, e.g. ../../docs/beats> [remote data folder URL]
//
// Removes every pack except "wavetables" and the factory-* packs from <dir>/websurge/packs and adds
// "remote": {"base", "banks"} to <dir>/websurge/catalog.json. The app then fetches a third-party patch (one .fxp, 20 to 200 KB)
// from `base` when it is chosen. The dev server keeps every pack locally and needs none of this.
import {readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {join} from "node:path";

const DEFAULT_REMOTE = "https://ryanndagreat.github.io/WebSurge/src/data/";
const FACTORY_BANK = "Factory";
const KEPT_PACK = /^(wavetables|factory-.*)\.zst$/;

/**
 * Pure function. The names of the banks that are not the factory set.
 *
 * @param {string[]} banks
 * @returns {string[]}
 * @example thirdPartyBanks(["Factory", "A.Liv", "Luna"]) // ["A.Liv", "Luna"]
 */
export function thirdPartyBanks(banks) {
  return banks.filter(bank => bank !== FACTORY_BANK);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [outDir, remote = DEFAULT_REMOTE] = process.argv.slice(2);
  if (!outDir) throw new Error("Usage: node scripts/websurge_prune.mjs <build output dir> [remote data folder URL]");
  const folder = join(outDir, "websurge");
  const catalogPath = join(folder, "catalog.json");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  let removed = 0;
  for (const name of readdirSync(join(folder, "packs"))) {
    if (KEPT_PACK.test(name)) continue;
    rmSync(join(folder, "packs", name));
    removed++;
  }
  catalog.remote = {base: remote, banks: thirdPartyBanks(catalog.banks)};
  writeFileSync(catalogPath, JSON.stringify(catalog));
  console.log(`websurge_prune: removed ${removed} packs; ${catalog.remote.banks.length} banks now load from ${remote}`);
}
