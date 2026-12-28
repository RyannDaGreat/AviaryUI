/*
  File formats: import GPX, KML and GeoJSON into project features; export the project as GeoJSON, GPX or KML.
  Positions are [lng, lat]; a track's elevation is kept apart (feature.ele, metres) and joins the position as its third value on export.
*/
import {gpx as gpxToGeoJSON, kml as kmlToGeoJSON} from "@tmcw/togeojson";
import tokml from "tokml";
import {nearestColorName, referenceHex, DEFAULT_COLOR} from "./palette.js";
import {roundPosition, newId} from "./geo.js";
import {newFeature} from "./project.js";

/**
 * Pure function. An object without its undefined values (tokml cannot write them).
 * @param {object} object
 * @returns {object}
 * @example withoutUndefined({a: 1, b: undefined}) // {a: 1}
 */
export const withoutUndefined = object => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

const MIN_LINE_POSITIONS = 2, MIN_RING_POSITIONS = 3;  // GeoJSON (RFC 7946): a LineString needs 2 positions, a closed ring more than 3 (3 corners plus the repeated first)
const IMPORT_FORMATS = {gpx: "gpx", kml: "kml", geojson: "geojson", json: "geojson"};
export const IMPORT_ACCEPT = ".gpx,.kml,.geojson,.json";

/**
 * Pure function. The lower-case extension of a file name.
 * @param {string} fileName
 * @returns {string}
 * @example extension("Trip.GPX") // "gpx"
 * @example extension("noext") // ""
 */
export function extension(fileName) {
  const dot = fileName.lastIndexOf(".");
  return dot < 0 ? "" : fileName.slice(dot + 1).toLowerCase();
}

/**
 * Pure function. Splits a GeoJSON geometry into the simple geometries project features are made of.
 * @param {object|null} geometry GeoJSON geometry
 * @returns {object[]} Point, LineString or Polygon geometries
 * @example flattenGeometry({type: "MultiPoint", coordinates: [[1, 2], [3, 4]]}).length // 2
 * @example flattenGeometry(null) // []
 */
export function flattenGeometry(geometry) {
  if (!geometry) return [];
  const {type, coordinates} = geometry;
  if (type === "GeometryCollection") return geometry.geometries.flatMap(flattenGeometry);
  if (type.startsWith("Multi")) return coordinates.map(part => ({type: type.slice("Multi".length), coordinates: part}));
  return [geometry];
}

/**
 * Pure function. The text of a feature property, whatever file dialect named it.
 * @param {object} properties GeoJSON properties
 * @param {string[]} keys candidate names, first match wins
 * @returns {string}
 * @example firstText({desc: "hi"}, ["description", "desc"]) // "hi"
 * @example firstText({}, ["name"]) // ""
 */
export function firstText(properties, keys) {
  const key = keys.find(name => typeof properties?.[name] === "string" || typeof properties?.[name] === "number");
  return key ? String(properties[key]).trim() : "";
}

/**
 * Pure function. Project features from one GeoJSON feature (a Multi geometry becomes several features).
 * @param {object} geojsonFeature
 * @returns {object[]} project features (without ids: withIds assigns them)
 * @example featuresFromGeoJSON({type: "Feature", properties: {name: "A"}, geometry: {type: "Point", coordinates: [1, 2]}})[0].kind // "point"
 */
export function featuresFromGeoJSON(geojsonFeature) {
  const properties = geojsonFeature.properties ?? {};
  const name = firstText(properties, ["name", "title", "Name"]);
  const note = firstText(properties, ["description", "desc", "cmt", "note"]);
  const color = nearestColorName(properties["marker-color"] ?? properties.stroke ?? properties.fill, DEFAULT_COLOR);
  const isTrack = properties._gpxType === "trk";
  const geometries = flattenGeometry(geojsonFeature.geometry);
  const timeLists = properties.coordinateProperties?.times;
  return geometries.flatMap((geometry, index) => {
    const label = geometries.length > 1 && name ? `${name} (${index + 1})` : name;
    const base = {name: label, note, color};
    if (geometry.type === "Point") return [newFeature({...base, kind: "point", coords: [roundPosition(geometry.coordinates.slice(0, 2))]})];
    if (geometry.type === "LineString" && geometry.coordinates.length >= MIN_LINE_POSITIONS) {
      const line = geometry.coordinates;
      const hasElevation = line.every(position => Number.isFinite(position[2]));
      const times = Array.isArray(timeLists?.[0]) ? timeLists[index] : timeLists;
      const hasTimes = Array.isArray(times) && times.length === line.length;
      return [newFeature({...base, kind: "line", coords: line.map(position => roundPosition(position.slice(0, 2))), track: isTrack,
        ...(hasElevation ? {ele: line.map(position => Math.round(position[2] * 10) / 10)} : {}),
        ...(hasTimes ? {times: times.map(time => Date.parse(time))} : {})})];
    }
    if (geometry.type === "Polygon" && geometry.coordinates[0]?.length > MIN_RING_POSITIONS) {
      const ring = geometry.coordinates[0].slice(0, -1);
      return [newFeature({...base, kind: "polygon", coords: ring.map(position => roundPosition(position.slice(0, 2)))})];
    }
    return [];
  });
}

