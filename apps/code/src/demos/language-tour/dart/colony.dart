// Penguin colony census: total, largest colony, and a status label per colony.

enum Status { thriving, stable, fragile }

class Colony {
  const Colony(this.name, this.birds);

  final String name;
  final int birds;

  Status get status => switch (birds) {
        >= 1000 => Status.thriving,
        >= 200 => Status.stable,
        _ => Status.fragile,
      };
}

void main() {
  const colonies = [
    Colony('Ross Point', 1240),
    Colony('Cape Ardent', 860),
    Colony('Shelf Rock', 2310),
    Colony('Little Floe', 95),
  ];

  final total = colonies.fold<int>(0, (sum, c) => sum + c.birds);
  final largest = colonies.reduce((a, b) => b.birds > a.birds ? b : a);

  for (final c in colonies) {
    print('${c.name.padRight(12)} ${c.birds.toString().padLeft(5)}  ${c.status.name}');
  }

  print('Total: $total');
  print('Largest: ${largest.name} (${largest.birds})');
}
