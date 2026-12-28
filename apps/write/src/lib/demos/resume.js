// Demo: the resume of an invented civil engineer. Dates sit flush right in borderless two-column tables.
import {doc, b, i, style, smallcaps, link, br, pa, ha, title, subtitle, ul, table} from '../doc/dsl.js';
import {DEFAULT_PAGE} from '../doc/page.js';

const ACCENT = '#0d7a5f';  // the Crisp style set's accent, used on section headings only
const RESUME_MARGINS = {top: 0.6, right: 0.8, bottom: 0.6, left: 0.8};  // inches; narrower than the default so a full career fits on a page
const TEXT_WIDTH_PX = (DEFAULT_PAGE.width - RESUME_MARGINS.left - RESUME_MARGINS.right) * 96;  // 96 CSS px per inch
const DATE_COLUMN_PX = 150;     // wide enough for "2013 \u2013 2016" in the body size
const PROJECT_COLUMN_PX = 140;  // fits "Construction value" in the header row
const LABEL_COLUMN_PX = 110;    // wide enough for the longest skill label
const SECTION_SPACING = {before: 12, after: 3};
const CONTACT_SIZE = '9.5pt';
const NOTE_GAP_PT = 2;

/**
 * Pure function. Sets fixed column widths on every cell of a table made by dsl.js `table`.
 *
 * Args:
 *   tableNode (object): a table node
 *   widths (number[]): width of each column in CSS px
 *
 * Returns:
 *   object: the same table with a colwidth on every cell
 *
 * @example withColumnWidths(table([['a', 'b']], {header: false}), [100, 50]).content[0].content[1].attrs.colwidth // [50]
 */
const withColumnWidths = (tableNode, widths) => ({
  ...tableNode,
  content: tableNode.content.map(row => ({...row, content: row.content.map((cell, column) => ({...cell, attrs: {...cell.attrs, colwidth: [widths[column]]}}))})),
});

/**
 * Pure function. One line of the resume: what on the left, a date range flush right. A borderless table.
 *
 * Args:
 *   left (Array): inline content for the left cell (use br() for a second line)
 *   dates (string): e.g. '2021 \u2013 present'
 *
 * Returns:
 *   object: table node with one row and two columns
 *
 * @example datedRow([b('Engineer')], '2020 \u2013 2022').type // 'table'
 */
const datedRow = (left, dates) =>
  withColumnWidths(table([[left, dates]], {header: false, tstyle: 'striped', align: [null, 'right']}), [TEXT_WIDTH_PX - DATE_COLUMN_PX, DATE_COLUMN_PX]);

/**
 * Pure function. A job: bold title, organisation on a second line, dates flush right, then its bullet points.
 *
 * Returns:
 *   object[]: [dated header table, bullet list]
 *
 * @example job('Engineer', 'Acme Civil', '2020 \u2013 2022', ['Built a bridge']).length // 2
 */
const job = (role, organisation, dates, bullets) => [
  datedRow([b(role), br(), i(organisation)], dates),
  ul(...bullets),
];

/**
 * Pure function. A section heading in small capitals and the accent colour.
 *
 * @example sectionHeading('Experience').attrs.level // 3
 */
const sectionHeading = text => ha(3, SECTION_SPACING, style({color: ACCENT}, smallcaps(text)));

/** Selected projects: header row, then [project, construction value, year finished]. */
const PROJECTS = [
  ['Project', 'Construction value', 'Finished'],
  ['Millrace Street storm sewer, 1.8 km', '$6.2 million', '2023'],
  ['Tanner Lane culvert replacement', '$1.4 million', '2022'],
  ['Eastgate detention pond', '$3.1 million', '2024'],
  ['Brindle River bank repair', '$2.6 million', '2025'],
  ['Lower Mill Road flood wall', '$4.8 million', '2026'],
];

/** Skills, one row per kind: [label, items]. */
const SKILLS = [
  ['Design', 'Stormwater and culvert design, hydraulic modelling, flood mapping, erosion control'],
  ['Delivery', 'Project budgets, tender documents, site inspection, public meetings'],
  ['Tools', 'Survey and drafting software, spreadsheet models, GIS mapping, Python'],
  ['Languages', 'English (native), Swedish (conversational)'],
];

