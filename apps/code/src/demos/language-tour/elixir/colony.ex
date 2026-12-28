# Penguin colony census: total, largest colony, and a status label per colony.

defmodule Colony do
  defstruct [:name, :birds]

  def status(%Colony{birds: birds}) when birds >= 1000, do: "thriving"
  def status(%Colony{birds: birds}) when birds >= 200, do: "stable"
  def status(%Colony{}), do: "fragile"
end

defmodule Census do
  def run(colonies) do
    Enum.each(colonies, fn %Colony{name: name, birds: birds} = colony ->
      IO.puts("#{String.pad_trailing(name, 12)} #{String.pad_leading(to_string(birds), 5)}  #{Colony.status(colony)}")
    end)

    total = colonies |> Enum.map(& &1.birds) |> Enum.sum()
    largest = Enum.max_by(colonies, & &1.birds)

    IO.puts("Total: #{total}")
    IO.puts("Largest: #{largest.name} (#{largest.birds})")
  end
end

[
  %Colony{name: "Ross Point", birds: 1240},
  %Colony{name: "Cape Ardent", birds: 860},
  %Colony{name: "Shelf Rock", birds: 2310},
  %Colony{name: "Little Floe", birds: 95}
]
|> Census.run()
