/*
  Built-in demo graphs. Each is a short description (builder.js) of a real material: every one ends in a Material node,
  so the 3D view and Export work at once. Params not listed stay at the node defaults. Colours are written as hex.
*/
import {makeGraph} from "./builder.js";
import {hexRgb} from "../ui/colors.js";

/**
 * Pure function. A colour ramp param from [position, "#rrggbb"] stops.
 *
 * @param {Array<[number, string]>} stops
 * @returns {Array<{t: number, color: number[]}>}
 *
 * @example ramp([[0, "#000000"], [1, "#ff0000"]]) // [{t: 0, color: [0, 0, 0, 1]}, {t: 1, color: [1, 0, 0, 1]}]
 */
export function ramp(stops) {
  return stops.map(([t, hex]) => ({t, color: [...hexRgb(hex), 1]}));
}

const BLEND = {Normal: 0, Add: 1, Subtract: 2, Multiply: 3, Screen: 4, Overlay: 5, SoftLight: 6, HardLight: 7, Darken: 8, Lighten: 9, Difference: 10};
const MATH = {Add: 0, Subtract: 1, Multiply: 2, Divide: 3, Min: 5, Max: 6, Sine: 16};

const bricks = () => makeGraph("Brick wall")
  .node("bricks", "bricks", {columns: 4, rows: 14, gap: 0.012, bevel: 0.012, variation: 0.35, seed: 3})
  .node("tone", "ramp", {ramp: ramp([[0, "#5a2a1f"], [0.5, "#9a4a32"], [1, "#c26a45"]])}, {label: "Brick colours"})
  .node("stains", "grunge", {scale: 3, coverage: 0.5, seed: 4})
  .node("stained", "blend", {mode: BLEND.SoftLight, opacity: 0.9}, {label: "Add stains"})
  .node("mortarColor", "uniform", {color: [0.6, 0.58, 0.54, 1]}, {label: "Mortar"})
  .node("color", "blend", {mode: BLEND.Normal}, {label: "Bricks over mortar"})
  .node("pits", "fbm", {scale: 24, octaves: 4, contrast: 1.2, seed: 9}, {label: "Surface pits"})
  .node("height", "blend", {mode: BLEND.Add, opacity: 0.1}, {label: "Rough top"})
  .node("normal", "normal", {strength: 14})
  .node("ao", "ao", {radius: 0.03, strength: 1.6})
  .node("rough", "remap", {fromLow: 0.2, fromHigh: 0.8, toLow: 0.72, toHigh: 0.96, clamp: true}, {label: "Roughness"})
  .node("material", "material")
  .link("bricks.id", "tone").link("tone", "stained.bg").link("stains", "stained.fg")
  .link("stained", "color.fg").link("mortarColor", "color.bg").link("bricks.mask", "color.mask")
  .link("pits", "height.fg").link("bricks.height", "height.bg")
  .link("height", "normal").link("height", "ao").link("pits", "rough")
  .feed("material", {baseColor: "color", normal: "normal", roughness: "rough", height: "height", ao: "ao"})
  .note("Bricks gives a height map, a mask and a random value per brick. The value picks each brick's colour.", "bricks", [0, -3])
  .column(0, ["bricks"], 9.5)
  .column(1, ["tone", "stains"], 0).column(2, ["stained", "mortarColor"], 1.5).column(3, ["color"], 4)
  .column(1, ["pits"], 15).column(2, ["height", "rough"], 15).column(3, ["normal", "ao"], 15)
  .column(4, ["material"], 8)
  .group("Colour", ["tone", "stains", "stained", "mortarColor", "color"], 0)
  .group("Relief", ["pits", "height", "rough", "normal", "ao"], 2);

