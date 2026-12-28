import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./lib/icons.json";  // only the icons this app uses (npm run icons)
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

const isGallery = new URLSearchParams(location.search).has("gallery");  // dev-only kit gallery, audited with checks/
const root = isGallery ? import("./dev/Gallery.svelte").then(module => module.default) : Promise.resolve(App);
root.then(Root => { mount(Root, {target: document.getElementById("app")}); immediateTooltips(); });
