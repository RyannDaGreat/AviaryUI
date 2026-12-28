/**
 * Built-in demo documents. Each one shows a different part of the calculator and looks good on first open.
 */
import {makeDoc} from "./model.js";

const HEIGHT = {colorMode: "value"};

/** The demos, in menu order: {id, name, doc}. */
export const DEMOS = [
  {id: "saddle", name: "Saddle and contours", doc: makeDoc({title: "Saddle and contours", rows: [
    {text: "z = a(x^2 - y^2)/5", settings: {...HEIGHT, colormap: "coolwarm", contours: true, project: true, contourCount: 14}},
    {text: "a = 1", slider: {min: "-2", max: "2"}},
    {text: "(0, 0, 0)", color: "#f0a030"},
    {text: "(t, 0, a t^2/5)", color: "#e8604c", settings: {ranges: [["-5", "5"]], radius: 0.8}},
    {text: "(0, t, -a t^2/5)", color: "#3d8fd6", settings: {ranges: [["-5", "5"]], radius: 0.8}},
  ]})},
  {id: "torus-knot", name: "Torus knot", doc: makeDoc({title: "Torus knot", bounds: {x: [-3.5, 3.5], y: [-3.5, 3.5], z: [-3.5, 3.5]}, view: {grid: false}, rows: [
    {text: "((2 + cos(q t)) cos(p t), (2 + cos(q t)) sin(p t), sin(q t))", settings: {...HEIGHT, colorExpr: "t", colormap: "plasma", samples: 1600, radius: 2.2}},
    {text: "p = 2", slider: {min: "1", max: "9", step: "1"}},
    {text: "q = 3", slider: {min: "1", max: "11", step: "1"}},
    {text: "((2 + cos v) cos u, (2 + cos v) sin u, sin v)", color: "#2bb5b0", settings: {opacity: 0.16, gridLines: true, resolution: 64}},
  ]})},
  {id: "gyroid", name: "Gyroid", doc: makeDoc({title: "Gyroid", bounds: {x: [-6, 6], y: [-6, 6], z: [-6, 6]}, rows: [
    {text: "sin x cos y + sin y cos z + sin z cos x = c", settings: {...HEIGHT, colormap: "viridis", implicitRes: 96}},
    {text: "c = 0", slider: {min: "-1.4", max: "1.4"}},
  ]})},
  {id: "lorenz", name: "Lorenz attractor", doc: makeDoc({title: "Lorenz attractor", bounds: {x: [-25, 25], y: [-30, 30], z: [0, 55]}, view: {aspect: "cube"}, rows: [
    {text: "(x, y, z)' = (σ(y - x), x(k - z) - y, x y - β z)", settings: {...HEIGHT, colorExpr: "t", colormap: "turbo", start: ["1", "1", "1"], dt: "0.004", steps: 12000, radius: 0.9}},
    {text: "σ = 10", slider: {min: "1", max: "20"}},
    {text: "k = 28", slider: {min: "1", max: "50"}},
    {text: "β = 8/3", slider: {min: "0.5", max: "5"}},
    {text: "[(sqrt(β(k - 1)), sqrt(β(k - 1)), k - 1), (-sqrt(β(k - 1)), -sqrt(β(k - 1)), k - 1)]", color: "#3d8fd6", settings: {pointSize: 1.6}},
  ]})},
  {id: "waves", name: "Wave interference", doc: makeDoc({title: "Wave interference", bounds: {x: [-6, 6], y: [-6, 6], z: [-3, 3]}, rows: [
    {text: "z = sin(k sqrt((x - s)^2 + y^2) - a) + sin(k sqrt((x + s)^2 + y^2) - a)", settings: {...HEIGHT, colormap: "ocean", resolution: 160, gridLines: false}},
    {text: "a = 0", slider: {min: "0", max: "2pi", playing: true, speed: 1}},
    {text: "k = 3", slider: {min: "0.5", max: "6"}},
    {text: "s = 2", slider: {min: "0", max: "4"}},
    {text: "[(s, 0, 2.4), (-s, 0, 2.4)]", color: "#f0a030"},
  ]})},
  {id: "klein", name: "Klein bottle", doc: makeDoc({title: "Klein bottle", bounds: {x: [-3.5, 3.5], y: [-3.5, 3.5], z: [-2, 2]}, view: {clip: false, aspect: "equal"}, rows: [
    {text: "((a + cos(u/2) sin v - sin(u/2) sin(2v)) cos u, (a + cos(u/2) sin v - sin(u/2) sin(2v)) sin u, sin(u/2) sin v + cos(u/2) sin(2v))",
      settings: {...HEIGHT, colorExpr: "u", colormap: "plasma", resolution: 160, gridLines: true, ranges: [["0", "2pi"], ["0", "2pi"]]}},
    {text: "a = 2", slider: {min: "1.4", max: "2.6"}},
  ]})},
  {id: "bloom", name: "Spherical bloom", doc: makeDoc({title: "Spherical bloom", bounds: {x: [-2.5, 2.5], y: [-2.5, 2.5], z: [-2.5, 2.5]}, rows: [
    {text: "ρ = 1.4 + 0.45 sin(m θ + a) sin(n φ)", settings: {...HEIGHT, colorExpr: "ρ", colormap: "magma", resolution: 160}},
    {text: "m = 5", slider: {min: "0", max: "12", step: "1"}},
    {text: "n = 4", slider: {min: "0", max: "12", step: "1"}},
    {text: "a = 0", slider: {min: "0", max: "2pi", playing: true, speed: 0.5}},
  ]})},
  {id: "vortex", name: "Vector field flow", doc: makeDoc({title: "Vector field flow", bounds: {x: [-4, 4], y: [-4, 4], z: [-4, 4]}, rows: [
    {text: "(-y - x z/4, x - y z/4, sin(x y)/2)", settings: {...HEIGHT, colormap: "turbo", density: 8}},
    {text: "(x, y, z)' = (-y - x z/4, x - y z/4, sin(x y)/2)", color: "#e8604c", settings: {start: ["2.5", "0", "-2"], dt: "0.01", steps: 3000, radius: 1.2}},
    {text: "(x, y, z)' = (-y - x z/4, x - y z/4, sin(x y)/2)", color: "#f0a030", settings: {start: ["-1", "2", "2"], dt: "0.01", steps: 3000, radius: 1.2}},
  ]})},
  {id: "shell", name: "Seashell", doc: makeDoc({title: "Seashell", bounds: {x: [-5, 5], y: [-5, 5], z: [-7, 3]}, view: {clip: false}, rows: [
    {text: "(w^v (1 + cos u) cos(v), w^v (1 + cos u) sin(v), w^v sin u - 1.5 w^v - 1)", settings: {...HEIGHT, colorExpr: "u", colormap: "spectral", gridLines: false, resolution: 160, ranges: [["0", "2pi"], ["-4pi", "2pi"]]}},
    {text: "w = 1.16", slider: {min: "1.02", max: "1.3"}},
  ]})},
  {id: "coordinates", name: "Polar and cylindrical", doc: makeDoc({title: "Polar and cylindrical", bounds: {x: [-5, 5], y: [-5, 5], z: [-3, 3]}, rows: [
    {text: "z = 2cos(r - a)/(1 + r^2/8)", settings: {...HEIGHT, colormap: "cividis", contours: true, contourCount: 10}},
    {text: "r = 3.2 + 0.4 sin(5θ + 2z)", color: "#d6569a", settings: {opacity: 0.55, resolution: 128}},
    {text: "a = 0", slider: {min: "0", max: "2pi", playing: true, speed: 0.7}},
  ]})},
];

export const DEFAULT_DEMO = "waves";  // the first thing a visitor sees: animated, colourful, and shows sliders at work

