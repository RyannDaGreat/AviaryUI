/**
 * Per-viewer preferences (colour family, light/dark): remembered in localStorage as a convenience. URL parameters
 * ?theme=dark|light and ?family=... override them (the audit scripts use these).
 */

export const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'];
const STORAGE_KEY = 'penguin-graph-prefs';

/**
 * Query. Stored preferences, or {} when storage is unavailable (private windows can block it; that is expected and
 * only costs the convenience).
 *
 * @returns {object}
 */
function readStored() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch (error) {
    console.warn('Penguin Graph: preferences not readable, using defaults.', error);
    return {};
  }
}

class Prefs {
  mode = $state('light');
  family = $state('nocturne');

  constructor() {
    const stored = readStored();
    const params = new URLSearchParams(location.search);
    const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
    this.mode = params.get('theme') ?? stored.mode ?? (prefersDark ? 'dark' : 'light');
    this.family = params.get('family') ?? stored.family ?? 'nocturne';
  }

  /** Command. Applies the preferences to <html> and stores them. */
  apply() {
    Object.assign(document.documentElement.dataset, {theme: this.mode, family: this.family});
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({mode: this.mode, family: this.family}));
    } catch (error) {
      console.warn('Penguin Graph: preferences not saved.', error);
    }
  }
}

export const prefs = new Prefs();
