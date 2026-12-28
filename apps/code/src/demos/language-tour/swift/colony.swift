// Penguin colony census: total, largest colony, and a status label per colony.
import Foundation

enum Status: String {
    case thriving, stable, fragile

    init(birds: Int) {
        switch birds {
        case 1000...: self = .thriving
        case 200..<1000: self = .stable
        default: self = .fragile
        }
    }
}

struct Colony {
    let name: String
    let birds: Int

    var status: Status { Status(birds: birds) }
}

let colonies = [
    Colony(name: "Ross Point", birds: 1240),
    Colony(name: "Cape Ardent", birds: 860),
    Colony(name: "Shelf Rock", birds: 2310),
    Colony(name: "Little Floe", birds: 95),
]

let total = colonies.map(\.birds).reduce(0, +)

for colony in colonies {
    let name = colony.name.padding(toLength: 12, withPad: " ", startingAt: 0)
    let birds = String(format: "%5d", colony.birds)
    print("\(name) \(birds)  \(colony.status.rawValue)")
}

print("Total: \(total)")
if let largest = colonies.max(by: { $0.birds < $1.birds }) {
    print("Largest: \(largest.name) (\(largest.birds))")
}
