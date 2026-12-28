// Penguin colony census: total, largest colony, and a status label per colony.

enum Status:
  case Thriving, Stable, Fragile

  def label: String = toString.toLowerCase

object Status:
  def of(birds: Int): Status = birds match
    case b if b >= 1000 => Thriving
    case b if b >= 200  => Stable
    case _              => Fragile

final case class Colony(name: String, birds: Int):
  def status: Status = Status.of(birds)

@main def colony(): Unit =
  val colonies = List(
    Colony("Ross Point", 1240),
    Colony("Cape Ardent", 860),
    Colony("Shelf Rock", 2310),
    Colony("Little Floe", 95),
  )

  val total   = colonies.map(_.birds).sum
  val largest = colonies.maxBy(_.birds)

  for c <- colonies do
    println(f"${c.name}%-12s ${c.birds}%5d  ${c.status.label}")

  println(s"Total: $total")
  println(s"Largest: ${largest.name} (${largest.birds})")
