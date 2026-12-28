/*
  The map style, written here (not downloaded) so it follows the app's colour family and light/dark mode.
  Data: OpenFreeMap vector tiles (OpenMapTiles schema, OpenStreetMap data), free and keyless. Satellite: Esri World Imagery tiles.
  Terrain: Terrarium elevation tiles (hillshade and 3D terrain). Glyphs (fonts for labels) come from OpenFreeMap.
  Everything the user draws is in GeoJSON sources that the app updates (see mapview.js); their layers are part of this style.
*/
import {mix} from "./geo.js";
import {COLOR_NAMES, DEFAULT_COLOR} from "./palette.js";
import {TERRARIUM_URL} from "./elevation.js";

export const TILES_URL = "https://tiles.openfreemap.org/planet";
export const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
export const SATELLITE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const OVERLAY_SOURCES = ["items", "routes", "handles", "draft", "pins", "location"];
export const MAX_TILE_ZOOM = 14;  // OpenFreeMap tiles stop here; the map overzooms them
const SATELLITE_MAX_ZOOM = 19;
const DEM_MAX_ZOOM = 15;
const TERRAIN_MAX_ZOOM = 11;  // at the tilted views the app uses, deeper terrain tiles pile up faster than they load and the map stays blank
const PIN_TEXT_HALO_PX = 3;  // pin text wider than its circle stays readable on a band of the pin colour
/** Pure function. The `terrain` entry for map.setTerrain and for a style. @example terrainSetting() // {source: "terrain", exaggeration: 1} */
export const terrainSetting = () => ({source: "terrain", exaggeration: TERRAIN_EXAGGERATION});
const TERRAIN_EXAGGERATION = 1;  // true scale; 1.4 put the camera inside a 4000 m ridge on the hike demo
const SATELLITE_ROAD_OPACITY = 0.4;  // strong enough to follow a street, weak enough to leave the picture visible
const DEM_SOURCE = {type: "raster-dem", tiles: [TERRARIUM_URL], tileSize: 256, maxzoom: DEM_MAX_ZOOM, encoding: "terrarium", attribution: "Terrain: Mapzen, USGS, NASA SRTM and others"};
const REGULAR = ["Noto Sans Regular"], BOLD = ["Noto Sans Bold"], ITALIC = ["Noto Sans Italic"];  // the faces OpenFreeMap serves
const NAME = ["coalesce", ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];  // the English name where the map has one, else the local name
const LINE = "LineString";
const POLYGON = "Polygon";
const WATER_TINT = "#4f93d1", PARK_TINT = "#58a56e", SAND_TINT = "#d9c28a", ICE_TINT = "#e6f1f7", WARM = "#f0a83c", TRANSIT_TINT = "#9b5de5", TRAIL_TINT = "#2f9e6a";
const MIX_WATER = 0.3, MIX_PARK = 0.2, MIX_ACCENT_WATER = 0.12;

/**
 * Pure function. The colours the map uses, derived from the page's theme tokens.
 * @param {{dark: boolean, background: string, panel: string, raised: string, text: string, muted: string, accent: string, line: string, strongLine: string, marks: Object<string, string>}} theme hex values
 * @param {boolean} satellite imagery base: roads and labels turn white on the photo
 * @returns {Object<string, string>} hex colours by role
 * @example paletteFor({dark: false, background: "#dce3ec", panel: "#eef2f7", raised: "#cdd6e3", text: "#1a2230", muted: "#55617a", accent: "#2f5fb8", line: "#b2bed0", strongLine: "#8294ae", marks: {}}, false).water.length // 7
 */
