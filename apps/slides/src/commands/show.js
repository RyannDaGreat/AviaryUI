/**
 * Slide show commands. SHOW_START starts a show from the editor; SHOW_RUNNING are the keys of a running show (the
 * slideshow, the presenter view). Those act on showSession.player and are in the palette and the bar only while a show
 * runs. The presenter view adds its own (timer, audience window) when it mounts: see PresenterView.svelte.
 */
import {app} from "../lib/state/app.svelte.js";
import {showSession} from "../show/player.svelte.js";
import {startShow, startRehearsal, startReading, showOptions, toggleShowOption} from "../components/actions.js";
import {inEditView, onSlides, showing, when} from "./predicates.js";

const player = () => showSession.player;
let typed = "";  // digits typed before Enter: "12" + Enter goes to slide 12

/** Command. Enter goes to the typed slide number, else plays the next step. */
function enter() {
  const number = Number(typed);
  typed = "";
  if (number >= 1 && number <= player().deck.slides.length) player().goTo(number - 1); else player().next();
}

/** Pure function. A show command: it applies only while a show runs and has no hint unless it says so. */
const running = spec => ({when: showing, hint: false, ...spec});
const penTool = () => player()?.tool ?? null;

export const SHOW_START = [
  {id: "show-start", label: "Present from start", icon: "mdi:presentation-play", keys: ["F5"], when: inEditView, hint: when(c => onSlides(c) && c.selected === 0 && !c.editingText, "Present"), run: () => startShow(0)},
  {id: "show-current", label: "Present from this slide", icon: "mdi:play-box-outline", keys: ["Shift", "F5"], when: inEditView, hint: false, run: () => startShow(app.slideIndex)},
  {id: "show-presenter", label: "Presenter view", icon: "mdi:monitor-account", keys: ["Alt", "F5"], when: inEditView, hint: false, run: () => startShow(app.slideIndex, true)},
  {id: "show-rehearse", label: "Rehearse timings", icon: "mdi:timer-play-outline", when: inEditView, run: startRehearsal},
  {id: "show-reading", label: "Reading view", icon: "mdi:book-open-page-variant-outline", when: inEditView, run: startReading},
  {id: "show-loop", label: "Loop until Esc", icon: "mdi:repeat", when: inEditView, state: () => showOptions(app.deck).loop, run: () => toggleShowOption("loop", "Loop show")},
  {id: "show-slide-numbers", label: "Slide numbers on screen", icon: "mdi:numeric", when: inEditView, state: () => showOptions(app.deck).slideNumbers, run: () => toggleShowOption("slideNumbers", "Slide numbers in show")},
];

export const SHOW_RUNNING = [
  running({id: "show-next", label: "Next step or slide", icon: "mdi:chevron-right", keys: ["Space"], aliases: [["ArrowRight"], ["ArrowDown"], ["PageDown"], ["N"]], hint: "Next", run: () => { typed = ""; player().next(); }}),
  running({id: "show-enter", label: "Next (or go to the typed slide number)", keys: ["Enter"], palette: false, run: enter}),
  running({id: "show-previous", label: "Previous step or slide", icon: "mdi:chevron-left", keys: ["ArrowLeft"], aliases: [["ArrowUp"], ["PageUp"], ["P"], ["Backspace"]], hint: "Back", run: () => { typed = ""; player().prev(); }}),
  running({id: "show-first", label: "First slide", icon: "mdi:page-first", keys: ["Home"], run: () => player().goTo(player().order[0])}),
  running({id: "show-last", label: "Last slide", icon: "mdi:page-last", keys: ["End"], run: () => player().goTo(player().order.at(-1))}),
  ...[..."0123456789"].map(digit => running({id: `show-digit-${digit}`, label: "Type a slide number (then Enter)", keys: [digit], palette: false, run: () => { typed += digit; }})),
  running({id: "show-black", label: "Black screen", icon: "mdi:monitor-off", keys: ["B"], aliases: [["."]], state: () => player()?.blank === "black", hint: "Black", run: () => player().setBlank("black")}),
  running({id: "show-white", label: "White screen", icon: "mdi:monitor", keys: ["W"], aliases: [[","]], state: () => player()?.blank === "white", run: () => player().setBlank("white")}),
  running({id: "show-pen", label: "Pen", icon: "mdi:draw", keys: ["Mod", "P"], state: () => penTool() === "pen", hint: "Pen", run: () => player().toggleTool("pen")}),
  running({id: "show-laser", label: "Laser pointer", icon: "mdi:laser-pointer", keys: ["L"], state: () => penTool() === "laser", hint: "Laser", run: () => player().toggleTool("laser")}),
  running({id: "show-erase", label: "Erase ink", icon: "mdi:eraser", keys: ["E"], run: () => player().clearInk()}),
  // Escape turns the pen or laser off first; the palette's End show always ends the show.
  running({id: "show-tool-off", label: "Pen or laser off", keys: ["Escape"], enabled: () => Boolean(penTool()), palette: false, hint: "Pen off", run: () => { typed = ""; player().toggleTool(player().tool); }}),
  running({id: "show-end", label: "End show", icon: "mdi:stop", keys: ["Escape"], keyWhen: () => !penTool(), hint: "End show", run: () => { typed = ""; showSession.exit?.(); }}),
];
