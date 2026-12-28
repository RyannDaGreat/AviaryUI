/** Sci-fi corridor: a spaceship corridor in one-point perspective, lit by light strips that mirror in a wet floor. */
import {emptyDoc, material, object} from "../lib/scene/doc.js";

const WIDTH = 3;              // wall to wall: two people pass comfortably
const HEIGHT = 2.8;
const CHAMFER = 0.6;          // the 45° cuts at the top corners, where the light strips run
const SPACING = 1.5;          // rib pitch; the floor plates are 1.5 m squares, so their seams meet the ribs
const LENGTH = 15;            // 10 bays
const START = 3;              // z of the first rib: the camera stands inside the corridor, two bays in
const END = START - LENGTH;   // z of the last rib, where the bulkhead and door are
const RIB_DEPTH = 0.16;
const STRIP_OFFSET = 0.02;    // light strips hang 2 cm off the hull so they never touch it
const PLATE_THICKNESS = 0.05; // wall plates stand 5 cm proud of the hull; the floor strips must clear them
const STRIP_WIDTH = 0.09;
const CENTRE_STRIP_WIDTH = 0.14;
const FLOOR_STRIP_WIDTH = 0.05;
const FLOOR_STRIP_Y = 0.07;
const DRONE_RADIUS = 0.24;   // a basketball-sized drone
const DOOR_RECESS = 0.04;     // the door leaves sit 4 cm behind the bulkhead face

