/**
 * opentype.js, imported the same way in the browser (Vite resolves the ES module build, which has named exports) and in
 * node (resolves the UMD build, whose exports are on `default`). The editor and its node tests use this one import.
 */
import * as namespace from "opentype.js";

const opentype = namespace.Font ? namespace : namespace.default;
export const {Font, Glyph, Path, parse} = opentype;
