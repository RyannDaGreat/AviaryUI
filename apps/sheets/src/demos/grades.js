/**
 * Demo: Grade book. Grades (30 students x 13 assignments, per-item weights from Setup, SUMPRODUCT weighted score,
 * letter by approximate VLOOKUP, grade points by XLOOKUP, rank, class statistics, grade distribution chart) and
 * Setup (category weights and the letter scale). Scores are validated 0-100; colour scale, missing and failing
 * highlights.
 */
import {book, prng, randomTools} from "./builder.js";

const SEED = 201;
const FIRST = 7;                 // first student row on Grades
const STUDENT_COUNT = 30;
const LAST = FIRST + STUDENT_COUNT - 1;
const PASS = 60;                 // weighted score needed to pass (the D- line of the scale)
const MISSING_CHANCE = 0.03;     // share of homework and quizzes not handed in

const CATEGORIES = [  // name, item headers, weight
  ["Homework", ["HW 1", "HW 2", "HW 3", "HW 4", "HW 5", "HW 6"], 0.25],
  ["Quizzes", ["Quiz 1", "Quiz 2", "Quiz 3", "Quiz 4"], 0.15],
  ["Midterm", ["Midterm"], 0.2],
  ["Project", ["Project"], 0.15],
  ["Final", ["Final"], 0.25],
];
const SCALE = [[0, "F", 0], [60, "D-", 0.7], [63, "D", 1], [67, "D+", 1.3], [70, "C-", 1.7], [73, "C", 2], [77, "C+", 2.3],
  [80, "B-", 2.7], [83, "B", 3], [87, "B+", 3.3], [90, "A-", 3.7], [93, "A", 4], [97, "A+", 4]];
const FIRST_NAMES = ["Amara", "Ben", "Chloe", "Dev", "Elena", "Felix", "Grace", "Hugo", "Isla", "Jonah", "Keiko", "Liam", "Mina", "Nico", "Olivia",
  "Pavel", "Quinn", "Rhea", "Sami", "Talia", "Umar", "Vera", "Wes", "Ximena", "Yusuf", "Zoe", "Arjun", "Bea", "Caleb", "Dalia"];
const LAST_NAMES = ["Abara", "Brooks", "Castellano", "Dimitrov", "Eriksen", "Fontaine", "Gupta", "Halloran", "Ito", "Jansen", "Kowalski", "Lindgren",
  "Moreau", "Nakamura", "Osei", "Petrova", "Quintero", "Rahman", "Silva", "Tanaka", "Ueda", "Varga", "Whitfield", "Xu", "Yilmaz", "Zamora",
  "Adeyemi", "Bauer", "Chen", "Duarte"];

// Palette: forest green headers and an ochre accent; red for failing and amber for missing work.
const C = {head: "#166534", band: "#14532D", accent: "#15803D", slate: "#64748B", rule: "#94A3B8", fail: "#DC2626", missing: "#FDE68A", missingText: "#713F12"};
const FONT = "Arimo";

const S = {
  base: {font: FONT},
  title: {font: "Playfair Display", size: 22, bold: true},
  subtitle: {font: FONT, italic: true, color: C.slate, size: 10},
  band: {font: FONT, bold: true, fill: C.band, hAlign: "center", vAlign: "middle", size: 10},
  header: {font: FONT, bold: true, fill: C.head, hAlign: "center", vAlign: "middle", size: 10, wrap: true},
  headerLeft: {font: FONT, bold: true, fill: C.head, hAlign: "left", vAlign: "middle", size: 10, indent: 1},
  weight: {font: FONT, italic: true, color: C.slate, numFmt: "0.0%", hAlign: "center", size: 9},
  score: {font: FONT, hAlign: "center", numFmt: "0"},
  name: {font: FONT, indent: 1},
  id: {font: "Cousine", size: 9, color: C.slate},
  stat: {font: FONT, hAlign: "center", numFmt: "0.0", italic: true},
  statLabel: {font: FONT, bold: true, indent: 1},
  section: {font: FONT, bold: true, size: 12, color: C.accent},
};

/**
 * Pure function. Clamp a generated score to the 0-100 percentage scale and round it (scores are percentages).
 *
 * @param {number} x
 * @returns {number}
 *
 * @example toScore(104.6) // 100
 * @example toScore(71.4) // 71
 */
const toScore = x => Math.round(Math.min(100, Math.max(0, x)));

/**
 * Near-pure function (deterministic: seeded PRNG). Students sorted by last name, each with 13 scores (null = missing).
 *
 * @returns {Array<{name: string, id: string, scores: Array<number|null>}>}
 *
 * @example students()[0].name // "Abara, Amara"
 */
