import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./icons.json";  // the used subset (scripts/icons.mjs)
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
import App from "./App.svelte";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
const Root = import.meta.env.DEV && new URLSearchParams(location.search).has("gallery") ? (await import("./dev/Gallery.svelte")).default : App;
mount(Root, {target: document.getElementById("app")});
immediateTooltips();
