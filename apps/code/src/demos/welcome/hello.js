// Run this file: press F5, or type `run hello.js` in the terminal.
// It runs like Node: console.log, require, fs and path all work.
const fs = require("fs");
const path = require("path");

const penguins = ["Emperor", "King", "Adelie", "Gentoo", "Chinstrap"];

console.log("Hello from Penguin Code!");
console.log(`Today is ${new Date().toDateString()}.`);
console.table(penguins.map((name, index) => ({id: index + 1, name, letters: name.length})));

// fs changes your project: look for hello-js.txt in the explorer after the run.
const report = path.join(__dirname, "hello-js.txt");
fs.writeFileSync(report, `${penguins.length} penguin species, written by hello.js\n`);
console.log(`Wrote ${path.basename(report)}: ${fs.readFileSync(report, "utf8").trim()}`);

// Timers work too. The run ends when nothing is waiting any more.
setTimeout(() => console.log("Done. Now try changing the names above."), 300);
