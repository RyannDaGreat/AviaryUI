# Penguin colony census: total, largest colony, and a status label per colony.

Colony = Struct.new(:name, :birds) do
  def status
    case birds
    when 1000.. then "thriving"
    when 200...1000 then "stable"
    else "fragile"
    end
  end
end

colonies = [
  Colony.new("Ross Point", 1240),
  Colony.new("Cape Ardent", 860),
  Colony.new("Shelf Rock", 2310),
  Colony.new("Little Floe", 95),
]

total   = colonies.sum(&:birds)
largest = colonies.max_by(&:birds)

colonies.each do |colony|
  puts format("%-12s %5d  %s", colony.name, colony.birds, colony.status)
end

puts "Total: #{total}"
puts "Largest: #{largest.name} (#{largest.birds})"
