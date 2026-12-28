/**
 * Command. Copy the pdf.js data folders (CMaps, standard fonts, wasm decoders, ICC profiles) into public/pdfjs/, so the
 * built site serves them itself: no CDN at run time. pdf.js fetches them only for files that need them.
 */
import {cpSync, mkdirSync} from "node:fs";

const FOLDERS = ["cmaps", "standard_fonts", "wasm", "iccs"];
const from = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const to = new URL("../public/pdfjs/", import.meta.url);
mkdirSync(to, {recursive: true});
for (const folder of FOLDERS) cpSync(new URL(folder, from), new URL(folder, to), {recursive: true});
console.log(`pdf.js data copied: ${FOLDERS.join(", ")}`);
