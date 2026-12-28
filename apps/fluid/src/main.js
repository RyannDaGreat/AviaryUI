import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:icons";  // only the icons the source names (vite.config.js)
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
const params = new URLSearchParams(location.search);
const target = document.getElementById("app");
if (import.meta.env.DEV && params.has("gallery")) {
  const {default: Gallery} = await import("./dev/Gallery.svelte");
  mount(Gallery, {target});
} else {
  mount(App, {target});
}
immediateTooltips();
