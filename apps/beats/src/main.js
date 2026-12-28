import "iconify-icon";
import {addCollection} from "iconify-icon";
import icons from "./icons.json";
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
import "./beats.css";
import {mount} from "svelte";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";

addCollection(icons);  // bundled icons only (scripts/icons.mjs): no runtime Iconify API requests

const params = new URLSearchParams(location.search);
const root = document.getElementById("app");
// ?gallery=1 mounts the kit gallery (dev audit of the kit copy); the app otherwise.
const component = params.get("gallery") && import.meta.env.DEV ? (await import("./dev/Gallery.svelte")).default : (await import("./App.svelte")).default;
mount(component, {target: root});
immediateTooltips();
