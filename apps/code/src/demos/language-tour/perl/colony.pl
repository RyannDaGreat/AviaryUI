#!/usr/bin/perl
# Penguin colony census: total, largest colony, and a status label per colony.
use strict;
use warnings;
use List::Util qw(sum);

my %colonies = (
    'Ross Point'  => 1240,
    'Cape Ardent' => 860,
    'Shelf Rock'  => 2310,
    'Little Floe' => 95,
);

sub status {
    my ($birds) = @_;
    return $birds >= 1000 ? 'thriving'
         : $birds >= 200  ? 'stable'
         :                  'fragile';
}

my $total   = sum values %colonies;
my ($first) = sort { $colonies{$b} <=> $colonies{$a} } keys %colonies;

for my $name (sort { $colonies{$b} <=> $colonies{$a} } keys %colonies) {
    printf "%-12s %5d  %s\n", $name, $colonies{$name}, status($colonies{$name});
}

print "Total: $total\n";
print "Largest: $first ($colonies{$first})\n";
