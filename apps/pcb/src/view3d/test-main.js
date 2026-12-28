/**
 * Dev-only entry of the 3D view (view3d-test.html). Not part of the production build.
 * Query: ?fixture=555|mcu|mixed4|all &mask=green|blue|black|red|white|purple|yellow &finish=hasl|enig &silk=white|black &view=top|bottom|iso|free
 *        &exploded=1 &xray=1 &parts=0 &auto=1 &net=GND &hover=<mm x>,<mm y>[,bottom] &host=svelte
 * window.__ready resolves when the board is drawn; window.__viewer is the BoardViewer (or window.__host for the Svelte host).
 */
import "../aviary/base.css";
import "../aviary/themes/themes-base.css";
import "../aviary/themes/nocturne.css";
import {mount} from "svelte";
import {BoardViewer} from "./boardViewer.js";
import TestHost from "./TestHost.svelte";
import {fixtures, custom} from "../../../../agents/.scratchpad/pcb/b3d/fixtures.mjs";

const q = new URLSearchParams(location.search), flag = name => q.get(name) === "1";
const name = q.get("fixture") ?? "555";
const options = {
  maskColor: q.get("mask") ?? "green", finish: q.get("finish") ?? "hasl", silkColor: q.get("silk") ?? "white", view: q.get("view") ?? "iso",
  exploded: flag("exploded"), xray: flag("xray"), showParts: q.get("parts") !== "0", autoRotate: flag("auto"), highlightNet: q.get("net"),
};
const stage = document.getElementById("stage"), tip = document.getElementById("tip"), status = document.getElementById("status");

/** Command. Show the tooltip next to the pointer (hide it for null). */
function showTip(info, at) {
  if (!info) { tip.style.display = "none"; return; }
  tip.innerHTML = `<b></b><span></span>`;
  tip.firstChild.textContent = info.title;
  tip.lastChild.textContent = info.text;
  tip.style.display = "block";
  const gap = 16, rect = tip.getBoundingClientRect();
  tip.style.left = `${Math.min(at.x + gap, innerWidth - rect.width - gap)}px`;
  tip.style.top = `${Math.min(at.y + gap, innerHeight - rect.height - gap)}px`;
}

/**
 * Command. ?host=svelte: mount Board3D through TestHost. window.__host.set({options, highlightNet, board}) changes its props; window.__viewer is the viewer inside it.
 */
async function mainSvelte() {
  const board = fixtures[name]();
  window.__board = board;
  const host = mount(TestHost, {target: stage, props: {initial: {board, custom, options, highlightNet: options.highlightNet}, onhover: showTip}});
  window.__host = host;
  while (!host.component()?.getViewer()) await new Promise(resolve => requestAnimationFrame(resolve));
  window.__viewer = host.component().getViewer();
  await window.__viewer.whenIdle();
  status.textContent = `${name} (Svelte host): ${board.footprints.length} parts, build ${window.__viewer.stats.rebuildMs} ms`;
}

/** Command. Build the board and show it, then apply the ?hover query. */
async function main() {
  const board = fixtures[name]();
  const started = performance.now();
  const viewer = new BoardViewer(stage, {onHover: showTip});
  window.__viewer = viewer;
  window.__board = board;
  const resizer = new ResizeObserver(() => viewer.resize());
  resizer.observe(stage);
  await viewer.setOptions(options);
  await viewer.setBoard(board, custom);
  await viewer.setOptions(options);
  await viewer.whenIdle();
  const [x, y, side = "top"] = (q.get("hover") ?? "").split(",").map((v, i) => (i < 2 ? Number(v) : v));
  if (q.get("hover")) { const at = viewer.projectBoardPoint(x, y, side); viewer.hoverAt(at.x, at.y); window.__hoverAt = at; }
  const s = viewer.stats;
  status.textContent = `${name}: ${board.footprints.length} parts, build ${s.rebuildMs} ms, texture ${s.texture.width}x${s.texture.height} (${s.texture.pxPerMm} px/mm), first frame ${(performance.now() - started) | 0} ms`;
}

window.__ready = q.get("host") === "svelte" ? mainSvelte() : main();
