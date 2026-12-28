// Command. Copies the Ruffle build (npm @ruffle-rs/ruffle) into public/ruffle/ so the site serves it itself: no CDN.
// ruffle.js finds its two .wasm files next to itself (we also set publicPath). Run by dev and build.
import fs from "fs";

const from = "node_modules/@ruffle-rs/ruffle", to = "public/ruffle";
fs.rmSync(to, {recursive: true, force: true});
fs.mkdirSync(to, {recursive: true});
for (const file of fs.readdirSync(from)) if (/\.(js|wasm)$/.test(file) || file.startsWith("LICENSE")) fs.copyFileSync(`${from}/${file}`, `${to}/${file}`);
console.log("ruffle:", fs.readdirSync(to).join(", "));
