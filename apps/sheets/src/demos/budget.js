/**
 * Demo: Household budget. Overview (KPI tiles, monthly income vs spending chart, spending by category doughnut),
 * Budget (income and spending by month; spending actuals are SUMIFS over Transactions), Transactions (a year of
 * payments with category and account dropdowns).
 */
import {book, prng, randomTools, serial, FMT} from "./builder.js";

const YEAR = 2026;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SEED = 2026;
const TX_FIRST_ROW = 5;      // first data row of Transactions
const TX_ROOM_ROWS = 600;    // formulas and dropdowns reach this row so new payments are counted

// Palette: teal = money in / saved, rust = money out, slate = neutral text. Fills are deep so the app's automatic
// white text reads on them in both themes; accent text colours are mid tones that read on white and on dark.
const C = {teal: "#0F766E", tealDeep: "#134E4A", tealText: "#0D9488", tealPale: "#99F6E4", rust: "#9A3412", rustDeep: "#7C2D12",
  rustPale: "#FED7AA", slate: "#64748B", rule: "#94A3B8", over: "#FECACA", overText: "#7F1D1D", input: "#2563EB"};
const FONT_TITLE = "Lora";

const S = {
  title: {font: FONT_TITLE, size: 22, bold: true},
  subtitle: {italic: true, color: C.slate},
  header: {bold: true, fill: C.teal, hAlign: "center", vAlign: "middle"},
  headerLeft: {bold: true, fill: C.teal, hAlign: "left", vAlign: "middle", indent: 1},
  section: {bold: true, color: C.tealText, size: 12},
  label: {indent: 1},
  money: {numFmt: FMT.money0},
  input: {numFmt: FMT.money0, color: C.input},
  total: {bold: true, numFmt: FMT.money0, borderTop: {style: "thin", color: C.rule}},
  totalLabel: {bold: true, borderTop: {style: "thin", color: C.rule}},
  grand: {bold: true, numFmt: FMT.money0, borderBottom: {style: "double", color: C.rule}},
  pct: {numFmt: FMT.pct1, italic: true},
  delta: {numFmt: '+"$"#,##0;[Red]-"$"#,##0;"–"'},
};

const INCOME = [
  {name: "Salary: Alex", budget: 4450, month: m => (m >= 7 ? 4620 : 4450)},
  {name: "Salary: Sam", budget: 3350, month: () => 3350},
  {name: "Freelance & other", budget: 300, month: (m, r) => r.int(0, 6) * 90 + (m === 12 ? 450 : 0)},
];

const CATEGORIES = [
  ["Rent", 1850], ["Childcare", 960], ["Utilities", 220], ["Groceries", 750], ["Dining out", 280], ["Transport", 330], ["Insurance", 150],
  ["Health", 110], ["Phone & internet", 150], ["Entertainment", 100], ["Clothing", 120], ["Gifts & giving", 120], ["Travel", 200], ["Student loan", 310],
];

/**
 * Near-pure function (deterministic: seeded PRNG). A year of household payments, sorted by date.
 *
 * @returns {Array<[number, string, string, string, number]>} [dateSerial, description, category, account, amount]
 *
 * @example transactions()[0] // [46023, "Rent: Linden Court apartments", "Rent", "Checking", 1850]
 */
