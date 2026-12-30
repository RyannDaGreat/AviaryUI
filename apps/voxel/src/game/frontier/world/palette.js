/**
 * Building palette of a Frontier house: which materials and details its walls, footing, roof and windows get, each with the REASON as a sentence for the town card and the
 * house click. A pure function of facts the plan holds (the town's biome, its trades, its stock, wealth) and of the house (its household's tier, its lot's distance from the
 * market). Nothing here is random. Only goods the sim has are used (grain, fish, bread, wood, plank, stone, ore, tools, paper, fireworks): there is no glass, clay or thatch good
 * in the sim, so a thatch roof is justified by the ground (grass nearby), not by a trade, and windows are barred or open, never glazed.
 * Every material choice is invented and not approved by owner.
 */

/** What each biome offers the builder: wall, local timber for frame and shutters, roof, roof pitch, and the sentence fragments that justify them. */
export const BIOME_MATERIALS = {
  plains: {wall: "oak_planks", post: "oak_log", roof: "thatch", steep: false, wallWhy: "timber is carted in from the nearest wood", roofWhy: "the plain around {town} is grassland, so reed and straw are cheap"},
  forest: {wall: "logwall_oak", post: "oak_log", roof: "pine_planks", steep: false, wallWhy: "{town} stands in a forest: whole oak logs are the cheapest wall", roofWhy: "roof shakes are split from the local pine and left to weather brown"},
  hills: {wall: "cobble", post: "oak_log", roof: "basalt_brick", steep: false, wallWhy: "{town} stands on rock: fieldstone costs only the carrying", roofWhy: "dark slate-like basalt splits off the same hills the walls are built from, so roof and walls match in grey"},
  coast: {wall: "oak_planks", post: "oak_log", roof: "pine_planks", steep: false, wallWhy: "planks are sawn for the boats and the houses alike", roofWhy: "pine shakes, tarred dark against the sea wind and rain"},
  desert: {wall: "sandstone_brick", post: "oak_log", roof: "sandstone", steep: false, flat: true, wallWhy: "{town} stands on sandstone, which is cut where it lies", roofWhy: "it hardly ever rains, so roofs are flat"},
  snow: {wall: "logwall_pine", post: "pine_log", roof: "pine_planks", steep: true, wallWhy: "pine logs are the cheapest wall in the cold north", roofWhy: "the roof is steep so the snow slides off"},
};
/** The flower a household with means plants under its windows, by biome (what grows wild there; the desert has none). */
export const GARDEN_FLOWER = {plains: "flower_daisy", forest: "flower_bluebell", hills: "flower_lavender", coast: "flower_marigold", snow: "flower_frostbloom"};
/** Household tiers (homes.js): 0 poor, 1 average, 2 rich. */
export const TIER = {POOR: 0, AVERAGE: 1, RICH: 2};
/** The clay tile a rich household in a thatch town roofs with (invented, not approved by owner): fired clay is a natural red that stands out from the straw yellow at iso distance. */
const RICH_SHINGLE = "red_brick";
/** Desert walls by wealth (invented, not approved by owner): the poor stack the rough stone as it comes, the rich pay for lime to whitewash cut stone, so a sandstone town is not one orange. */
const WALL_TIER_WHY = {
  sandstone: "a poor household cannot pay a mason: it builds with sandstone blocks as they split from the ground",
  salt_brick: "a wealthy household pays for lime and a mason: cut stone, whitewashed white against the sun",
};
const DESERT_WALL = {[TIER.POOR]: "sandstone", [TIER.RICH]: "salt_brick"};

/**
 * Pure function. The wall material of a house: the biome's own, except in the desert where wealth changes it (DESERT_WALL).
 * @param {{wall: string, flat?: boolean}} m - BIOME_MATERIALS entry @param {{biome: string}} town @param {number} tier - 0..2
 * @returns {string}
 * @example wallOf(BIOME_MATERIALS.desert, {biome: "desert"}, TIER.RICH) // "salt_brick"
 * @example wallOf(BIOME_MATERIALS.hills, {biome: "hills"}, TIER.RICH) // "cobble"
 */
