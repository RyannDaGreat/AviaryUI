// Penguin colony census: total, largest colony, and a status label per colony.

data class Colony(val name: String, val birds: Int) {
    val status: String
        get() = when {
            birds >= 1000 -> "thriving"
            birds >= 200 -> "stable"
            else -> "fragile"
        }
}

fun main() {
    val colonies = listOf(
        Colony("Ross Point", 1240),
        Colony("Cape Ardent", 860),
        Colony("Shelf Rock", 2310),
        Colony("Little Floe", 95),
    )

    val total = colonies.sumOf { it.birds }
    val largest = colonies.maxBy { it.birds }

    colonies.forEach { c ->
        println("%-12s %5d  %s".format(c.name, c.birds, c.status))
    }

    println("Total: $total")
    println("Largest: ${largest.name} (${largest.birds})")
}
