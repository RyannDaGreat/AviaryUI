/**
 * The built-in demo workbooks: each builds a complete document (formulas, formats, charts, validation) when opened.
 */
import {buildBudget} from "./budget.js";
import {buildSales} from "./sales.js";
import {buildLoan} from "./loan.js";
import {buildGrades} from "./grades.js";
import {buildLedger} from "./ledger.js";

export const DEMOS = [
  {id: "sales", name: "Sales dashboard", description: "A year of wholesale orders, KPI tiles, four charts and colour scales that follow the data", icon: "mdi:chart-box-outline", build: buildSales},
  {id: "budget", name: "Household budget", description: "Income and spending by month, with category dropdowns and an overview chart", icon: "mdi:piggy-bank-outline", build: buildBudget},
  {id: "loan", name: "Loan amortization", description: "Change the loan, and the payment, the 360-row schedule and the charts follow", icon: "mdi:home-percent-outline", build: buildLoan},
  {id: "grades", name: "Grade book", description: "Weighted scores, letter grades, a curve and conditional formats for a class of students", icon: "mdi:school-outline", build: buildGrades},
  {id: "ledger", name: "Order ledger, 100,000 rows", description: "A hundred thousand orders with live formulas: scroll, sort, filter and search them", icon: "mdi:database-outline", build: buildLedger},
];
