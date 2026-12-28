// Dev-only harness for the live preview and the Markdown preview: /src/dev/preview.html?theme=dark&family=nocturne
import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "@iconify-json/mdi/icons.json";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "../aviary/themes/themes-base.css";
import "../aviary/themes/nocturne.css";
import "../aviary/themes/whiteboard.css";
import "../aviary/themes/graphite.css";
import "../aviary/themes/tide.css";
import "../aviary/themes/sandstone.css";
import "../aviary/base.css";
import "../aviary/bar/bar.css";
import {mount} from "svelte";
import {immediateTooltips} from "../aviary/javascript/tooltips.js";
import PreviewHarness from "./PreviewHarness.svelte";

const params = new URLSearchParams(location.search);
Object.assign(document.documentElement.dataset, {theme: params.get("theme") ?? "dark", family: params.get("family") ?? "nocturne"});
addCollection(mdi);  // bundled icons: no runtime Iconify API requests
mount(PreviewHarness, {target: document.getElementById("app")});
immediateTooltips();
