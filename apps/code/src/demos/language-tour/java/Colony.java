// Penguin colony census: total, largest colony, and a status label per colony.
import java.util.Comparator;
import java.util.List;

public class Colony {
    record Entry(String name, int birds) {
        String status() {
            if (birds >= 1000) return "thriving";
            if (birds >= 200) return "stable";
            return "fragile";
        }
    }

    public static void main(String[] args) {
        List<Entry> colonies = List.of(
            new Entry("Ross Point", 1240),
            new Entry("Cape Ardent", 860),
            new Entry("Shelf Rock", 2310),
            new Entry("Little Floe", 95));

        int total = colonies.stream().mapToInt(Entry::birds).sum();
        Entry largest = colonies.stream()
            .max(Comparator.comparingInt(Entry::birds))
            .orElseThrow();

        colonies.forEach(c ->
            System.out.printf("%-12s %5d  %s%n", c.name(), c.birds(), c.status()));

        System.out.println("Total: " + total);
        System.out.println("Largest: " + largest.name() + " (" + largest.birds() + ")");
    }
}