const wood = () => makeGraph("Wood planks")
  .node("planks", "bricks", {columns: 2, rows: 6, stagger: 0.37, gap: 0.006, bevel: 0.006, variation: 0.25, seed: 11}, {label: "Planks"})
  .node("rings", "wave", {shape: 2, repeats: 14, angle: 90, distortion: 1.1, distortionScale: 3, seed: 5}, {label: "Growth rings"})
  .node("streaks", "perlin", {scale: 6, contrast: 1.4, seed: 2}, {label: "Fibres"})
  .node("stretch", "tile", {repeatX: 1, repeatY: 24}, {label: "Stretch fibres"})
  .node("grain", "blend", {mode: BLEND.Overlay, opacity: 0.45}, {label: "Grain"})
  .node("palette", "ramp", {ramp: ramp([[0, "#3b2211"], [0.45, "#7a4a26"], [0.8, "#a8703c"], [1, "#c99660"]])}, {label: "Wood colours"})
  .node("shade", "blend", {mode: BLEND.Overlay, opacity: 0.4}, {label: "Plank to plank shade"})
  .node("gapColor", "uniform", {color: [0.06, 0.04, 0.03, 1]}, {label: "Gap"})
  .node("color", "blend", {mode: BLEND.Normal}, {label: "Planks over gaps"})
  .node("heightMix", "blend", {mode: BLEND.Add, opacity: 0.12}, {label: "Grain relief"})
  .node("normal", "normal", {strength: 9})
  .node("ao", "ao", {radius: 0.02, strength: 1.2})
  .node("rough", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.45, toHigh: 0.75, clamp: true}, {label: "Roughness"})
  .node("material", "material")
  .link("streaks", "stretch").link("rings", "grain.bg").link("stretch", "grain.fg")
  .link("grain", "palette").link("palette", "shade.bg").link("planks.id", "shade.fg")
  .link("shade", "color.fg").link("gapColor", "color.bg").link("planks.mask", "color.mask")
  .link("grain", "heightMix.fg").link("planks.height", "heightMix.bg")
  .link("heightMix", "normal").link("heightMix", "ao").link("stretch", "rough")
  .feed("material", {baseColor: "color", normal: "normal", roughness: "rough", height: "heightMix", ao: "ao"})
  .note("Wave makes warped rings. Fibres are noise squeezed with Tile.", "planks", [0, -3]);

const lava = () => makeGraph("Cooling lava")
  .node("cells", "voronoi", {scale: 5, jitter: 0.9, edgeWidth: 0.22, seed: 8}, {label: "Crust plates"})
  .node("turb", "fbm", {scale: 4, octaves: 6, mode: 1, speed: 0.25, seed: 1}, {label: "Turbulence"})
  .node("warped", "warp", {intensity: 0.004, blurRadius: 0.012}, {label: "Warp cracks"})
  .node("cracks", "levels", {inLow: 0.12, inHigh: 0.5}, {label: "Crust mask"})
  .node("glow", "ramp", {ramp: ramp([[0, "#080404"], [0.35, "#6a0d04"], [0.65, "#ff4a0a"], [0.85, "#ffb21f"], [1, "#fff3b0"]])}, {label: "Heat colours"})
  .node("crustTone", "ramp", {ramp: ramp([[0, "#0c0a0a"], [0.6, "#2b2623"], [1, "#4a423d"]])}, {label: "Crust colours"})
  .node("crustNoise", "fbm", {scale: 12, octaves: 5, seed: 6}, {label: "Crust grain"})
  .node("color", "blend", {mode: BLEND.Normal}, {label: "Lava under crust"})
  .node("lavaMask", "invert", {}, {label: "Crack mask"})
  .node("height", "math", {op: MATH.Multiply, bValue: 1}, {label: "Crust height"})
  .node("normal", "normal", {strength: 12})
  .node("ao", "ao", {radius: 0.035, strength: 1.5})
  .node("rough", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.35, toHigh: 0.92, clamp: true}, {label: "Roughness"})
  .node("material", "material")
  .link("cells.edges", "warped.in").link("turb", "warped.map").link("warped", "cracks")
  .link("cracks", "lavaMask").link("lavaMask", "glow").link("crustNoise", "crustTone").link("crustTone", "color.bg").link("glow", "color.fg").link("lavaMask", "color.mask")
  .link("cracks", "height.a").link("crustNoise", "height.b")
  .link("height", "normal").link("height", "ao").link("cracks", "rough")
  .feed("material", {baseColor: "color", normal: "normal", roughness: "rough", height: "height", ao: "ao", emissive: "glow"})
  .note("Press P to play: the turbulence moves and the cracks glow and shift.", "cells", [0, -3]);

