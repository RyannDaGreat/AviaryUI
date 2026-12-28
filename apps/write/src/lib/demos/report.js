// Demo: "Harbour Seal Survey 2026", an invented field survey report. The tables, the charts and the numbers quoted in the
// text all come from the constants below, so they cannot disagree; checkData() throws if the constants contradict each other.
import {doc, b, i, style, smallcaps, fn, h, ha, p, pa, title, subtitle, caption, quote, ul, ol, table, picture, toc, pageBreak} from '../doc/dsl.js';

// ---------- The data ----------

/** Peak count at each haul-out in the two latest seasons, and pups counted at the 2026 peak. */
const SITES = [
  {name: 'Gull Rock', y2025: 212, y2026: 238, pups: 41},
  {name: 'Pelham Bar', y2025: 164, y2026: 171, pups: 33},
  {name: 'North Skerry', y2025: 97, y2026: 84, pups: 12},
  {name: 'Corran Sands', y2025: 138, y2026: 156, pups: 26},
  {name: 'Eel Creek Mouth', y2025: 61, y2026: 73, pups: 17},
  {name: 'Maddock Ledge', y2025: 42, y2026: 37, pups: 8},
];

/** Season index (the sum of the six site peaks) for each year of the survey: [year, index]. */
const ANNUAL = [[2017, 540], [2018, 566], [2019, 598], [2020, 585], [2021, 612], [2022, 645], [2023, 668], [2024, 691], [2025, 714], [2026, 759]];

/** Survey days by month in 2026: seals counted on one day are totalled over all six sites. */
const MONTHS = [
  {month: 'June', surveys: 2, mean: 498, highest: 521},
  {month: 'July', surveys: 4, mean: 604, highest: 652},
  {month: 'August', surveys: 4, mean: 702, highest: 731},
];

/** Disturbance events in 2026 by source: [source, count]. */
const DISTURBANCE = [['People walking with dogs', 14], ['Kayaks and paddleboards', 9], ['Powered boats', 6], ['Drones', 2]];

const PUPS_2025 = 121;
const PUPS_2026 = 137;
const MINUS = '\u2212';

// ---------- Pure helpers for numbers ----------

/**
 * Pure function. Sum of a field over the sites.
 *
 * @example total('y2026') // 759
 */
const total = field => SITES.reduce((sum, site) => sum + site[field], 0);

/**
 * Pure function. Percentage change from `before` to `now`.
 *
 * @example percentChange(110, 100) // 10
 */
const percentChange = (now, before) => (now - before) / before * 100;

/**
 * Pure function. A signed number for a table: a real minus sign for losses.
 *
 * @example signed(26) // '+26'
 * @example signed(-13.4, 1, '%') // '\u221213.4%'
 */
const signed = (value, digits = 0, unit = '') => `${value < 0 ? MINUS : '+'}${Math.abs(value).toFixed(digits)}${unit}`;

/**
 * Pure function. The year-on-year change for a site.
 *
 * @example siteChange('Gull Rock') // {diff: 26, percent: 12.26...}
 */
const siteChange = name => {
  const site = SITES.find(entry => entry.name === name);
  return {diff: site.y2026 - site.y2025, percent: percentChange(site.y2026, site.y2025)};
};

/** Command (throws). Stops the build when the constants above contradict one another. */
function checkData() {
  const expect = (what, actual, wanted) => { if (actual !== wanted) throw new Error(`Report data mismatch: ${what} is ${actual}, expected ${wanted}`); };
  expect('2025 site peaks vs annual index', total('y2025'), ANNUAL.find(([year]) => year === 2025)[1]);
  expect('2026 site peaks vs annual index', total('y2026'), ANNUAL.at(-1)[1]);
  expect('2026 pups by site vs pup total', total('pups'), PUPS_2026);
  expect('survey days vs months', MONTHS.reduce((sum, month) => sum + month.surveys, 0), 10);
  expect('highest day vs annual index', Math.max(...MONTHS.map(month => month.highest)) <= total('y2026'), true);
  expect('disturbance events', DISTURBANCE.reduce((sum, [, count]) => sum + count, 0), 31);
}

