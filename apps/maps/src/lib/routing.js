/*
  Directions through the public OSRM servers of OpenStreetMap Germany (keyless; one server per travel mode).
  A route result is {distance (m), duration (s), geometry: [[lng, lat]...], legs: [{distance, duration, steps: [{t, m, n, d, s, i}]}]},
  where a step is: t maneuver type, m modifier ("" for none), n street name ("" for none), d metres, s seconds, i index of its first point in geometry.
*/
import {roundPosition} from "./geo.js";

export const ROUTERS = {
  foot: "https://routing.openstreetmap.de/routed-foot",
  bike: "https://routing.openstreetmap.de/routed-bike",
  car: "https://routing.openstreetmap.de/routed-car",
};
export const PROFILE_LABELS = {foot: "Walk", bike: "Bike", car: "Drive"};
export const PROFILE_ICONS = {foot: "mdi:walk", bike: "mdi:bike", car: "mdi:car"};
const MODIFIER_WORDS = {"uturn": "around", "sharp right": "sharp right", "right": "right", "slight right": "slightly right", "straight": "straight", "slight left": "slightly left", "left": "left", "sharp left": "sharp left"};
const MODIFIER_ICONS = {"uturn": "mdi:arrow-u-left-top", "sharp right": "mdi:arrow-bottom-right", "right": "mdi:arrow-right", "slight right": "mdi:arrow-top-right", "straight": "mdi:arrow-up", "slight left": "mdi:arrow-top-left", "left": "mdi:arrow-left", "sharp left": "mdi:arrow-bottom-left"};

/**
 * Pure function. The router URL for waypoints.
 * @param {"foot"|"bike"|"car"} profile
 * @param {{lng: number, lat: number}[]} waypoints
 * @returns {string}
 * @example routeUrl("foot", [{lng: 1, lat: 2}, {lng: 3, lat: 4}]) // "https://routing.openstreetmap.de/routed-foot/route/v1/driving/1,2;3,4?overview=false&geometries=geojson&steps=true"
 */
export function routeUrl(profile, waypoints) {
  const path = waypoints.map(({lng, lat}) => `${lng},${lat}`).join(";");
  return `${ROUTERS[profile]}/route/v1/driving/${path}?overview=false&geometries=geojson&steps=true`;
}

/**
 * Pure function. Turns an OSRM answer into a route result: one geometry (the steps joined, so every step knows where it starts) and compact steps.
 * @param {object} route `routes[0]` of an OSRM response with steps and GeoJSON geometries
 * @returns {{distance: number, duration: number, geometry: number[][], legs: object[]}}
 * @example
 *   const step = {distance: 5, duration: 4, name: "Main St", maneuver: {type: "depart", modifier: "left"}, geometry: {coordinates: [[0, 0], [0, 0.1]]}};
 *   buildResult({distance: 5, duration: 4, legs: [{distance: 5, duration: 4, steps: [step]}]}).legs[0].steps[0] // {t: "depart", m: "left", n: "Main St", d: 5, s: 4, i: 0}
 */
export function buildResult(route) {
  const geometry = [];
  const legs = route.legs.map(leg => ({
    distance: leg.distance, duration: leg.duration,
    steps: leg.steps.map(step => {
      const points = step.geometry.coordinates.map(roundPosition);
      const first = geometry.length ? Math.max(0, geometry.length - 1) : 0;
      geometry.push(...(geometry.length ? points.slice(1) : points));
      return {t: step.maneuver.type, m: step.maneuver.modifier ?? "", n: step.name ?? "", d: step.distance, s: step.duration, i: first};
    }),
  }));
  return {distance: route.distance, duration: route.duration, geometry, legs};
}

/**
 * Query. Asks the routing service for a route through the waypoints. Throws a plain Error the UI can show.
 * @param {"foot"|"bike"|"car"} profile
 * @param {{lng: number, lat: number}[]} waypoints two or more
 * @param {AbortSignal} [signal]
 * @returns {Promise<object>} route result
 */
export async function fetchRoute(profile, waypoints, signal) {
  let response;
  try {
    response = await fetch(routeUrl(profile, waypoints), {signal});
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Cannot reach the routing service. Check your connection and try again.");
  }
  if (!response.ok) throw new Error(`The routing service answered ${response.status}. Try again in a moment.`);
  const data = await response.json();
  if (data.code !== "Ok") throw new Error(data.code === "NoRoute" ? `No ${PROFILE_LABELS[profile].toLowerCase()} route between these points.` : `Routing failed: ${data.message ?? data.code}.`);
  return buildResult(data.routes[0]);
}

/**
 * Pure function. A step in words.
 * @param {{t: string, m: string, n: string}} step
 * @returns {string}
 * @example instructionText({t: "turn", m: "left", n: "Rua Augusta"}) // "Turn left onto Rua Augusta"
 * @example instructionText({t: "depart", m: "", n: ""}) // "Start"
 * @example instructionText({t: "arrive", m: "right", n: "Praça"}) // "Arrive, the destination is on the right"
 * @example instructionText({t: "new name", m: "straight", n: "Main St"}) // "Continue onto Main St"
 */
export function instructionText({t, m, n}) {
  const onto = n ? ` onto ${n}` : "";
  const side = MODIFIER_WORDS[m];
  switch (t) {
    case "depart": return n ? `Start on ${n}` : "Start";
    case "arrive": return m === "left" || m === "right" ? `Arrive, the destination is on the ${m}` : "Arrive at the destination";
    case "turn": return m === "straight" || !side ? `Continue straight${onto}` : m === "uturn" ? `Make a U-turn${onto}` : `Turn ${side}${onto}`;
    case "end of road": return side ? `Turn ${side} at the end of the road${onto}` : `Continue${onto}`;
    case "fork": return side ? `Keep ${side} at the fork${onto}` : `Take the fork${onto}`;
    case "merge": return `Merge${onto}`;
    case "on ramp": return `Take the ramp${onto}`;
    case "off ramp": return `Take the exit${onto}`;
    case "roundabout": case "rotary": case "roundabout turn": case "exit roundabout": case "exit rotary": return `At the roundabout, continue${onto}`;
    default: return `Continue${onto}`;
  }
}

/**
 * Pure function. The icon of a step.
 * @param {{t: string, m: string}} step
 * @returns {string} an mdi icon name
 * @example stepIcon({t: "turn", m: "left"}) // "mdi:arrow-left"
 * @example stepIcon({t: "arrive", m: ""}) // "mdi:flag-checkered"
 */
export function stepIcon({t, m}) {
  if (t === "depart") return "mdi:navigation-variant";
  if (t === "arrive") return "mdi:flag-checkered";
  if (t === "roundabout" || t === "rotary" || t === "roundabout turn" || t === "exit roundabout" || t === "exit rotary") return "mdi:rotate-right";
  if (t === "merge") return "mdi:call-merge";
  if (t === "fork") return "mdi:call-split";
  return MODIFIER_ICONS[m] ?? "mdi:arrow-up";
}

/**
 * Pure function. Which leg (the stretch between two waypoints) a distance along the route lies in.
 * @param {{distance: number}[]} legs
 * @param {number} metres distance from the start of the route
 * @returns {number} leg index
 * @example legAt([{distance: 100}, {distance: 200}], 150) // 1
 * @example legAt([{distance: 100}, {distance: 200}], 999) // 1
 */
export function legAt(legs, metres) {
  let total = 0;
  for (let index = 0; index < legs.length; index++) {
    total += legs[index].distance;
    if (metres <= total) return index;
  }
  return legs.length - 1;
}