const panels = () => makeGraph("Sci-fi panels")
  .node("tiles", "tilegen", {countX: 4, countY: 4, shape: 1, gap: 0.014, bevel: 0.01, jitter: 0, sizeVariation: 0, rotation: 0, variation: 0.35, seed: 21}, {label: "Panels"})
  .node("rivetShape", "shape", {shape: 0, size: 0.32, profile: 3, softness: 0.05}, {label: "Rivet"})
  .node("rivets", "tilesampler", {countX: 8, countY: 8, scale: 0.28, scaleVariation: 0, rotationVariation: 0, jitter: 0, brightnessVariation: 0, blend: 0}, {label: "Rivets"})
  .node("height", "blend", {mode: BLEND.Lighten}, {label: "Panels and rivets"})
  .node("wear", "edge", {width: 0.004, softness: 0.4}, {label: "Edge wear"})
  .node("grime", "grunge", {scale: 4, coverage: 0.5, seed: 12})
  .node("steel", "ramp", {ramp: ramp([[0, "#1c2430"], [0.5, "#38485c"], [1, "#6c809a"]])}, {label: "Panel colours"})
  .node("worn", "blend", {mode: BLEND.Lighten, opacity: 0.7}, {label: "Worn edges"})
  .node("dirty", "blend", {mode: BLEND.Multiply, opacity: 0.45}, {label: "Grime"})
  .node("gapColor", "uniform", {color: [0.02, 0.025, 0.03, 1]}, {label: "Gap"})
  .node("color", "blend", {mode: BLEND.Normal}, {label: "Panels over gaps"})
  .node("lit", "threshold", {level: 0.78, softness: 0.02}, {label: "Lit panels"})
  .node("litEdges", "blend", {mode: BLEND.Multiply}, {label: "Lit edges"})
  .node("glow", "tint", {mode: 0, dark: [0, 0, 0, 1], light: [0.2, 0.9, 1, 1]}, {label: "Glow colour"})
  .node("normal", "normal", {strength: 10})
  .node("ao", "ao", {radius: 0.02, strength: 1.6})
  .node("metal", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.2, toHigh: 0.9, clamp: true}, {label: "Metal"})
  .node("rough", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.3, toHigh: 0.65, clamp: true}, {label: "Roughness"})
  .node("material", "material")
  .link("rivetShape", "rivets.pattern").link("tiles.height", "height.fg").link("rivets", "height.bg")
  .link("height", "wear").link("tiles.id", "steel").link("steel", "worn.bg").link("wear", "worn.fg")
  .link("worn", "dirty.bg").link("grime", "dirty.fg").link("dirty", "color.fg").link("gapColor", "color.bg").link("tiles.mask", "color.mask")
  .link("tiles.id", "lit").link("wear", "litEdges.fg").link("lit", "litEdges.bg").link("litEdges", "glow")
  .link("height", "normal").link("height", "ao").link("tiles.mask", "metal").link("grime", "rough")
  .feed("material", {baseColor: "color", normal: "normal", roughness: "rough", metallic: "metal", height: "height", ao: "ao", emissive: "glow"})
  .note("Panels that pass the Threshold also glow along their edges.", "tiles", [0, -3]);

const marble = () => makeGraph("Polished marble")
  .node("cloud", "fbm", {scale: 3, octaves: 6, seed: 7}, {label: "Cloud"})
  .node("veinsA", "wave", {shape: 1, repeats: 4, angle: 35, distortion: 2.4, distortionScale: 3, seed: 3}, {label: "Large veins"})
  .node("veinsB", "wave", {shape: 1, repeats: 11, angle: 35, distortion: 3.4, distortionScale: 5, seed: 9}, {label: "Fine veins"})
  .node("thinA", "histscan", {position: 0.8, contrast: 0.9}, {label: "Thin large"})
  .node("thinB", "histscan", {position: 0.86, contrast: 0.92}, {label: "Thin fine"})
  .node("veins", "blend", {mode: BLEND.Multiply, opacity: 0.85}, {label: "Join veins"})
  .node("stone", "ramp", {ramp: ramp([[0, "#4f5c58"], [0.4, "#c9c4ba"], [1, "#f3efe8"]])}, {label: "Stone colours"})
  .node("clouded", "blend", {mode: BLEND.SoftLight, opacity: 0.5}, {label: "Cloudiness"})
  .node("height", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.46, toHigh: 0.54}, {label: "Faint relief"})
  .node("normal", "normal", {strength: 2})
  .node("rough", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.06, toHigh: 0.24, clamp: true}, {label: "Polish"})
  .node("material", "material")
  .link("veinsA", "thinA").link("veinsB", "thinB").link("thinA", "veins.bg").link("thinB", "veins.fg")
  .link("veins", "stone").link("stone", "clouded.bg").link("cloud", "clouded.fg")
  .link("cloud", "height").link("height", "normal").link("cloud", "rough")
  .feed("material", {baseColor: "clouded", normal: "normal", roughness: "rough", height: "height"})
  .note("Wave bends bands with noise. Histogram Scan keeps only the thin crest as a vein.", "cloud", [0, -3]);

