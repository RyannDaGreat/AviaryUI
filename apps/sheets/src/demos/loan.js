/**
 * Demo: Loan amortization calculator. Calculator (validated inputs bound to named ranges, PMT summary, payoff date,
 * interest saved by extra payments, year-by-year tables and two charts) and Schedule (360 rows of payment formulas:
 * EDATE dates, interest, principal, balance, interest to date). Every number follows the inputs.
 */
import {book, serial, FMT} from "./builder.js";

const SCHEDULE_ROWS = 360;  // a 30-year monthly loan; the Calculator warns when the term needs more rows
const FIRST = 5;            // first payment row on Schedule
const LAST = FIRST + SCHEDULE_ROWS - 1;
const YEARS_SHOWN = 30;     // rows in the year-by-year tables, matching SCHEDULE_ROWS at 12 payments a year
const PAID_OFF = 0.005;     // a balance under half a cent is paid off (floating-point remainder)

// Palette: navy headers, pale blue input cells (the convention for "type here"), green for money saved.
const C = {navy: "#1E3A8A", blue: "#2563EB", inputFill: "#DBEAFE", inputText: "#1E3A8A", slate: "#64748B", rule: "#94A3B8",
  green: "#15803D", greenFill: "#BBF7D0", line: "#3B82F6", orange: "#F97316"};
const FONT_TITLE = "Caladea";

const S = {
  title: {font: FONT_TITLE, size: 24, bold: true},
  subtitle: {italic: true, color: C.slate},
  section: {bold: true, size: 12, color: C.blue, borderBottom: {style: "thin", color: C.rule}},
  label: {indent: 1},
  input: {fill: C.inputFill, color: C.inputText, bold: true, hAlign: "right", borderBottom: {style: "thin", color: C.blue}},
  out: {bold: true, hAlign: "right"},
  header: {bold: true, fill: C.navy, hAlign: "center", vAlign: "middle", wrap: true},
  money: {numFmt: FMT.money},
  money0: {numFmt: FMT.money0},
  note: {italic: true, color: C.slate, size: 10},
};

/**
 * Pure function. The formulas of one schedule row (1-based sheet row), referring to the row above.
 *
 * @param {number} row
 * @returns {string[]} cells A..K: No., Date, Opening balance, Payment, Extra, Total paid, Interest, Principal, Closing balance, Interest to date, Year
 *
 * @example scheduleRow(6)[6] // '=IF(A6="","",C6*AnnualRate/PerYear)'
 */
export function scheduleRow(row) {
  const p = row - 1, first = row === FIRST, blank = f => `=IF(A${row}="","",${f})`;
  return [
    first ? 1 : `=IF(A${p}="","",IF(AND(I${p}>${PAID_OFF},A${p}<TermYears*PerYear),A${p}+1,""))`,
    blank(`IF(MOD(12,PerYear)=0,EDATE(FirstPayment,(A${row}-1)*12/PerYear),FirstPayment+ROUND((A${row}-1)*365.25/PerYear,0))`),
    first ? "=LoanAmount" : blank(`I${p}`),
    blank(`MIN(Payment,C${row}+G${row})`),
    blank(`MIN(ExtraPayment,C${row}+G${row}-D${row})`),
    blank(`D${row}+E${row}`),
    blank(`C${row}*AnnualRate/PerYear`),
    blank(`F${row}-G${row}`),
    blank(`C${row}-H${row}`),
    first ? `=G${row}` : blank(`G${row}+N(J${p})`),
    blank(`ROUNDUP(A${row}/PerYear,0)`),
  ];
}

/**
 * Near-pure function (returns a fresh document). The Loan amortization workbook.
 *
 * @returns {Object} WorkbookDoc
 *
 * @example buildLoan().names.map(n => n.name).slice(0, 3) // ["LoanAmount", "AnnualRate", "TermYears"]
 */
