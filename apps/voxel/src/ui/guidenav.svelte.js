/**
 * Which Field Guide entry is asked for from outside the guide (the U key, a link in a dialog). The guide watches `nav.serial`: each call changes it (and `pending` stays true until the guide has shown it), so asking for the same entry twice still shows it.
 */

/** The entry id asked for (guide/entries.js ids, "item:torch"), the sign record (signs/text.js) of the person or vehicle it was asked for by reading (or null), and a counter that changes on every ask. */
export const nav = $state({id: null, sign: null, serial: 0, pending: false, journal: null, journalSerial: 0, journalPending: false});

/** Command. Asks the Field Guide to show an entry. @param {string} id @param {object|null} [sign] words the entry should show, with a Read button */
export function showInGuide(id, sign = null) { nav.id = id; nav.sign = sign; nav.serial++; nav.pending = true; }

/** Command. Asks the Field Guide to open its Journal tab on a section (the Wanderer's Notebook item opens "backrooms"). @param {string} section */
export function showJournal(section) { nav.journal = section; nav.journalSerial++; nav.journalPending = true; }
