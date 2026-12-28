// Penguin colony census: total, largest colony, and a status label per colony.

struct Colony {
    name: &'static str,
    birds: u32,
}

fn status(birds: u32) -> &'static str {
    match birds {
        1000.. => "thriving",
        200..=999 => "stable",
        _ => "fragile",
    }
}

fn main() {
    let colonies = vec![
        Colony { name: "Ross Point", birds: 1240 },
        Colony { name: "Cape Ardent", birds: 860 },
        Colony { name: "Shelf Rock", birds: 2310 },
        Colony { name: "Little Floe", birds: 95 },
    ];

    let total: u32 = colonies.iter().map(|c| c.birds).sum();
    let largest = colonies
        .iter()
        .max_by_key(|c| c.birds)
        .expect("at least one colony");

    for c in &colonies {
        println!("{:<12} {:>5}  {}", c.name, c.birds, status(c.birds));
    }

    println!("Total: {total}");
    println!("Largest: {} ({})", largest.name, largest.birds);
}