export const wallOf = (m, town, tier) => (town.biome === "desert" && DESERT_WALL[tier]) || m.wall;
/**
 * What each trade or public building shows of its function, and why (painted by buildings.js, from the facts of what the place does). The key is the lot kind. Every one of these is
 * invented and not approved by owner.
 */
export const FUNCTION_REASONS = {
  "workplace:smith": [
    {choice: "Stone walls", why: "a forge burns all day and timber would catch"},
    {choice: "Open forge front", why: "the forge needs air and the street should see the smith at work"},
    {choice: "Wide stone chimney", why: "a forge burns hot, so its flue is the widest on the street"},
    {choice: "Anvil and forge hearth outside", why: "heavy work is done at the door, in the light, where the customers stand"},
  ],
  "workplace:baker": [
    {choice: "Stone walls and a red roof", why: "the oven makes the house hot and the stone keeps the fire in"},
    {choice: "Oven bulge on the back wall", why: "the baker's oven is stone and shares the chimney's draught"},
    {choice: "Bread racks and flour sacks at the door", why: "bread is sold from the doorstep, and the flour comes in sacks"},
  ],
  "workplace:sawyer": [
    {choice: "Open timber shed", why: "planks must dry in the air, and long boards need no walls"},
    {choice: "Timber stack and saw bench outside", why: "logs arrive at the shed and planks leave it, so both are stacked by the road"},
  ],
  "workplace:woodcutter": [{choice: "Log stack outside", why: "a woodcutter's pay is the logs he stacks for the sawyer"}],
  "venue:tavern": [
    {choice: "Sign post, benches and a barrel", why: "a tavern must be found by strangers and has to seat the town"},
    {choice: "Widest house on the street", why: "it holds the most people at once"},
    {choice: "Tables, a hearth kitchen and a store inside", why: "people with no house of their own eat here, and anyone with coin: the food is cooked at the hearth in the back wall, kept on the pantry counter beside it, and the drink in the barrels along the wall"},
    {choice: "Covered veranda along the front", why: "customers wait and drink outside in fine weather, and the strip of roof keeps rain off them and the barrels"},
    {choice: "Lanterns under the veranda and a high sign", why: "a board over the veranda roof is seen from the end of the lane, and the lanterns tell a stranger arriving at dusk where there is a fire and a bed"},
  ],
  "venue:hall": [
    {choice: "Stone, tallest building, with a bell", why: "the hall calls the town together, so it is heard and seen from everywhere"},
    {choice: "Long tables and a kitchen hearth inside", why: "the town meets and eats here together, so the hall is a room of long tables with a hearth and a pantry in the back corner to cook for everyone who sits"},
    {choice: "Open stone belfry on the ridge", why: "the bell hangs in the open, between four stone posts above the roof, so its sound carries over every roof in the town"},
    {choice: "Banner posts at the door", why: "the town's business is done here, and the banners tell strangers whose town it is"},
    {choice: "Fired clay tile roof and a spire with a lantern", why: "the town pays for the same fired clay tile its wealthiest households buy, on the one roof that must outlast the rest, and the lantern on the spire is the highest light in the town"},
  ],
  library: [
    {choice: "Stone walls", why: "books must not burn"},
    {choice: "Slate roof, tall and narrow", why: "slate splits from the same stone as the walls, and a narrow body under a high roof lets daylight in through tall windows on both long sides, so it stands out in a street of low houses"},
    {choice: "Tall windows between shelves", why: "readers need daylight and the shelves must not be near a flame"},
    {choice: "Stone pillars and a beam at the door", why: "readers wait at the door out of the rain, and the columns tell a stranger this is a public building, not a house"},
  ],
};

