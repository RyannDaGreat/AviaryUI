/**
 * Demo: Order ledger, 100,000 rows. Ledger (generated at build time with a seeded PRNG straight into the cells array;
 * Revenue is a formula on every row; frozen header, autofilter, number formats, status dropdown and highlights) and
 * Summary (SUMIFS/COUNTIFS over the whole ledger by month, region and status, with two charts). It shows that the
 * grid and the formula engine stay smooth at 100k rows.
 */
import {book, prng, randomTools, serial, FMT} from "./builder.js";

export const LEDGER_ROWS = 100000;
const SEED = 100000;
const YEAR = 2026;
const DAYS_IN_YEAR = 365;
const REGIONS = ["Northwest", "Southwest", "Central", "Northeast", "Southeast", "Overseas"];
const REGION_WEIGHTS = [16, 14, 20, 22, 18, 10];
const PRODUCTS = [  // name, list price
  ["Ceramic Pour-Over Set", 42], ["Walnut Cutting Board", 58], ["Linen Apron", 29], ["Cast Iron Skillet", 64], ["Glass Storage Jars", 24],
  ["Copper Kettle", 89], ["Bamboo Utensil Set", 18], ["Stoneware Bowl Set", 46], ["Chef's Knife 8in", 119], ["Herb Planter Trio", 34],
  ["Espresso Tamper", 27], ["Spice Rack Carousel", 39],
];
const STATUSES = ["Delivered", "Shipped", "Processing", "Returned", "Cancelled"];
const STATUS_WEIGHTS = [86, 0, 0, 8, 6];        // settled orders: most delivered
const RECENT_WEIGHTS = [20, 40, 34, 2, 4];      // the last RECENT_DAYS of the year are still in flight
const RECENT_DAYS = 14;
const LAST = LEDGER_ROWS + 1;                   // last data row (row 1 is the header)

const C = {head: "#7C2D12", accent: "#EA580C", slate: "#64748B", rule: "#94A3B8", title: "#C2410C"};
const FONT = "Inter";

/**
 * Near-pure function (deterministic: seeded PRNG). Fill the Ledger sheet's cells directly (fast path, no per-cell map).
 *
 * @param {Object} b - book builder
 * @param {Object} s - sheet builder
 * @param {number} rows - data rows to generate
 * @returns {void}
 *
 * @example // fillLedger(b, s, 3) appends rows 2..4: [1, 0, 46023, dateStyle], [1, 1, "ORD-1000001", idStyle], ...
 */
export function fillLedger(b, s, rows) {
  const r = randomTools(prng(SEED));
  const st = {
    date: b.style({font: FONT, numFmt: FMT.date}), id: b.style({font: "JetBrains Mono", size: 10, color: C.slate}),
    text: b.style({font: FONT}), int: b.style({font: FONT, numFmt: FMT.int}), money: b.style({font: FONT, numFmt: FMT.money}),
    status: b.style({font: FONT, hAlign: "center"}),
  };
  const start = serial(YEAR, 1, 1);
  for (let i = 0; i < rows; i++) {
    const row = i + 1, day = Math.floor((i * DAYS_IN_YEAR) / rows);  // sorted by date, spread over the year
    const [product, list] = r.pick(PRODUCTS);
    const price = r.int(1, 10) === 1 ? Math.round(list * 0.85 * 100) / 100 : list;  // one order in ten at a 15% promo price
    const status = r.weighted(STATUSES, day >= DAYS_IN_YEAR - RECENT_DAYS ? RECENT_WEIGHTS : STATUS_WEIGHTS);
    s.bulk(row, 0, start + day, st.date).bulk(row, 1, `ORD-${1000001 + i}`, st.id)
      .bulk(row, 2, r.weighted(REGIONS, REGION_WEIGHTS), st.text).bulk(row, 3, product, st.text)
      .bulk(row, 4, r.int(1, 6) + (r.int(1, 8) === 1 ? r.int(5, 20) : 0), st.int).bulk(row, 5, price, st.money)
      .bulk(row, 6, `=E${row + 1}*F${row + 1}`, st.money).bulk(row, 7, status, st.status);
  }
}

/**
 * Near-pure function (deterministic: seeded PRNG). The Order ledger workbook.
 *
 * @param {number} [rows] - Ledger data rows
 * @returns {Object} WorkbookDoc
 *
 * @example buildLedger().sheets[1].cells.length // 800008 (8 header cells + 8 per order)
 */
