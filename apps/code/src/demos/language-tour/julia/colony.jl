# Penguin colony census: total, largest colony, and a status label per colony.

struct Colony
    name::String
    birds::Int
end

status(c::Colony) = c.birds >= 1000 ? "thriving" :
                    c.birds >= 200  ? "stable"   : "fragile"

colonies = [
    Colony("Ross Point", 1240),
    Colony("Cape Ardent", 860),
    Colony("Shelf Rock", 2310),
    Colony("Little Floe", 95),
]

total = sum(c.birds for c in colonies)
largest = argmax(c -> c.birds, colonies)

for c in colonies
    println(rpad(c.name, 12), " ", lpad(c.birds, 5), "  ", status(c))
end

println("Total: $total")
println("Largest: $(largest.name) ($(largest.birds))")
