# Run this file: press F5, or type `run hello.py` in the terminal.
# Only the Python standard library is available here (no numpy, no pip).
import statistics
from datetime import date

PENGUINS = {"Emperor": 115, "King": 95, "Adelie": 46, "Gentoo": 80, "Chinstrap": 72}  # name: height in cm

print("Hello from Penguin Code!")
print(f"Today is {date.today():%A, %d %B %Y}.")

for name, height in sorted(PENGUINS.items(), key=lambda item: -item[1]):
    print(f"{name:<10} {height:>4} cm  {'#' * (height // 5)}")

print(f"Average height: {statistics.mean(PENGUINS.values()):.1f} cm")

# Files you write show up in the explorer: look for hello-py.txt after the run.
with open("hello-py.txt", "w", encoding="utf-8") as report:
    report.write(f"{len(PENGUINS)} penguin species, written by hello.py\n")
print("Wrote hello-py.txt")
