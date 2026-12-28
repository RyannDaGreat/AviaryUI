import route from "./lisbon.route.json";
import {sceneDataUrl} from "../lib/art.js";
import {labelFeature, makeBookmark, makeProject, makeView, pointFeature, stopWaypoints} from "./common.js";

/** The eight stops in walking order. `picture` is the scene kind and seed of the sample picture, if the stop has one. */
export const STOPS = [
  {name: "Praça do Comércio", lngLat: [-9.13652, 38.70772], color: "yellow", picture: ["harbor", 1],
    note: "A huge square open to the Tagus river. The royal palace stood here until the 1755 earthquake destroyed it, and the square was laid out again as part of the rebuilding of the city.\nThe yellow arcades around it now hold offices, cafés and the tourist office."},
  {name: "Arco da Rua Augusta", lngLat: [-9.13682, 38.70844], color: "orange",
    note: "The stone arch on the north side of the square. It marks the rebuilding of the city after the 1755 earthquake.\nA lift and a few stairs lead to a platform on top with a view over the square, the river and the grid of the Baixa."},
  {name: "Elevador de Santa Justa", lngLat: [-9.13938, 38.71212], color: "red",
    note: "An iron lift that opened in 1902. It carries people from the Baixa up to the Largo do Carmo, about 45 metres higher, so they skip a steep walk.\nThe top platform is a café with a view."},
  {name: "Convento do Carmo", lngLat: [-9.14043, 38.71228], color: "teal",
    note: "A Gothic convent whose roof fell in during the 1755 earthquake. The tall arches of the nave still stand open to the sky.\nThe building is now the Carmo Archaeological Museum."},
  {name: "Rossio", lngLat: [-9.13794, 38.71402], color: "green",
    note: "The official name is Praça Dom Pedro IV. It has been a meeting place for centuries.\nThe black and white paving is laid in waves, and the column in the middle carries a statue of Pedro IV. The Dona Maria II National Theatre closes the north side."},
  {name: "Sé de Lisboa", lngLat: [-9.1328, 38.70982], color: "blue", picture: ["old-town", 1],
    note: "The cathedral, begun in 1147 right after the city was taken from the Moors. It is the oldest church in Lisbon.\nTwo heavy towers with battlements flank a round window. Tram 28 rattles past the front door."},
  {name: "Miradouro das Portas do Sol", lngLat: [-9.13001, 38.71194], color: "purple", picture: ["sunset-sea", 3],
    note: "A viewpoint over the red roofs of Alfama and the river. The name means Gates of the Sun, after a gate in the old city wall.\nThe white dome of the Pantheon and the towers of São Vicente de Fora are in view."},
  {name: "Castelo de São Jorge", lngLat: [-9.13348, 38.71393], color: "pink", picture: ["old-town", 2],
    note: "A castle on the highest hill of the old town. Its walls come from the Moorish period, and it was taken in 1147 by Afonso Henriques, the first king of Portugal.\nThe grounds have eleven towers, pine trees and peacocks."},
];

const PICTURE_STOPS = STOPS.map((stop, index) => ({stop, index})).filter(({stop}) => stop.picture);

/** The route waypoints, read by the build script that fetches `lisbon.route.json`. */
export const WAYPOINTS = stopWaypoints(STOPS);

/**
 * Query. Builds the "Lisbon old town walk" project. Pictures are drawn when this runs.
 *
 * @returns {object} the project
 */
export default function lisbon() {
  const photos = {};
  const features = STOPS.map((stop, index) => {
    const picture = PICTURE_STOPS.findIndex((entry) => entry.index === index);
    const photo = picture >= 0 ? `p${picture + 1}` : null;
    if (photo) photos[photo] = sceneDataUrl(...stop.picture);
    return pointFeature(`f${index + 1}`, {name: stop.name, note: stop.note, color: stop.color, mark: String(index + 1), photo, lngLat: stop.lngLat});
  });
  features.push(labelFeature(`f${STOPS.length + 1}`, {name: "Baixa", color: "gray", lngLat: [-9.1381, 38.7105]}));
  return makeProject({
    name: "Lisbon old town walk",
    view: makeView(-9.1355, 38.7105, 15.2),
    features,
    routes: [{id: "r1", name: "Walk through the old town", profile: "foot", color: "blue", waypoints: WAYPOINTS, result: route}],
    bookmarks: [
      makeBookmark("b1", "Baixa and the river", makeView(-9.1372, 38.7092, 16.2), "Praça do Comércio, the arch and the start of Rua Augusta."),
      makeBookmark("b2", "Alfama and the castle", makeView(-9.1318, 38.7118, 16), "The steep streets below the castle."),
    ],
    photos,
  });
}
