/**
 * Command. Makes .fontcache/ from the committed font set when it is missing, so a fresh clone can build this app offline
 * (seed/ in the public source repo, which has no built site; else the committed build docs/fonts/data in the repo that commits the site)
 * and get exactly the font set that was shipped. `npm run fonts` instead fetches the live Fontsource catalogue (needs the network, and the
 * result changes whenever Fontsource does). Copies, never links: the build empties docs/fonts, which holds the source files.
 *
 * Run: node scripts/seed-cache.mjs     (done by `npm run build`; does nothing when .fontcache/catalogue.json exists)
 */
import {cpSync, existsSync, mkdirSync, readFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(APP, ".fontcache");
// Where the shipped font set is committed: seed/ (public source repo: a copy of docs/fonts/data made when the source was exported) or docs/fonts/data.
const SOURCES = [join(APP, "seed"), join(APP, "..", "..", "docs", "fonts", "data")];
const COMMITTED = SOURCES.find(dir => existsSync(join(dir, "catalogue.json")));

if (!existsSync(join(CACHE, "catalogue.json"))) {
  if (!COMMITTED) throw new Error(`No .fontcache and no committed catalogue.json in ${SOURCES.join(" or ")}: run "npm run fonts" (needs the network)`);
  const catalogue = JSON.parse(readFileSync(join(COMMITTED, "catalogue.json"), "utf8"));
  const files = catalogue.families.flatMap(family => Object.values(family.files));
  for (const file of files) {
    mkdirSync(dirname(join(CACHE, "fonts", file)), {recursive: true});
    cpSync(join(COMMITTED, file), join(CACHE, "fonts", file));
  }
  cpSync(join(COMMITTED, "catalogue.json"), join(CACHE, "catalogue.json"));
  console.log(`seeded .fontcache from ${COMMITTED}: ${files.length} font files`);
}
