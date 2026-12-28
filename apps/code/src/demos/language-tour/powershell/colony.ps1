# Penguin colony census: total, largest colony, and a status label per colony.

function Get-Status([int]$Birds) {
    switch ($Birds) {
        { $_ -ge 1000 } { return 'thriving' }
        { $_ -ge 200 }  { return 'stable' }
        default         { return 'fragile' }
    }
}

$colonies = @(
    [pscustomobject]@{ Name = 'Ross Point';  Birds = 1240 }
    [pscustomobject]@{ Name = 'Cape Ardent'; Birds = 860 }
    [pscustomobject]@{ Name = 'Shelf Rock';  Birds = 2310 }
    [pscustomobject]@{ Name = 'Little Floe'; Birds = 95 }
)

$total   = ($colonies | Measure-Object -Property Birds -Sum).Sum
$largest = $colonies | Sort-Object Birds -Descending | Select-Object -First 1

foreach ($colony in $colonies) {
    '{0,-12} {1,5}  {2}' -f $colony.Name, $colony.Birds, (Get-Status $colony.Birds)
}

Write-Host "Total: $total"
Write-Host "Largest: $($largest.Name) ($($largest.Birds))"
