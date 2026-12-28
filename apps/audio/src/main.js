import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-subset";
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
import "./app.css";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import App from "./App.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
const dev = import.meta.env.DEV && new URLSearchParams(location.search).has("gallery");  // the kit gallery, a dev-only audit page
/** Command. Mounts the root component and the shared tooltips. */
function start(Root) {
  mount(Root, {target: document.getElementById("app")});
  immediateTooltips();
}
if (dev) import("./dev/Gallery.svelte").then(module => start(module.default));
else start(App);
if (import.meta.env.DEV) import("./state.svelte.js").then(module => { window.__session = module.session; });  // dev only: lets the audit scripts read the project
