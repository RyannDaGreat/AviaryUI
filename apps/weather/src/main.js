import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./icons.json";  // only the icons the source uses: npm run icons rewrites it
import "@fontsource/jetbrains-mono/400.css";
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";
import "./aviary/themes/whiteboard.css";
import "./aviary/themes/graphite.css";
import "./aviary/themes/tide.css";
import "./aviary/themes/sandstone.css";
import "./aviary/themes/loam.css";
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import "./charts.css";
import "./app.css";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import App from "./App.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests

// Dev-only harness routes (#/dev/<name> mounts src/dev/<Name>Harness.svelte or Gallery.svelte); stripped from the build.
const harnesses = import.meta.env.DEV ? import.meta.glob("./dev/*.svelte") : {};

/** Command. Mounts the app, or a dev harness named by the hash. */
async function start() {
  const target = document.getElementById("app");
  const name = location.hash.match(/^#\/dev\/(\w+)/)?.[1];
  const key = name && Object.keys(harnesses).find(path => path.toLowerCase().endsWith(`/${name.toLowerCase()}harness.svelte`) || path.toLowerCase().endsWith(`/${name.toLowerCase()}.svelte`));
  if (name && !key) throw new Error(`No dev harness "${name}" in src/dev/`);
  const Component = key ? (await harnesses[key]()).default : App;
  mount(Component, {target});
  immediateTooltips();
}
start();
