import {defineConfig} from "vite";
import {svelte} from "@sveltejs/vite-plugin-svelte";

// The physics engine ships its WASM inside its JS (base64), so its chunk is about 4.3 MB (the WASM as base64 text). That is the engine's own size,
// not our code: the size warning limit is raised just above it instead of silencing the warning for everything.
const PHYSICS_CHUNK_KB = 5000;
const ENGINE_CHUNKS = [
  {name: "physics", test: /node_modules[\\/]@dimforge/},
  {name: "three", test: /node_modules[\\/]three/},
];  // separate chunks: the 3D library and the physics engine load in parallel and cache independently

export default defineConfig({
  base: "./",
  plugins: [svelte()],
  build: {outDir: "../../docs/dominoes", emptyOutDir: true, chunkSizeWarningLimit: PHYSICS_CHUNK_KB, rolldownOptions: {output: {codeSplitting: {groups: ENGINE_CHUNKS}}}},
  server: {host: "0.0.0.0", port: 49310, strictPort: true},
});