export function transactions() {
  const r = randomTools(prng(SEED)), out = [];
  const add = (m, d, desc, cat, account, amount) => out.push([serial(YEAR, m, d), desc, cat, account, Math.round(amount * 100) / 100]);
  const days = m => new Date(Date.UTC(YEAR, m, 0)).getUTCDate();
  const winter = m => Math.cos(((m - 1) / 12) * 2 * Math.PI);  // 1 in January, -1 in July
  for (let m = 1; m <= 12; m++) {
    const card = () => (r.int(1, 10) === 1 ? "Cash" : "Credit card");
    add(m, 1, "Rent: Linden Court apartments", "Rent", "Checking", 1850);
    add(m, 2, "Little Acorns daycare", "Childcare", "Checking", m === 8 ? 640 : 960);  // August: two weeks closed
    add(m, 21, "Student loan payment", "Student loan", "Checking", 310);
    add(m, 12, "Northgrid Power", "Utilities", "Checking", 92 + 38 * winter(m) + r.int(0, 18));
    if (winter(m) > 0) add(m, 20, "Hearthline Gas", "Utilities", "Checking", 30 + 70 * winter(m));
    if (m % 2 === 0) add(m, 18, "City water & sewer", "Utilities", "Checking", r.int(68, 92));
    for (let i = r.int(6, 8); i > 0; i--) add(m, r.int(1, days(m)), r.pick(["Maple Street Market", "Greenleaf Grocers", "Harbor Co-op", "Corner Pantry"]), "Groceries", card(), r.int(4500, 17500) / 100);
    for (let i = r.int(3, 6); i > 0; i--) add(m, r.int(1, days(m)), r.pick(["Saffron Table", "Blue Door Diner", "Noodle Lab", "Juniper Café", "Taco Tandem"]), "Dining out", card(), r.int(1800, 9200) / 100);
    for (let i = r.int(2, 3); i > 0; i--) add(m, r.int(1, days(m)), "Rapid Fuel", "Transport", "Credit card", r.int(3800, 6200) / 100);
    add(m, 1, "Metro transit pass", "Transport", "Checking", 86);
    if (m === 4 || m === 10) add(m, r.int(5, 25), "Ridgeway Auto Care", "Transport", "Credit card", r.int(240, 420));
    add(m, 5, "Steadfast auto insurance", "Insurance", "Checking", 128);
    add(m, 5, "Homebase renters insurance", "Insurance", "Checking", 22);
    add(m, 3, "Ironleaf Gym", "Health", "Credit card", 45);
    if (r.int(1, 2) === 1) add(m, r.int(1, days(m)), "Willow Pharmacy", "Health", "Credit card", r.int(1200, 6000) / 100);
    if (m === 3 || m === 9) add(m, 14, "Bright Smile dental", "Health", "Credit card", 140);
    add(m, 8, "Skyline Mobile", "Phone & internet", "Checking", 85);
    add(m, 8, "Fibrewave internet", "Phone & internet", "Checking", 65);
    add(m, 10, "Reelbox streaming", "Entertainment", "Credit card", 15.99);
    add(m, 10, "Sonica music", "Entertainment", "Credit card", 10.99);
    for (let i = r.int(0, 2); i > 0; i--) add(m, r.int(1, days(m)), r.pick(["Riverside Cinema", "Concert tickets", "Board game café", "Museum of Light"]), "Entertainment", card(), r.int(2500, 9500) / 100);
    for (let i = r.int(0, 1) + (m === 9 || m === 11 ? 2 : 0); i > 0; i--) add(m, r.int(1, days(m)), r.pick(["Thread & Needle", "Northside Outfitters", "Sole Mates shoes"]), "Clothing", "Credit card", r.int(3000, 16000) / 100);
    add(m, 15, "Food bank donation", "Gifts & giving", "Checking", 25);
    if (r.int(1, 3) === 1) add(m, r.int(1, days(m)), "Birthday gift", "Gifts & giving", "Credit card", r.int(30, 90));
    if (m === 12) add(m, r.int(5, 20), "Holiday gifts", "Gifts & giving", "Credit card", r.int(380, 560));
  }
  add(4, 18, "Weekend cabin: Pine Hollow", "Travel", "Credit card", 268);
  add(7, 6, "Coastline Air", "Travel", "Credit card", 642);
  add(7, 11, "Seaview Inn", "Travel", "Credit card", 784.5);
  add(12, 27, "Mountain lodge", "Travel", "Credit card", 520);
  return out.sort((a, b) => a[0] - b[0]);
}

/**
 * Near-pure function (deterministic: seeded PRNG). The Household budget workbook.
 *
 * @returns {Object} WorkbookDoc
 *
 * @example buildBudget().sheets.map(s => s.name) // ["Overview", "Budget", "Transactions"]
 */
