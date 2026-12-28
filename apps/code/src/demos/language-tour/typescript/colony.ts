// Penguin colony census: total, largest colony, and a status label per colony.

type Status = "thriving" | "stable" | "fragile";

interface Colony {
  readonly name: string;
  readonly birds: number;
}

const colonies: readonly Colony[] = [
  { name: "Ross Point", birds: 1240 },
  { name: "Cape Ardent", birds: 860 },
  { name: "Shelf Rock", birds: 2310 },
  { name: "Little Floe", birds: 95 },
];

function statusOf({ birds }: Colony): Status {
  if (birds >= 1000) return "thriving";
  if (birds >= 200) return "stable";
  return "fragile";
}

function largestOf<T extends Colony>(items: readonly T[]): T {
  return items.reduce((a, b) => (b.birds > a.birds ? b : a));
}

const total: number = colonies.reduce((sum, c) => sum + c.birds, 0);
const largest = largestOf(colonies);

for (const colony of colonies) {
  console.log(`${colony.name.padEnd(12)} ${String(colony.birds).padStart(5)}  ${statusOf(colony)}`);
}

console.log(`Total: ${total}`);
console.log(`Largest: ${largest.name} (${largest.birds})`);