export function paletteFor(theme, satellite) {
  const {dark, background: land, panel, text, muted, accent, line} = theme;
  const water = mix(mix(land, WATER_TINT, MIX_WATER), accent, MIX_ACCENT_WATER);
  const roadFill = dark ? mix(panel, text, 0.16) : mix(panel, "#ffffff", 0.7);
  const casing = mix(land, text, dark ? 0.34 : 0.2);
  return {
    land, water, waterLine: mix(water, text, 0.15), park: mix(land, PARK_TINT, MIX_PARK), wood: mix(land, PARK_TINT, MIX_PARK * 1.4), sand: mix(land, SAND_TINT, MIX_PARK), ice: mix(land, ICE_TINT, 0.6),
    residential: mix(land, theme.raised, 0.5), building: mix(land, text, dark ? 0.2 : 0.09), buildingEdge: mix(land, text, dark ? 0.34 : 0.2),
    roadMinor: satellite ? "#ffffff" : roadFill, roadMinorCasing: satellite ? "#00000000" : casing,
    roadMajor: satellite ? "#ffffff" : mix(roadFill, WARM, dark ? 0.35 : 0.3), roadMajorCasing: satellite ? "#00000000" : mix(casing, WARM, 0.3),
    motorway: satellite ? "#ffd27a" : mix(WARM, dark ? "#000000" : land, dark ? 0.15 : 0.0), motorwayCasing: satellite ? "#00000000" : mix(WARM, dark ? "#000000" : "#6b4a10", 0.5),
    path: satellite ? "#ffffff" : mix(land, text, dark ? 0.55 : 0.5), rail: mix(land, text, dark ? 0.5 : 0.4), boundary: mix(land, muted, 0.7),
    label: satellite ? "#ffffff" : text, labelMuted: satellite ? "#e6e6e6" : muted, labelHalo: satellite ? "#0d1117" : land, labelWater: satellite ? "#cfe6ff" : mix(water, text, 0.55),
    transit: TRANSIT_TINT, trail: TRAIL_TINT, accent, line, text, land2: panel,
    shadow: mix(land, "#000000", dark ? 0.7 : 0.45), highlight: mix(land, "#ffffff", dark ? 0.2 : 0.8),
  };
}

/**
 * Pure function. A MapLibre expression that picks the colour of a feature from its colour name.
 * @param {Object<string, string>} marks palette name -> hex
 * @returns {Array} match expression on the feature's "color" property
 * @example colorExpression({red: "#f00", blue: "#00f"})[0] // "match"
 */
export function colorExpression(marks) {
  return ["match", ["get", "color"], ...COLOR_NAMES.flatMap(name => [name, marks[name]]), marks[DEFAULT_COLOR]];
}

/** Pure function. A zoom-interpolated number: stops are [zoom, value] pairs. @example zoomStops([5, 1], [10, 2])[0] // "interpolate" */
const zoomStops = (...stops) => ["interpolate", ["exponential", 1.4], ["zoom"], ...stops.flat()];
const lineOnly = ["==", ["geometry-type"], LINE];
const tunnelFade = ["case", ["==", ["get", "brunnel"], "tunnel"], 0.45, 1];

/** Pure function. One road class group's casing and fill layers. */
function roadLayers({id, classes, width, casingWidth, color, casingColor, minzoom = 0, dash}) {
  const filter = ["all", lineOnly, ["in", ["get", "class"], ["literal", classes]]];
  const base = {type: "line", source: "tiles", "source-layer": "transportation", filter, minzoom, layout: {"line-cap": "round", "line-join": "round"}};
  return {
    casing: {...base, id: `${id}-casing`, paint: {"line-color": casingColor, "line-width": casingWidth ?? zoomStops(...width.map(([z, w]) => [z, w * 1.5 + 0.4])), "line-opacity": tunnelFade}},
    fill: {...base, id, paint: {"line-color": color, "line-width": zoomStops(...width), "line-opacity": tunnelFade, ...(dash ? {"line-dasharray": dash} : {})}},
  };
}

/** Pure function. The label layout shared by the map's name labels. */
function textLayout(size, font = REGULAR, extra = {}) {
  return {"text-field": NAME, "text-font": font, "text-size": size, "text-max-width": 8, "text-padding": 2, ...extra};
}

/**
 * Pure function. The whole map style.
 * @param {object} theme see paletteFor, plus `marks`: drawing colour name -> hex
 * @param {{base: string, hillshade: boolean, terrain: boolean, buildings: boolean, transit: boolean, trails: boolean}} layers which optional layers are on
 * @returns {object} MapLibre style (spec version 8)
 * @example buildStyle({dark: false, background: "#dce3ec", panel: "#eef2f7", raised: "#cdd6e3", text: "#1a2230", muted: "#55617a", accent: "#2f5fb8", line: "#b2bed0", strongLine: "#8294ae", marks: {}}, {base: "streets"}).version // 8
 */
