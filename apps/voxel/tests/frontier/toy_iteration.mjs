// Toy Frontier iterations for testing the harness (metrics.js, sweep.js): 3 towns (options.towns to change), fully scripted numbers, no real sim.
// Exports one iteration per variant: stable (all criteria should be happy), cycle (4-year grain price cycle), extinct (town 2 dies at year 20),
// nan (NaN price at year 5), leaky (money changes at year 7), throws (step throws at year 3). Used by tests/frontier_harness.mjs and the sweep CLI.
const DAYS_PER_YEAR = 100;
const JOBS = ["farmer", "miner", "smith"];
const JOB_KINDS = {farmer: "food", miner: "goods", smith: "goods"};
const BASE_POP = 100;
const MONEY = 100000;
const BASE_PRICE = 10;
const CYCLE_AMPLITUDE = 7; // std 4.9 over mean 10: CV ~0.4 > the 0.3 limit-cycle gate
const CYCLE_YEARS = 4;
const NOISE = 0.5; // +-5% price noise on the stable variant
const HAZARD_EVERY = 5; // years; every town gets HAZARD_BURST hazard events in such a year (bursty on purpose)
const HAZARD_BURST = 3;
const EXTINCT_TOWN = 2, EXTINCT_PER_YEAR = 5; // pop 100 -> 0 at year 20
const RESIDENT_SHARE = 0.075; // of pop in each non-dominant job (dominant keeps 85%)

/** Pure function. Deterministic noise in [-1, 1) from a string and two ints (FNV-1a). */
function noise(seed, a, b) {
  let h = 2166136261;
  for (const c of seed + ":" + a + ":" + b) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return (h / 4294967296) * 2 - 1;
}

/** Pure function. FNV-1a 32-bit hash of a string. */
function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * Pure function. Builds the toy iteration for one variant.
 *
 * @param {string} variant - stable | cycle | extinct | nan | leaky | throws
 * @returns {{id: string, describe: string, create: Function}}
 */
function makeToy(variant) {
  return {
    id: "toy-" + variant, describe: "toy iteration, variant " + variant,
    create(seed, {towns: townCount = 3} = {}) {
      const offset = Math.floor((noise(seed, 0, 0) + 1) * 5); // seeds differ a little in population
      let day = 0;
      const events = [];
      const year = () => Math.floor(day / DAYS_PER_YEAR);
      const popOf = (i, y) => (variant === "extinct" && i === EXTINCT_TOWN ? Math.max(0, BASE_POP + offset - EXTINCT_PER_YEAR * y) : BASE_POP + offset);
      const priceOf = (i, y) => {
        const wobble = noise(seed, i, y) * NOISE;
        if (variant === "nan" && y === 5) return NaN;
        if (variant === "cycle") return BASE_PRICE + CYCLE_AMPLITUDE * Math.sin((2 * Math.PI * (y + i)) / CYCLE_YEARS) + wobble;
        return BASE_PRICE + wobble;
      };
      return {
        step(days) {
          for (let d = 0; d < days; d++) {
            day++;
            if (day % DAYS_PER_YEAR !== 0) continue;
            const y = year();
            if (variant === "throws" && y === 3) throw new Error("toy: step failed at year 3");
            for (let i = 0; i < townCount; i++) {
              events.push({day, kind: "born", town: i, actors: [], cause: -1, text: "a child is born"});
              if (y % HAZARD_EVERY === 0) for (let k = 0; k < HAZARD_BURST; k++) events.push({day, kind: "hazard", town: i, actors: [], cause: -1, text: "storm"});
            }
          }
        },
        snapshot() {
          const y = year(), pops = Array.from({length: townCount}, (_, i) => popOf(i, y));
          const coins = pops.flatMap((p, i) => Array.from({length: p}, (_, k) => 1 + ((k + i * 7) * (k + i * 7)) % 97)); // spread of 1..97
          let at = 0;
          const treasuryTotal = MONEY - coins.reduce((a, b) => a + b, 0) + (variant === "leaky" && y >= 7 ? -10 : 0);
          const townList = pops.map((p, i) => {
            const own = coins.slice(at, at + p);
            at += p;
            const side = Math.floor(p * RESIDENT_SHARE), jobs = Object.fromEntries(JOBS.map((j, k) => [j, k === i % JOBS.length ? p - 2 * side : side]));
            const treasury = Math.floor(treasuryTotal / townCount) + (i === 0 ? treasuryTotal % townCount : 0);
            return {
              id: i, name: "Toyton " + i, x: i * 100, z: i % 2 ? -50 : 50, biome: "plains", stage: 1, pop: p, jobs,
              stock: {grain: 50}, price: {grain: priceOf(i, y), ore: BASE_PRICE}, treasury, plots: {cap: 10, used: 5}, bounties: [],
              wealth: treasury + own.reduce((a, b) => a + b, 0), produced: {grain: 100 * y, ore: 100 * y},
            };
          });
          const edges = Array.from({length: Math.max(0, townCount - 1)}, (_, i) => ({id: i, a: i, b: i + 1, length: 10, progress: Math.min(1, y / 10), traffic: 50 * y}));
          const alive = pops.reduce((a, b) => a + b, 0);
          return {iteration: "toy-" + variant, day, daysPerYear: DAYS_PER_YEAR, towns: townList, edges, jobKinds: JOB_KINDS,
            people: {alive, births: 10 * y * townCount, deaths: 10 * y * townCount, starved: y * townCount, coins}, money: MONEY + (variant === "leaky" && y >= 7 ? -10 : 0)};
        },
        events: from => events.slice(from),
        eventCount: () => events.length,
        hash: () => hash32(JSON.stringify([day, events.length, seed])),
      };
    },
  };
}

export const stable = makeToy("stable");
export const cycle = makeToy("cycle");
export const extinct = makeToy("extinct");
export const nan = makeToy("nan");
export const leaky = makeToy("leaky");
export const throws = makeToy("throws");
