import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "@iconify-json/mdi/icons.json";
import "@fontsource/jetbrains-mono/400.css";
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";
import "./aviary/themes/graphite.css";
import "./aviary/themes/whiteboard.css";
import "./aviary/themes/tide.css";
import "./aviary/themes/sandstone.css";
import "./aviary/themes/loam.css";
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";
import {CAD_ICONS} from "./ui/icons.js";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
addCollection(CAD_ICONS);  // the sketch and constraint glyphs mdi lacks

/**
 * Command. Mounts the app, or a dev-only test page when the URL has ?dev=<name> (the dev server only: import.meta.env.DEV
 * drops these imports from the production build).
 */
async function start() {
  const target = document.getElementById("app");
  const dev = import.meta.env.DEV ? new URLSearchParams(location.search).get("dev") : null;
  const pages = import.meta.env.DEV ? import.meta.glob("./dev/*.svelte") : {};
  const component = dev
    ? (await pages[`./dev/${dev}.svelte`]()).default
    : (await import("./App.svelte")).default;
  mount(component, {target});
  immediateTooltips();
}
start();
