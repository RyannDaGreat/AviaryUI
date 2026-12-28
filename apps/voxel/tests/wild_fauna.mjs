// Local wildlife and the seasons' comings and goings (game/wild/fauna.js): every kind is a real, peaceful creature, every biome and season key exists, and the table
// a season gives is never empty. Run: node tests/wild_fauna.mjs     Exit code 1 when a check fails.
import {seasonalFauna, LOCAL, SEASONAL} from "../src/game/wild/fauna.js";
import {BIOMES} from "../src/game/biomes.js";
import {KINDS} from "../src/game/mobs.js";
import {SEASONS} from "../src/game/seasons.js";
import {allows} from "../src/game/universe/profiles.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const biomeKeys = new Set(BIOMES.map(b => b.key)), rows = [...Object.values(LOCAL).flat(), ...Object.values(SEASONAL).flatMap(s => Object.values(s.add).flat())];
const kinds = new Set([...rows.map(r => r[0]), ...Object.values(SEASONAL).flatMap(s => Object.keys(s.gone))]);
check("every kind is a creature", [...kinds].every(k => KINDS[k]), [...kinds].filter(k => !KINDS[k]).join(" "));
check("every kind that is added is peaceful (not hostile, not a boss)", rows.every(([k]) => !KINDS[k].hostile && !KINDS[k].boss));
check("every kind lives in the home world", [...kinds].every(k => allows("home", `creature:${k}`)));
check("every weight is a positive number", rows.every(([, w]) => w > 0));
check("every biome key exists", [...Object.keys(LOCAL), ...Object.values(SEASONAL).flatMap(s => Object.keys(s.add))].every(k => biomeKeys.has(k)));
check("every season key is a season of seasons.js", Object.keys(SEASONAL).every(k => SEASONS[k]));
const emptied = BIOMES.flatMap(b => b.fauna.length ? [undefined, ...Object.keys(SEASONAL)].filter(s => !seasonalFauna(b.fauna, b.key, s).length).map(s => `${b.key}/${s}`) : []);
check("a biome with daytime animals keeps some in every season and with none", emptied.length === 0, emptied.join(" "));
check("winter takes the butterflies out of the flats", !seasonalFauna([["butterfly", 3], ["sheep", 3]], "flats", "winter").some(r => r[0] === "butterfly"));
check("winter keeps the foxes in the snow", seasonalFauna([["waddler", 5]], "frost", "winter").some(r => r[0] === "fox"));
check("a world with no season gets the local animals only", seasonalFauna([["sheep", 1]], "flats", undefined).length === 1 + LOCAL.flats.length);
check("the biome's own rows come first and are not changed", (() => { const base = [["sheep", 3]]; const out = seasonalFauna(base, "flats", "fall"); return out[0] === base[0] && base.length === 1; })());
process.exit(failed ? 1 : 0);
