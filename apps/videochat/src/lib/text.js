/*
  Small pure text helpers for names and times.
*/

const INITIALS_MAX = 2;

/**
 * Pure function. Initials for an avatar: the first letters of the first words of a name, upper case.
 *
 * @param {string} name
 * @returns {string}
 *
 * @example initials('Pip') // "P"
 * @example initials('Mary Jane Watson') // "MJ"
 * @example initials('  ') // "?"
 */
export function initials(name) {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, INITIALS_MAX).map(word => [...word][0].toUpperCase());
  return letters.join('') || '?';
}

/**
 * Pure function. A message time as hours and minutes in the viewer's locale.
 *
 * @param {number} t - milliseconds since 1970
 * @param {string} [locale] - default: the browser's
 * @returns {string}
 *
 * @example formatTime(Date.UTC(2026, 0, 1, 9, 5), 'en-GB') // "09:05" (when the zone is UTC)
 */
export function formatTime(t, locale) {
  return new Date(t).toLocaleTimeString(locale, {hour: '2-digit', minute: '2-digit'});
}

/**
 * Pure function. A file-name-safe stem: letters, digits and dashes, lower case.
 *
 * @param {string} text
 * @returns {string}
 *
 * @example fileStem('My Room #3') // "my-room-3"
 * @example fileStem('') // "call"
 */
export function fileStem(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'call';
}

/**
 * Pure function. A timestamp for file names: YYYYMMDD-HHMM from a Date, in local time.
 *
 * @param {Date} date
 * @returns {string}
 *
 * @example stamp(new Date(2026, 11, 22, 9, 5)) // "20261222-0905"
 */
export function stamp(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