/** The house form by household tier, and why (invented, not approved by owner): the form follows what the household can afford and needs; the roof ridge runs across the lane for a cottage and along it for a long house (homepaint.js). */
const FORM_OF_TIER = {[TIER.POOR]: "cottage", [TIER.RICH]: "long house"};
const FORM_WHY = {
  cottage: "a poor household builds small and narrow, with the gable to the lane: the least frontage to pay for and the least roof to thatch",
  "long house": "a wealthy household builds long, with the eaves to the lane, so the hall, the bedrooms and the loft all sit under one long roof",
};

/** A household of this many people or more has a roof window (dormer) lighting the loft, and of TWO_DORMERS_FROM or more has two (invented, not approved by owner). */
export const DORMER_FROM = 5, TWO_DORMERS_FROM = 7;

/**
 * Pure function. How many dormers a household's roof gets: the roof must light a loft that many people sleep in.
 * @param {number|undefined} residents - people in the household @param {boolean} flat - flat roofs have no slope for a dormer
 * @returns {number} 0, 1 or 2
 * @example dormersOf(3, false) // 0
 * @example dormersOf(5, false) // 1
 * @example dormersOf(8, false) // 2
 */
export const dormersOf = (residents, flat) => (flat || !residents || residents < DORMER_FROM ? 0 : residents < TWO_DORMERS_FROM ? 1 : 2);

/** A house this close to the market (blocks) is among the oldest: it has had time to be rebuilt on a stone footing where stone is local. */
export const OLD_HOUSE_DISTANCE = 30;

/**
 * Pure function. The palette of one house.
 *
 * @param {{name: string, biome: string, stock?: object, lots?: Array<{kind: string}>}} town - plan town facts
 * @param {{tier: number, distance: number, kind?: string, residents?: number}} house - household (residents: its size, for dormers) tier 0..2, the lot's distance from the town centre (blocks), and for a non-house the lot kind ("workplace:smith", "venue:tavern", "library"): its function reasons (FUNCTION_REASONS) come first, marked function: true
 * @returns {{wall: string, post: string, footing: string|null, roof: string, steep: boolean, flat: boolean, windows: string, porch: boolean, woodpile: boolean, garden: string|null, upper: boolean, form: "cottage"|"house"|"long house", yard: string|null, patched: boolean, reasons: Array<{choice: string, why: string}>}}
 * @example paletteOf({name: "Coldfield", biome: "plains", lots: []}, {tier: 1, distance: 40}).roof // "thatch"
 * @example paletteOf({name: "Dunfell", biome: "hills", lots: [{kind: "workplace:smith"}]}, {tier: 2, distance: 20}).windows // "cage_bars"
 * @example paletteOf({name: "Ashglade", biome: "forest", lots: []}, {tier: 0, distance: 50}).reasons[0].choice // "Walls: oak log"
 */
