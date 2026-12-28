/** Finds which bundled libraries a sketch uses, from its `#include` lines. Pure. */
import { tokenize } from './cppTokens.js';

const INCLUDE_LINE = /^#\s*include\s*([<"])([^>"]+)[>"]/;

/**
 * Pure function. Lists the `#include` directives of a source text (commented-out ones are ignored).
 *
 * @param {string} text
 * @returns {{header:string, angle:boolean, line:number}[]}
 *
 * @example scanIncludes('#include <Servo.h>\n// #include <Wire.h>\n#include "my.h"') // [{header: 'Servo.h', angle: true, line: 1}, {header: 'my.h', angle: false, line: 3}]
 */
export function scanIncludes(text) {
  return tokenize(text)
    .filter((t) => t.kind === 'preproc')
    .flatMap((t) => {
      const match = t.text.match(INCLUDE_LINE);
      return match ? [{ header: match[2].trim(), angle: match[1] === '<', line: t.line }] : [];
    });
}

/**
 * Pure function. Bundled libraries whose headers the sources include, plus the libraries those require.
 *
 * @param {string[]} texts - all source texts of the sketch (tabs)
 * @param {{id:string, headers:string[], requires?:string[]}[]} libraries - registry entries
 * @returns {object[]} library entries, in registry order, without duplicates
 *
 * @example librariesUsed(['#include <Servo.h>'], registry).map(l => l.id) // ['Servo']
 */
export function librariesUsed(texts, libraries) {
  const included = new Set(texts.flatMap((text) => scanIncludes(text).map((i) => i.header.split('/').pop())));
  const wanted = new Set(libraries.filter((lib) => lib.headers.some((h) => included.has(h))).map((lib) => lib.id));
  for (const id of [...wanted]) for (const required of libraries.find((l) => l.id === id).requires ?? []) wanted.add(required);
  return libraries.filter((lib) => wanted.has(lib.id));
}