export function buildLedger(rows = LEDGER_ROWS) {
  const b = book("Order ledger, 100,000 rows");
  const sum = b.sheet("Summary", {gridlines: false, tab: C.accent, active: true});
  const led = b.sheet("Ledger", {tab: C.head});
  const last = rows + 1;
  const col = c => `Ledger!$${c}$2:$${c}$${last}`;
  const header = {font: FONT, bold: true, fill: C.head, vAlign: "middle", hAlign: "center"};

  // ---------- Ledger ----------
  led.row("A1", ["Date", "Order ID", "Region", "Product", "Units", "Price", "Revenue", "Status"], header).height(1, 28);
  fillLedger(b, led, rows);
  led.width("A", 100).width("B", 124).width("C", 110).width("D", 190).width("E", 84).width("F", 96).width("G", 112).width("H", 100).freeze(1, 2);
  led.filter(`A1:H${last}`);
  led.validation({type: "list", range: `H2:H${last}`, source: STATUSES.join(",")});
  led.cf({type: "textContains", range: `H2:H${last}`, text: "Returned", style: {color: "#DC2626", bold: true}});
  led.cf({type: "textContains", range: `H2:H${last}`, text: "Cancelled", style: {color: C.slate, strike: true}});
  led.cf({type: "textContains", range: `H2:H${last}`, text: "Processing", style: {color: "#2563EB"}});

  // ---------- Summary ----------
  const S = {
    title: {font: FONT, size: 22, bold: true}, subtitle: {font: FONT, color: C.slate},
    section: {font: FONT, bold: true, size: 12, color: C.title},
    header, headerLeft: {...header, hAlign: "left", indent: 1},
    label: {font: FONT, indent: 1}, money: {font: FONT, numFmt: FMT.money0}, int: {font: FONT, numFmt: FMT.int}, pct: {font: FONT, numFmt: FMT.pct1},
    total: {font: FONT, bold: true, borderTop: {style: "thin", color: C.rule}},
  };
  const tot = numFmt => ({...S.total, numFmt});
  sum.width("A", 20).width("B", 130).width("C", 150).width("D:E", 110).width("F", 28).width("G:L", 90);
  sum.set("B1", "Order ledger", S.title).merge("B1:L1").height(1, 46);
  sum.set("B2", `${rows.toLocaleString("en-US")} orders on the Ledger sheet. Every figure here is a SUMIFS or COUNTIFS over all of them.`, S.subtitle).merge("B2:L2");
  const kpis = [["Revenue", `=SUM(${col("G")})`, FMT.money0], ["Orders", `=COUNTA(${col("B")})`, FMT.int], ["Units", `=SUM(${col("E")})`, FMT.int],
    ["Avg order", "=C4/C5", FMT.money], ["Return rate", `=COUNTIFS(${col("H")},"Returned")/C5`, FMT.pct1]];
  kpis.forEach(([label, formula, numFmt], i) => sum.set(`B${4 + i}`, label, {...S.label, bold: true}).set(`C${4 + i}`, formula, {font: FONT, bold: true, size: 13, numFmt}));

  sum.set("B10", "By month", S.section);
  sum.row("B11", ["Month", "Revenue", "Orders", "Avg order"], [S.headerLeft, S.header, S.header, S.header]);
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  MONTHS.forEach((m, i) => {
    const row = 12 + i, from = `">="&DATE(${YEAR},${i + 1},1)`, to = `"<"&DATE(${YEAR},${i + 2},1)`;
    sum.row(`B${row}`, [m, `=SUMIFS(${col("G")},${col("A")},${from},${col("A")},${to})`, `=COUNTIFS(${col("A")},${from},${col("A")},${to})`, `=C${row}/D${row}`],
      [S.label, S.money, S.int, {font: FONT, numFmt: FMT.money}]);
  });
  sum.row("B24", ["Year", "=SUM(C12:C23)", "=SUM(D12:D23)", "=C24/D24"], [S.total, tot(FMT.money0), tot(FMT.int), tot(FMT.money)]);
  sum.cf({type: "colorScale", range: "C12:C23", colors: ["#FFF7ED", "#FB923C"]});
  sum.chart({type: "column", range: "B11:C23", anchor: "G10", w: 540, h: 280, title: "Revenue by month", legend: "none", colors: [C.accent]});

  sum.set("B27", "By region", S.section);
  sum.row("B28", ["Region", "Revenue", "Orders", "Share"], [S.headerLeft, S.header, S.header, S.header]);
  REGIONS.forEach((reg, i) => {
    const row = 29 + i;
    sum.row(`B${row}`, [reg, `=SUMIFS(${col("G")},${col("C")},B${row})`, `=COUNTIFS(${col("C")},B${row})`, `=C${row}/$C$4`], [S.label, S.money, S.int, S.pct]);
  });
  sum.cf({type: "dataBar", range: "E29:E34", colors: [C.accent]});
  sum.chart({type: "doughnut", range: "B28:C34", anchor: "G27", w: 540, h: 260, title: "Revenue by region", legend: "right",
    colors: ["#7C2D12", "#C2410C", "#EA580C", "#FB923C", "#FDBA74", "#64748B"]});

  sum.set("B37", "By status", S.section);
  sum.row("B38", ["Status", "Orders", "Revenue", "Share"], [S.headerLeft, S.header, S.header, S.header]);
  STATUSES.forEach((stt, i) => {
    const row = 39 + i;
    sum.row(`B${row}`, [stt, `=COUNTIFS(${col("H")},B${row})`, `=SUMIFS(${col("G")},${col("H")},B${row})`, `=C${row}/$C$5`], [S.label, S.int, S.money, S.pct]);
  });
  sum.cf({type: "iconSet", range: "E39:E43", icons: "symbols3"});
  return b.doc();
}
