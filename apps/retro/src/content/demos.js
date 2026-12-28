/*
  Demos for the outer Demos menu. Each boots a system (with its boot sequence) and then arranges a lived-in desktop:
  {id, name, skin, run(os)}. Windows are placed with os.patch after they open.
*/

/**
 * Command. Opens a program or file and places its window. at = {x, y, w?, h?} in screen pixels.
 */
function place(os, win, at) {
  if (win) os.patch(win, at);
  return win;
}

/** Command. Runs steps one after another with a pause between, so the desktop fills in like a person working. */
function paced(steps, ms = 450) {
  steps.forEach((step, i) => setTimeout(step, i * ms));
}

export const DEMOS = [
  {id: "office95", name: "Floe 95 · An afternoon at the office", skin: "floe95", run: os => paced([
    () => place(os, os.open("/Documents/Budget.txt"), {x: 24, y: 20, w: 420, h: 250}),
    () => place(os, os.launch("calc"), {x: 470, y: 40}),
    () => place(os, os.launch("explorer", {path: "/Documents"}), {x: 120, y: 290, w: 480, h: 240}),
    () => place(os, os.open("/Music/Iceberg Waltz.tune"), {x: 430, y: 300}),
    () => place(os, os.open("/Documents/Letter to Grandma.txt"), {x: 60, y: 70, w: 460, h: 320}),
  ])},
  {id: "games98", name: "Floe 98 · Game night", skin: "floe98", run: os => paced([
    () => place(os, os.launch("patience"), {x: 12, y: 12}),
    () => place(os, os.launch("crevasse"), {x: 610, y: 20}),
    () => place(os, os.open("/Music/Penguin Parade.tune"), {x: 20, y: 300}),
    () => place(os, os.launch("toboggan", {seed: 7}), {x: 300, y: 120}),
  ])},
  {id: "studio7", name: "Pebble System 7 · The art studio", skin: "pebble", run: os => paced([
    () => place(os, os.launch("explorer", {path: "/Pictures"}), {x: 12, y: 300, w: 400, h: 140}),
    () => place(os, os.open("/Documents/Ode to the Ice.txt"), {x: 300, y: 40, w: 300, h: 220}),
    () => place(os, os.open("/Pictures/Penguin Portrait.png"), {x: 16, y: 32, w: 420, h: 300}),
  ])},
  {id: "lounge", name: "Floe XB · Media lounge", skin: "floexb", run: os => paced([
    () => place(os, os.launch("explorer", {path: "/Desktop/Holiday Photos"}), {x: 40, y: 40, w: 520, h: 330}),
    () => place(os, os.open("/Pictures/Aurora Night.png"), {x: 330, y: 200, w: 560, h: 420}),
    () => place(os, os.launch("navigator", {path: "/Web/index.htm"}), {x: 120, y: 90, w: 640, h: 460}),
    () => place(os, os.open("/Music/Aurora.tune"), {x: 600, y: 420}),
  ])},
];
