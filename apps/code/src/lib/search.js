/*
 * Search and replace across the workspace's files. Everything here is pure: the sidebar passes in the text (with unsaved
 * buffers already in place) and gets matches or new text back.
 */

/**
 * Pure function. The RegExp of a search, or an error message when a regular expression is invalid.
 *
 * @param {{query: string, regex?: boolean, caseSensitive?: boolean, wholeWord?: boolean}} options
 * @returns {{regex: RegExp | null, error: string}} regex is null for an empty query or an error
 *
 * @example searchRegex({query: "a.b"}).regex.source // "a\\.b"
 * @example searchRegex({query: "cat", wholeWord: true, caseSensitive: true}).regex // /\bcat\b/g
 * @example searchRegex({query: "(", regex: true}).error // "Invalid regular expression: /(/g: Unterminated group"
 * @example searchRegex({query: ""}) // {regex: null, error: ""}
 */
export function searchRegex({query, regex = false, caseSensitive = false, wholeWord = false}) {
  if (!query) return {regex: null, error: ""};
  const source = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try { return {regex: new RegExp(wholeWord ? `\\b(?:${source})\\b` : source, caseSensitive ? "g" : "gi"), error: ""}; }
  catch (error) { if (error instanceof SyntaxError) return {regex: null, error: error.message}; throw error; }
}

/**
 * Pure function. A test for paths from comma-separated globs ("*.js, src/**"). "**" crosses folders, "*" and "?" do not.
 * No globs means every path.
 *
 * @param {string} globs
 * @returns {(path: string) => boolean}
 *
 * @example pathFilter("*.js, docs/**")("/src/main.js") // true
 * @example pathFilter("docs/**")("/src/main.js") // false
 * @example pathFilter("")("/anything") // true
 */
export function pathFilter(globs) {
  const parts = globs.split(",").map(part => part.trim()).filter(Boolean);
  if (!parts.length) return () => true;
  const sources = parts.map(part => {
    const body = part.replace(/^\//, "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, ".*");
    return part.includes("/") ? `^/${body}$` : `(^|/)${body}$`;
  });
  const tests = sources.map(source => new RegExp(source));
  return path => tests.some(test => test.test(path));
}

/**
 * Pure function. Every match of a RegExp in a text, with its line, column and the line's text around it.
 *
 * @param {string} text
 * @param {RegExp} regex - Global
 * @returns {{line: number, column: number, length: number, before: string, match: string, after: string}[]} line and column count from 1
 *
 * @example findMatches("a cat\nno\ncat cat", /cat/g).map(m => [m.line, m.column]) // [[1, 3], [3, 1], [3, 5]]
 * @example findMatches("x", /(?:)/g) // []
 */
export function findMatches(text, regex) {
  const matches = [];
  text.split("\n").forEach((lineText, index) => {
    regex.lastIndex = 0;
    for (let found = regex.exec(lineText); found; found = regex.exec(lineText)) {
      if (!found[0].length) { regex.lastIndex++; continue; }  // an empty match would loop forever and cannot be shown
      matches.push({line: index + 1, column: found.index + 1, length: found[0].length, before: lineText.slice(0, found.index), match: found[0], after: lineText.slice(found.index + found[0].length)});
    }
  });
  return matches;
}

/**
 * Pure function. Search many files.
 *
 * @param {Record<string, string>} files - Path to text
 * @param {RegExp} regex - Global
 * @param {(path: string) => boolean} [include]
 * @returns {{path: string, matches: ReturnType<typeof findMatches>}[]} Files with at least one match, sorted by path
 *
 * @example searchFiles({"/a.txt": "hello", "/b.txt": "world"}, /o/g).map(file => [file.path, file.matches.length]) // [["/a.txt", 1], ["/b.txt", 1]]
 */
export function searchFiles(files, regex, include = () => true) {
  return Object.keys(files).sort().filter(include).map(path => ({path, matches: findMatches(files[path], regex)})).filter(file => file.matches.length);
}

/**
 * Pure function. Replace every match in a text. With a regular expression "$1" inserts a capture group.
 *
 * @example replaceAll("a cat sat", /cat/g, "dog") // "a dog sat"
 * @example replaceAll("2026-03-01", /(\d+)-(\d+)-(\d+)/g, "$3.$2.$1") // "01.03.2026"
 */
export function replaceAll(text, regex, replacement) {
  regex.lastIndex = 0;
  return text.replace(regex, replacement);
}

/**
 * Pure function. Replace one match (given by line and column) in a text; the rest stays.
 *
 * @example replaceAt("cat cat", /cat/g, "dog", 1, 5) // "cat dog"
 */
export function replaceAt(text, regex, replacement, line, column) {
  const lines = text.split("\n");
  const target = lines[line - 1];
  const sticky = new RegExp(regex.source, regex.flags.replace("g", "") + "y");
  sticky.lastIndex = column - 1;
  const found = sticky.exec(target);
  if (!found) return text;
  const replaced = found[0].replace(new RegExp(regex.source, regex.flags.replace("g", "")), replacement);
  lines[line - 1] = target.slice(0, column - 1) + replaced + target.slice(column - 1 + found[0].length);
  return lines.join("\n");
}
