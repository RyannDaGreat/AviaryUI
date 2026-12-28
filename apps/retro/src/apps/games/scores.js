/*
  The games' high scores and options, kept on the virtual disk as one small INI text file (SCORES_PATH), so they
  travel with saved disk images. Sections are games ("Crevasse", "Patience"...), keys are levels or option names.
*/

export const SCORES_PATH = "/Games/scores.ini";

/**
 * Pure function. Parses INI text into {section: {key: value}}. Lines before any [section] and comment lines
 * (";" or "#") are skipped; values keep their inner spaces.
 *
 * Examples:
 *   parseIni("[Crevasse]\nbeginner=12,Pingu\n; note\n\n[Patience]\nhigh = 4310") // {Crevasse: {beginner: "12,Pingu"}, Patience: {high: "4310"}}
 *   parseIni("") // {}
 */
export function parseIni(text) {
  const out = {};
  let section = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(";") || line.startsWith("#")) continue;
    const head = line.match(/^\[(.+)\]$/);
    if (head) { section = head[1].trim(); out[section] ??= {}; continue; }
    const eq = line.indexOf("=");
    if (section && eq > 0) out[section][line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

/**
 * Pure function. Formats {section: {key: value}} as INI text (inverse of parseIni).
 *
 * Examples:
 *   formatIni({Crevasse: {beginner: "12,Pingu"}, Patience: {high: 4310}}) // "[Crevasse]\nbeginner=12,Pingu\n\n[Patience]\nhigh=4310\n"
 *   parseIni(formatIni({A: {b: "c d"}})) // {A: {b: "c d"}}
 */
export function formatIni(data) {
  return Object.entries(data).map(([section, keys]) =>
    `[${section}]\n` + Object.entries(keys).map(([key, value]) => `${key}=${value}\n`).join("")).join("\n");
}

/** Query. One game's section of the scores file ({} when the file or the section is missing). */
export function readSection(os, section) {
  if (!os.fs.exists(SCORES_PATH)) return {};
  return parseIni(os.fs.readText(SCORES_PATH))[section] ?? {};
}

/** Command. Merges keys into one game's section of the scores file and writes it back to the virtual disk. */
export function writeSection(os, section, keys) {
  const all = os.fs.exists(SCORES_PATH) ? parseIni(os.fs.readText(SCORES_PATH)) : {};
  all[section] = {...all[section], ...keys};
  os.fs.write(SCORES_PATH, formatIni(all));
}

/** Command. Replaces one game's section of the scores file (used by "Reset Scores"). */
export function replaceSection(os, section, keys) {
  const all = os.fs.exists(SCORES_PATH) ? parseIni(os.fs.readText(SCORES_PATH)) : {};
  all[section] = keys;
  os.fs.write(SCORES_PATH, formatIni(all));
}
