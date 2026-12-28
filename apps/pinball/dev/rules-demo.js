/*
  Dev page for the rule editor: http://HOST:PORT/dev/rules-demo.html?w=940&h=700&theme=dark&family=nocturne&rules=first|empty
  Mounts RuleEditor on First Flip inside a box of w x h pixels. Every onrules call is logged in window.__log (JSON copies);
  window.__undo() steps back like a parent with undo history; window.__rules() reads the current rules.
*/
import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "virtual:mdi-subset";
import "@fontsource/jetbrains-mono/400.css";
import "../src/aviary/themes/themes-base.css";
import "../src/aviary/themes/nocturne.css";
import "../src/aviary/themes/whiteboard.css";
import "../src/aviary/themes/graphite.css";
import "../src/aviary/themes/tide.css";
import "../src/aviary/themes/sandstone.css";
import "../src/aviary/base.css";
import "../src/aviary/bar/bar.css";
import "../src/app.css";
import {mount} from "svelte";
import {immediateTooltips} from "../src/aviary/javascript/tooltips.js";
import RulesDemo from "./RulesDemo.svelte";

addCollection(mdi);
mount(RulesDemo, {target: document.getElementById("demo")});
immediateTooltips();
