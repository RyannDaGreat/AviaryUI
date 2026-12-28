import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-used";  // only the icons the source names (see vite.config.js)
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
import {installFonts} from "./doc/fonts.js";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests

const params = new URLSearchParams(location.search);
await installFonts();
const target = document.getElementById("app");
if (params.has("preview")) {
  const {default: Preview} = await import("./dev/Preview.svelte");
  mount(Preview, {target, props: {demo: params.get("preview")}});
} else if (params.has("gallery")) {
  const {default: Gallery} = await import("./dev/Gallery.svelte");
  mount(Gallery, {target});
} else {
  const {default: App} = await import("./App.svelte");
  mount(App, {target});
  const {editor} = await import("./editor/store.svelte.js");
  window.__vector = {editor};  // a hook for scripted browser tests: they read and drive the editor store directly
}
immediateTooltips();