const cobble = () => makeGraph("Mossy cobblestones")
  .node("stones", "tilegen", {countX: 5, countY: 5, shape: 1, gap: 0.02, bevel: 0.015, jitter: 0.2, sizeVariation: 0.1, rotation: 8, variation: 0.25, seed: 5}, {label: "Stones"})
  .node("lumps", "fbm", {scale: 10, octaves: 5, seed: 2}, {label: "Surface lumps"})
  .node("stoneHeight", "blend", {mode: BLEND.Add, opacity: 0.15}, {label: "Lumpy stones"})
  .node("mossNoise", "fbm", {scale: 6, octaves: 6, contrast: 1.4, seed: 14}, {label: "Moss growth"})
  .node("mossHeight", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.05, toHigh: 0.4}, {label: "Moss height"})
  .node("merge", "heightblend", {offset: 0, contrast: 0.9}, {label: "Moss fills gaps"})
  .node("stoneColor", "ramp", {ramp: ramp([[0, "#3d3a36"], [0.5, "#6f6a62"], [1, "#9a9388"]])}, {label: "Stone colours"})
  .node("mossColor", "ramp", {ramp: ramp([[0, "#1c3314"], [0.5, "#3f6a22"], [1, "#7fa23a"]])}, {label: "Moss colours"})
  .node("color", "blend", {mode: BLEND.Normal}, {label: "Moss over stone"})
  .node("normal", "normal", {strength: 16})
  .node("ao", "ao", {radius: 0.05, strength: 1.8})
  .node("rough", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.6, toHigh: 0.98, clamp: true}, {label: "Roughness"})
  .node("material", "material")
  .link("stones.height", "stoneHeight.bg").link("lumps", "stoneHeight.fg")
  .link("stoneHeight", "merge.top").link("mossNoise", "mossHeight").link("mossHeight", "merge.bottom")
  .link("stones.id", "stoneColor").link("mossNoise", "mossColor")
  .link("stoneColor", "color.fg").link("mossColor", "color.bg").link("merge.mask", "color.mask")
  .link("merge.height", "normal").link("merge.height", "ao").link("lumps", "rough")
  .feed("material", {baseColor: "color", normal: "normal", roughness: "rough", height: "merge.height", ao: "ao"})
  .note("Height Blend lets the higher surface win, so moss settles between the stones.", "merge", [0, -3]);

const terrain = () => makeGraph("Mountain height field")
  .node("base", "fbm", {scale: 3, octaves: 8, mode: 1, roughness: 0.55, seed: 17}, {label: "Ridges"})
  .node("detail", "fbm", {scale: 14, octaves: 4, seed: 3}, {label: "Detail"})
  .node("blended", "blend", {mode: BLEND.SoftLight, opacity: 0.6}, {label: "Add detail"})
  .node("shape", "levels", {inLow: 0.2, inHigh: 0.9, gamma: 1.3}, {label: "Shape peaks"})
  .node("slope", "curvature", {radius: 0.01, strength: 3}, {label: "Slope breaks"})
  .node("rock", "ramp", {ramp: ramp([[0, "#2c3a1e"], [0.3, "#5b6b34"], [0.5, "#7a6a55"], [0.75, "#9b9388"], [0.9, "#e8ecef"], [1, "#ffffff"]])}, {label: "Altitude colours"})
  .node("lit", "blend", {mode: BLEND.Overlay, opacity: 0.5}, {label: "Edge highlights"})
  .node("normal", "normal", {strength: 20})
  .node("ao", "ao", {radius: 0.06, strength: 1.4})
  .node("rough", "remap", {fromLow: 0, fromHigh: 1, toLow: 0.95, toHigh: 0.55, clamp: true}, {label: "Snow is smoother"})
  .node("material", "material")
  .link("base", "blended.bg").link("detail", "blended.fg").link("blended", "shape")
  .link("shape", "slope").link("shape", "rock").link("rock", "lit.bg").link("slope", "lit.fg")
  .link("shape", "normal").link("shape", "ao").link("shape", "rough")
  .feed("material", {baseColor: "lit", normal: "normal", roughness: "rough", height: "shape", ao: "ao"})
  .note("A height field: raise Depth in the 3D view and tilt the plane to see the mountains from the side.", "shape", [0, -3]);

/** Built-in demos: id, display name, one line on what it shows, and the builder. */
export const DEMOS = [
  {id: "bricks", name: "Brick wall", about: "Bricks pattern, stains and a rough top", build: bricks},
  {id: "wood", name: "Wood planks", about: "Warped rings and fibres on staggered planks", build: wood},
  {id: "lava", name: "Cooling lava", about: "Cracks that glow; press P to animate", build: lava},
  {id: "panels", name: "Sci-fi panels", about: "Riveted panels with glowing edges", build: panels},
  {id: "marble", name: "Polished marble", about: "Veins made from bent waves", build: marble},
  {id: "cobble", name: "Mossy cobblestones", about: "Height Blend puts moss between stones", build: cobble},
  {id: "terrain", name: "Mountain height field", about: "Ridged noise and altitude colours", build: terrain},
];

/**
 * Pure function. The built description of a demo by id, as a document, laid out for a square unit.
 *
 * @param {string} id
 * @param {number} unit - Square unit in px
 * @returns {object} document
 *
 * @example buildDemo("marble", 40).name // "Polished marble"
 */
export function buildDemo(id, unit) {
  const demo = DEMOS.find(d => d.id === id);
  if (!demo) throw new Error(`No demo "${id}". Demos: ${DEMOS.map(d => d.id).join(", ")}`);
  return demo.build().build(unit);
}
