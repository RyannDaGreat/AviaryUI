// Demo: a formal one-page business letter from a neighbourhood association to a city office. All names are made up.
import {doc, b, i, style, smallcaps, br, pa, ol, rule} from '../doc/dsl.js';
import {DEFAULT_PAGE} from '../doc/page.js';

const LETTERHEAD_INK = '#1e3a5f';  // the Classic style set's heading ink
const LETTERHEAD_SIZE = '19pt';
const CONTACT_SIZE = '9.5pt';
const SIGNATURE_GAP_PT = 28;       // room to sign by hand between "Yours sincerely" and the typed name
const BLOCK_GAP_PT = 10;           // space between the letter's blocks: date, address, subject
const COMPACT = {after: 0};        // address lines and the typed signature sit tight
const BODY = {line: 1.3, after: 6};  // a little tighter than Classic so the letter stays on one page
const LETTER_MARGINS = {top: 0.8, right: 1, bottom: 0.8, left: 1};  // inches; short top and bottom margins leave more of the page for the text

/**
 * Near-pure function (no state, but a document builder like the others). Builds the letter.
 *
 * Returns:
 *   object: document JSON for the editor
 *
 * @example build().content.at(-1).type // 'paragraph'
 */
function build() {
  return doc(
    {title: 'Letter to the Streets and Crossings Office', author: 'Hannah Weir', styleSet: 'classic', page: {...DEFAULT_PAGE, margins: LETTER_MARGINS}, header: {left: '', center: '', right: ''}, footer: {left: '', center: '', right: ''}},

    pa({align: 'center', after: 2}, style({color: LETTERHEAD_INK, fontSize: LETTERHEAD_SIZE}, smallcaps('Alder Hill Neighbourhood Association'))),
    pa({align: 'center', after: 0}, style({fontSize: CONTACT_SIZE}, '48 Alder Hill Road, Brindle Falls BF2 4RT  \u00B7  hello@alderhill.example.org  \u00B7  555-0173')),
    rule(),

    pa({after: BLOCK_GAP_PT}, '9 November 2026'),

    pa({after: BLOCK_GAP_PT, line: 1.3}, 'Ms. Renata Okafor', br(), 'Director, Streets and Crossings', br(), 'City of Brindle Falls', br(), '200 Civic Square', br(), 'Brindle Falls BF1 1AA'),

    pa({after: BLOCK_GAP_PT}, b('Re: A signalled crossing at Hollis Road and Tanner Lane')),

    pa(BODY, 'Dear Ms. Okafor,'),

    pa(BODY, 'We write for the 140 households of Alder Hill to ask the city to install a signalled pedestrian crossing at the corner of Hollis Road and Tanner Lane, and to lower the speed limit on the block between that corner and the gate of Tanner Lane Elementary.'),

    pa(BODY, 'About 220 children cross Hollis Road at this corner every school day, and there is no marked crossing. They step out between parked cars with a clear view of roughly 40 metres in either direction, on a road posted at 50 km/h. On three October mornings our volunteers timed the drop-off hour: of 312 vehicles, 190 were going faster than the posted limit. That is 61 percent.'),

    pa(BODY, 'Two near misses were reported to us this autumn. On 17 October a van brushed a girl of seven crossing with her father. She was not hurt. We would rather the city act before a worse morning.'),

    pa({...BODY, after: 4}, 'We ask for three things:'),
    ol(
      'a push-button signalled crossing at Hollis Road and Tanner Lane;',
      'a 30 km/h limit on the school block at drop-off and pick-up times; and',
      'a repainted stop line, and no parking on the west side of the corner, where parked cars hide children from drivers.',
    ),

    pa(BODY, 'Our count sheets and a petition signed by 212 residents are enclosed. We would welcome a visit from one of your engineers; any weekday at 8:15 a.m. we can meet them on the corner. A reply by ', b('4 December'), ' would let us tell our members what to expect before the council\u2019s winter budget meeting, and we are glad to speak to the transport committee.'),

    pa({...BODY, after: 0}, 'Yours sincerely,'),
    pa({...COMPACT, before: SIGNATURE_GAP_PT}, b('Hannah Weir')),
    pa({after: BLOCK_GAP_PT}, 'Chair, Alder Hill Neighbourhood Association'),

    pa({after: 0, line: 1.3}, style({fontSize: CONTACT_SIZE}, i('Enclosures: '), 'traffic count sheets (3 pages); resident petition (212 signatures)')),
    pa({after: 0, line: 1.3}, style({fontSize: CONTACT_SIZE}, i('Copy: '), 'Councillor Marcus Teague, Ward 4')),
  );
}

/** The letter demo: a one-page business letter with a letterhead, a numbered request and a typed signature block. */
export const letter = {
  id: 'letter',
  title: 'Letter to the city',
  blurb: 'A formal one-page business letter: letterhead, dated address block, a numbered request and a signature.',
  build,
};
