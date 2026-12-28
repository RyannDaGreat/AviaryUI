/**
 * Demo: Sales dashboard. Orders (a year of wholesale orders, seeded PRNG; region, price, revenue and margin are
 * formulas), Products and Reps (lookup tables with live totals), Plan (monthly targets), and a Dashboard of KPI tiles,
 * monthly, regional, product and rep tables with conditional formatting and four charts. Named ranges (Revenue,
 * Units, ...) keep the dashboard formulas readable.
 */
import {book, prng, randomTools, serial, FMT} from "./builder.js";

const YEAR = 2026;
const SEED = 7;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SEASON = [0.75, 0.7, 0.9, 1.0, 1.1, 1.25, 1.3, 1.15, 0.95, 0.85, 1.05, 1.45];  // relative orders per month: summer and holiday peaks
const ORDERS_PER_MONTH = 62;  // average before seasonality, about 780 orders a year
const FIRST = 5;              // first data row on Orders, Products, Reps
const ROOM = 1000;            // order formulas, names and dropdowns reach row FIRST + ROOM - 1, so new orders count

const PRODUCTS = [  // name, category, list price, unit cost, popularity weight
  ["Trailhead Pack 30L", "Packs", 129, 72, 9], ["Ridge Tent 2P", "Shelter", 349, 205, 5], ["Ember Camp Stove", "Cooking", 89, 52, 7],
  ["Drift Sleeping Bag", "Sleep", 189, 109, 6], ["Canopy Hammock", "Sleep", 69, 36, 6], ["Lumen Headlamp", "Lighting", 39, 19, 10],
  ["Tide Water Filter", "Water", 49, 26, 8], ["Cairn Trekking Poles", "Packs", 79, 44, 5], ["Glow Lantern", "Lighting", 45, 24, 7],
  ["Basecamp Chair", "Furniture", 59, 33, 6],
];
const REPS = [  // name, region, annual quota
  ["Maya Okafor", "North", 260000], ["Leo Brandt", "North", 220000], ["Priya Raman", "South", 240000], ["Tomás Vidal", "South", 200000],
  ["Hana Sato", "East", 280000], ["Owen Clarke", "East", 210000], ["Rosa Lindqvist", "West", 250000], ["Kofi Mensah", "West", 230000],
];
const REGIONS = ["North", "South", "East", "West"];

// Palette: deep indigo tiles with a light accent bar, amber as the second series; mid tones read in both themes.
const C = {tile: "#1E1B4B", accent: "#818CF8", label: "#A5B4FC", head: "#312E81", indigo: "#4F46E5", amber: "#F59E0B",
  slate: "#64748B", rule: "#94A3B8", text: "#6366F1"};
const FONT = "Inter";

const S = {
  base: {font: FONT},
  title: {font: FONT, size: 22, bold: true},
  subtitle: {font: FONT, color: C.slate},
  section: {font: FONT, bold: true, size: 12, color: C.text},
  header: {font: FONT, bold: true, fill: C.head, hAlign: "center", vAlign: "middle", size: 10},
  headerLeft: {font: FONT, bold: true, fill: C.head, hAlign: "left", vAlign: "middle", size: 10, indent: 1},
  label: {font: FONT, indent: 1},
  money: {font: FONT, numFmt: FMT.money0},
  money2: {font: FONT, numFmt: FMT.money},
  int: {font: FONT, numFmt: FMT.int},
  pct: {font: FONT, numFmt: FMT.pct1},
  delta: {font: FONT, numFmt: FMT.delta},
  date: {font: FONT, numFmt: FMT.date},
  mono: {font: "JetBrains Mono", size: 10, color: C.slate},
  total: {font: FONT, bold: true, borderTop: {style: "thin", color: C.rule}},
};
const tot = fmt => ({...S.total, numFmt: fmt});

/**
 * Near-pure function (deterministic: seeded PRNG). A year of orders sorted by date.
 *
 * @returns {Array<{date: number, rep: string, product: string, units: number, discount: number}>}
 *
 * @example orders().length // about 500 (the same every build)
 */
