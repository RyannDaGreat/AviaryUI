// Penguin colony census: total, largest colony, and a status label per colony.
module Colony

type Colony = { Name: string; Birds: int }

let status colony =
    match colony.Birds with
    | b when b >= 1000 -> "thriving"
    | b when b >= 200 -> "stable"
    | _ -> "fragile"

let colonies =
    [ { Name = "Ross Point"; Birds = 1240 }
      { Name = "Cape Ardent"; Birds = 860 }
      { Name = "Shelf Rock"; Birds = 2310 }
      { Name = "Little Floe"; Birds = 95 } ]

[<EntryPoint>]
let main _ =
    let total = colonies |> List.sumBy (fun c -> c.Birds)
    let largest = colonies |> List.maxBy (fun c -> c.Birds)

    colonies
    |> List.iter (fun c -> printfn "%-12s %5d  %s" c.Name c.Birds (status c))

    printfn "Total: %d" total
    printfn "Largest: %s (%d)" largest.Name largest.Birds
    0
