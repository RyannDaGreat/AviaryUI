import "iconify-icon";
import {addCollection} from "iconify-icon";
import icons from "virtual:mdi-icons";  // only the icons the source names (see vite.config.js)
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

addCollection(icons);  // bundled icons: no runtime Iconify API requests

const showGallery = import.meta.env.DEV && new URLSearchParams(location.search).has("gallery");  // the kit's gallery, for the style checks
const root = document.getElementById("app");
mount(showGallery ? (await import("./gallery/Gallery.svelte")).default : App, {target: root});
immediateTooltips();
