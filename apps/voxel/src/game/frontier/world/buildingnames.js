/**
 * What a building is called, from the sim's name for it. The sim names a workplace after the job done in it ("farmer", "baker"); a person says "a farm", "a bakery".
 * Wording is invented, not approved by owner.
 */

/** Building words by the job done in them (the sim's job names, v7 data.js JOBS). */
const WORKPLACE = {farmer: "a farm", fisher: "a fishing hut", baker: "a bakery", woodcutter: "a woodcutter's lodge", sawyer: "a sawmill", quarrier: "a quarry", miner: "a mine", smith: "a smithy", papermaker: "a paper mill", scribe: "a scriptorium", pyrotechnist: "a fireworks workshop", builder: "a builders' yard", trader: "a trading post", guard: "a guardhouse", musician: "a music hall"};

/**
 * Pure function. The words for a building named by the sim: a workplace by its job, anything else as "a <name>".
 * @param {string} name - the sim's name for it ("farmer", "granary", "house")
 * @returns {string}
 * @example buildingName("farmer") // "a farm"
 * @example buildingName("sawyer") // "a sawmill"
 * @example buildingName("granary") // "a granary"
 * @example buildingName("house") // "a house"
 */
export const buildingName = name => WORKPLACE[name] ?? `a ${name}`;
