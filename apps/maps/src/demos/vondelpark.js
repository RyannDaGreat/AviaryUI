import route from "./vondelpark.route.json";
import {sceneDataUrl} from "../lib/art.js";
import {labelFeature, makeBookmark, makeProject, makeView, pointFeature, polygonFeature, stopWaypoints} from "./common.js";

/** The outline of the park, simplified by hand from the OpenStreetMap shape (24 vertices, [lng, lat], ring not closed). */
const PARK_RING = [
  [4.85502, 52.35632], [4.85577, 52.35465], [4.85761, 52.3549], [4.85867, 52.35434], [4.85792, 52.35324], [4.85811, 52.35276],
  [4.85903, 52.3526], [4.8588, 52.354], [4.86133, 52.35547], [4.86367, 52.3557], [4.86677, 52.35469], [4.86757, 52.35643],
  [4.87515, 52.35847], [4.87508, 52.35918], [4.87681, 52.36034], [4.88214, 52.36152], [4.8813, 52.36183], [4.87745, 52.36078],
  [4.8772, 52.36108], [4.87663, 52.36058], [4.87475, 52.36127], [4.86566, 52.35892], [4.86486, 52.35941], [4.86448, 52.35878],
];

const PAVILION = {name: "Vondelparkpaviljoen", lngLat: [4.875, 52.36108]};
const TEAHOUSE = {name: "Blauwe Theehuis", lngLat: [4.87258, 52.35884]};
const THEATRE = {name: "Openluchttheater", lngLat: [4.87112, 52.35843]};

/** The bike route: out along the south side of the park to the west end, back along the north side. Start and end are the same point. */
export const WAYPOINTS = stopWaypoints([
  {name: "Start at the pavilion", lngLat: PAVILION.lngLat},
  TEAHOUSE,
  {name: "West end, south path", lngLat: [4.864, 52.3562]},
  {name: "West end, north path", lngLat: [4.8652, 52.3589]},
  {name: "Back at the pavilion", lngLat: PAVILION.lngLat},
]);

/**
 * Query. Builds the "Vondelpark bike loop" project. Pictures are drawn when this runs.
 *
 * @returns {object} the project
 */
export default function vondelpark() {
  return makeProject({
    name: "Vondelpark bike loop",
    view: makeView(4.8705, 52.3588, 15.6, 0, 40),
    layers: {buildings: true},
    features: [
      polygonFeature("f1", {name: "Vondelpark", color: "green", ring: PARK_RING, note: "About 47 hectares in the middle of Amsterdam. It opened in 1865 and was later named after the poet Joost van den Vondel.\nMillions of people visit it every year."}),
      labelFeature("f2", {name: "Vondelpark", color: "green", lngLat: [4.8668, 52.3573]}),
      labelFeature("f3", {name: "Museumkwartier", color: "gray", lngLat: [4.8805, 52.3566]}),
      pointFeature("f4", {...PAVILION, color: "orange", mark: "1", photo: "p1",
        note: "A pavilion from the 1880s at the east end of the park. It was home to a film museum for many years and is now a café and event space.\nA good place to start and finish the loop."}),
      pointFeature("f5", {...TEAHOUSE, color: "blue", mark: "2", photo: "p2",
        note: "The round teahouse by the big pond, built in the 1930s. It is the park's best known meeting point and has a terrace in summer."}),
      pointFeature("f6", {...THEATRE, color: "purple", mark: "3",
        note: "An open-air stage with a roof and a lawn in front. There are free shows and concerts here on summer days.\nBring a blanket."}),
    ],
    routes: [{id: "r1", name: "Loop through the park", profile: "bike", color: "teal", waypoints: WAYPOINTS, result: route}],
    bookmarks: [
      makeBookmark("b1", "Pavilion and teahouse", makeView(4.8735, 52.3597, 16.6, 0, 40), "The busy east end of the park."),
      makeBookmark("b2", "West end", makeView(4.8618, 52.3572, 16.2, 0, 40), "Quiet paths and ponds."),
    ],
    photos: {p1: sceneDataUrl("forest", 4), p2: sceneDataUrl("lake", 2)},
  });
}
