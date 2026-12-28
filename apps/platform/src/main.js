import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-used";  // only the icons the source names, see vite.config.js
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
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests

/* Dev-only pages (?dev=gallery|art|audio|levels) are split out of the production bundle by the dynamic import. */
const dev = import.meta.env.DEV ? new URLSearchParams(location.search).get("dev") : null;
const pages = {
  gallery: () => import("./dev/Gallery.svelte"),
  art: () => import("./dev/ArtSheet.svelte"),
  audio: () => import("./dev/AudioBench.svelte"),
  levels: () => import("./dev/LevelPreview.svelte"),
};
const load = dev ? pages[dev] : () => import("./App.svelte");
if (!load) throw new Error(`Unknown dev page "${dev}"`);
load().then(({default: Page}) => {
  mount(Page, {target: document.getElementById("app")});
  immediateTooltips();
});
