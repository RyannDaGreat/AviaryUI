/**
 * The workbook document: the JSON that Penguin Sheets saves (.psheet), that demos are written in, and that the XLSX/CSV
 * importers produce and exporters read. Workbook (workbook.svelte.js) loads it into the formula engine and the sheet
 * metadata; toDoc() writes it back. Every field except `sheets[].name` is optional; absent means the default.
 *
 * Cell addresses in text are Excel A1 notation ("B3", "A1:C10", "Sheet 2!A1:B5"). Rows and columns are 0-based in code.
 *
 * @typedef {{style: BorderStyle, color?: string}} Border
 * @typedef {'thin'|'medium'|'thick'|'dashed'|'dotted'|'double'|'hair'} BorderStyle
 *
 * @typedef {Object} Style  A cell format. Absent keys take the default (in brackets).
 * @property {string} [font]       Family name from FONTS in styles.js ["Carlito"]
 * @property {number} [size]       Points [11]
 * @property {boolean} [bold]
 * @property {boolean} [italic]
 * @property {boolean} [underline]
 * @property {boolean} [strike]
 * @property {string} [color]      Text colour "#rrggbb" [automatic: theme text, or black/white against a fill]
 * @property {string} [fill]       Background "#rrggbb" [none]
 * @property {'general'|'left'|'center'|'right'|'fill'|'justify'|'centerAcross'} [hAlign]  ['general': numbers right, text left]
 * @property {'top'|'middle'|'bottom'} [vAlign]  ['bottom']
 * @property {boolean} [wrap]      Wrap text in the cell
 * @property {number} [indent]     Indent level (each about 3 characters wide)
 * @property {string} [numFmt]     Excel number format code, e.g. "#,##0.00", "0%", "yyyy-mm-dd", '"$"#,##0;[Red]-"$"#,##0' ["General"]
 * @property {Border} [borderTop]
 * @property {Border} [borderRight]
 * @property {Border} [borderBottom]
 * @property {Border} [borderLeft]
 *
 * @typedef {Object} CfRule  Conditional format. Rules apply in array order; a later rule's style keys override an earlier one's.
 * @property {string} id
 * @property {string[]} ranges     e.g. ["C2:C40"]
 * @property {'cellIs'|'textContains'|'top10'|'aboveAverage'|'duplicate'|'blank'|'formula'|'colorScale'|'dataBar'|'iconSet'} type
 * @property {'gt'|'lt'|'gte'|'lte'|'eq'|'neq'|'between'|'notBetween'} [operator]  cellIs
 * @property {Array<number|string>} [values]  cellIs operands (1 or 2); a string starting "=" is a formula
 * @property {string} [text]       textContains
 * @property {number} [rank]       top10: how many (or percent)
 * @property {boolean} [percent]   top10: rank is a percent
 * @property {boolean} [bottom]    top10: bottom instead of top
 * @property {boolean} [below]     aboveAverage: below instead of above
 * @property {boolean} [unique]    duplicate: unique values instead of duplicates
 * @property {boolean} [not]       blank: not blank instead of blank
 * @property {string} [formula]    formula: "=..." written for the top-left cell of ranges[0]; relative references move per cell
 * @property {string[]} [colors]   colorScale: 2 or 3 colours (min, [mid], max); dataBar: [barColour]
 * @property {'arrows3'|'arrows5'|'traffic3'|'symbols3'|'stars3'|'flags3'|'rating5'|'quarters5'} [icons]  iconSet
 * @property {boolean} [reverse]   iconSet: reverse the icon order
 * @property {boolean} [showValue] dataBar/iconSet: still draw the value [true]
 * @property {Style} [style]       Format for the highlight rules (color, fill, bold, italic, underline, strike)
 *
 * @typedef {Object} Validation
 * @property {string} id
 * @property {string[]} ranges
 * @property {'list'|'whole'|'decimal'|'date'|'textLength'|'custom'} type
 * @property {string} [source]     list: "Yes,No,Maybe" or a range "=$H$2:$H$9" / "=Lists!$A$1:$A$5"
 * @property {'between'|'notBetween'|'eq'|'neq'|'gt'|'lt'|'gte'|'lte'} [operator]  number, date and length types
 * @property {Array<number|string>} [values]  operands; a string starting "=" is a formula; dates as "yyyy-mm-dd"
 * @property {string} [formula]    custom: "=..." true when valid, written for the top-left cell
 * @property {boolean} [allowBlank]  [true]
 * @property {boolean} [dropdown]  list: show the in-cell arrow [true]
 * @property {'stop'|'warning'|'information'} [errorStyle]  ['stop']
 * @property {string} [errorMessage]
 * @property {string} [prompt]     Shown when the cell is selected
 *
 * @typedef {Object} Chart
 * @property {string} id
 * @property {'column'|'bar'|'line'|'area'|'pie'|'doughnut'|'scatter'} type  bar = horizontal bars
 * @property {string} range        Data range with its sheet, e.g. "Sales!A1:D13"
 * @property {'columns'|'rows'} [seriesIn]  ['columns']: each column is a series, the first column holds the labels
 * @property {boolean} [headers]   First row (series names) and first column (labels) are headers [true]
 * @property {string} [title]
 * @property {'top'|'bottom'|'right'|'none'} [legend]  ['bottom']
 * @property {boolean} [stacked]   column/bar/area
 * @property {boolean} [smooth]    line/area/scatter: curved lines
 * @property {string[]} [colors]   Series colours; default the chart palette
 * @property {{r: number, c: number, dx?: number, dy?: number}} anchor  Top-left cell and pixel offset in it
 * @property {number} w            Width, px at 100% zoom
 * @property {number} h            Height, px at 100% zoom
 *
 * @typedef {Object} SheetDoc
 * @property {string} name
 * @property {Array<[number, number, (number|string|boolean|null), number?]>} [cells]  [row, col, raw, styleIndex]; raw "=..." is a formula
 * @property {Object<string, number>} [colStyles]   col -> style index (whole-column format)
 * @property {Object<string, number>} [rowStyles]   row -> style index
 * @property {number} [sheetStyle]                  style index for the whole sheet
 * @property {Object<string, number>} [colWidths]   col -> px at 100% zoom [64]
 * @property {Object<string, number>} [rowHeights]  row -> px at 100% zoom [20]
 * @property {number[]} [hiddenRows]
 * @property {number[]} [hiddenCols]
 * @property {string[]} [merges]       e.g. ["A1:F1"]
 * @property {{rows: number, cols: number}} [freeze]  frozen rows above, columns left
 * @property {boolean} [gridlines]     [true]
 * @property {number} [zoom]           [1]
 * @property {string} [tabColor]
 * @property {CfRule[]} [cf]
 * @property {Validation[]} [validations]
 * @property {{range: string, criteria?: Object<string, {values?: string[], condition?: {op: string, value: string}}>, sort?: {col: number, desc: boolean}}} [filter]
 *           criteria keyed by column offset in the range; values = shown display texts ("" for blanks)
 * @property {Chart[]} [charts]
 * @property {{active: string, ranges: string[]}} [selection]
 *
 * @typedef {Object} WorkbookDoc
 * @property {'penguin-sheets'} format
 * @property {number} version         1
 * @property {string} [title]
 * @property {Style[]} [styles]       Shared style table that styleIndex values point into
 * @property {SheetDoc[]} sheets
 * @property {number} [activeSheet]   [0]
 * @property {Array<{name: string, expression: string}>} [names]  Named ranges/constants, e.g. {name: "Rate", expression: "=Loan!$C$4"}
 */

export const DOC_FORMAT = "penguin-sheets";
export const DOC_VERSION = 1;

/**
 * Pure function. An empty one-sheet workbook document.
 *
 * @param {string} [title]
 * @returns {WorkbookDoc}
 *
 * @example emptyDoc().sheets[0].name // "Sheet1"
 */
export const emptyDoc = (title = "Untitled") => ({format: DOC_FORMAT, version: DOC_VERSION, title, styles: [], sheets: [{name: "Sheet1"}], activeSheet: 0});
