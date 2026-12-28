import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "./icons.generated.js";  // only the icons the app uses: run `node scripts/make-icons.mjs` after adding one
import "@fontsource/jetbrains-mono/400.css";
import "katex/dist/katex.min.css";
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

addCollection(mdi);  // bundled icons: no runtime Iconify API requests

const gallery = import.meta.env.DEV && new URLSearchParams(location.search).has("gallery");  // dev-only audit route for the kit copy: not part of the built site
const Root = gallery ? (await import("./dev/Gallery.svelte")).default : (await import("./App.svelte")).default;
mount(Root, {target: document.getElementById("app")});
immediateTooltips();
