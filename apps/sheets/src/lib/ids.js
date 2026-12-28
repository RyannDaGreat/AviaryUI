/**
 * Near-pure function (reads the random number generator). A short random id for a sheet, chart or rule. It does not use
 * crypto.randomUUID, which is missing on pages served over plain http (a LAN address).
 *
 * @param {string} [prefix] - what the id names, for readable files
 * @returns {string}
 *
 * @example newId("ch") // "ch-k3j9x0a2"
 */
export const newId = (prefix = "id") => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
