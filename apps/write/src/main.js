import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./icons.js";  // only the icons the source names: scripts/make-icons.mjs
import {mount} from "svelte";

// Interface theme (the Aviary kit, copied into src/aviary).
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

// Document fonts, bundled: every machine lays out a document with the same widths, so page breaks match.
import "@fontsource-variable/source-serif-4/wght.css";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource-variable/eb-garamond/wght.css";
import "@fontsource-variable/eb-garamond/wght-italic.css";
import "@fontsource-variable/lora/wght.css";
import "@fontsource-variable/lora/wght-italic.css";
import "@fontsource-variable/merriweather/standard.css";
import "@fontsource-variable/merriweather/standard-italic.css";
import "@fontsource-variable/crimson-pro/wght.css";
import "@fontsource-variable/crimson-pro/wght-italic.css";
import "@fontsource/libre-baskerville/400.css";
import "@fontsource/libre-baskerville/400-italic.css";
import "@fontsource/libre-baskerville/700.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/inter/wght-italic.css";
import "@fontsource-variable/open-sans/wght.css";
import "@fontsource-variable/open-sans/wght-italic.css";
import "@fontsource-variable/work-sans/wght.css";
import "@fontsource-variable/work-sans/wght-italic.css";
import "@fontsource-variable/libre-franklin/wght.css";
import "@fontsource-variable/libre-franklin/wght-italic.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/400-italic.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/courier-prime/700-italic.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "@fontsource-variable/jetbrains-mono/wght-italic.css";

import {immediateTooltips} from "./aviary/javascript/tooltips.js";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests

const target = document.getElementById("app");
const params = new URLSearchParams(location.search);
// ?gallery mounts the kit gallery, a dev route the audit uses to check this project's copy of the kit.
const root = params.has("gallery") ? (await import("./gallery/Gallery.svelte")).default : (await import("./App.svelte")).default;
mount(root, {target});
immediateTooltips();
