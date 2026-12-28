// The built-in demo documents. Each module in this folder exports {id, title, blurb, build()} where build() returns the
// document JSON (made with ../doc/dsl.js). Listed in the Demos menu and on the start screen; open one by URL with ?demo=<id>.
import {letter} from './letter.js';
import {resume} from './resume.js';
import {report} from './report.js';
import {manuscript} from './manuscript.js';
import {tour} from './tour.js';

/** Demo descriptors in menu order. `icon` is an Iconify name from the bundled set. */
export const DEMOS = [
  {...tour, icon: 'mdi:compass-outline'},
  {...letter, icon: 'mdi:email-outline'},
  {...resume, icon: 'mdi:account-box-outline'},
  {...report, icon: 'mdi:chart-box-outline'},
  {...manuscript, icon: 'mdi:book-open-page-variant-outline'},
];

/**
 * Pure function. The demo with this id, or undefined.
 *
 * @example demoById('report').title // 'Harbour Seal Survey 2026'
 */
export const demoById = id => DEMOS.find(demo => demo.id === id);
