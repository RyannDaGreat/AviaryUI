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
  forest: {wall: "logwall_oak", post: "oak_log", roof: "shingle_green", steep: false, wallWhy: "{town} stands in a forest: whole oak logs are the cheapest wall", roofWhy: "shingles are split from the local timber"},
  hills: {wall: "cobble", post: "oak_log", roof: "shingle_red", steep: false, wallWhy: "{town} stands on rock: fieldstone costs only the carrying", roofWhy: "tiles are bought for the stone walls that can bear them"},
  coast: {wall: "oak_planks", post: "oak_log", roof: "shingle_blue", steep: false, wallWhy: "planks are sawn for the boats and the houses alike", roofWhy: "blue-tarred shingles keep out the sea wind and rain"},
  desert: {wall: "sandstone_brick", post: "oak_log", roof: "sandstone", steep: false, flat: true, wallWhy: "{town} stands on sandstone, which is cut where it lies", roofWhy: "it hardly ever rains, so roofs are flat"},
  snow: {wall: "logwall_pine", post: "pine_log", roof: "shingle_blue", steep: true, wallWhy: "pine logs are the cheapest wall in the cold north", roofWhy: "the roof is steep so the snow slides off"},
};
/** The flower a household with means plants under its windows, by biome (what grows wild there; the desert has none). */
export const GARDEN_FLOWER = {plains: "flower_daisy", forest: "flower_bluebell", hills: "flower_lavender", coast: "flower_marigold", snow: "flower_frostbloom"};
/** Household tiers (homes.js): 0 poor, 1 average, 2 rich. */
export const TIER = {POOR: 0, AVERAGE: 1, RICH: 2};
/** The shingle a rich household in a thatch town roofs with (invented, not approved by owner): red stands out from the straw yellow at iso distance. */
const RICH_SHINGLE = "shingle_red";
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
  ],
  "venue:hall": [
    {choice: "Stone, tallest building, with a bell", why: "the hall calls the town together, so it is heard and seen from everywhere"},
    {choice: "Banner posts at the door", why: "the town's business is done here, and the banners tell strangers whose town it is"},
  ],
  library: [
    {choice: "Stone walls", why: "books must not burn"},
    {choice: "Tall windows between shelves", why: "readers need daylight and the shelves must not be near a flame"},
  ],
};

/** A house this close to the market (blocks) is among the oldest: it has had time to be rebuilt on a stone footing where stone is local. */
export const OLD_HOUSE_DISTANCE = 30;

/**
 * Pure function. The palette of one house.
 *
 * @param {{name: string, biome: string, stock?: object, lots?: Array<{kind: string}>}} town - plan town facts
 * @param {{tier: number, distance: number, kind?: string}} house - household tier 0..2, the lot's distance from the town centre (blocks), and for a non-house the lot kind ("workplace:smith", "venue:tavern", "library"): its function reasons (FUNCTION_REASONS) come first, marked function: true
 * @returns {{wall: string, post: string, footing: string|null, roof: string, steep: boolean, flat: boolean, windows: string, porch: boolean, woodpile: boolean, garden: string|null, upper: boolean, reasons: Array<{choice: string, why: string}>}}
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
  const roof = house.tier === TIER.POOR && m.roof.startsWith("shingle") && town.biome !== "snow" ? "thatch" : buysShingles ? RICH_SHINGLE : m.roof;
  reasons.push({choice: "Walls: " + m.wall.replace("logwall_", "").replace("_planks", " plank").replace("_", " ").replace(/^(\w+) log$/, "$1 log"), why: say(m.wallWhy)});
  reasons.push({choice: "Roof: " + roof.replace("shingle_", "").replace("_", " ") + (m.flat ? " (flat)" : ""), why: roof === m.roof ? say(m.roofWhy) : buysShingles ? `a wealthy household of ${town.name} pays a carpenter for wooden shingles instead of thatching with straw` : `a poor household cannot buy shingles: it thatches from the straw of the fields round ${town.name}`});
  const oldHouse = house.distance <= OLD_HOUSE_DISTANCE, footing = stoneLocal && (house.tier >= TIER.AVERAGE || oldHouse) && m.wall !== "cobble" && m.wall !== "sandstone_brick" ? (town.biome === "hills" ? "cobble" : "stone_brick") : null;
  if (footing) reasons.push({choice: "Stone footing", why: `stone is local to ${town.name}, and ${oldHouse ? "this is one of the oldest houses by the market, rebuilt on a stone foot" : "a household with means puts its timber on stone, away from the damp"}`});
  const windows = hasSmith ? "cage_bars" : "open";
  reasons.push({choice: windows === "cage_bars" ? "Barred windows" : "Open windows", why: windows === "cage_bars" ? `${town.name} has a smith to forge the bars, and no glass anywhere in the sim` : `no glass is made anywhere and ${town.name} has no smith for bars, so the openings stay open`});
  const garden = house.tier >= TIER.AVERAGE ? GARDEN_FLOWER[town.biome] ?? null : null;
  if (garden) reasons.push({choice: "Flower beds under the windows", why: "a household with means can spare the ground and the water for flowers (" + garden.replace("flower_", "") + " grows around " + town.name + ")"});
  const upper = house.tier >= TIER.RICH && !m.flat;
  if (upper) reasons.push({choice: "Second storey", why: "among the wealthiest households of " + town.name + ": they can pay the timber and labour for a floor more"});
  const porch = house.tier >= TIER.AVERAGE && !m.flat, woodpile = (town.stock?.wood ?? 0) > 0;
  if (porch) reasons.push({choice: "Porch over the door", why: "a household with means roofs its doorstep so callers and the firewood stay dry"});
  if (woodpile) reasons.push({choice: "Wood pile by the door", why: `${town.name} has wood in its stock, so there is fuel to stack`});
  if (m.steep) reasons.push({choice: "Steep roof", why: say(m.roofWhy)});
  return {wall: m.wall, post: m.post, footing, roof, steep: !!m.steep, flat: !!m.flat, windows, porch, woodpile, garden, upper, reasons: [...(FUNCTION_REASONS[house.kind] ?? []).map(r => ({...r, function: true})), ...reasons]};
}
