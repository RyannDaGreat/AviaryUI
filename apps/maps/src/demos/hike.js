import gpx from "./hike.gpx?raw";
import {makeBookmark, makeProject, makeView} from "./common.js";

const FILE_NAME = "hike.gpx";
const TRACK_COLOR = "orange";

/** Colour, pin text and note of each waypoint in hike.gpx, by its name in the file. */
const WAYPOINT_DETAILS = {
  "Trailhead": {color: "green", mark: "1",
    note: "The East Ridge trail starts here at about 3,300 metres (10,850 feet), on Quandary Peak in the Tenmile Range near Breckenridge.\nStart early. Afternoon thunderstorms are common in summer, and the ridge is no place to be in one."},
  "Ridge viewpoint": {color: "blue", mark: "2",
    note: "Past 3,900 metres there are no trees left. The trail follows the crest, and the summit comes into view ahead.\nMountain goats live on this peak, so watch the slopes beside the trail."},
  "Summit": {color: "red", mark: "3",
    note: "Quandary Peak, 4,348 metres (14,265 feet), one of Colorado's fourteeners.\nThe way down is the way up. The hike is about 10 kilometres (6 miles) round trip with 1,000 metres (3,400 feet) of climbing."},
};

/** Opening view: the middle of the route, looking west-northwest along the ridge with the terrain tilted. */
const OPENING_VIEW = makeView(-106.0841, 39.3911, 13.4, 290, 55);
const TRAILHEAD_VIEW = makeView(-106.0625, 39.3857, 15.2, 285, 58);
const SUMMIT_VIEW = makeView(-106.1055, 39.3968, 14.6, 100, 62);

/**
 * Pure function. The next free id with a prefix, one past the highest number used.
 *
 * @example nextId("b", [{id: "b1"}, {id: "b4"}]) // "b5"
 * @example nextId("b", []) // "b1"
 */
const nextId = (prefix, items) => prefix + (1 + Math.max(0, ...items.map(({id}) => Number(id.slice(prefix.length)) || 0)));

/**
 * Command. Builds the "Quandary Peak hike" project from hike.gpx using the app's GPX importer. Only the importer touches the file;
 * this function adds the opening view, terrain layers, bookmarks, and colours and notes for the waypoints.
 * Throws if a waypoint of the file has no details here, or the file has no track.
 *
 * @param {(fileName: string, text: string) => {features: object[], bookmarks: object[]}} importFile the app's importer
 * @returns {object} the project
 */
export default function hike(importFile) {
  const {features, bookmarks} = importFile(FILE_NAME, gpx);
  const found = new Set();
  const decorated = features.map((feature) => {
    if (feature.kind === "line") return {...feature, color: TRACK_COLOR};
    const details = WAYPOINT_DETAILS[feature.name];
    if (feature.kind !== "point" || !details) throw new Error(`hike.gpx: no details for feature "${feature.name}" (${feature.kind})`);
    found.add(feature.name);
    return {...feature, ...details};
  });
  if (!features.some((feature) => feature.kind === "line" && feature.track)) throw new Error("hike.gpx: the importer returned no recorded track");
  for (const name of Object.keys(WAYPOINT_DETAILS)) if (!found.has(name)) throw new Error(`hike.gpx: waypoint "${name}" is missing`);
  const allBookmarks = [...bookmarks];
  for (const [name, view, note] of [
    ["Trailhead", TRAILHEAD_VIEW, "Looking up the ridge toward the summit."],
    ["Summit", SUMMIT_VIEW, "Looking back down the ridge to the trailhead."],
  ]) allBookmarks.push(makeBookmark(nextId("b", allBookmarks), name, view, note));
  return makeProject({
    name: "Quandary Peak hike",
    view: OPENING_VIEW,
    layers: {hillshade: true, terrain: true, trails: true},
    units: "imperial",
    features: decorated,
    bookmarks: allBookmarks,
  });
}
