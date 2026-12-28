"""Penguin colony census: total, largest colony, and a status label per colony."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Colony:
    name: str
    birds: int

    @property
    def status(self) -> str:
        if self.birds >= 1000:
            return "thriving"
        if self.birds >= 200:
            return "stable"
        return "fragile"


colonies = [
    Colony("Ross Point", 1240),
    Colony("Cape Ardent", 860),
    Colony("Shelf Rock", 2310),
    Colony("Little Floe", 95),
]

total = sum(c.birds for c in colonies)
largest = max(colonies, key=lambda c: c.birds)

for c in colonies:
    print(f"{c.name:<12} {c.birds:>5}  {c.status}")

print(f"Total: {total}")
print(f"Largest: {largest.name} ({largest.birds})")
