/** Parses compiler and linker output into editor diagnostics. Pure. */

/** `file:line:col: severity: message` (the column is optional, `fatal error` counts as error). */
const GCC_LINE = /^(.+?):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.*)$/;
/** Linker lines that mean the link failed; they carry no source position. */
const LINKER_ERROR = /(undefined reference to|multiple definition of|cannot find|region .* overflowed|will not fit in region|ld: |Error:)/;
const NO_POSITION = 0;

/**
 * Pure function. Removes a leading virtual directory from a reported file name.
 *
 * @param {string} file
 * @param {string[]} prefixes - e.g. ['/sketch/']
 * @returns {string}
 *
 * @example stripPrefixes('/sketch/util.cpp', ['/sketch/']) // 'util.cpp'
 */
const stripPrefixes = (file, prefixes) => prefixes.reduce((name, prefix) => (name.startsWith(prefix) ? name.slice(prefix.length) : name), file);

/**
 * Pure function. Extracts diagnostics from the text a gcc-style tool printed.
 * Context lines ("In function ...", source excerpts, carets) are ignored; they stay in the raw log.
 * Linker failures become position-less errors so a failed build always has an explanation.
 *
 * @param {string} output - raw stderr text
 * @param {string[]} [pathPrefixes] - virtual folders to strip from file names
 * @returns {{file:string|null, line:number, col:number, severity:'error'|'warning'|'note', message:string}[]}
 *
 * @example parseGccOutput("sketch.ino:5:3: error: 'x' was not declared in this scope")
 * // [{file: 'sketch.ino', line: 5, col: 3, severity: 'error', message: "'x' was not declared in this scope"}]
 */
export function parseGccOutput(output, pathPrefixes = []) {
  return output.split(/\r?\n/).flatMap((text) => {
    const match = text.match(GCC_LINE);
    if (match) {
      const [, file, line, col, severity, message] = match;
      return [{ file: stripPrefixes(file, pathPrefixes), line: Number(line), col: col ? Number(col) : NO_POSITION, severity: severity === 'fatal error' ? 'error' : severity, message }];
    }
    return LINKER_ERROR.test(text) ? [{ file: null, line: NO_POSITION, col: NO_POSITION, severity: 'error', message: text.replace(/^\[[\w-]+\]\s*/, '').trim() }] : [];
  });
}
