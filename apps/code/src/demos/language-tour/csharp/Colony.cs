// Penguin colony census: total, largest colony, and a status label per colony.
using System;
using System.Linq;

var colonies = new Colony[]
{
    new("Ross Point", 1240),
    new("Cape Ardent", 860),
    new("Shelf Rock", 2310),
    new("Little Floe", 95),
};

int total = colonies.Sum(c => c.Birds);
Colony largest = colonies.MaxBy(c => c.Birds)!;

foreach (var colony in colonies)
{
    Console.WriteLine($"{colony.Name,-12} {colony.Birds,5}  {colony.Status}");
}

Console.WriteLine($"Total: {total}");
Console.WriteLine($"Largest: {largest.Name} ({largest.Birds})");

record Colony(string Name, int Birds)
{
    public string Status => Birds switch
    {
        >= 1000 => "thriving",
        >= 200 => "stable",
        _ => "fragile",
    };
}