// ---------- Chart drawing ----------

const CHART = {width: 560, height: 276, top: 38, right: 24, bottom: 50, left: 56, fontSize: 11, valueSize: 10, lineHeight: 13};
const CHART_FONT = 'Helvetica, Arial, sans-serif';  // an image cannot load the page's bundled fonts, so charts use a system sans
const PALETTE = {ink: '#20242a', muted: '#5b6670', grid: '#dbe3e6', current: '#0f7c8c', previous: '#a9d5da', deep: '#0f4c5c', warm: '#d98b3a'};  // the Report style set's teals, plus one warm accent
const BAR_GROUP_FILL = 0.72;   // share of each category's width taken by its bars
const BAR_GAP = 2;             // px between the bars of one group
const LABEL_MAX_CHARS = 11;    // site names longer than this wrap onto two lines under their bars
const LEGEND_SWATCH = 11;
const POINT_RADIUS = 4;
const LINE_WIDTH = 2.5;
const AREA_OPACITY = 0.12;
const LINE_INSET = 18;         // px between the axis and the first and last points, so their labels stay inside the plot
const VALUE_OFFSET = 9;        // px between a point or bar and its value label
const TICK_LABEL_GAP = 8;

/**
 * Pure function. Linear map from a domain to a range.
 *
 * @example linear([0, 10], [100, 0])(5) // 50
 */
const linear = ([domainStart, domainEnd], [rangeStart, rangeEnd]) => value => rangeStart + (value - domainStart) / (domainEnd - domainStart) * (rangeEnd - rangeStart);

/**
 * Pure function. Evenly spaced axis ticks, both ends included.
 *
 * @example ticks(0, 100, 50) // [0, 50, 100]
 */
const ticks = (from, to, step) => Array.from({length: Math.floor((to - from) / step) + 1}, (_, index) => from + index * step);

/**
 * Pure function. Escapes text for use inside SVG.
 *
 * @example xml('Eel & Creek') // 'Eel &amp; Creek'
 */
const xml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Pure function. Breaks a label in two at the space nearest its middle when it is longer than `LABEL_MAX_CHARS`.
 *
 * @example splitLabel('Eel Creek Mouth') // ['Eel Creek', 'Mouth']
 * @example splitLabel('Gull Rock') // ['Gull Rock']
 */
const splitLabel = label => {
  if (label.length <= LABEL_MAX_CHARS) return [label];
  const spaces = [...label].flatMap((letter, index) => letter === ' ' ? [index] : []);
  const cut = spaces.reduce((best, index) => Math.abs(index - label.length / 2) < Math.abs(best - label.length / 2) ? index : best);
  return [label.slice(0, cut), label.slice(cut + 1)];
};

/**
 * Pure function. One SVG text element.
 *
 * @example svgText(10, 20, 'Hi') // '<text x="10" y="20" ...>Hi</text>'
 */
const svgText = (x, y, content, {anchor = 'middle', size = CHART.fontSize, fill = PALETTE.muted, weight = 'normal', transform = ''} = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}"${transform && ` transform="${transform}"`}>${xml(content)}</text>`;

/**
 * Pure function. The plot rectangle inside the chart margins, in SVG px.
 *
 * @example plotBox().width // 480
 */
const plotBox = () => ({left: CHART.left, right: CHART.width - CHART.right, top: CHART.top, bottom: CHART.height - CHART.bottom, width: CHART.width - CHART.left - CHART.right});

/**
 * Pure function. Horizontal gridlines with tick labels on the left, and the rotated axis title.
 *
 * Args:
 *   yScale (function): value to SVG y
 *   tickValues (number[]): values to mark
 *   title (string): axis title
 *
 * Returns:
 *   string: SVG markup
 */
