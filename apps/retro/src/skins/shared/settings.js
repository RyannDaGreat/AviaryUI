/*
  Small setting changes the shells make (through os.updateSettings: settings objects belong to the machine).
*/

/** Command. Turns the system sounds on or off. */
export function toggleSounds(os) {
  os.updateSettings({sounds: !os.settings.sounds});
}

/**
 * Query. True if a key press belongs to the simulated system: it happened inside the screen, or nothing on the
 * page has focus (a closed dialog left focus on the page body).
 */
export function isSystemKey(os, event) {
  return os.screenEl?.contains(event.target) || event.target === document.body;
}