export function buildStyle(theme, layers) {
  const satellite = layers.base === "satellite";
  const p = paletteFor(theme, satellite);
  const marks = colorExpression(theme.marks);
  const vector = {source: "tiles"};
  const hideOnPhoto = satellite ? "none" : "visible";
  const streetRoads = [
    roadLayers({id: "road-path", classes: ["path", "pedestrian", "track"], width: [[13, 0.4], [16, 1.2], [19, 3]], casingWidth: 0, color: p.path, casingColor: p.roadMinorCasing, minzoom: 13, dash: [2, 1.5]}),
    roadLayers({id: "road-minor", classes: ["minor", "service", "street", "street_limited"], width: [[11, 0.3], [14, 1.6], [16, 4], [19, 16]], color: p.roadMinor, casingColor: p.roadMinorCasing, minzoom: 11}),
    roadLayers({id: "road-secondary", classes: ["secondary", "tertiary"], width: [[8, 0.3], [11, 0.9], [14, 3], [19, 18]], color: p.roadMajor, casingColor: p.roadMajorCasing, minzoom: 8}),
    roadLayers({id: "road-primary", classes: ["primary", "trunk"], width: [[5, 0.3], [8, 0.8], [11, 1.5], [14, 3.6], [19, 20]], color: p.roadMajor, casingColor: p.roadMajorCasing}),
    roadLayers({id: "road-motorway", classes: ["motorway"], width: [[4, 0.4], [8, 1], [11, 2], [14, 4], [19, 22]], color: p.motorway, casingColor: p.motorwayCasing}),
  ];
  // On a photo the roads are faint white lines (no casing), so the picture stays readable under the names.
  const roads = satellite ? streetRoads.map(({casing, fill}) => ({
    casing: {...casing, layout: {...casing.layout, visibility: "none"}},
    fill: {...fill, paint: {...fill.paint, "line-color": "#ffffff", "line-opacity": SATELLITE_ROAD_OPACITY}},
  })) : streetRoads;
  const textHalo = {"text-color": p.label, "text-halo-color": p.labelHalo, "text-halo-width": 1.5};
  const sym = (id, sourceLayer, layout, paint, extra = {}) => ({id, type: "symbol", source: "tiles", "source-layer": sourceLayer, layout, paint, ...extra});

  const list = [
    {id: "background", type: "background", paint: {"background-color": p.land}},
    {id: "satellite", type: "raster", source: "satellite", layout: {visibility: satellite ? "visible" : "none"}, paint: {"raster-fade-duration": 0}},
    {id: "landcover-wood", type: "fill", ...vector, "source-layer": "landcover", filter: ["==", ["get", "class"], "wood"], layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.wood}},
    {id: "landcover-grass", type: "fill", ...vector, "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["grass", "farmland"]]], layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.park, "fill-opacity": 0.6}},
    {id: "landcover-sand", type: "fill", ...vector, "source-layer": "landcover", filter: ["==", ["get", "class"], "sand"], layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.sand}},
    {id: "landcover-ice", type: "fill", ...vector, "source-layer": "landcover", filter: ["==", ["get", "class"], "ice"], layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.ice}},
    {id: "landuse-residential", type: "fill", ...vector, "source-layer": "landuse", minzoom: 6, filter: ["==", ["get", "class"], "residential"], layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.residential, "fill-opacity": 0.7}},
    {id: "park", type: "fill", ...vector, "source-layer": "park", layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.park, "fill-opacity": 0.8}},
    {id: "water", type: "fill", ...vector, "source-layer": "water", layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.water}},
    {id: "waterway", type: "line", ...vector, "source-layer": "waterway", minzoom: 8, layout: {visibility: hideOnPhoto}, paint: {"line-color": p.water, "line-width": zoomStops([8, 0.4], [14, 1.6], [18, 5])}},
    {id: "hillshade", type: "hillshade", source: "dem", layout: {visibility: layers.hillshade ? "visible" : "none"},
      paint: {"hillshade-exaggeration": satellite ? 0.25 : 0.5, "hillshade-shadow-color": p.shadow, "hillshade-highlight-color": p.highlight, "hillshade-accent-color": p.shadow, "hillshade-illumination-direction": 335}},
    {id: "building", type: "fill", ...vector, "source-layer": "building", minzoom: 13, layout: {visibility: hideOnPhoto}, paint: {"fill-color": p.building, "fill-outline-color": p.buildingEdge}},
    ...roads.map(group => group.casing), ...roads.map(group => group.fill),
    {id: "rail", type: "line", ...vector, "source-layer": "transportation", minzoom: 8, filter: ["all", lineOnly, ["==", ["get", "class"], "rail"]], layout: {"line-cap": "butt"}, paint: {"line-color": p.rail, "line-width": zoomStops([8, 0.5], [14, 1.2], [18, 3]), "line-dasharray": [4, 3], "line-opacity": 0.8}},
    {id: "trails", type: "line", ...vector, "source-layer": "transportation", minzoom: 11, filter: ["all", lineOnly, ["in", ["get", "class"], ["literal", ["path", "track"]]]], layout: {visibility: layers.trails ? "visible" : "none", "line-cap": "round"},
      paint: {"line-color": p.trail, "line-width": zoomStops([11, 1], [14, 2.2], [18, 5]), "line-dasharray": [1.6, 1.2]}},
    {id: "transit-lines", type: "line", ...vector, "source-layer": "transportation", minzoom: 5, filter: ["all", lineOnly, ["in", ["get", "class"], ["literal", ["rail", "transit"]]]], layout: {visibility: layers.transit ? "visible" : "none", "line-cap": "round", "line-join": "round"},
      paint: {"line-color": p.transit, "line-width": zoomStops([5, 0.8], [10, 1.8], [14, 3], [18, 6]), "line-opacity": 0.9}},
    {id: "transit-stops", type: "circle", ...vector, "source-layer": "poi", minzoom: 11, filter: ["in", ["get", "class"], ["literal", ["railway", "bus"]]], layout: {visibility: layers.transit ? "visible" : "none"},
      paint: {"circle-radius": zoomStops([11, 2], [15, 4.5], [18, 7]), "circle-color": p.land, "circle-stroke-color": p.transit, "circle-stroke-width": 2}},
    {id: "boundary", type: "line", ...vector, "source-layer": "boundary", filter: ["all", ["<=", ["to-number", ["get", "admin_level"], 99], 4], ["!=", ["get", "maritime"], 1]], paint: {"line-color": p.boundary, "line-width": zoomStops([2, 0.5], [8, 1.2]), "line-dasharray": [3, 2]}},
    {id: "buildings-3d", type: "fill-extrusion", ...vector, "source-layer": "building", minzoom: 14, filter: ["!", ["has", "hide_3d"]], layout: {visibility: layers.buildings ? "visible" : "none"},
      paint: {"fill-extrusion-color": mix(p.building, p.text, theme.dark ? 0.12 : 0.04), "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.88, "fill-extrusion-vertical-gradient": true}},

    // The user's drawings, routes and drag handles (data set by mapview.js).
    {id: "items-fill", type: "fill", source: "items", filter: ["==", ["geometry-type"], POLYGON], paint: {"fill-color": marks, "fill-opacity": ["case", ["==", ["get", "selected"], 1], 0.34, 0.2]}},
    {id: "items-outline", type: "line", source: "items", filter: ["==", ["geometry-type"], POLYGON], layout: {"line-join": "round"}, paint: {"line-color": marks, "line-width": 2.5}},
    {id: "items-select", type: "line", source: "items", filter: ["all", ["==", ["get", "selected"], 1], ["in", ["geometry-type"], ["literal", [LINE, POLYGON]]]], layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": p.accent, "line-width": 9, "line-opacity": 0.32}},
    {id: "items-line-casing", type: "line", source: "items", filter: ["==", ["geometry-type"], LINE], layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": theme.dark ? "#0d1117" : "#ffffff", "line-width": ["case", ["==", ["get", "track"], 1], 5, 7], "line-opacity": 0.85}},
    {id: "items-line", type: "line", source: "items", filter: ["==", ["geometry-type"], LINE], layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": marks, "line-width": ["case", ["==", ["get", "track"], 1], 3, 4]}},
    {id: "routes-select", type: "line", source: "routes", filter: ["==", ["get", "selected"], 1], layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": p.accent, "line-width": 14, "line-opacity": 0.28}},
    {id: "routes-casing", type: "line", source: "routes", layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": theme.dark ? "#0d1117" : "#ffffff", "line-width": 9}},
    {id: "routes-line", type: "line", source: "routes", layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": marks, "line-width": 5}},
    {id: "routes-pending", type: "line", source: "routes", filter: ["==", ["get", "pending"], 1], layout: {"line-cap": "butt"}, paint: {"line-color": theme.dark ? "#0d1117" : "#ffffff", "line-width": 3, "line-dasharray": [1, 2]}},

    // Map labels sit above lines and areas, below pins.
    sym("label-water", "water_name", textLayout(12, ITALIC, {"text-letter-spacing": 0.1}), {"text-color": p.labelWater, "text-halo-color": p.labelHalo, "text-halo-width": 1.2}),
    sym("label-waterway", "waterway", textLayout(11, ITALIC, {"symbol-placement": "line"}), {"text-color": p.labelWater, "text-halo-color": p.labelHalo, "text-halo-width": 1.2}, {minzoom: 11, filter: ["has", "name"]}),
    sym("label-road", "transportation_name", textLayout(11, REGULAR, {"symbol-placement": "line", "text-letter-spacing": 0.05}), {...textHalo, "text-color": p.labelMuted}, {minzoom: 13}),
    sym("label-peak", "mountain_peak", {...textLayout(11, ITALIC, {"text-anchor": "top", "text-offset": [0, 0.5]}), "text-field": ["concat", NAME, "\n", ["to-string", ["get", "ele"]], " m"]}, {...textHalo, "text-color": p.labelMuted}, {minzoom: 11, filter: ["has", "name"]}),  // peaks without a name would show a bare "m"
    sym("label-poi", "poi", {...textLayout(11, REGULAR, {"text-anchor": "top", "text-offset": [0, 0.7], "text-max-width": 7})}, {...textHalo, "text-color": p.labelMuted}, {minzoom: 16, filter: [">=", ["to-number", ["get", "rank"], 0], 1]}),
    sym("label-airport", "aerodrome_label", textLayout(11, REGULAR), {...textHalo}, {minzoom: 8, filter: ["has", "iata"]}),
    sym("label-place-other", "place", textLayout(11, ITALIC, {"text-transform": "uppercase", "text-letter-spacing": 0.06}), {...textHalo, "text-color": p.labelMuted}, {minzoom: 10, filter: ["!", ["in", ["get", "class"], ["literal", ["city", "continent", "country", "state", "town", "village"]]]]}),
    sym("label-village", "place", textLayout(11), textHalo, {minzoom: 10, filter: ["==", ["get", "class"], "village"]}),
    sym("label-town", "place", textLayout(zoomStops([7, 11], [12, 15])), textHalo, {minzoom: 7, filter: ["==", ["get", "class"], "town"]}),
    sym("label-state", "place", textLayout(11, ITALIC, {"text-transform": "uppercase", "text-letter-spacing": 0.1}), {...textHalo, "text-color": p.labelMuted}, {minzoom: 4, maxzoom: 9, filter: ["==", ["get", "class"], "state"]}),
    sym("label-city", "place", textLayout(zoomStops([3, 11], [10, 16], [14, 20]), REGULAR), textHalo, {minzoom: 3, filter: ["all", ["==", ["get", "class"], "city"], ["!=", ["get", "capital"], 2]]}),
    sym("label-capital", "place", textLayout(zoomStops([3, 11], [10, 17], [14, 21]), BOLD), textHalo, {minzoom: 3, filter: ["all", ["==", ["get", "class"], "city"], ["==", ["get", "capital"], 2]]}),
    sym("label-country", "place", textLayout(zoomStops([1, 11], [5, 15]), BOLD, {"text-transform": "uppercase", "text-letter-spacing": 0.08}), {...textHalo, "text-color": p.labelMuted}, {maxzoom: 9, filter: ["==", ["get", "class"], "country"]}),

    // Pins, labels, handles and markers on top.
    {id: "handles-waypoint", type: "circle", source: "handles", filter: ["==", ["get", "role"], "waypoint"], paint: {"circle-radius": 12, "circle-color": p.accent, "circle-stroke-color": theme.dark ? "#0d1117" : "#ffffff", "circle-stroke-width": 2.5}},
    {id: "handles-letters", type: "symbol", source: "handles", filter: ["==", ["get", "role"], "waypoint"], layout: {"text-field": ["get", "letter"], "text-font": BOLD, "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true}, paint: {"text-color": theme.dark ? "#0d1117" : "#ffffff"}},
    {id: "items-points", type: "circle", source: "items", filter: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "kind"], "label"]], paint: {"circle-radius": ["case", ["==", ["get", "selected"], 1], 13, 11], "circle-color": marks, "circle-stroke-color": ["case", ["==", ["get", "selected"], 1], p.accent, theme.dark ? "#0d1117" : "#ffffff"], "circle-stroke-width": ["case", ["==", ["get", "selected"], 1], 3, 2]}},
    {id: "items-marks", type: "symbol", source: "items", filter: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "kind"], "label"]], layout: {"text-field": ["get", "mark"], "text-font": BOLD, "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true}, paint: {"text-color": "#ffffff", "text-halo-color": marks, "text-halo-width": PIN_TEXT_HALO_PX}},
    {id: "items-names", type: "symbol", source: "items", filter: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "kind"], "label"]], minzoom: 6, layout: {"text-field": ["get", "name"], "text-font": BOLD, "text-size": 12, "text-anchor": "top", "text-offset": [0, 1.2], "text-max-width": 9, "text-padding": 4}, paint: {"text-color": p.text, "text-halo-color": p.labelHalo, "text-halo-width": 1.6}},
    {id: "items-labels", type: "symbol", source: "items", filter: ["==", ["get", "kind"], "label"], layout: {"text-field": ["get", "name"], "text-font": BOLD, "text-size": 17, "text-allow-overlap": true, "text-max-width": 12}, paint: {"text-color": marks, "text-halo-color": ["case", ["==", ["get", "selected"], 1], p.accent, theme.dark ? "#0d1117" : "#ffffff"], "text-halo-width": ["case", ["==", ["get", "selected"], 1], 3, 2.2]}},
    {id: "draft-fill", type: "fill", source: "draft", filter: ["==", ["geometry-type"], POLYGON], paint: {"fill-color": p.accent, "fill-opacity": 0.16}},
    {id: "draft-line", type: "line", source: "draft", filter: ["all", ["in", ["geometry-type"], ["literal", [LINE, POLYGON]]], ["!=", ["get", "rubber"], 1]], layout: {"line-cap": "round", "line-join": "round"}, paint: {"line-color": p.accent, "line-width": 3}},
    {id: "draft-rubber", type: "line", source: "draft", filter: ["==", ["get", "rubber"], 1], layout: {"line-cap": "butt"}, paint: {"line-color": p.accent, "line-width": 3, "line-dasharray": [1.2, 1.6]}},
    {id: "draft-points", type: "circle", source: "draft", filter: ["==", ["geometry-type"], "Point"], paint: {"circle-radius": 5, "circle-color": theme.dark ? "#0d1117" : "#ffffff", "circle-stroke-color": p.accent, "circle-stroke-width": 2.5}},
    {id: "draft-labels", type: "symbol", source: "draft", filter: ["has", "label"], layout: {"text-field": ["get", "label"], "text-font": BOLD, "text-size": 12, "text-anchor": "bottom-left", "text-offset": [0.6, -0.4], "text-allow-overlap": true}, paint: {"text-color": p.text, "text-halo-color": p.labelHalo, "text-halo-width": 2}},
    {id: "handles-mid", type: "circle", source: "handles", filter: ["==", ["get", "role"], "mid"], paint: {"circle-radius": 4, "circle-color": p.accent, "circle-opacity": 0.55, "circle-stroke-color": theme.dark ? "#0d1117" : "#ffffff", "circle-stroke-width": 1}},
    {id: "handles-vertex", type: "circle", source: "handles", filter: ["==", ["get", "role"], "vertex"], paint: {"circle-radius": 6, "circle-color": theme.dark ? "#0d1117" : "#ffffff", "circle-stroke-color": p.accent, "circle-stroke-width": 2.5}},
    {id: "pins-ring", type: "circle", source: "pins", filter: ["==", ["get", "role"], "pin"], paint: {"circle-radius": 9, "circle-color": p.accent, "circle-opacity": 0.25, "circle-stroke-color": p.accent, "circle-stroke-width": 3}},
    {id: "pins-dot", type: "circle", source: "pins", filter: ["==", ["get", "role"], "pin"], paint: {"circle-radius": 3, "circle-color": p.accent}},
    {id: "pins-hover", type: "circle", source: "pins", filter: ["==", ["get", "role"], "hover"], paint: {"circle-radius": 7, "circle-color": theme.dark ? "#0d1117" : "#ffffff", "circle-stroke-color": p.accent, "circle-stroke-width": 3.5}},
    {id: "pins-label", type: "symbol", source: "pins", filter: ["has", "name"], layout: {"text-field": ["get", "name"], "text-font": BOLD, "text-size": 12, "text-anchor": "top", "text-offset": [0, 1.4], "text-max-width": 10}, paint: {"text-color": p.text, "text-halo-color": p.labelHalo, "text-halo-width": 2}},
    {id: "location-accuracy", type: "fill", source: "location", filter: ["==", ["geometry-type"], POLYGON], paint: {"fill-color": theme.marks.blue, "fill-opacity": 0.14}},
    {id: "location-dot", type: "circle", source: "location", filter: ["==", ["geometry-type"], "Point"], paint: {"circle-radius": 7, "circle-color": theme.marks.blue, "circle-stroke-color": "#ffffff", "circle-stroke-width": 3}},
  ];

  const empty = {type: "geojson", data: {type: "FeatureCollection", features: []}};
  return {
    version: 8, glyphs: GLYPHS_URL,
    ...(layers.terrain ? {terrain: terrainSetting()} : {}),  // in the style, so the first draw already has the terrain
    sources: {
      tiles: {type: "vector", url: TILES_URL, attribution: "OpenFreeMap, OpenMapTiles, OpenStreetMap contributors"},
      satellite: {type: "raster", tiles: [SATELLITE_URL], tileSize: 256, maxzoom: SATELLITE_MAX_ZOOM, attribution: "Imagery: Esri, Maxar, Earthstar Geographics"},
      dem: DEM_SOURCE,
      terrain: {...DEM_SOURCE, maxzoom: TERRAIN_MAX_ZOOM},  // a second source: MapLibre warns when hillshade and 3D terrain share one
      ...Object.fromEntries(OVERLAY_SOURCES.map(name => [name, structuredClone(empty)])),
    },
    layers: list,
  };
}

/**
 * Query. The theme tokens the map style needs, read from the page (CSS custom properties on the root element).
 * @returns {object} see paletteFor
 */
export function readTheme() {
  const css = getComputedStyle(document.documentElement);
  const token = name => css.getPropertyValue(name).trim();
  return {
    dark: document.documentElement.dataset.theme === "dark",
    background: token("--background"), panel: token("--panel"), raised: token("--raised"), text: token("--text"), muted: token("--muted"), accent: token("--accent"), line: token("--line"), strongLine: token("--strong-line"),
    marks: Object.fromEntries(COLOR_NAMES.map(name => [name, token(`--mark-${name}`)])),
  };
}

/**
 * Command. Brings a live map to a new style by changing only the paint and layout values that differ (sources and their data stay).
 * @param {object} map MapLibre map
 * @param {object} previous style last applied
 * @param {object} next style to apply
 */
export function restyle(map, previous, next) {
  const before = new Map(previous.layers.map(layer => [layer.id, layer]));
  for (const layer of next.layers) {
    const old = before.get(layer.id);
    for (const [group, set] of [["paint", "setPaintProperty"], ["layout", "setLayoutProperty"]]) {
      const keys = new Set([...Object.keys(layer[group] ?? {}), ...Object.keys(old?.[group] ?? {})]);  // a key the new style dropped goes back to its default (undefined)
      for (const key of keys) {
        const value = layer[group]?.[key];
        if (JSON.stringify(old?.[group]?.[key]) !== JSON.stringify(value)) map[set](layer.id, key, value);
      }
    }
  }
}