/**
 * Near-pure function (document builder). Builds the resume.
 *
 * Returns:
 *   object: document JSON for the editor
 *
 * @example build().attrs.styleSet // 'crisp'
 */
function build() {
  const skillRows = SKILLS.map(([label, items]) => [[b(label)], items]);
  const skills = withColumnWidths(table(skillRows, {header: false, tstyle: 'plain'}), [LABEL_COLUMN_PX, TEXT_WIDTH_PX - LABEL_COLUMN_PX]);
  return doc(
    {
      title: 'Resume: Maya Lindqvist', author: 'Maya Lindqvist', styleSet: 'crisp', page: {...DEFAULT_PAGE, margins: RESUME_MARGINS},
      header: {left: '', center: '', right: ''}, footer: {left: '', center: '', right: ''},
    },
    title('Maya Lindqvist'),
    subtitle('Civil engineer: stormwater and flood protection'),
    pa({after: 0}, style({fontSize: CONTACT_SIZE}, 'Brindle Falls  \u00B7  ', link('mailto:maya.lindqvist@example.org', 'maya.lindqvist@example.org'), '  \u00B7  555-0128  \u00B7  Professional Engineer, licensed since 2017')),

    sectionHeading('Profile'),
    pa({after: 0}, 'Engineer with thirteen years of drainage and flood work for towns and counties. I take a project from the first site walk through design, tender and construction, and I am happiest when the pipe I drew is in the ground, on budget, and nobody notices it.'),

    sectionHeading('Skills'),
    skills,

    sectionHeading('Experience'),
    ...job('Senior Project Engineer', 'Harlan & Voss Engineering, Brindle Falls', '2021 \u2013 present', [
      'Lead design on 11 stormwater projects with a combined construction value of $38 million, including the Millrace Street storm sewer and the Tanner Lane culvert.',
      'Cut the redesign cycle for culvert replacements from 14 weeks to 9 by moving the office to standard drawing templates and one shared review checklist.',
      'Manage four engineers and two drafters; coach two junior engineers toward their licences.',
    ]),
    ...job('Project Engineer', 'Marrow County Public Works', '2016 \u2013 2021', [
      'Designed and supervised 6 km of new storm sewer and the replacement of 23 failing culverts, finishing 8 of 9 projects within budget.',
      'Wrote the county\u2019s culvert inspection guide, used on 400 culverts each spring.',
      'Presented plans at 30 public meetings, and rewrote our notice letters after residents told us they could not follow them.',
    ]),
    ...job('Engineer in Training', 'Delmar Civil Group, Port Aldous', '2013 \u2013 2016', [
      'Drew grading and drainage plans for school and housing sites; surveyed in the field for two seasons before moving to the design desk.',
      'Built the spreadsheet model the office still uses to size detention ponds.',
    ]),

    sectionHeading('Selected projects'),
    withColumnWidths(table(PROJECTS, {tstyle: 'striped', align: [null, 'right', 'right']}), [TEXT_WIDTH_PX - 2 * PROJECT_COLUMN_PX, PROJECT_COLUMN_PX, PROJECT_COLUMN_PX]),

    sectionHeading('Education'),
    datedRow([b('BSc, Civil Engineering'), br(), i('University of the Northern Lakes')], '2009 \u2013 2013'),
    pa({before: NOTE_GAP_PT, after: 0}, 'Capstone project: a flood-warning design for a river town of 4,000 people. Awarded the department\u2019s design prize.'),

    sectionHeading('Community'),
    datedRow([b('Volunteer sampler'), ', Brindle River Watch'], '2018 \u2013 present'),
    pa({before: NOTE_GAP_PT, after: 0}, 'Take monthly water samples at four stations and help present the results to the town each spring.'),
  );
}

/** The resume demo: a name block, contact line, dated experience with flush-right dates, and a skills table. */
export const resume = {
  id: 'resume',
  title: 'Resume',
  blurb: 'A two-page resume with a name block, a contact line, dates flush right and a skills table.',
  build,
};