/**
 * Pure function. Project features from a GeoJSON FeatureCollection, a Feature or a bare geometry.
 * @param {object} geojson
 * @returns {object[]} features without ids
 * @example featuresFromCollection({type: "Point", coordinates: [1, 2]}).length // 1
 */
export function featuresFromCollection(geojson) {
  if (geojson.type === "FeatureCollection") return geojson.features.flatMap(featuresFromGeoJSON);
  if (geojson.type === "Feature") return featuresFromGeoJSON(geojson);
  return featuresFromGeoJSON({type: "Feature", properties: {}, geometry: geojson});
}

/**
 * Pure function. Gives every feature an id that is unique among the others.
 * @param {object[]} features features that may lack ids
 * @param {{id: string}[]} existing features already in the project
 * @returns {object[]}
 * @example withIds([{kind: "point"}, {kind: "point"}], [{id: "f1"}]).map(feature => feature.id) // ["f2", "f3"]
 */
export function withIds(features, existing = []) {
  const all = [...existing];
  return features.map(feature => {
    const id = newId("f", all);
    all.push({id});
    return {...feature, id};
  });
}

/**
 * Command. Parses text as an XML document (the browser's parser). Throws a plain error for malformed XML.
 * @param {string} text
 * @returns {Document}
 */
function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  const problem = doc.querySelector("parsererror");
  if (problem) throw new Error(`The file is not valid XML: ${(problem.querySelector("div") ?? problem).textContent.split("\n")[0]}`);  // Chromium puts the one useful line in a div; Firefox's text starts with it
  return doc;
}

/**
 * Query. Reads GPX, KML or GeoJSON text into project features (uses the browser's XML parser).
 * @param {string} fileName only its extension is used
 * @param {string} text file contents
 * @returns {{features: object[], bookmarks: object[]}} features have ids "f1", "f2"...; bookmarks is always empty (formats have no such thing)
 * @example // importFile("a.geojson", '{"type":"Point","coordinates":[1,2]}').features[0].id // "f1"
 */
export function importFile(fileName, text) {
  const format = IMPORT_FORMATS[extension(fileName)];
  if (!format) throw new Error(`Cannot read "${fileName}": use a .gpx, .kml or .geojson file.`);
  let geojson;
  if (format === "geojson") {
    try { geojson = JSON.parse(text); } catch (error) { throw new Error(`"${fileName}" is not valid JSON: ${error.message}`); }
  } else {
    geojson = (format === "gpx" ? gpxToGeoJSON : kmlToGeoJSON)(parseXml(text));
  }
  const features = withIds(featuresFromCollection(geojson));
  if (!features.length) throw new Error(`"${fileName}" has no points, lines or areas.`);
  return {features, bookmarks: []};
}

/**
 * Pure function. The project as a GeoJSON FeatureCollection: drawings, routes (as lines, with their waypoints) and bookmarks (as points).
 * Positions carry elevation as a third value where the feature has it. Colours become simplestyle hex values (marker-color, stroke, fill).
 * @param {object} project
 * @returns {object} FeatureCollection
 * @example projectToGeoJSON({features: [], routes: [], bookmarks: []}).features // []
 */
