/*
  "Find me": the browser's geolocation. It only works on https or localhost, and only after the user allows it, so every failure is shown in words.
*/
import {app} from "./state.svelte.js";
import {ask} from "../aviary/javascript/ask.svelte.js";
import {goToView} from "./map-api.js";

const LOCATION_ZOOM = 15;  // street level: the fix is good to tens of metres
const FIX_TIMEOUT_MS = 15000;  // a phone may need this long for a first GPS fix
const REASONS = {
  1: "The browser did not get permission. Allow location for this site in the browser's site settings, then try again.",
  2: "The device could not work out where it is. Try again with a network or GPS signal.",
  3: "Finding the location took too long. Try again.",
};

/**
 * Pure function. The words for a geolocation error code.
 * @param {number} code GeolocationPositionError.code
 * @returns {string}
 * @example reasonText(1).startsWith("The browser did not get permission") // true
 */
export function reasonText(code) {
  return REASONS[code] ?? "The location could not be found.";
}

/** Command. Asks the browser where the device is, shows it on the map and moves there. Explains plainly when it cannot. */
export async function locate() {
  if (!window.isSecureContext) {
    await ask("Location needs https", `Browsers only share your location with pages opened over https (or on localhost). This page was opened over ${location.protocol.replace(":", "")} at ${location.host}, so the browser blocks it. Open the app from an https address to use Find me.`, [{value: "ok", label: "OK"}]);
    return;
  }
  if (!navigator.geolocation) {
    await ask("No location in this browser", "This browser has no location service.", [{value: "ok", label: "OK"}]);
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({coords}) => {
      app.location = {position: [coords.longitude, coords.latitude], accuracy: coords.accuracy};
      goToView({center: app.location.position, zoom: Math.max(app.view.zoom, LOCATION_ZOOM)});
    },
    error => ask("Cannot find your location", reasonText(error.code), [{value: "ok", label: "OK"}]),
    {enableHighAccuracy: true, timeout: FIX_TIMEOUT_MS},
  );
}