export function paletteOf(town, house) {
  const m = BIOME_MATERIALS[town.biome];
  if (!m) throw new Error(`palette: unknown biome "${town.biome}"`);
  const say = s => s.replaceAll("{town}", town.name), reasons = [];
  const hasSmith = (town.lots ?? []).some(l => l.kind === "workplace:smith" || l.kind === "ruin:smith"), stoneLocal = town.biome === "hills" || town.biome === "desert" || (town.lots ?? []).some(l => l.kind.endsWith("quarrier") && l.kind.startsWith("workplace")) || (town.stock?.stone ?? 0) > 0;
  const buysShingles = house.tier === TIER.RICH && m.roof === "thatch"; // the wealthiest swap the town's thatch for wooden shingles
  const wall = wallOf(m, town, house.tier), roof = house.tier === TIER.POOR && m.roof !== "thatch" && !m.flat && town.biome !== "snow" ? "thatch" : buysShingles ? RICH_SHINGLE : m.roof;
  reasons.push({choice: "Walls: " + wall.replace("logwall_", "").replace("_planks", " plank").replace("_", " ").replace(/^(\w+) log$/, "$1 log"), why: wall === m.wall ? say(m.wallWhy) : WALL_TIER_WHY[wall]});
  reasons.push({choice: "Roof: " + roof.replace("shingle_", "").replace("_", " ") + (m.flat ? " (flat)" : ""), why: roof === m.roof ? say(m.roofWhy) : buysShingles ? `a wealthy household of ${town.name} pays for fired clay tiles instead of thatching with straw` : `a poor household cannot buy shingles: it thatches from the straw of the fields round ${town.name}`});
  const oldHouse = house.distance <= OLD_HOUSE_DISTANCE, footing = stoneLocal && (house.tier >= TIER.AVERAGE || oldHouse) && m.wall !== "cobble" && !m.flat ? (town.biome === "hills" ? "cobble" : "stone_brick") : null;
  if (footing) reasons.push({choice: "Stone footing", why: `stone is local to ${town.name}, and ${oldHouse ? "this is one of the oldest houses by the market, rebuilt on a stone foot" : "a household with means puts its timber on stone, away from the damp"}`});
  const windows = hasSmith ? "cage_bars" : "open";
  reasons.push({choice: windows === "cage_bars" ? "Barred windows" : "Open windows", why: windows === "cage_bars" ? `${town.name} has a smith to forge the bars, and no glass anywhere in the sim` : `no glass is made anywhere and ${town.name} has no smith for bars, so the openings stay open`});
  const garden = house.tier >= TIER.AVERAGE ? GARDEN_FLOWER[town.biome] ?? null : null;
  if (garden) reasons.push({choice: "Flower beds under the windows", why: "a household with means can spare the ground and the water for flowers (" + garden.replace("flower_", "") + " grows around " + town.name + ")"});
  const upper = house.tier >= TIER.RICH && !m.flat;
  if (upper) reasons.push({choice: "Second storey", why: "among the wealthiest households of " + town.name + ": they can pay the timber and labour for a floor more"});
  const form = FORM_OF_TIER[house.tier] ?? "house";
  if (form !== "house") reasons.push({choice: form === "cottage" ? "Small cottage, gable to the lane" : "Long house, eaves to the lane", why: FORM_WHY[form]});
  const yard = house.tier >= TIER.RICH && !m.flat ? (stoneLocal ? "stone_wall" : "fence") : null; // a flat-roofed desert house stands in the open sand: its walls are the yard wall
  if (yard) reasons.push({choice: yard === "stone_wall" ? "Stone yard wall with a gate" : "Fence round the yard with a gate", why: `a wealthy household of ${town.name} fences off its yard on three sides, so cattle, carts and strangers keep out; the gate is on the lane${yard === "stone_wall" ? ", and the wall is of the local stone" : ", of the local timber"}`});
  const patched = house.tier === TIER.POOR && !m.flat;
  if (patched) reasons.push({choice: "Patched roof", why: "a poor household cannot re-roof when the weather has had a corner: it mends the holes with planks as it can, so the roof is a patchwork"});
  const porch = house.tier >= TIER.AVERAGE && !m.flat, woodpile = (town.stock?.wood ?? 0) > 0;
  if (porch) reasons.push({choice: "Porch over the door", why: "a household with means roofs its doorstep so callers and the firewood stay dry"});
  if (woodpile) reasons.push({choice: "Wood pile by the door", why: `${town.name} has wood in its stock, so there is fuel to stack`});
  if (m.steep) reasons.push({choice: "Steep roof", why: say(m.roofWhy)});
  const dormers = dormersOf(house.residents, !!m.flat);
  if (dormers) reasons.push({choice: dormers === 1 ? "Roof window (dormer)" : "Two roof windows (dormers)", why: `${house.residents} people live here, more than a hall and a loft can light from the gable and the front, so the roof is opened for ${dormers === 1 ? "a window" : "windows"}`});
  return {dormers, wall, post: m.post, footing, roof, steep: !!m.steep, flat: !!m.flat, windows, porch, woodpile, garden, upper, form, yard, patched, reasons: [...(FUNCTION_REASONS[house.kind] ?? []).map(r => ({...r, function: true})), ...reasons]};
}