export function projectToGeoJSON(project) {
  const features = project.features.map(feature => {
    const hex = referenceHex(feature.color);
    const properties = withoutUndefined({name: feature.name, description: feature.note, kind: feature.kind, color: feature.color, mark: feature.mark, "marker-color": hex, stroke: hex, fill: hex, track: feature.track ? true : undefined,
      coordTimes: feature.times?.map(time => new Date(time).toISOString())});
    const coordinates = feature.coords.map((position, index) => (feature.ele ? [...position, feature.ele[index]] : position));
    const geometry = feature.kind === "point" || feature.kind === "label" ? {type: "Point", coordinates: coordinates[0]}
      : feature.kind === "line" ? {type: "LineString", coordinates} : {type: "Polygon", coordinates: [[...coordinates, coordinates[0]]]};
    return {type: "Feature", properties, geometry};
  });
  const routes = project.routes.flatMap(route => {
    const hex = referenceHex(route.color);
    const waypoints = route.waypoints.map((waypoint, index) => ({type: "Feature", properties: {name: waypoint.name || `${route.name} ${index + 1}`, kind: "point", route: route.name, "marker-color": hex}, geometry: {type: "Point", coordinates: [waypoint.lng, waypoint.lat]}}));
    const line = route.result ? [{type: "Feature", properties: {name: route.name, kind: "route", profile: route.profile, distance: route.result.distance, duration: route.result.duration, stroke: hex}, geometry: {type: "LineString", coordinates: route.result.geometry}}] : [];
    return [...line, ...waypoints];
  });
  const bookmarks = project.bookmarks.map(bookmark => ({type: "Feature", properties: {name: bookmark.name, description: bookmark.note, kind: "bookmark", zoom: bookmark.view.zoom}, geometry: {type: "Point", coordinates: bookmark.view.center}}));
  return {type: "FeatureCollection", features: [...features, ...routes, ...bookmarks]};
}

/**
 * Pure function. XML-safe text.
 * @param {*} value
 * @returns {string}
 * @example xmlText('Tom & "Jerry" <3') // "Tom &amp; &quot;Jerry&quot; &lt;3"
 */
export const xmlText = value => String(value ?? "").replace(/[&<>"']/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"})[character]);

/**
 * Pure function. One GPX point element.
 * @param {string} tag "wpt" or "trkpt"
 * @param {number[]} position [lng, lat, elevation?]
 * @param {string} inner extra child elements
 * @returns {string}
 * @example gpxPoint("wpt", [4.9, 52.37], "<name>A</name>") // '<wpt lat="52.37" lon="4.9"><name>A</name></wpt>'
 */
export const gpxPoint = (tag, [lng, lat, elevation], inner = "") => `<${tag} lat="${lat}" lon="${lng}">${elevation === undefined ? "" : `<ele>${elevation}</ele>`}${inner}</${tag}>`;

/**
 * Pure function. GPX text for the project: points, labels, route points and bookmarks as waypoints; lines, areas (as closed outlines) and routes as tracks.
 * @param {object} project
 * @returns {string}
 * @example projectToGpx({name: "T", features: [], routes: [], bookmarks: []}).includes("<gpx") // true
 */
export function projectToGpx(project) {
  const waypoints = [], tracks = [];
  for (const {properties, geometry} of projectToGeoJSON(project).features) {
    const name = `<name>${xmlText(properties.name)}</name>`, description = properties.description ? `<desc>${xmlText(properties.description)}</desc>` : "";
    if (geometry.type === "Point") { waypoints.push(gpxPoint("wpt", geometry.coordinates, name + description)); continue; }
    const positions = geometry.type === "Polygon" ? geometry.coordinates[0] : geometry.coordinates;
    const times = properties.coordTimes;
    tracks.push(`<trk>${name}${description}<trkseg>${positions.map((position, index) => gpxPoint("trkpt", position, times?.[index] ? `<time>${times[index]}</time>` : "")).join("")}</trkseg></trk>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Penguin Maps" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${xmlText(project.name)}</name></metadata>${waypoints.join("")}${tracks.join("")}</gpx>\n`;
}

/**
 * Pure function. KML text for the project.
 * @param {object} project
 * @returns {string}
 */
export function projectToKml(project) {
  return tokml(projectToGeoJSON(project), {name: "name", description: "description", documentName: project.name, simplestyle: false}  /* simplestyle points its pins at a mapbox.com icon address that no longer answers */);
}

/**
 * Pure function. GeoJSON text for the project.
 * @param {object} project
 * @returns {string}
 */
export function projectToGeoJsonText(project) {
  return JSON.stringify(projectToGeoJSON(project), null, 2);
}
