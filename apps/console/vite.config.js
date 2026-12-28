import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";
import {fileURLToPath} from "node:url";
import {writeIconSubset} from "./tools/icons.mjs";

// The Node built-ins fengari requires only on its Node paths (dead code in the page) resolve to an empty module.
const nodeOnly = fileURLToPath(new URL("./src/machine/node-only.js", import.meta.url));
const NODE_ONLY = ["fs", "path", "tmp", "child_process", "readline-sync", "os"];

// fengari (Lua in JS) picks its browser or Node code paths with `typeof process` checks, and reads
// process.env.FENGARICONF unguarded. In the page those checks must say "browser" whatever globals other code defines,
// so this rewrites them at bundle time (in the dev optimizer and in the build). Node (tools/run-cart.mjs) uses fengari as is.
const fengariBrowser = {
  name: "fengari-browser",
  transform(code, id) {
    if (!/fengari[\\/]src[\\/].*\.js$/.test(id)) return null;
    return code.replaceAll("typeof process", '"undefined"').replaceAll("process.env.FENGARICONF", "undefined");
  },
};

// Every build bundles only the mdi icons the source names (src/icons.json); see tools/icons.mjs.
const iconSubset = {name: "icon-subset", apply: "build", buildStart() { this.info(`icons: ${writeIconSubset()}`); }};

export default defineConfig({
  base: "./",
  plugins: [svelte(), fengariBrowser, iconSubset],
  optimizeDeps: {rolldownOptions: {plugins: [fengariBrowser]}},
  resolve: {alias: Object.fromEntries(NODE_ONLY.map(name => [name, nodeOnly]))},
  build: {
    outDir: "../../docs/console", emptyOutDir: true,
    // The two big libraries get their own files (each under the 500 kB warning size), cached apart from the app code.
    rolldownOptions: {output: {codeSplitting: {groups: [{name: "lua", test: /node_modules[\\/]fengari/}, {name: "editor", test: /node_modules[\\/](@codemirror|@lezer|crelt|style-mod|w3c-keyname)/}]}}},
  },
});
