/*
 * All files of the "welcome" demo, as one lazy chunk (index.js imports this module only when the demo opens).
 * `text`: file contents, keyed by path from this folder ("../welcome/README.md"). `binary`: URLs of non-text files.
 * The binary extension list is the same in all bundles: _bundles/*.js (glob patterns must be literal, so it is repeated).
 */
export const text = import.meta.glob(["../welcome/**/*", "!../welcome/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,ogg,wav,mp4,webm,wasm,zip,pdf}"], {query: "?raw", import: "default", eager: true});
export const binary = import.meta.glob("../welcome/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,ogg,wav,mp4,webm,wasm,zip,pdf}", {query: "?url", import: "default", eager: true});
