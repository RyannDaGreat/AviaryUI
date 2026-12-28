-- Penguin colony census: total, largest colony, and a status label per colony.

local colonies = {
  { name = "Ross Point",  birds = 1240 },
  { name = "Cape Ardent", birds = 860 },
  { name = "Shelf Rock",  birds = 2310 },
  { name = "Little Floe", birds = 95 },
}

local function status(birds)
  if birds >= 1000 then return "thriving" end
  if birds >= 200 then return "stable" end
  return "fragile"
end

local total = 0
local largest = colonies[1]

for _, colony in ipairs(colonies) do
  total = total + colony.birds
  if colony.birds > largest.birds then
    largest = colony
  end
  print(string.format("%-12s %5d  %s", colony.name, colony.birds, status(colony.birds)))
end

print("Total: " .. total)
print(("Largest: %s (%d)"):format(largest.name, largest.birds))