export default {
  id: "corridor",
  name: "Sci-fi corridor",
  description: "Light strips mirrored in a wet metal floor",
  order: 5,
  /**
   * Pure function. The corridor document.
   *
   * Returns:
   *   object: document
   *
   * Examples:
   *   >>> // build().objects.filter(o => o.type === "light").length -> 6
   */
  build() {
    const doc = emptyDoc();
    const section = {width: WIDTH, height: HEIGHT, chamfer: CHAMFER}, run = {length: LENGTH, spacing: SPACING};
    const chamferMid = [WIDTH / 2 - CHAMFER / 2 - STRIP_OFFSET * Math.SQRT1_2, HEIGHT - CHAMFER / 2 - STRIP_OFFSET * Math.SQRT1_2];
    doc.name = "Sci-fi corridor";
    doc.camera = {...doc.camera, position: [0.22, 1.5, START - 0.9], target: [0, 1.3, END], focalLength: 20};
    doc.world = {...doc.world, preset: "night", intensity: 0, background: "color", backgroundColor: "#000000"};
    doc.render = {...doc.render, bounces: 6, exposure: 1, toneMapping: "agx", filterGlossy: 0.25};
    doc.materials = [
      material({id: "hull", name: "Hull", color: "#0b0c0e", roughness: 0.6}),
      material({id: "plates", name: "Wall plates", color: "#535960", metalness: 0.05, roughness: 1, pattern: {name: "panel", scale: 1, count: 1, vents: 0.25, rough: 0.4, bump: 2}}),
      material({id: "ribs", name: "Rib steel", color: "#2f333a", metalness: 0.85, roughness: 0.3}),
      material({id: "floor", name: "Wet deck plating", color: "#1e2125", metalness: 0.7, roughness: 1, pattern: {name: "panel", scale: 1 / (2 * SPACING), count: 2, vents: 0, rough: 0.35, wet: 0.88, bump: 2}}),  // mostly standing water: the strips mirror crisply, a few drier patches break it up
      material({id: "pipes", name: "Copper", color: "#c27a48", metalness: 1, roughness: 0.28}),
      material({id: "lamps", name: "Red indicator", color: "#200000", emissive: "#ff2a14", emissiveIntensity: 8}),
      material({id: "door", name: "Door plating", color: "#3b4148", metalness: 0.6, roughness: 1, pattern: {name: "panel", scale: 1, count: 2, vents: 0, rough: 0.32, bump: 2}}),
      material({id: "hazard", name: "Hazard paint", color: "#f0b400", roughness: 1, pattern: {name: "hazard", scale: 2, color2: "#141414", stripes: 4, wear: 0.3}}),
      material({id: "glow", name: "Amber glow", color: "#201000", emissive: "#ff9a30", emissiveIntensity: 12}),
      material({id: "shell", name: "Drone shell", color: "#e8eaed", roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05}),
      material({id: "trim", name: "Drone trim", color: "#141619", metalness: 0.5, roughness: 0.35}),
      material({id: "eye", name: "Drone eye", color: "#001014", emissive: "#19d9ff", emissiveIntensity: 5}),  // moderate: AgX turns brighter emission white
      material({id: "crate", name: "Crate", color: "#4b5238", metalness: 0.3, roughness: 1, pattern: {name: "panel", scale: 1, count: 1, vents: 0, rough: 0.5, bump: 2}}),
    ];
    const gen = (id, name, generator, mat, extra = {}, position = [0, 0, START]) => object({id, name, type: "generator", params: {name: generator, ...extra}, position, material: mat});
    const strip = (id, name, x, y, roll, width, color, intensity) => object({id, name, type: "light", params: {shape: "rect", width, height: LENGTH, color, intensity}, position: [x, y, START - LENGTH / 2], rotation: [0, 0, roll]});
    const door = (id, name, part, mat, z) => gen(id, name, "corridor-door", mat, {...section, part}, [0, 0, z]);
    const drone = (id, name, part, mat) => object({id, name, type: "generator", params: {name: "corridor-drone", radius: DRONE_RADIUS, part}, position: [-0.5, 1.72, -0.8], rotation: [3, 13, 0], material: mat});
    doc.objects = [
      object({id: "floor", name: "Floor", type: "generator", params: {name: "pool-strip", width: WIDTH, length: LENGTH}, position: [0, 0, START - LENGTH / 2], material: "floor"}),
      gen("hull", "Hull", "corridor-panels", "hull", {...section, ...run, part: "backing"}),
      gen("plates", "Wall plates", "corridor-panels", "plates", {...section, ...run, part: "panels"}),
      gen("ribs", "Ribs", "corridor-ribs", "ribs", {...section, ...run, depth: RIB_DEPTH}),
      gen("pipes", "Pipes", "corridor-pipes", "pipes", {width: WIDTH, ...run}),
      gen("lamps", "Rib lamps", "corridor-lamps", "lamps", {width: WIDTH, ...run, ribDepth: RIB_DEPTH}),
      // Light intensities are radiance: strips a few cm wide need tens to light a 3 m wide corridor; cool white overhead, cyan at the floor.
      strip("stripL", "Ceiling strip (left)", -chamferMid[0], chamferMid[1], 45, STRIP_WIDTH, "#d6ecff", 70),
      strip("stripR", "Ceiling strip (right)", chamferMid[0], chamferMid[1], -45, STRIP_WIDTH, "#d6ecff", 70),
      strip("floorL", "Floor strip (left)", -WIDTH / 2 + PLATE_THICKNESS + STRIP_OFFSET, FLOOR_STRIP_Y, 135, FLOOR_STRIP_WIDTH, "#22d3ff", 30),
      strip("floorR", "Floor strip (right)", WIDTH / 2 - PLATE_THICKNESS - STRIP_OFFSET, FLOOR_STRIP_Y, -135, FLOOR_STRIP_WIDTH, "#22d3ff", 30),
      strip("stripC", "Ceiling strip (centre)", 0, HEIGHT - PLATE_THICKNESS - STRIP_OFFSET, 0, CENTRE_STRIP_WIDTH, "#e4f1ff", 50),
      object({id: "doorLight", name: "Door light", type: "light", params: {shape: "rect", width: 1.3, height: 0.06, color: "#ffa04a", intensity: 40}, position: [0, 2.48, END + 0.2], rotation: [-35, 0, 0]}),
      door("bulkhead", "Bulkhead", "wall", "plates", END),
      door("doorFrame", "Door frame", "frame", "hazard", END),
      door("doorGlow", "Door glow", "glow", "glow", END),
      door("door", "Door", "leaves", "door", END - DOOR_RECESS),
      drone("droneShell", "Drone", "shell", "shell"),
      drone("droneTrim", "Drone trim", "trim", "trim"),
      drone("droneEye", "Drone eye", "eye", "eye"),
      object({id: "crate1", name: "Crate", type: "box", params: {width: 0.8, height: 0.6, depth: 0.6, bevel: 0.02}, position: [0.98, 0.3, -4.6], rotation: [0, -8, 0], material: "crate"}),
      object({id: "crate2", name: "Crate (small)", type: "box", params: {width: 0.5, height: 0.4, depth: 0.45, bevel: 0.015}, position: [0.93, 0.8, -4.65], rotation: [0, 14, 0], material: "crate"}),
    ];
    return doc;
  },
};