export function buildLoan() {
  const b = book("Loan amortization calculator");
  const calc = b.sheet("Calculator", {gridlines: false, tab: C.navy, active: true});
  const sch = b.sheet("Schedule", {tab: C.blue});
  const col = c => `Schedule!$${c}$${FIRST}:$${c}$${LAST}`;

  // ---------- Calculator: inputs ----------
  calc.width("A", 20).width("B", 190).width("C:D", 120).width("E", 28).width("F", 200).width("G:H", 120).width("I", 28).width("J:Q", 72);
  calc.set("B1", "Loan amortization", S.title).merge("B1:H1").height(1, 48);
  calc.set("B2", "Change the blue cells. The payment, schedule, savings and charts all follow.", S.subtitle).merge("B2:H2");
  calc.set("B4", "Loan", S.section).style("C4:D4", S.section);
  const inputs = [
    ["LoanAmount", "Loan amount", 425000, FMT.money0],
    ["AnnualRate", "Annual interest rate", 0.0625, FMT.pct2],
    ["TermYears", "Term (years)", 30, "0"],
    ["PerYear", "Payments per year", 12, "0"],
    ["FirstPayment", "First payment date", serial(2027, 2, 1), FMT.dateLong],
    ["ExtraPayment", "Extra each period", 200, FMT.money0],
  ];
  inputs.forEach(([name, label, value, numFmt], i) => {
    const row = 5 + i;
    calc.set(`B${row}`, label, S.label).set(`C${row}`, value, {...S.input, numFmt});
    b.name(name, calc.abs(`C${row}`));
  });
  calc.set("B12", '=IF(TermYears*PerYear>' + SCHEDULE_ROWS + ',"Note: the schedule shows the first ' + SCHEDULE_ROWS + ' payments.","")', {...S.note, color: "#DC2626"}).merge("B12:D12");
  calc.validation({type: "decimal", range: "C5", operator: "gt", values: [0], errorMessage: "The loan amount is above zero.", prompt: "How much you borrow."});
  calc.validation({type: "decimal", range: "C6", operator: "gte", values: [0], errorMessage: "The rate is zero or more.", prompt: "Yearly rate, typed as a percentage: 6.25%."});
  calc.validation({type: "whole", range: "C7", operator: "gt", values: [0], errorMessage: "The term is a whole number of years."});
  // the Schedule sheet has SCHEDULE_ROWS rows of formulas: a longer loan is not wrong, only cut short, so warn
  calc.validation({type: "custom", range: "C7", formula: `=C7*C8<=${SCHEDULE_ROWS}`, errorStyle: "warning", errorMessage: `The schedule has ${SCHEDULE_ROWS} rows; later payments will not show.`});
  calc.validation({type: "list", range: "C8", source: "1,2,4,12,24,26,52", prompt: "12 = monthly, 26 = every two weeks, 52 = weekly."});
  // the 1900 date system that formulas use is only correct after 1900-02-28
  calc.validation({type: "date", range: "C9", operator: "gt", values: ["1900-03-01"], errorMessage: "Type a date, e.g. 2027-02-01."});
  calc.validation({type: "decimal", range: "C10", operator: "gte", values: [0], errorMessage: "Extra payment is zero or more.", prompt: "Added to every payment; pays the loan off sooner."});

  // ---------- Calculator: summary ----------
  calc.set("F4", "Summary", S.section).style("G4:H4", S.section);
  const summary = [
    ["Scheduled payment", "=PMT(AnnualRate/PerYear,TermYears*PerYear,-LoanAmount)", FMT.money],
    ["Payment with extra", "=Payment+ExtraPayment", FMT.money],
    ["Number of payments", `=COUNT(${col("A")})`, FMT.int],
    ["Payoff date", `=MAX(${col("B")})`, FMT.dateLong],
    ["Total interest", `=SUM(${col("G")})`, FMT.money],
    ["Total paid", "=LoanAmount+G9", FMT.money],
    ["Interest without extra", "=Payment*TermYears*PerYear-LoanAmount", FMT.money],
    ["Interest saved", "=G11-G9", FMT.money],
    ["Time saved", "=(TermYears*PerYear-G7)/PerYear", '0.0" years"'],
  ];
  summary.forEach(([label, formula, numFmt], i) => {
    const row = 5 + i;
    calc.set(`F${row}`, label, S.label).set(`G${row}`, formula, {...S.out, numFmt});
  });
  b.name("Payment", calc.abs("G5"));
  calc.style("F12:G13", {color: C.green}).style("G5", {size: 14});
  calc.set("H5", "per period", S.note).set("H8", '="after "&ROUND((G8-FirstPayment)/365.25,1)&" years"', S.note);
  calc.set("H12", "=IF(G11>0,G12/G11,0)", {...S.note, numFmt: '0%" less"'});

  // ---------- Calculator: year-by-year tables ----------
  const Y1 = 18;  // header row of the year tables
  calc.set(`B${Y1 - 1}`, "Balance by year", S.section).style(`C${Y1 - 1}:D${Y1 - 1}`, S.section);
  calc.set(`F${Y1 - 1}`, "Where each year's payments go", S.section).style(`G${Y1 - 1}:H${Y1 - 1}`, S.section);
  calc.row(`B${Y1}`, ["Year", "Balance", "Interest to date"], S.header).row(`F${Y1}`, ["Year", "Interest", "Principal"], S.header).height(Y1, 24);
  for (let y = 1; y <= YEARS_SHOWN; y++) {
    const row = Y1 + y, upTo = `"<="&B${row}`;
    calc.row(`B${row}`, [y, `=MAX(0,LoanAmount-SUMIFS(${col("H")},${col("K")},${upTo}))`, `=SUMIFS(${col("G")},${col("K")},${upTo})`], [{hAlign: "center"}, S.money0, S.money0]);
    calc.row(`F${row}`, [`=B${row}`, `=SUMIFS(${col("G")},${col("K")},F${row})`, `=SUMIFS(${col("H")},${col("K")},F${row})`], [{hAlign: "center"}, S.money0, S.money0]);
  }
  const yEnd = Y1 + YEARS_SHOWN;
  calc.cf({type: "dataBar", range: `C${Y1 + 1}:C${yEnd}`, colors: [C.line]});
  calc.cf({type: "formula", range: `G${Y1 + 1}:H${yEnd}`, formula: `=$G${Y1 + 1}+$H${Y1 + 1}=0`, style: {color: C.rule}});
  calc.chart({type: "line", range: `B${Y1}:D${yEnd}`, anchor: "J4", w: 576, h: 270, title: "Balance and interest paid", headers: true, colors: [C.line, C.orange], legend: "top"});
  calc.chart({type: "area", range: `F${Y1}:H${yEnd}`, anchor: "J20", w: 576, h: 270, title: "Interest vs principal each year", headers: true, stacked: true, colors: [C.orange, C.line], legend: "top"});

  // ---------- Schedule ----------
  sch.set("A1", "Payment schedule", S.title).merge("A1:K1").height(1, 44);
  sch.set("A2", `One row per payment, ${SCHEDULE_ROWS} rows. Rows after the payoff stay blank. The payoff row is green.`, S.subtitle).merge("A2:K2");
  sch.row("A4", ["No.", "Date", "Opening balance", "Payment", "Extra", "Total paid", "Interest", "Principal", "Closing balance", "Interest to date", "Year"], S.header).height(4, 36);
  const fmts = [{hAlign: "center", color: C.slate}, {numFmt: FMT.date}, S.money, S.money, S.money, S.money, S.money, S.money, {...S.money, bold: true}, S.money, {hAlign: "center", color: C.slate}];
  for (let row = FIRST; row <= LAST; row++) sch.row(`A${row}`, scheduleRow(row), fmts);
  sch.width("A", 52).width("B", 96).width("C:J", 112).width("K", 52).freeze(4, 2);
  sch.cf({type: "formula", range: `A${FIRST}:K${LAST}`, formula: `=AND(ISNUMBER($A${FIRST}),MOD($A${FIRST},PerYear)=0)`, style: {bold: true}});
  sch.cf({type: "formula", range: `A${FIRST}:K${LAST}`, formula: `=AND(ISNUMBER($A${FIRST}),$I${FIRST}<${PAID_OFF})`, style: {fill: C.greenFill, color: "#14532D", bold: true}});
  sch.cf({type: "dataBar", range: `I${FIRST}:I${LAST}`, colors: [C.line]});
  return b.doc();
}
