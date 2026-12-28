/*
 * All files of the "field-notes" demo, as one lazy chunk (index.js imports this module only when the demo opens).
 * `text`: file contents, keyed by path from this folder ("../field-notes/index.html"). `binary`: URLs of non-text files.
 * The binary extension list is the same in all bundles: _bundles/*.js (glob patterns must be literal, so it is repeated).
 */
export const text = import.meta.glob(["../field-notes/**/*", "!../field-notes/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,ogg,wav,mp4,webm,wasm,zip,pdf}"], {query: "?raw", import: "default", eager: true});
export const binary = import.meta.glob("../field-notes/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,ogg,wav,mp4,webm,wasm,zip,pdf}", {query: "?url", import: "default", eager: true});