export function students() {
  const rand = prng(SEED), r = randomTools(rand);
  const offsets = [6, 6, 6, 6, 6, 6, 0, 0, 0, 0, -3, 4, -2];  // homework is easier, exams harder
  const noise = [6, 6, 6, 6, 6, 6, 9, 9, 9, 9, 8, 6, 8];
  const people = FIRST_NAMES.map((first, i) => ({first, last: LAST_NAMES[(i * 7) % LAST_NAMES.length]}));
  return people.sort((a, b) => a.last.localeCompare(b.last)).map((p, i) => {
    const ability = i % 11 === 4 ? r.normal(54, 4) : r.normal(80, 8);  // a few students who struggle
    const scores = offsets.map((off, k) => (k < 10 && rand() < MISSING_CHANCE ? null : toScore(r.normal(ability + off, noise[k]))));
    return {name: `${p.last}, ${p.first}`, id: `S26-${String(1041 + i * 13).padStart(5, "0")}`, scores};
  });
}

/**
 * Near-pure function (deterministic: seeded PRNG). The Grade book workbook.
 *
 * @returns {Object} WorkbookDoc
 *
 * @example buildGrades().sheets.map(s => s.name) // ["Grades", "Setup"]
 */
export function buildGrades() {
  const b = book("Grade book");
  const g = b.sheet("Grades", {tab: C.head, active: true});
  const setup = b.sheet("Setup", {tab: C.slate});

  // ---------- Setup ----------
  setup.set("A1", "Setup", S.title).merge("A1:D1").height(1, 40);
  setup.set("A2", "Category weights must total 100%. The scale gives the lowest score for each letter.", S.subtitle).merge("A2:F2");
  setup.row("A4", ["Category", "Items", "Weight", "Per item"], [S.headerLeft, S.header, S.header, S.header]);
  CATEGORIES.forEach(([name, items, weight], i) => {
    const row = 5 + i;
    setup.row(`A${row}`, [name, items.length, weight, `=C${row}/B${row}`], [S.name, {...S.score}, {font: FONT, numFmt: "0%", color: "#2563EB", hAlign: "center"}, S.weight]);
  });
  const wTotal = 5 + CATEGORIES.length;
  setup.row(`A${wTotal}`, ["Total", `=SUM(B5:B${wTotal - 1})`, `=SUM(C5:C${wTotal - 1})`], [S.statLabel, {...S.score, bold: true}, {font: FONT, bold: true, numFmt: "0%", hAlign: "center"}]);
  setup.cf({type: "cellIs", range: `C${wTotal}`, operator: "neq", values: [1], style: {fill: "#FECACA", color: "#7F1D1D"}});
  setup.validation({type: "decimal", range: `C5:C${wTotal - 1}`, operator: "between", values: [0, 1], errorMessage: "A weight is a percentage from 0% to 100%."});
  const sc1 = wTotal + 3, scN = sc1 + SCALE.length - 1;  // letter scale rows
  setup.row(`A${sc1 - 1}`, ["Min score", "Letter", "Points"], [S.header, S.header, S.header]);
  setup.rows(`A${sc1}`, SCALE, [S.score, {...S.score, bold: true}, {...S.score, numFmt: "0.0"}]);
  setup.width("A", 120).width("B:D", 90).freeze(0, 0);
  b.name("Scale", `=Setup!$A$${sc1}:$C$${scN}`);

  // ---------- Grades: headers ----------
  const items = CATEGORIES.flatMap(([cat, names], ci) => names.map(n => ({cat, n, ci})));
  const col = i => String.fromCharCode(67 + i);  // C.. for item i
  const lastItem = col(items.length - 1);        // O
  const [P, Q, R, Sx] = ["P", "Q", "R", "S"];    // result columns: weighted, letter, points, rank
  g.set("A1", "Biology 201 · Fall 2026", S.title).merge("A1:S1").height(1, 42);
  g.set("A2", "Scores are percentages, 0–100. A blank is missing work and counts as zero in the weighted score. Weights and the letter scale are on Setup.", S.subtitle).merge("A2:S2");
  let c0 = 0;
  for (const [cat, names] of CATEGORIES) {
    const a = col(c0), z = col(c0 + names.length - 1);
    if (a === z) g.set(`${a}4`, cat, S.band); else g.merge(`${a}4:${z}4`, S.band).set(`${a}4`, cat);
    c0 += names.length;
  }
  g.merge("P4:S4", S.band).set("P4", "Result").merge("A4:B4", S.band).set("A4", "Student");
  g.row("A5", ["Name", "ID"], S.headerLeft).row("C5", items.map(it => it.n), S.header).row("P5", ["Weighted", "Letter", "Points", "Rank"], S.header);
  g.set("A6", "Weight per item", {...S.weight, hAlign: "left", indent: 1});
  g.row("C6", items.map(it => `=Setup!$D$${5 + it.ci}`), S.weight);
  g.height(4, 22).height(5, 30);

  // ---------- Grades: students ----------
  students().forEach((st, i) => {
    const row = FIRST + i;
    g.row(`A${row}`, [st.name, st.id, ...st.scores], [S.name, S.id, ...st.scores.map(() => S.score)]);
    g.row(`P${row}`, [
      `=SUMPRODUCT(C${row}:${lastItem}${row},$C$6:$${lastItem}$6)/SUM($C$6:$${lastItem}$6)`,
      `=VLOOKUP(P${row},Scale,2,TRUE())`,
      `=XLOOKUP(P${row},Setup!$A$${sc1}:$A$${scN},Setup!$C$${sc1}:$C$${scN},0,-1)`,
      `=COUNTIF($P$${FIRST}:$P$${LAST},">"&P${row})+1`,
    ], [{...S.score, numFmt: "0.0", bold: true}, {...S.score, bold: true}, {...S.score, numFmt: "0.0"}, {...S.score, color: C.slate}]);
  });
  const scores = `C${FIRST}:${lastItem}${LAST}`;
  g.validation({type: "decimal", range: scores, operator: "between", values: [0, 100], errorMessage: "Scores are percentages from 0 to 100.", prompt: "Score, 0–100. Leave blank if missing."});
  g.cf({type: "colorScale", range: scores, colors: ["#F8696B", "#FFEB84", "#63BE7B"]});
  g.cf({type: "blank", range: scores, style: {fill: C.missing, color: C.missingText}});
  g.cf({type: "dataBar", range: `P${FIRST}:P${LAST}`, colors: ["#22C55E"]});
  g.cf({type: "formula", range: `A${FIRST}:B${LAST}`, formula: `=$P${FIRST}<${PASS}`, style: {color: C.fail, bold: true}});
  g.cf({type: "cellIs", range: `Q${FIRST}:Q${LAST}`, operator: "eq", values: ["F"], style: {fill: "#FECACA", color: "#7F1D1D"}});
  g.cf({type: "top10", range: `P${FIRST}:P${LAST}`, rank: 3, style: {color: C.accent}});

  // ---------- Grades: class statistics ----------
  const st1 = LAST + 2;
  const stats = [["Average", "AVERAGE"], ["Median", "MEDIAN"], ["Std deviation", "STDEV.S"], ["Lowest", "MIN"], ["Highest", "MAX"]];
  g.set(`A${st1}`, "Class statistics", S.section);
  stats.forEach(([label, fn], i) => {
    const row = st1 + 1 + i;
    g.set(`A${row}`, label, S.statLabel);
    g.row(`C${row}`, [...items.map((_, k) => col(k)), P].map(cc => `=${fn}(${cc}${FIRST}:${cc}${LAST})`), S.stat);
  });
  const miss = st1 + 1 + stats.length;
  g.set(`A${miss}`, "Missing", S.statLabel).row(`C${miss}`, items.map((_, k) => `=COUNTBLANK(${col(k)}${FIRST}:${col(k)}${LAST})`), {...S.stat, numFmt: "0"});
  g.cf({type: "cellIs", range: `C${miss}:${lastItem}${miss}`, operator: "gt", values: [0], style: {color: "#B45309", bold: true}});
  g.style(`A${st1 + 1}:${P}${st1 + 1}`, {borderTop: {style: "thin", color: C.rule}});

  // ---------- Grades: distribution ----------
  g.set("U4", "Grade distribution", S.section);
  g.row("U5", ["Grade", "Students", "Share"], [S.headerLeft, S.header, S.header]);
  ["A", "B", "C", "D", "F"].forEach((letter, i) => {
    const row = 6 + i;
    g.row(`U${row}`, [letter, `=COUNTIF($Q$${FIRST}:$Q$${LAST},"${letter}*")`, `=V${row}/COUNT($P$${FIRST}:$P$${LAST})`], [{...S.name, bold: true}, S.score, {...S.score, numFmt: "0%"}]);
  });
  g.row("U12", ["Class average", `=AVERAGE(P${FIRST}:P${LAST})`], [S.statLabel, {...S.score, numFmt: "0.0", bold: true}]);
  g.row("U13", ["Pass rate", `=COUNTIF(P${FIRST}:P${LAST},">="&${PASS})/COUNT(P${FIRST}:P${LAST})`], [S.statLabel, {...S.score, numFmt: "0%", bold: true}]);
  g.row("U14", ["Class GPA", `=AVERAGE(R${FIRST}:R${LAST})`], [S.statLabel, {...S.score, numFmt: "0.00", bold: true}]);
  g.cf({type: "dataBar", range: "W6:W10", colors: [C.accent]});
  g.chart({type: "column", range: "U5:V10", anchor: "U16", w: 380, h: 250, title: "Students by grade", legend: "none", colors: [C.accent]});

  g.width("A", 170).width("B", 92).width(`C:${lastItem}`, 54).width("M:O", 68).width("P:Q", 84).width("R:S", 56).width("T", 24).width("U", 140).width("V:W", 80);
  g.freeze(6, 2);
  return b.doc();
}
