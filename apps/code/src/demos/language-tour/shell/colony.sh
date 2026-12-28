#!/usr/bin/env bash
# Penguin colony census: total, largest colony, and a status label per colony.
set -euo pipefail

declare -A colonies=(
  ["Ross Point"]=1240
  ["Cape Ardent"]=860
  ["Shelf Rock"]=2310
  ["Little Floe"]=95
)

status() {
  local birds=$1
  if   (( birds >= 1000 )); then echo "thriving"
  elif (( birds >= 200 ));  then echo "stable"
  else                           echo "fragile"
  fi
}

total=0
largest_name=""
largest_birds=0

for name in "Ross Point" "Cape Ardent" "Shelf Rock" "Little Floe"; do
  birds=${colonies[$name]}
  total=$(( total + birds ))
  if (( birds > largest_birds )); then
    largest_name=$name
    largest_birds=$birds
  fi
  printf '%-12s %5d  %s\n' "$name" "$birds" "$(status "$birds")"
done

echo "Total: $total"
echo "Largest: $largest_name ($largest_birds)"