export function orders() {
  const r = randomTools(prng(SEED)), out = [];
  const repWeights = REPS.map(([, , quota]) => quota);
  for (let m = 1; m <= 12; m++) {
    const days = new Date(Date.UTC(YEAR, m, 0)).getUTCDate();
    const count = Math.round(ORDERS_PER_MONTH * SEASON[m - 1] * (0.9 + 0.2 * r.int(0, 10) / 10));
    for (let i = 0; i < count; i++) {
      const p = r.weighted(PRODUCTS, PRODUCTS.map(x => x[4]));
      const units = Math.max(1, Math.round(r.normal(1, 0.5) * 2400 / p[2]));  // wholesale lots: fewer units of dear items
      const discount = units * p[2] > 3000 ? r.weighted([0.05, 0.1, 0.15], [3, 4, 2]) : r.weighted([0, 0.05, 0.1], [6, 3, 1]);
      out.push({date: serial(YEAR, m, r.int(1, days)), rep: r.weighted(REPS, repWeights)[0], product: p[0], units, discount});
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

/**
 * Near-pure function (deterministic: seeded PRNG). The Sales dashboard workbook.
 *
 * @returns {Object} WorkbookDoc
 *
 * @example buildSales().sheets.map(s => s.name) // ["Dashboard", "Orders", "Products", "Reps", "Plan"]
 */
export function buildSales() {
  const b = book("Sales dashboard");
  const dash = b.sheet("Dashboard", {gridlines: false, tab: C.indigo, active: true});
  const ord = b.sheet("Orders", {tab: C.head});
  const prod = b.sheet("Products", {tab: C.amber});
  const reps = b.sheet("Reps", {tab: C.amber});
  const plan = b.sheet("Plan", {tab: C.slate});
  const last = FIRST + ROOM - 1;
  const span = col => `$${col}$${FIRST}:$${col}$${last}`;
  const pLast = FIRST + PRODUCTS.length - 1, rLast = FIRST + REPS.length - 1;
  for (const [name, col] of [["OrderDate", "B"], ["Region", "C"], ["Rep", "D"], ["Product", "E"], ["Units", "F"], ["Revenue", "I"], ["Margin", "J"], ["OrderMonth", "K"]])
    b.name(name, `=Orders!${span(col)}`);

  // ---------- Products / Reps (lookup tables with live totals) ----------
  const sheetTitle = (s, title, note, cols) => {
    s.set("A1", title, S.title).merge(`A1:${cols}1`).height(1, 40);
    s.set("A2", note, S.subtitle).merge(`A2:${cols}2`);
  };
  sheetTitle(prod, "Products", "List prices and unit costs feed the Orders sheet; sold, revenue and margin are live totals.", "H");
  prod.row("A4", ["Product", "Category", "List price", "Unit cost", "Units sold", "Revenue", "Margin", "Margin %"], [S.headerLeft, S.headerLeft, ...Array(6).fill(S.header)]);
  PRODUCTS.forEach(([name, cat, price, cost], i) => {
    const row = FIRST + i;
    prod.row(`A${row}`, [name, cat, price, cost, `=SUMIFS(Units,Product,A${row})`, `=SUMIFS(Revenue,Product,A${row})`, `=SUMIFS(Margin,Product,A${row})`, `=G${row}/F${row}`],
      [S.label, S.base, S.money2, S.money2, S.int, S.money, S.money, S.pct]);
  });
  prod.width("A", 190).width("B", 110).width("C:G", 104).width("H", 90).freeze(4, 1);
  prod.cf({type: "dataBar", range: `F${FIRST}:F${pLast}`, colors: [C.indigo]});

  sheetTitle(reps, "Sales reps", "Each rep covers one region; Orders looks the region up from here.", "F");
  reps.row("A4", ["Rep", "Region", "Quota", "Revenue", "Attainment", "Orders"], [S.headerLeft, S.headerLeft, S.header, S.header, S.header, S.header]);
  REPS.forEach(([name, region, quota], i) => {
    const row = FIRST + i;
    reps.row(`A${row}`, [name, region, quota, `=SUMIFS(Revenue,Rep,A${row})`, `=D${row}/C${row}`, `=COUNTIFS(Rep,A${row})`], [S.label, S.base, S.money, S.money, S.pct, S.int]);
  });
  reps.width("A", 160).width("B", 90).width("C:F", 104).freeze(4, 1);
  reps.validation({type: "list", range: `B${FIRST}:B${rLast}`, source: REGIONS.join(",")});

  // ---------- Orders ----------
  sheetTitle(ord, `Orders ${YEAR}`, "One row per order. Region, price, revenue and margin are formulas; pick rep and product from the lists.", "K");
  ord.row("A4", ["Order", "Date", "Region", "Rep", "Product", "Units", "Unit price", "Discount", "Revenue", "Margin", "Month"],
    [S.headerLeft, S.headerLeft, S.headerLeft, S.headerLeft, S.headerLeft, ...Array(6).fill(S.header)]);
  const list = orders();
  list.forEach((o, i) => {
    const row = FIRST + i;
    ord.row(`A${row}`, [`SO-${10001 + i}`, o.date, `=XLOOKUP(D${row},Reps!$A$${FIRST}:$A$${rLast},Reps!$B$${FIRST}:$B$${rLast})`, o.rep, o.product, o.units,
      `=XLOOKUP(E${row},Products!$A$${FIRST}:$A$${pLast},Products!$C$${FIRST}:$C$${pLast})`, o.discount, `=F${row}*G${row}*(1-H${row})`,
      `=I${row}-F${row}*XLOOKUP(E${row},Products!$A$${FIRST}:$A$${pLast},Products!$D$${FIRST}:$D$${pLast})`, `=MONTH(B${row})`],
    [S.mono, S.date, S.base, S.base, S.base, S.int, S.money2, {font: FONT, numFmt: FMT.pct}, S.money2, S.money2, {font: FONT, hAlign: "center", color: C.slate}]);
  });
  const oEnd = FIRST + list.length - 1;
  ord.width("A", 92).width("B", 96).width("C", 74).width("D", 132).width("E", 170).width("F:H", 82).width("I:J", 100).width("K", 64).freeze(4, 1);
  ord.filter(`A4:K${oEnd}`);
  ord.validation({type: "list", range: `D${FIRST}:D${last}`, source: `=Reps!$A$${FIRST}:$A$${rLast}`, prompt: "Sales rep"});
  ord.validation({type: "list", range: `E${FIRST}:E${last}`, source: `=Products!$A$${FIRST}:$A$${pLast}`, prompt: "Product"});
  ord.validation({type: "whole", range: `F${FIRST}:F${last}`, operator: "gt", values: [0], errorMessage: "Units are a whole number above zero."});
  // a discount above 100% would make revenue negative
  ord.validation({type: "decimal", range: `H${FIRST}:H${last}`, operator: "between", values: [0, 1], errorMessage: "Discount is a percentage from 0% to 100%."});
  ord.cf({type: "dataBar", range: `I${FIRST}:I${oEnd}`, colors: [C.accent]});
  ord.cf({type: "cellIs", range: `H${FIRST}:H${oEnd}`, operator: "gte", values: [0.15], style: {color: "#D97706", bold: true}});

  // ---------- Plan ----------
  sheetTitle(plan, `Plan ${YEAR}`, "Monthly revenue targets set in January (blue), against actuals from the Dashboard.", "E");
  plan.row("A4", ["Month", "Actual YTD", "Plan YTD", "Target", "Actual"], [S.headerLeft, S.header, S.header, S.header, S.header]);
  const PLAN_YEAR = 1700000;  // annual target, spread by the same seasonality the business expects
  const seasonSum = SEASON.reduce((a, x) => a + x, 0);
  MONTHS.forEach((m, i) => {
    const row = FIRST + i, prev = row - 1;
    plan.row(`A${row}`, [m, i ? `=B${prev}+E${row}` : `=E${row}`, i ? `=C${prev}+D${row}` : `=D${row}`, Math.round(PLAN_YEAR * SEASON[i] / seasonSum / 1000) * 1000, `=Dashboard!C${10 + i}`],
      [S.label, S.money, S.money, {...S.money, color: "#2563EB"}, S.money]);
  });
  plan.row(`A${FIRST + 12}`, ["Year", `=B${FIRST + 11}`, `=C${FIRST + 11}`, `=SUM(D${FIRST}:D${FIRST + 11})`, `=SUM(E${FIRST}:E${FIRST + 11})`], [S.total, tot(FMT.money0), tot(FMT.money0), tot(FMT.money0), tot(FMT.money0)]);
  plan.width("A", 90).width("B:E", 110).freeze(4, 1);
  plan.cf({type: "formula", range: `B${FIRST}:B${FIRST + 11}`, formula: `=B${FIRST}<C${FIRST}`, style: {color: "#DC2626"}});

  // ---------- Dashboard ----------
  dash.width("A", 20).width("B", 130).width("C", 164).width("D:G", 136).width("H", 24).width("I:N", 92);
  dash.set("B1", `Sales performance ${YEAR}`, S.title).merge("B1:N1").height(1, 46);
  dash.set("B2", "Wholesale outdoor gear · all regions · every number is live from the Orders sheet", S.subtitle).merge("B2:N2");
  const tiles = [
    ["B", "C", "REVENUE", "=SUM(Revenue)", `=SUM(Revenue)/Plan!C${FIRST + 11}`, FMT.money0, '0%" of plan"'],
    ["D", "E", "GROSS MARGIN", "=SUM(Margin)", "=SUM(Margin)/SUM(Revenue)", FMT.money0, '0.0%" of revenue"'],
    ["F", "G", "ORDERS", "=COUNT(OrderDate)", "=SUM(Units)/COUNT(OrderDate)", FMT.int, '0.0" units per order"'],
    ["I", "J", "AVG ORDER", "=SUM(Revenue)/COUNT(OrderDate)", `=MEDIAN(Orders!I${FIRST}:I${oEnd})`, FMT.money0, '"median $"#,##0'],
    ["K", "L", "UNITS SOLD", "=SUM(Units)", `=COUNTA(Products!A${FIRST}:A${pLast})`, FMT.int, '0" products"'],
    ["M", "N", "TOP REGION", "=INDEX(B27:B30,MATCH(MAX(C27:C30),C27:C30,0))", "=MAX(E27:E30)", "@", '0.0%" of revenue"'],
  ];
  for (const [c1, c2, label, value, note, fmt, noteFmt] of tiles) {
    const bar = {borderLeft: {style: "thick", color: C.accent}};
    dash.merge(`${c1}4:${c2}4`, {font: FONT, fill: C.tile, color: C.label, bold: true, size: 8, indent: 1, vAlign: "bottom"}).set(`${c1}4`, label, bar);
    dash.merge(`${c1}5:${c2}5`, {font: FONT, fill: C.tile, color: "#FFFFFF", bold: true, size: 20, indent: 1, hAlign: "left", numFmt: fmt}).set(`${c1}5`, value, bar);
    dash.merge(`${c1}6:${c2}6`, {font: FONT, fill: C.tile, color: C.label, size: 9, indent: 1, hAlign: "left", vAlign: "top", numFmt: noteFmt}).set(`${c1}6`, note, bar);
  }
  dash.height(4, 22).height(5, 38).height(6, 22);

  // Monthly table rows 10..21
  dash.set("B8", "Month by month", S.section);
  dash.row("B9", ["Month", "Revenue", "Margin", "Orders", "Avg order", "vs prior"], [S.headerLeft, ...Array(5).fill(S.header)]);
  MONTHS.forEach((m, i) => {
    const row = 10 + i, n = i + 1;  // month number; HF 3.5 evaluates ROWS($B$10:B10) to -1, so no ROWS() idiom
    dash.row(`B${row}`, [m, `=SUMIFS(Revenue,OrderMonth,${n})`, `=SUMIFS(Margin,OrderMonth,${n})`, `=COUNTIFS(OrderMonth,${n})`, `=C${row}/E${row}`, i ? `=C${row}/C${row - 1}-1` : ""],
      [S.label, S.money, S.money, S.int, S.money, S.delta]);
  });
  dash.row("B22", ["Year", "=SUM(C10:C21)", "=SUM(D10:D21)", "=SUM(E10:E21)", "=C22/E22", ""], [S.total, tot(FMT.money0), tot(FMT.money0), tot(FMT.int), tot(FMT.money0), S.total]);
  dash.cf({type: "colorScale", range: "C10:C21", colors: ["#EEF2FF", "#818CF8"]});
  dash.cf({type: "iconSet", range: "G11:G21", icons: "arrows3"});
  dash.chart({type: "column", range: "B9:D21", anchor: "I8", w: 552, h: 300, title: "Revenue and margin by month", colors: [C.indigo, C.amber], legend: "top"});

  // Region table rows 27..30
  dash.set("B25", "By region", S.section);
  dash.row("B26", ["Region", "Revenue", "Orders", "Share", "Avg order", "Margin %"], [S.headerLeft, ...Array(5).fill(S.header)]);
  REGIONS.forEach((reg, i) => {
    const row = 27 + i;
    dash.row(`B${row}`, [reg, `=SUMIFS(Revenue,Region,B${row})`, `=COUNTIFS(Region,B${row})`, `=C${row}/$C$31`, `=C${row}/D${row}`, `=SUMIFS(Margin,Region,B${row})/C${row}`],
      [S.label, S.money, S.int, S.pct, S.money, S.pct]);
  });
  dash.row("B31", ["Total", "=SUM(C27:C30)", "=SUM(D27:D30)", "=SUM(E27:E30)", "=C31/D31", "=SUM(Margin)/C31"], [S.total, tot(FMT.money0), tot(FMT.int), tot(FMT.pct), tot(FMT.money0), tot(FMT.pct1)]);
  dash.cf({type: "dataBar", range: "E27:E30", colors: [C.accent]});
  dash.chart({type: "pie", range: "B26:C30", anchor: "I25", w: 552, h: 250, title: "Revenue share by region", legend: "right", colors: [C.indigo, C.accent, C.amber, "#94A3B8"]});

  // Products, ranked by revenue: rows 36..45
  dash.set("B34", "Products, ranked by revenue", S.section);
  dash.row("B35", ["Rank", "Product", "Revenue", "Units", "Margin %", "Share"], [S.header, S.headerLeft, ...Array(4).fill(S.header)]);
  const pRev = `Products!$F$${FIRST}:$F$${pLast}`, pIdx = col => `INDEX(Products!$${col}$${FIRST}:$${col}$${pLast},MATCH(D{r},${pRev},0))`;
  PRODUCTS.forEach((_, i) => {
    const row = 36 + i, at = s => s.replace("{r}", row);
    dash.row(`B${row}`, [i + 1, at(`=${pIdx("A")}`), `=LARGE(${pRev},B${row})`, at(`=${pIdx("E")}`), at(`=${pIdx("H")}`), `=D${row}/SUM(${pRev})`],
      [{font: FONT, hAlign: "center", color: C.slate}, S.base, S.money, S.int, S.pct, S.pct]);
  });
  dash.cf({type: "dataBar", range: "D36:D45", colors: [C.indigo]});
  dash.cf({type: "colorScale", range: "F36:F45", colors: ["#F8696B", "#FFEB84", "#63BE7B"]});
  dash.chart({type: "bar", range: "C35:D40", anchor: "I38", w: 552, h: 250, title: "Top five products", legend: "none", colors: [C.indigo]});

  // Rep leaderboard rows 50..57
  dash.set("B48", "Rep leaderboard", S.section);
  dash.row("B49", ["Rank", "Rep", "Region", "Revenue", "Quota", "Attainment"], [S.header, S.headerLeft, S.headerLeft, ...Array(3).fill(S.header)]);
  const rRev = `Reps!$D$${FIRST}:$D$${rLast}`, rIdx = col => `INDEX(Reps!$${col}$${FIRST}:$${col}$${rLast},MATCH(E{r},${rRev},0))`;
  REPS.forEach((_, i) => {
    const row = 50 + i, at = s => s.replace("{r}", row);
    dash.row(`B${row}`, [i + 1, at(`=${rIdx("A")}`), at(`=${rIdx("B")}`), `=LARGE(${rRev},B${row})`, at(`=${rIdx("C")}`), `=E${row}/F${row}`],
      [{font: FONT, hAlign: "center", color: C.slate}, S.base, S.base, S.money, S.money, S.pct]);
  });
  dash.cf({type: "iconSet", range: "G50:G57", icons: "traffic3"});
  dash.cf({type: "dataBar", range: "E50:E57", colors: [C.amber]});
  dash.chart({type: "line", range: `Plan!A4:C${FIRST + 11}`, anchor: "I52", w: 552, h: 250, title: "Year to date vs plan", colors: [C.indigo, C.slate], smooth: true, legend: "top"});
  return b.doc();
}
