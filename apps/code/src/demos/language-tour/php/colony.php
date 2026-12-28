<?php
// Penguin colony census: total, largest colony, and a status label per colony.
declare(strict_types=1);

enum Status: string
{
    case Thriving = 'thriving';
    case Stable = 'stable';
    case Fragile = 'fragile';

    public static function fromBirds(int $birds): self
    {
        return match (true) {
            $birds >= 1000 => self::Thriving,
            $birds >= 200 => self::Stable,
            default => self::Fragile,
        };
    }
}

final class Colony
{
    public function __construct(public readonly string $name, public readonly int $birds) {}
}

$colonies = [
    new Colony('Ross Point', 1240),
    new Colony('Cape Ardent', 860),
    new Colony('Shelf Rock', 2310),
    new Colony('Little Floe', 95),
];

$total = array_sum(array_map(fn (Colony $c) => $c->birds, $colonies));
$largest = array_reduce($colonies, fn (?Colony $best, Colony $c) => $best === null || $c->birds > $best->birds ? $c : $best);

foreach ($colonies as $c) {
    printf("%-12s %5d  %s\n", $c->name, $c->birds, Status::fromBirds($c->birds)->value);
}

echo "Total: {$total}\n";
echo "Largest: {$largest->name} ({$largest->birds})\n";
