import route from "./roadtrip.route.json";
import {sceneDataUrl} from "../lib/art.js";
import {fitView, makeBookmark, makeProject, makeView, pointFeature, stopWaypoints} from "./common.js";

/** The seven stops from north to south. `picture` is the scene kind and seed of the sample picture, if the stop has one. */
export const STOPS = [
  {name: "Ferry Building, San Francisco", lngLat: [-122.39371, 37.79553], color: "orange", picture: ["harbor", 3],
    note: "The start. The clock tower of the Ferry Building stands at the foot of Market Street on the bay.\nInside there is a food hall, and the ferries to Oakland and Sausalito leave from the back."},
  {name: "Santa Cruz Beach Boardwalk", lngLat: [-122.01759, 36.96413], color: "pink",
    note: "A seaside amusement park on the beach, with a wooden roller coaster and a long sandy beach next to it.\nThe Municipal Wharf is a short walk along the shore."},
  {name: "Monterey Bay Aquarium", lngLat: [-121.9018, 36.6183], color: "teal", picture: ["harbor", 2],
    note: "The aquarium sits on Cannery Row, in a building that was once a sardine cannery. It opened in 1984.\nIts tanks hold kelp forest, sea otters and jellyfish."},
  {name: "Bixby Creek Bridge", lngLat: [-121.90193, 36.37159], color: "blue", picture: ["mountains", 5],
    note: "A concrete arch bridge on Highway 1 in Big Sur, opened in 1932. It crosses a canyon about 79 metres (260 feet) above the creek.\nThere is a pullout on the north side for photos."},
  {name: "Hearst Castle, San Simeon", lngLat: [-121.16678, 35.68521], color: "yellow",
    note: "A hilltop mansion built between 1919 and 1947 for the newspaper publisher William Randolph Hearst. The architect was Julia Morgan.\nIt is now a California state park. Elephant seals rest on the beach at Piedras Blancas, a few minutes up the coast."},
  {name: "Stearns Wharf, Santa Barbara", lngLat: [-119.68584, 34.40908], color: "green", picture: ["old-town", 4],
    note: "A wooden pier built in 1872, often called the oldest working wharf in California. It has shops, restaurants and a view back to the mountains.\nThe old town behind it has red tile roofs and white walls."},
  {name: "Santa Monica Pier", lngLat: [-118.49774, 34.00922], color: "red", picture: ["sunset-sea", 4],
    note: "The end of the drive. The pier opened in 1909 and carries a small amusement park with a Ferris wheel that runs on solar power.\nA sign here marks the end of Route 66."},
];

/** The route waypoints, read by the build script that fetches `roadtrip.route.json`. */
export const WAYPOINTS = stopWaypoints(STOPS);

/**
 * Query. Builds the "Pacific coast road trip" project. Pictures are drawn when this runs.
 *
 * @returns {object} the project
 */
export default function roadtrip() {
  const photos = {};
  const features = STOPS.map((stop, index) => {
    const photo = stop.picture ? `p${Object.keys(photos).length + 1}` : null;
    if (photo) photos[photo] = sceneDataUrl(...stop.picture);
    return pointFeature(`f${index + 1}`, {name: stop.name, note: stop.note, color: stop.color, mark: String(index + 1), photo, lngLat: stop.lngLat});
  });
  const bookmarks = STOPS.slice(1).map((stop, index) =>
    makeBookmark(`b${index + 1}`, `Leg ${index + 1}: ${STOPS[index].name.split(",")[0]} to ${stop.name.split(",")[0]}`, fitView(STOPS[index].lngLat, stop.lngLat)));
  return makeProject({
    name: "Pacific coast road trip",
    view: makeView(-120.4, 35.9, 5.9),
    units: "imperial",
    features,
    routes: [{id: "r1", name: "San Francisco to Los Angeles", profile: "car", color: "red", waypoints: WAYPOINTS, result: route}],
    bookmarks,
    photos,
  });
}
