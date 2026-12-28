/*
  The one live map, shared by the components and commands that need to move it or read it. MapView.svelte sets these when the map exists.
*/
import {app} from "./state.svelte.js";

export const mapApi = {map: null, tools: null};

const FIT_PADDING_PX = 56;  // space kept clear around bounds the map fits to
const FLY_SPEED = 1.6;  // MapLibre's default flight is brisk; a little slower reads better over long distances

/**
 * Command. Moves the map to a saved view (animated unless `instant`).
 * @param {{center: number[], zoom: number, bearing?: number, pitch?: number}} view
 * @param {boolean} [instant]
 */
export function goToView(view, instant = false) {
  const {map} = mapApi;
  if (!map) return;
  const target = {center: view.center, zoom: view.zoom, bearing: view.bearing ?? 0, pitch: view.pitch ?? 0};
  if (instant || map.getTerrain()) map.jumpTo(target);  // with terrain on, a flight can end in a blank map (MapLibre keeps the camera height of the flat map)
  else map.flyTo({...target, speed: FLY_SPEED, essential: true});
}

/**
 * Command. Moves the map to show a box.
 * @param {number[]} bounds [west, south, east, north]
 * @param {number} [maxZoom] never zoom in further than this (a single point)
 */
export function fitBounds(bounds, maxZoom = 17) {
  const {map} = mapApi;
  if (!map) return;
  map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], {padding: FIT_PADDING_PX, maxZoom, essential: true, animate: !map.getTerrain()});
}

/** Command. Turns the map to north and flat. */
export function resetNorth() {
  mapApi.map?.easeTo({bearing: 0, pitch: 0});
}

/** Query. The current view as the project stores it. @returns {{center: number[], zoom: number, bearing: number, pitch: number}} */
export function currentView() {
  const {center, zoom, bearing, pitch} = app.view;
  return {center: center.map(value => Math.round(value * 1e5) / 1e5), zoom: Math.round(zoom * 100) / 100, bearing: Math.round(bearing), pitch: Math.round(pitch)};
}