function yAxisSvg(yScale, tickValues, title) {
  const plot = plotBox();
  const lines = tickValues.map(value => `<line x1="${plot.left}" x2="${plot.right}" y1="${yScale(value)}" y2="${yScale(value)}" stroke="${PALETTE.grid}" stroke-width="1"/>`
    + svgText(plot.left - TICK_LABEL_GAP, yScale(value) + CHART.fontSize / 3, value, {anchor: 'end'}));
  const middle = (plot.top + plot.bottom) / 2;
  const axisTitle = svgText(0, 0, title, {transform: `translate(${CHART.fontSize + 2} ${middle}) rotate(-90)`});
  return lines.join('') + axisTitle + `<line x1="${plot.left}" x2="${plot.right}" y1="${plot.bottom}" y2="${plot.bottom}" stroke="${PALETTE.muted}" stroke-width="1"/>`;
}

/**
 * Pure function. Wraps chart content in a complete SVG document with a white background.
 *
 * @example svgDocument('').startsWith('<svg xmlns=')
 */
const svgDocument = content =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CHART.width} ${CHART.height}" font-family="${CHART_FONT}"><rect width="${CHART.width}" height="${CHART.height}" fill="#ffffff"/>${content}</svg>`;

/**
 * Pure function. A grouped bar chart as SVG markup: one group per category, one bar per series, value labels on top.
 *
 * Args:
 *   categories (string[]): group labels along the x axis
 *   series ({name, color, values}[]): one entry per bar in a group; values align with categories
 *   yMax (number): top of the y axis
 *   yStep (number): distance between gridlines
 *   yTitle (string): y axis title
 *
 * Returns:
 *   string: complete <svg> markup, 560 x 276 viewBox
 */
function barChartSvg({categories, series, yMax, yStep, yTitle}) {
  const plot = plotBox();
  const yScale = linear([0, yMax], [plot.bottom, plot.top]);
  const groupWidth = plot.width / categories.length;
  const barWidth = groupWidth * BAR_GROUP_FILL / series.length;
  const bars = categories.flatMap((category, c) => series.map((entry, k) => {
    const x = plot.left + c * groupWidth + (groupWidth - barWidth * series.length) / 2 + k * barWidth;
    const value = entry.values[c];
    return `<rect x="${x + BAR_GAP / 2}" y="${yScale(value)}" width="${barWidth - BAR_GAP}" height="${plot.bottom - yScale(value)}" fill="${entry.color}"/>`
      + svgText(x + barWidth / 2, yScale(value) - VALUE_OFFSET / 2, value, {size: CHART.valueSize, fill: PALETTE.ink});
  }));
  const labels = categories.map((category, c) => splitLabel(category).map((line, row) =>
    svgText(plot.left + (c + 0.5) * groupWidth, plot.bottom + CHART.lineHeight + row * CHART.lineHeight, line, {fill: PALETTE.ink})).join(''));
  const legend = series.map((entry, k) => {
    const x = plot.left + k * (CHART.width / 4);
    return `<rect x="${x}" y="${CHART.top / 2 - LEGEND_SWATCH / 2}" width="${LEGEND_SWATCH}" height="${LEGEND_SWATCH}" fill="${entry.color}"/>`
      + svgText(x + LEGEND_SWATCH + 6, CHART.top / 2 + CHART.fontSize / 3, entry.name, {anchor: 'start', fill: PALETTE.ink});
  });
  return svgDocument(yAxisSvg(yScale, ticks(0, yMax, yStep), yTitle) + bars.join('') + labels.join('') + legend.join(''));
}

/**
 * Pure function. A line chart as SVG markup: one point per label, a shaded area, a value label on every point, and the
 * final point drawn in the warm accent colour.
 *
 * Args:
 *   labels (string[]): x axis labels, one per point
 *   values (number[]): the series
 *   yMin, yMax, yStep (number): y axis range and gridline spacing (the axis does not start at zero; the title says so)
 *   yTitle (string): y axis title
 *
 * Returns:
 *   string: complete <svg> markup, 560 x 276 viewBox
 */
