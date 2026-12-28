/**
 * Built-in demo decks, listed in the Demos menu and on the start screen. Each build() returns a complete, editable
 * deck (photos embedded as data URLs, so a saved demo is self-contained).
 */
import {build as launch} from "./launch.js";
import {build as ocean} from "./ocean.js";
import {build as coast} from "./coast.js";
import {build as lesson} from "./lesson.js";

export const DEMOS = [
  {id: "launch", name: "Product launch", description: "Solstice, a lamp that follows the sun: keynote style, morph, charts, pricing", build: launch},
  {id: "ocean", name: "Science explainer", description: "How the ocean breathes: diagrams, flowchart, equation, charts, builds", build: ocean},
  {id: "coast", name: "Photo story", description: "Seven days on a northern coast: full-bleed photos, a route map, a grid, Ken Burns", build: coast},
  {id: "lesson", name: "Lesson with a quiz", description: "Reading the night sky: a chalkboard lesson, moon phases, a star map, a quiz", build: lesson},
];
