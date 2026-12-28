# Penguin colony census: total, largest colony, and a status label per colony.

colonies <- data.frame(
  name  = c("Ross Point", "Cape Ardent", "Shelf Rock", "Little Floe"),
  birds = c(1240, 860, 2310, 95)
)

colonies$status <- cut(
  colonies$birds,
  breaks = c(-Inf, 200, 1000, Inf),
  labels = c("fragile", "stable", "thriving"),
  right  = FALSE
)

for (i in seq_len(nrow(colonies))) {
  with(colonies[i, ], cat(sprintf("%-12s %5d  %s\n", name, birds, status)))
}

total   <- sum(colonies$birds)
largest <- colonies[which.max(colonies$birds), ]

cat(sprintf("Total: %d\n", total))
cat(sprintf("Largest: %s (%d)\n", largest$name, largest$birds))
