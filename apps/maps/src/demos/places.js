import {sceneDataUrl} from "../lib/art.js";
import {fitView, makeBookmark, makeProject, makeView, pointFeature} from "./common.js";

/** Pin colour of each continent. */
const CONTINENT_COLORS = {"Europe": "blue", "Asia": "red", "Africa": "orange", "North America": "green", "South America": "purple"};

/** Share of the viewport a continent bookmark may fill; below 1 so the outer pins keep some margin. */
const BOOKMARK_FILL = 0.55;

/**
 * The places, three per continent. `visited` is the first line of the note, `picture` is [scene kind, seed] for the sample picture.
 * The facts are about the place, the visit dates are sample content.
 */
const PLACES = [
  {name: "Old Town Square, Prague", continent: "Europe", lngLat: [14.4213, 50.0875], visited: "May 2017", picture: ["old-town", 5],
    fact: "The astronomical clock on the Old Town Hall was installed in 1410 and still runs. Behind it rise the two dark spires of the Týn Church."},
  {name: "Colosseum, Rome", continent: "Europe", lngLat: [12.4922, 41.8902], visited: "October 2017", picture: ["old-town", 6],
    fact: "The Colosseum opened in the year 80 and could hold tens of thousands of spectators. Part of the outer wall has stood for nearly two thousand years."},
  {name: "Hallgrímskirkja, Reykjavík", continent: "Europe", lngLat: [-21.9266, 64.1417], visited: "February 2018", picture: ["snow-peaks", 3],
    fact: "A church with a 74.5 metre tower, visible from most of the city. Reykjavík is the northernmost capital of a sovereign country."},
  {name: "Fushimi Inari, Kyoto", continent: "Asia", lngLat: [135.7727, 34.9671], visited: "April 2019", picture: ["temple", 1],
    fact: "Thousands of red torii gates line the paths up Mount Inari. Walking the whole loop to the top takes a couple of hours."},
  {name: "Gardens by the Bay, Singapore", continent: "Asia", lngLat: [103.8636, 1.28158], visited: "April 2019", picture: ["city-night", 3],
    fact: "The Supertrees are tall steel frames covered in plants, 25 to 50 metres high. They light up after dark."},
  {name: "The Treasury, Petra", continent: "Asia", lngLat: [35.4513, 30.3216], visited: "November 2019", picture: ["desert", 2],
    fact: "A tomb front carved into rose-coloured sandstone by the Nabataeans. You reach it by walking through the Siq, a narrow canyon about 1.2 kilometres long."},
  {name: "Jemaa el-Fnaa, Marrakech", continent: "Africa", lngLat: [-7.989, 31.6258], visited: "March 2018", picture: ["old-town", 7],
    fact: "The main square of the old city. Food stalls, musicians and storytellers fill it every evening."},
  {name: "Table Mountain, Cape Town", continent: "Africa", lngLat: [18.4098, -33.9628], visited: "January 2020", picture: ["harbor", 5],
    fact: "A flat-topped mountain about 1,085 metres high right above the city. A cable car runs to the top, and cloud often pours over the edge like a tablecloth."},
  {name: "Great Pyramid, Giza", continent: "Africa", lngLat: [31.1342, 29.9792], visited: "November 2019", picture: ["desert", 5],
    fact: "Built for the pharaoh Khufu around 4,500 years ago. It was the tallest building in the world for thousands of years."},
  {name: "Central Park, New York", continent: "North America", lngLat: [-73.9654, 40.7829], visited: "September 2016", picture: ["city-night", 2],
    fact: "A park of 843 acres in the middle of Manhattan, laid out by Frederick Law Olmsted and Calvert Vaux from 1858."},
  {name: "Moraine Lake, Banff", continent: "North America", lngLat: [-116.186, 51.3217], visited: "August 2016", picture: ["lake", 3],
    fact: "A glacier-fed lake in Banff National Park, Canada's first national park. Fine rock dust in the meltwater gives the water its blue-green colour."},
  {name: "Zócalo, Mexico City", continent: "North America", lngLat: [-99.1332, 19.4326], visited: "December 2018", picture: null,
    fact: "The main square, officially the Plaza de la Constitución. The cathedral stands on the north side, and the ruins of the Aztec Templo Mayor lie right next to it."},
  {name: "Machu Picchu", continent: "South America", lngLat: [-72.545, -13.1631], visited: "June 2015", picture: ["mountains", 7],
    fact: "An Inca town on a ridge at about 2,430 metres, built in the mid 1400s and left empty about a hundred years later."},
  {name: "Plaza de Mayo, Buenos Aires", continent: "South America", lngLat: [-58.3722, -34.6084], visited: "July 2015", picture: ["city-night", 4],
    fact: "The main square of the city. The pink government house, the Casa Rosada, closes its east side."},
  {name: "Christ the Redeemer, Rio de Janeiro", continent: "South America", lngLat: [-43.2104, -22.9519], visited: "July 2015", picture: ["sunset-sea", 6],
    fact: "A statue 30 metres tall on a pedestal, finished in 1931 on the top of Corcovado at about 700 metres. A train and a road climb the mountain."},
];

/**
 * Pure function. Groups the places by continent, in order of first appearance.
 *
 * @example groupByContinent([{continent: "A"}, {continent: "B"}, {continent: "A"}]).map(([name, list]) => [name, list.length]) // [["A", 2], ["B", 1]]
 */
const groupByContinent = (places) => [...Map.groupBy(places, (place) => place.continent)];

/**
 * Pure function. The [west, south] and [east, north] corners of a set of {lngLat} places.
 *
 * @example cornersOf([{lngLat: [1, 5]}, {lngLat: [3, 2]}]) // [[1, 2], [3, 5]]
 */
const cornersOf = (places) => {
  const lngs = places.map((place) => place.lngLat[0]);
  const lats = places.map((place) => place.lngLat[1]);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
};

/**
 * Query. Builds the "Places I've been" project (shown on the globe, no route). Pictures are drawn when this runs.
 *
 * @returns {object} the project
 */
export default function places() {
  const photos = {};
  const features = PLACES.map((place, index) => {
    const photo = place.picture ? `p${Object.keys(photos).length + 1}` : null;
    if (photo) photos[photo] = sceneDataUrl(...place.picture);
    return pointFeature(`f${index + 1}`, {
      name: place.name, color: CONTINENT_COLORS[place.continent], mark: String(index + 1), photo, lngLat: place.lngLat,
      note: `Visited: ${place.visited}\n${place.fact}`,
    });
  });
  const bookmarks = groupByContinent(PLACES).map(([continent, list], index) =>
    makeBookmark(`b${index + 1}`, continent, fitView(...cornersOf(list), {fill: BOOKMARK_FILL})));
  return makeProject({name: "Places I've been", view: makeView(10, 20, 1.4), layers: {globe: true}, features, bookmarks, photos});
}