function lineChartSvg({labels, values, yMin, yMax, yStep, yTitle}) {
  const plot = plotBox();
  const yScale = linear([yMin, yMax], [plot.bottom, plot.top]);
  const xScale = linear([0, values.length - 1], [plot.left + LINE_INSET, plot.right - LINE_INSET]);
  const points = values.map((value, index) => [xScale(index), yScale(value)]);
  const path = points.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `<polygon points="${plot.left + LINE_INSET},${plot.bottom} ${path} ${plot.right - LINE_INSET},${plot.bottom}" fill="${PALETTE.current}" fill-opacity="${AREA_OPACITY}"/>`;
  const line = `<polyline points="${path}" fill="none" stroke="${PALETTE.current}" stroke-width="${LINE_WIDTH}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const dots = points.map(([x, y], index) => {
    const last = index === points.length - 1;
    return `<circle cx="${x}" cy="${y}" r="${POINT_RADIUS}" fill="${last ? PALETTE.warm : '#ffffff'}" stroke="${last ? PALETTE.warm : PALETTE.current}" stroke-width="${LINE_WIDTH - 0.5}"/>`
      + svgText(x, y - VALUE_OFFSET - POINT_RADIUS / 2, values[index], {size: CHART.valueSize, fill: last ? PALETTE.ink : PALETTE.muted, weight: last ? 'bold' : 'normal'});
  });
  const xLabels = labels.map((label, index) => svgText(points[index][0], plot.bottom + CHART.lineHeight + POINT_RADIUS, label, {fill: PALETTE.ink}));
  return svgDocument(yAxisSvg(yScale, ticks(yMin, yMax, yStep), yTitle) + area + line + dots.join('') + xLabels.join(''));
}

// ---------- Tables ----------

/**
 * Pure function. A table style used for every table in the report: striped rows, numbers flush right.
 *
 * @example reportTable([['A', 'B'], ['x', '1']], 1).attrs.tstyle // 'striped'
 */
const reportTable = (rows, numericColumns) => table(rows, {tstyle: 'striped', align: Array.from({length: rows[0].length}, (_, column) => column >= rows[0].length - numericColumns ? 'right' : null)});

/**
 * Pure function. Bold cells for a totals row.
 *
 * @example boldRow(['All', '10']) // [[bold 'All'], [bold '10']]
 */
const boldRow = cells => cells.map(cell => b(cell));

const effortTable = () => {
  const surveys = MONTHS.reduce((sum, month) => sum + month.surveys, 0);
  const mean = MONTHS.reduce((sum, month) => sum + month.surveys * month.mean, 0) / surveys;
  const highest = Math.max(...MONTHS.map(month => month.highest));
  return reportTable([
    ['Month', 'Surveys', 'Mean total count', 'Highest total count'],
    ...MONTHS.map(month => [month.month, String(month.surveys), String(month.mean), String(month.highest)]),
    boldRow(['Season', String(surveys), String(Math.round(mean)), String(highest)]),
  ], 3);
};

const siteTable = () => reportTable([
  ['Haul-out', '2025', '2026', 'Change', 'Change (%)'],
  ...SITES.map(site => [site.name, String(site.y2025), String(site.y2026), signed(site.y2026 - site.y2025), signed(percentChange(site.y2026, site.y2025), 1, '%')]),
  boldRow(['All six sites', String(total('y2025')), String(total('y2026')), signed(total('y2026') - total('y2025')), signed(percentChange(total('y2026'), total('y2025')), 1, '%')]),
], 4);

const annualTable = () => reportTable([
  ['Year', 'Season index', 'Change on previous year (%)'],
  ...ANNUAL.map(([year, index], position) => [String(year), String(index), position ? signed(percentChange(index, ANNUAL[position - 1][1]), 1, '%') : '\u2013']),
], 2);

// ---------- The document ----------

const ACCENT = '#0f7c8c';
const FIGURE_WIDTH_PX = 500;
const COVER_TOP_SPACE_PT = 170;
const COVER_BLOCK_SPACE_PT = 90;
const TOC_DEPTH = 3;
const TABLE_CAPTION_SPACING = {after: 4};

/**
 * Near-pure function (footnote ids come from a counter in dsl.js). Builds the report.
 *
 * Returns:
 *   object: document JSON for the editor
 *
 * @example build().attrs.differentFirst // true
 */
function build() {
  checkData();
  const index = total('y2026'), previous = total('y2025'), rise = index - previous, risePercent = percentChange(index, previous);
  const first = ANNUAL[0][1], growthPercent = percentChange(index, first), yearlyPercent = (Math.pow(index / first, 1 / (ANNUAL.length - 1)) - 1) * 100;
  const steps = ANNUAL.slice(1).map(([, value], position) => percentChange(value, ANNUAL[position][1]));
  const risingSteps = steps.filter(step => step > 0).length;
  const secondBiggest = [...steps].sort((a, c) => c - a)[1];
  const pups = total('pups'), pupShare = pups / index * 100, pupShare2025 = PUPS_2025 / previous * 100;
  const eel = siteChange('Eel Creek Mouth'), gull = siteChange('Gull Rock'), north = siteChange('North Skerry'), maddock = siteChange('Maddock Ledge');
  const sorted = [...SITES].sort((a, c) => c.y2026 - a.y2026);
  const events = DISTURBANCE.reduce((sum, [, count]) => sum + count, 0);

  const barChart = barChartSvg({
    categories: SITES.map(site => site.name), yMax: 250, yStep: 50, yTitle: 'Highest count (seals)',
    series: [{name: '2025', color: PALETTE.previous, values: SITES.map(site => site.y2025)}, {name: '2026', color: PALETTE.current, values: SITES.map(site => site.y2026)}],
  });
  const lineChart = lineChartSvg({labels: ANNUAL.map(([year]) => String(year)), values: ANNUAL.map(([, value]) => value), yMin: 400, yMax: 800, yStep: 100, yTitle: 'Season index (axis starts at 400)'});

  return doc(
    {
      title: 'Harbour Seal Survey 2026', author: 'Calder Sound Field Station', styleSet: 'report', differentFirst: true,
      header: {left: '{title}', center: '', right: 'Calder Sound Field Station'},
      footer: {left: '', center: '', right: 'Page {page} of {pages}'},
    },

    // Cover
    pa({before: COVER_TOP_SPACE_PT, after: 6}, style({color: ACCENT}, smallcaps('Calder Sound Field Station  \u00B7  Annual survey report'))),
    title('Harbour Seal Survey 2026'),
    subtitle('Counts of harbour seals at six haul-outs in Calder Sound'),
    pa({before: COVER_BLOCK_SPACE_PT, after: 2}, b('Prepared by')),
    pa({after: 0}, 'Dr. Ingrid Halvorsen, survey lead'),
    pa({after: 0}, 'Tomas Reilly, field coordinator'),
    pa({after: 0}, 'Amara Nwosu, volunteer organiser'),
    pa({before: 24, after: 2}, b('Issued')),
    pa({after: 0}, 'December 2026. Survey season: 6 June to 29 August 2026.'),
    pa({before: 24, after: 0}, i('Report CSF-2026-01. Counts by Calder Sound Seal Watch volunteers and station staff.')),
    pageBreak(),

    // Contents and summary
    toc('Contents', TOC_DEPTH),

    ha(1, {pageBreak: true}, '1. Summary'),
    p(`Between 6 June and 29 August 2026 the Calder Sound Field Station made ten low-tide counts of harbour seals`, fn('Phoca vitulina. The same animal is also called the common seal.'), ' at six haul-outs', fn('A haul-out is a place where seals leave the water to rest, nurse their pups and moult.'), ` in the sound. The season index, which adds up the highest count at each site, was ${index} seals. That is ${rise} more than in 2025, a rise of ${risePercent.toFixed(1)} percent, and the biggest one-year rise since the survey began in 2017.`),
    p('The main findings are these:'),
    ul(
      `Four of the six sites gained seals. Gull Rock gained the most in numbers (${signed(gull.diff)}) and Eel Creek Mouth the most in proportion (${signed(eel.percent, 1)}%).`,
      `North Skerry (${signed(north.percent, 1)}%) and Maddock Ledge (${signed(maddock.percent, 1)}%) lost seals. Both sites had kayak or boat disturbance during the season.`,
      `We counted ${pups} pups at the peak, ${Math.round(pupShare)} percent of the index, up from ${PUPS_2025} (${Math.round(pupShare2025)} percent) in 2025.`,
      `The August moult drew the biggest crowds. The highest total on any single day was ${Math.max(...MONTHS.map(month => month.highest))}, on 15 August.`,
      `We logged ${events} disturbance events, most of them people with dogs, kayaks and small boats.`,
    ),
    p('Section 3 describes how we counted, section 4 gives the results, and section 5 says what they do and do not tell us. Section 6 makes four recommendations. The most urgent is a marked quiet zone around North Skerry before the 2027 pupping season.'),

    // 2 Background
    h(1, '2. Background and aims'),
    h(2, '2.1 The sound and its seals'),
    p('Calder Sound is a tidal inlet about 14 km long on the east coast. At low water it uncovers sandbanks, rock ledges and the mouths of three small rivers, and harbour seals haul out on these to rest. Pups are born on the banks in June and July and can swim within hours. In August the adults moult. They spend more time out of the water while their new coats grow, which is why the sound is busiest in late summer.'),
    p('The sound lies inside a working harbour. Ferries, sailing dinghies, fishing boats and kayaks share the channel, and a footpath along the south shore brings walkers and dogs within sight of two of the sites. The seals have lived with this traffic for as long as anyone remembers. The question is how much more it can take.'),
    h(2, '2.2 Why we count'),
    p('A count is a blunt tool, but it is cheap enough to repeat every year, and a long series is the best early warning there is. If the seals begin to leave a site, the numbers show it before anyone notices an empty bank. The harbour authority, the county council and the two sailing clubs use our figures when they plan moorings, dredging and summer events, so the counts have to be careful and the method has to stay the same from year to year.'),
    p('The 2026 survey had three aims: to continue the ten-year series with the same method and effort, to count pups at every site, and to log every disturbance we saw, whatever its cause.'),

    // 3 Methods
    h(1, '3. Methods'),
    h(2, '3.1 Survey sites'),
    p('We count at six haul-outs. Gull Rock is a rock shelf at the mouth of the sound and the largest site. Pelham Bar is a sandbank on the south shore, reached on foot from the Pelham footpath at low tide. North Skerry is a low island and reef on the north shore, beside the kayak route from the Cove Road slipway. Corran Sands is a stretch of sand flats next to the village car park. Eel Creek Mouth is mud and shingle where Eel Creek meets the sound. Maddock Ledge is a rock ledge beside the Maddock causeway and the boat channel.'),
    h(2, '3.2 Count procedure'),
    h(3, '3.2.1 Timing'),
    p('Counts start 90 minutes before low water and end 90 minutes after, because that is when the banks are clear and the seals are out.', fn('Tide times are from the harbour authority\u2019s predictions for Calder Quay. Low water at the six sites follows the Quay by up to 25 minutes, so each team works from its own site\u2019s time.'), ' Each site has a team of two observers, drawn from three station staff and 21 volunteers, and all six sites are counted on the same day. We count only in good conditions: wind below force 4, visibility over 2 km and no heavy swell. Two planned surveys, on 27 June and 22 August, were cancelled for fog and swell and were not made up.'),
    h(3, '3.2.2 Counting'),
    p('Observers count every seal that is out of the water, in groups of ten, with binoculars and a telescope. Pups are counted separately; they are smaller and stay close to an adult.', fn('The station\u2019s protocol (version 3, revised in 2019) fixes the observer positions at each site and the rule for telling a pup from a small adult. Copies are kept at the field station.'), ' The two observers count independently and compare totals. If the totals differ by more than five percent they count again. The highest count of the season at each site is that site\u2019s peak, and the season index is the sum of the six peaks.', fn('The index adds peaks that fell on different days, so it is higher than any single day\u2019s total. We use it because it does not depend on guessing what share of the seals were in the water at any one moment.')),
    h(2, '3.3 Effort'),
    p('Table 1 shows the effort by month and the totals counted on each survey day. The monthly means rise through the summer, as pups are born and then the adults come out to moult.'),
    pa({pstyle: 'caption', ...TABLE_CAPTION_SPACING}, i('Table 1. '), 'Survey days and total counts by month, 2026. A total is the number of seals counted on one day at all six sites.'),
    effortTable(),

    // 4 Results
    h(1, '4. Results'),
    h(2, '4.1 Counts by site'),
    p(`Table 2 and Figure 1 give each site\u2019s peak count in 2025 and 2026. ${sorted[0].name} was again the largest haul-out, with ${sorted[0].y2026} seals, followed by ${sorted[1].name} with ${sorted[1].y2026} and ${sorted[2].name} with ${sorted[2].y2026}. Four sites gained: Gull Rock (${signed(gull.diff)}), Corran Sands (${signed(siteChange('Corran Sands').diff)}), Eel Creek Mouth (${signed(eel.diff)}) and Pelham Bar (${signed(siteChange('Pelham Bar').diff)}). Eel Creek Mouth had the largest gain in proportion, ${eel.percent.toFixed(1)} percent, from the second smallest base. North Skerry fell by ${Math.abs(north.diff)} and Maddock Ledge by ${Math.abs(maddock.diff)}.`),
    pa({pstyle: 'caption', ...TABLE_CAPTION_SPACING}, i('Table 2. '), 'Highest count at each haul-out, 2025 and 2026. The 2026 column is the data in Figure 1.'),
    siteTable(),
    picture(barChart, {width: FIGURE_WIDTH_PX, alt: 'Grouped bar chart of the highest count at each of six haul-outs in 2025 and 2026'}),
    caption(i('Figure 1. '), 'Highest count at each haul-out in 2025 (light) and 2026 (dark). Gull Rock is the largest site; North Skerry and Maddock Ledge are the two that fell.'),

    h(2, '4.2 Ten years of counts'),
    p(`Table 3 and Figure 2 put 2026 in context. The index has risen in ${risingSteps} of the ${steps.length} year-to-year steps. The one fall, in 2020, came when a storm closed the Maddock causeway in July and we made only seven counts.`, fn('The 2020 index may be low because the season was cut short.'), ` Over the whole series the index is up ${Math.round(growthPercent)} percent, about ${yearlyPercent.toFixed(1)} percent a year. The rise of ${risePercent.toFixed(1)} percent in 2026 is the largest single step; the next largest was ${secondBiggest.toFixed(1)} percent.`),
    pa({pstyle: 'caption', ...TABLE_CAPTION_SPACING}, i('Table 3. '), 'Season index by year and its change on the year before.'),
    annualTable(),
    picture(lineChart, {width: FIGURE_WIDTH_PX, alt: 'Line chart of the season index of harbour seals from 2017 to 2026, rising from 540 to 759'}),
    caption(i('Figure 2. '), `Season index, 2017 to 2026. The final point (2026, ${index}) is the sum of the 2026 column in Table 2.`),

    h(2, '4.3 Pups'),
    p(`We counted ${pups} pups at the peak, ${Math.round(pupShare)} percent of the index. In 2025 the figure was ${PUPS_2025}, or ${Math.round(pupShare2025)} percent. Pups were seen at all six sites. Gull Rock (${SITES[0].pups}) and Pelham Bar (${SITES[1].pups}) held just over half of them, and Corran Sands had ${SITES[3].pups}. North Skerry, where the adult count fell, had ${SITES[2].pups} pups, and Maddock Ledge had ${SITES[5].pups}.`),

    h(2, '4.4 Disturbance'),
    p(`We logged ${events} disturbance events. Each was a time when seals looked up, shuffled toward the water or left the bank because of something people did. They fell into four groups:`),
    ul(
      '14 people walking with dogs, at Pelham Bar (8) and Corran Sands (6);',
      '9 kayaks and paddleboards, at North Skerry (7) and Maddock Ledge (2);',
      '6 powered boats, at Maddock Ledge (4) and Gull Rock (2);',
      [p('2 drones, both at Eel Creek Mouth.', fn('The survey team did not fly drones. Both flights were by members of the public.'))],
    ),
    h(3, '4.4.1 On foot'),
    p('Dogs off the lead caused the longest disturbances. At Corran Sands on 11 July a spaniel ran onto the flats and all 60 seals on the bank were in the water within two minutes. The village car park is 80 m from the bank, and there is no sign asking people to keep dogs on a lead.'),
    h(3, '4.4.2 On the water'),
    p('Kayaks and paddleboards came close to North Skerry seven times, nearly always from the Cove Road slipway, where the most popular paddling route begins. In five of those seven events the seals went into the water. Powered boats caused six events, four of them at Maddock Ledge, where the boat channel runs within 30 m of the ledge.'),

    // 5 Discussion
    h(1, '5. Discussion'),
    h(2, '5.1 What changed in 2026'),
    p('Taken together, the gains at four sites and the losses at two make a good year for the sound as a whole. We did not measure food supply or water temperature, and we have no counts from neighbouring sounds, so we cannot say why the index rose. A calm summer probably helped: only two surveys were lost to weather and no storm closed a site. The pup count suggests the seals are breeding well, though pups born now will not add to the breeding population for three to five years.'),
    p('The August crowd was the clearest thing we saw all summer. Our Gull Rock observer wrote this in the log on the peak day:'),
    quote(
      p('Tide off the ledge at 06:40 and the first seals were hauling out before the weed had drained. By eight the whole south face was grey with them, pups tucked in against the adults, and the noise carried across to the boat. We counted twice. Both counts agreed within four.'),
      p('Amara Nwosu, Gull Rock log, 15 August 2026'),
    ),
    p(`The two sites that lost seals both had kayak or boat disturbance. North Skerry had seven events and Maddock Ledge six, together ${7 + 6} of the ${events}. Pelham Bar logged more events than either (8) and its count still rose, so disturbance alone does not explain the pattern. It is the one cause we can do something about, which is why the recommendations start with it.`),
    h(2, '5.2 Limits of the data'),
    p('A count is the number of seals we could see, not the number that live in the sound. Some seals are always in the water, and the share that is out changes with the tide, the weather and the time of year. A fuller estimate would need a correction for the animals in the water, and that needs tagged seals, which the station does not have.', fn('Counts of this kind are best read as a minimum. Their value is in the comparison from year to year, not in the absolute number.'), ' We deal with the problem by keeping the method the same every year, so the index can be compared with itself. It should not be read as a head count.'),
    p('Three other limits matter. The index adds peaks from different days, so it is higher than any single day\u2019s total. Two observers can disagree, and the five percent rule only catches large gaps. And we logged disturbance for one season only, so the link between events and counts rests on a handful of sites and a handful of events.'),

    // 6 Recommendations
    h(1, '6. Recommendations'),
    p('We ask the harbour authority and the county council, with the two sailing clubs, to take these steps before the 2027 season:'),
    ol(
      'Mark a quiet zone of 100 m around North Skerry from 1 June to 31 August, with buoys on the water and a sign at the Cove Road slipway.',
      'Ask the sailing clubs and the kayak hire firms to tell every paddler to keep at least 100 m from any seal on the bank, and to turn back, not pass through, when seals are hauled out in the channel.',
      'Put signs asking for dogs on leads at the Pelham footpath and the Corran Sands car park.',
      'Repeat the survey in 2027 with the same ten counts, and add two counts in late May to catch the first pups.',
    ),

    // 7 Acknowledgements
    h(1, '7. Acknowledgements'),
    p('Station staff and 21 volunteers of Calder Sound Seal Watch gave about 360 observer-hours to this survey. We thank the harbour authority for its tide predictions and for the use of the Cove Road slipway, and the ferry crew at Maddock for giving our survey boat a berth.'),
  );
}

/** The report demo: a multi-page field survey report with a cover, contents, footnotes, tables and two charts drawn in code. */
export const report = {
  id: 'report',
  title: 'Harbour Seal Survey 2026',
  blurb: 'A multi-page field survey report with a cover, contents, footnotes, tables, charts, headers and page numbers.',
  build,
};
