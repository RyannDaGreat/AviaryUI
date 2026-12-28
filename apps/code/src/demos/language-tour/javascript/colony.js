// Penguin colony census: total, largest colony, and a status label per colony.

const colonies = [
  { name: "Ross Point", birds: 1240 },
  { name: "Cape Ardent", birds: 860 },
  { name: "Shelf Rock", birds: 2310 },
  { name: "Little Floe", birds: 95 },
];

const status = ({ birds }) =>
  birds >= 1000 ? "thriving" : birds >= 200 ? "stable" : "fragile";

const total = colonies.reduce((sum, { birds }) => sum + birds, 0);
const largest = colonies.reduce((a, b) => (b.birds > a.birds ? b : a));

for (const colony of colonies) {
  const { name, birds } = colony;
  console.log(`${name.padEnd(12)} ${String(birds).padStart(5)}  ${status(colony)}`);
}

console.log(`Total: ${total}`);
console.log(`Largest: ${largest.name} (${largest.birds})`);