export function buildBudget() {
  const b = book("Household budget");
  const ov = b.sheet("Overview", {gridlines: false, tab: C.teal, active: true});
  const bud = b.sheet("Budget", {tab: C.tealDeep});
  const tx = b.sheet("Transactions", {tab: C.slate});
  const rows = transactions();
  const txLast = TX_FIRST_ROW + TX_ROOM_ROWS - 1;
  const txCol = col => `Transactions!$${col}$${TX_FIRST_ROW}:$${col}$${txLast}`;

  // ---------- Budget ----------
  // Row layout: income rows 6..8, total 9; spending rows SP1..SPN, then total, net, rate, cumulative
  const SP1 = 12, SPN = SP1 + CATEGORIES.length - 1, TOT = SPN + 1, NET = TOT + 2, RATE = NET + 1, SOFAR = RATE + 1;
  const OV1 = 27, OVN = OV1 + CATEGORIES.length - 1, OVT = OVN + 1;  // Overview category table rows
  const monthCols = MONTHS.map((_, i) => String.fromCharCode(67 + i));  // C..N
  bud.set("A1", `Budget ${YEAR}`, S.title).merge("A1:Q1").height(1, 40);
  bud.set("A2", "Income and monthly budgets are typed in (blue). Spending is summed from the Transactions sheet by category and month.", S.subtitle).merge("A2:Q2");
  bud.row("A4", ["Category", "Budget / mo"], [S.headerLeft, S.header]);
  bud.row("C4", MONTHS.map((_, i) => serial(YEAR, i + 1, 1)), {...S.header, numFmt: FMT.month});
  bud.row("O4", ["Total", "Avg / mo", "vs budget"], S.header).height(4, 26);
  bud.set("A5", "Income", S.section);
  const r = randomTools(prng(SEED + 1));
  INCOME.forEach((inc, i) => {
    const row = 6 + i;
    bud.set(`A${row}`, inc.name, S.label).set(`B${row}`, inc.budget, S.input);
    bud.row(`C${row}`, MONTHS.map((_, m) => inc.month(m + 1, r)), S.input);
    bud.row(`O${row}`, [`=SUM(C${row}:N${row})`, `=O${row}/12`, `=P${row}-B${row}`], [S.money, S.money, S.delta]);
  });
  bud.set("A9", "Total income", S.totalLabel).set("B9", "=SUM(B6:B8)", S.total);
  bud.row("C9", monthCols.map(c => `=SUM(${c}6:${c}8)`), S.total);
  bud.row("O9", ["=SUM(C9:N9)", "=O9/12", "=P9-B9"], [S.total, S.total, {...S.total, ...S.delta}]);

  bud.set("A11", "Spending", S.section);
  CATEGORIES.forEach(([name, budget], i) => {
    const row = SP1 + i;
    bud.set(`A${row}`, name, S.label).set(`B${row}`, budget, S.input);
    bud.row(`C${row}`, monthCols.map(c => `=SUMIFS(${txCol("E")},${txCol("C")},$A${row},${txCol("A")},">="&${c}$4,${txCol("A")},"<"&EDATE(${c}$4,1))`), S.money);
    bud.row(`O${row}`, [`=SUM(C${row}:N${row})`, `=O${row}/12`, `=P${row}-B${row}`], [S.money, S.money, S.delta]);
  });
  bud.set(`A${TOT}`, "Total spending", S.totalLabel).set(`B${TOT}`, `=SUM(B${SP1}:B${SPN})`, S.total);
  bud.row(`C${TOT}`, monthCols.map(c => `=SUM(${c}${SP1}:${c}${SPN})`), S.total);
  bud.row(`O${TOT}`, [`=SUM(C${TOT}:N${TOT})`, `=O${TOT}/12`, `=P${TOT}-B${TOT}`], [S.total, S.total, {...S.total, ...S.delta}]);

  bud.set(`A${NET}`, "Net saved", {bold: true}).set(`B${NET}`, `=B9-B${TOT}`, S.grand);
  bud.row(`C${NET}`, monthCols.map(c => `=${c}9-${c}${TOT}`), S.grand).row(`O${NET}`, [`=O9-O${TOT}`, `=O${NET}/12`], S.grand);
  bud.set(`A${RATE}`, "Savings rate", {italic: true, indent: 1}).set(`B${RATE}`, `=B${NET}/B9`, S.pct);
  bud.row(`C${RATE}`, monthCols.map(c => `=${c}${NET}/${c}9`), S.pct).set(`O${RATE}`, `=O${NET}/O9`, {...S.pct, bold: true});
  bud.set(`A${SOFAR}`, "Saved so far", {italic: true, indent: 1});
  bud.row(`C${SOFAR}`, monthCols.map((c, i) => (i ? `=${monthCols[i - 1]}${SOFAR}+${c}${NET}` : `=C${NET}`)), {numFmt: FMT.money0, color: C.slate});
  bud.width("A", 170).width("B", 96).width("C:N", 74).width("O:P", 92).width("Q", 88).freeze(4, 2);
  bud.cf({type: "formula", range: `C${SP1}:N${SPN}`, formula: `=C${SP1}>$B${SP1}`, style: {fill: C.over, color: C.overText, bold: true}});
  bud.cf({type: "colorScale", range: `C${RATE}:N${RATE}`, colors: ["#F8696B", "#FFEB84", "#63BE7B"]});
  bud.cf({type: "dataBar", range: `O${SP1}:O${SPN}`, colors: ["#14B8A6"]});
  bud.cf({type: "iconSet", range: `Q${SP1}:Q${SPN}`, icons: "arrows3", reverse: true});
  bud.validation({type: "decimal", range: "B6:N8", operator: "gte", values: [0], errorMessage: "Income is an amount of money, zero or more.", prompt: "Type this month's take-home pay."});
  bud.validation({type: "decimal", range: `B${SP1}:B${SPN}`, operator: "gte", values: [0], errorMessage: "A monthly budget is zero or more.", prompt: "Monthly budget for this category."});

  // ---------- Transactions ----------
  tx.set("A1", "Transactions", S.title).merge("A1:E1").height(1, 40);
  tx.set("A2", `Every card, bank and cash payment in ${YEAR}. Add payments below; pick a category from the list.`, S.subtitle).merge("A2:F2");
  tx.row("A4", ["Date", "Description", "Category", "Account", "Amount"], [S.headerLeft, S.headerLeft, S.headerLeft, S.headerLeft, S.header]).height(4, 26);
  tx.rows(`A${TX_FIRST_ROW}`, rows, [{numFmt: "ddd d mmm"}, null, null, {color: C.slate}, S.money]);
  const txEnd = TX_FIRST_ROW + rows.length - 1;
  tx.width("A", 104).width("B", 230).width("C", 140).width("D", 108).width("E", 96).freeze(4, 0);
  tx.filter(`A4:E${txEnd}`);
  tx.validation({type: "list", range: `C${TX_FIRST_ROW}:C${txLast}`, source: `=Budget!$A$${SP1}:$A$${SPN}`, errorMessage: "Pick a category from the Budget sheet.", prompt: "Spending category"});
  tx.validation({type: "list", range: `D${TX_FIRST_ROW}:D${txLast}`, source: "Checking,Credit card,Cash"});
  tx.validation({type: "date", range: `A${TX_FIRST_ROW}:A${txLast}`, operator: "between", values: [`${YEAR}-01-01`, `${YEAR}-12-31`], errorMessage: `This sheet holds ${YEAR} only.`});
  tx.validation({type: "decimal", range: `E${TX_FIRST_ROW}:E${txLast}`, operator: "gt", values: [0], errorMessage: "Amounts are positive; refunds go in as a note."});
  tx.cf({type: "top10", range: `E${TX_FIRST_ROW}:E${txEnd}`, rank: 10, style: {bold: true, color: C.tealText}});

  // ---------- Overview ----------
  ov.width("A", 24).width("B", 140).width("C:F", 100).width("G", 24).width("H:M", 90);
  ov.set("B1", `Household budget ${YEAR}`, S.title).merge("B1:M1").height(1, 46);
  ov.set("B2", "The Rivera household: where the money came from, where it went, and what was left.", S.subtitle).merge("B2:M2");
  const tiles = [
    ["B", "C", "INCOME", "=Budget!O9", "=Budget!P9", C.tealDeep, C.tealPale, FMT.money0, '"≈ $"#,##0" a month"'],
    ["D", "F", "SPENDING", `=Budget!O${TOT}`, `=Budget!P${TOT}`, C.rustDeep, C.rustPale, FMT.money0, '"≈ $"#,##0" a month"'],
    ["H", "J", "SAVED", `=Budget!O${NET}`, `=Budget!O${NET}/Budget!O9`, C.tealDeep, C.tealPale, FMT.money0, '0.0%" of income"'],
    ["K", "M", "OVER BUDGET", `=COUNTIF(Budget!Q${SP1}:Q${SPN},">0")`, `=SUMIF(Budget!Q${SP1}:Q${SPN},">0")*12`, C.rustDeep, C.rustPale, '0" categories"', '"$"#,##0" a year over"'],
  ];
  for (const [c1, c2, label, value, note, fill, pale, fmt, noteFmt] of tiles) {
    ov.merge(`${c1}4:${c2}4`, {fill, color: pale, bold: true, size: 9, indent: 1, vAlign: "bottom"}).set(`${c1}4`, label);
    ov.merge(`${c1}5:${c2}5`, {fill, color: "#FFFFFF", bold: true, size: 22, indent: 1, numFmt: fmt, hAlign: "left"}).set(`${c1}5`, value);
    ov.merge(`${c1}6:${c2}6`, {fill, color: pale, size: 9, indent: 1, numFmt: noteFmt, hAlign: "left", vAlign: "top"}).set(`${c1}6`, note);
  }
  ov.height(4, 24).height(5, 40).height(6, 22);

  ov.set("B8", "Income vs spending by month", S.section);
  ov.row("B9", ["Month", "Income", "Spending", "Saved", "Rate"], [S.headerLeft, S.header, S.header, S.header, S.header]);
  MONTHS.forEach((m, i) => {
    const c = monthCols[i], row = 10 + i;
    ov.row(`B${row}`, [m, `=Budget!${c}9`, `=Budget!${c}${TOT}`, `=C${row}-D${row}`, `=E${row}/C${row}`], [S.label, S.money, S.money, S.money, S.pct]);
  });
  ov.row("B22", ["Year", "=SUM(C10:C21)", "=SUM(D10:D21)", "=SUM(E10:E21)", "=E22/C22"], [S.totalLabel, S.total, S.total, S.total, {...S.total, numFmt: FMT.pct1}]);
  ov.cf({type: "cellIs", range: "E10:E21", operator: "lt", values: [0], style: {color: C.overText, bold: true}});
  ov.cf({type: "dataBar", range: "E10:E21", colors: ["#14B8A6"]});
  ov.chart({type: "column", range: "B9:D21", anchor: "H8", w: 540, h: 290, title: "Income vs spending", colors: [C.teal, "#C2410C"], legend: "top"});

  ov.set(`B${OV1 - 2}`, "Where the money went", S.section);
  ov.row(`B${OV1 - 1}`, ["Category", "Spent", "Budget", "Share", "vs budget"], [S.headerLeft, S.header, S.header, S.header, S.header]);
  CATEGORIES.forEach(([name], i) => {
    const row = OV1 + i, src = SP1 + i;
    ov.row(`B${row}`, [`=Budget!A${src}`, `=Budget!O${src}`, `=Budget!B${src}*12`, `=C${row}/$C$${OVT}`, `=C${row}-D${row}`], [S.label, S.money, S.money, S.pct, S.delta]);
  });
  ov.row(`B${OVT}`, ["Total", `=SUM(C${OV1}:C${OVN})`, `=SUM(D${OV1}:D${OVN})`, `=SUM(E${OV1}:E${OVN})`, `=C${OVT}-D${OVT}`], [S.totalLabel, S.total, S.total, {...S.total, numFmt: FMT.pct}, {...S.total, ...S.delta}]);
  ov.cf({type: "dataBar", range: `E${OV1}:E${OVN}`, colors: ["#F97316"]});
  ov.cf({type: "cellIs", range: `F${OV1}:F${OVN}`, operator: "gt", values: [0], style: {color: "#DC2626", bold: true}});
  ov.chart({type: "doughnut", range: `B${OV1 - 1}:C${OVN}`, anchor: `H${OV1 - 2}`, w: 540, h: 320, title: "Spending by category", legend: "right",
    colors: ["#0F766E", "#14B8A6", "#5EEAD4", "#C2410C", "#F97316", "#FDBA74", "#334155", "#64748B", "#94A3B8", "#A16207", "#EAB308", "#FDE047", "#7C3AED", "#A78BFA"]});
  return b.doc();
}
