const INDEX = './noskill/apps.json';  // written by scripts/noskill_index.py (run by scripts/build.sh all): ids of the apps rebuilt with no style guidance

/**
 * Query. The ids of apps that also have a "no style guidance" build under ./noskill/<id>/ (an empty set when none exist
 * yet, 404). Any other failure throws, naming the status.
 *
 * @returns {Promise<Set<string>>}
 *
 * @example await loadNoskillIds()  // Set {'modular', 'fluid'}
 */
export async function loadNoskillIds() {
  const response = await fetch(INDEX, {cache: 'no-store'});
  if (response.status === 404) return new Set();
  if (!response.ok) throw new Error(`Could not load ${INDEX}: HTTP ${response.status}`);
  return new Set(await response.json());
}
