var e=Object.assign({"../language-tour/README.md":'# Language Tour\n\nEvery file here does the same small job: count penguins. Each one holds a few colonies, adds up the birds, finds the largest colony, and prints one line per colony labelled "thriving" (1000 or more), "stable" (200 or more) or "fragile" (fewer than 200). The task is tiny on purpose, so you can look at the language and not the problem. Open a few files and compare how each one says the same thing.\n\n| File | What it shows |\n| --- | --- |\n| [rust/colony.rs](rust/colony.rs) | Structs, enums, range patterns in `match`, iterator chains |\n| [go/colony.go](go/colony.go) | Structs with methods, `for range`, expressionless `switch`, `fmt` |\n| [c/colony.c](c/colony.c) | `typedef struct`, pointers, `printf` |\n| [cpp/colony.cpp](cpp/colony.cpp) | STL algorithms, lambdas, structured bindings, `constexpr` |\n| [csharp/Colony.cs](csharp/Colony.cs) | Top-level statements, records, switch expressions, LINQ |\n| [java/Colony.java](java/Colony.java) | Records, streams, method references |\n| [kotlin/Colony.kt](kotlin/Colony.kt) | Data classes, `when`, collection functions |\n| [swift/colony.swift](swift/colony.swift) | Structs, enums with an initializer, key paths |\n| [ruby/colony.rb](ruby/colony.rb) | `Struct`, `case`/`when` with ranges, blocks |\n| [php/colony.php](php/colony.php) | Enums, constructor promotion, `match`, typed properties |\n| [lua/colony.lua](lua/colony.lua) | Tables as records, local functions, `ipairs` |\n| [r/colony.R](r/colony.R) | Data frames, vectorised `cut`, `with` |\n| [scala/Colony.scala](scala/Colony.scala) | Scala 3 enums, case classes, pattern guards, `f` interpolator |\n| [elixir/colony.ex](elixir/colony.ex) | Pipes, pattern matching, function guards |\n| [dart/colony.dart](dart/colony.dart) | Switch expressions with relational patterns, `const` constructors |\n| [python/colony.py](python/colony.py) | Frozen dataclasses, properties, f-strings |\n| [javascript/colony.js](javascript/colony.js) | Arrow functions, destructuring, template literals |\n| [typescript/colony.ts](typescript/colony.ts) | Union types, interfaces, generics |\n| [sql/colony.sql](sql/colony.sql) | Table definition, `CASE`, subqueries |\n| [graphql/colony.graphql](graphql/colony.graphql) | Schema types, an enum, a query with a fragment |\n| [yaml/colony.yaml](yaml/colony.yaml) | Anchors and aliases, folded text, nested lists |\n| [ini/colony.ini](ini/colony.ini) | Sections and key-value pairs |\n| [docker/Dockerfile](docker/Dockerfile) | Multi-stage build, `ENV`, `HEALTHCHECK`, `ENTRYPOINT` |\n| [shell/colony.sh](shell/colony.sh) | Associative arrays, arithmetic, `set -euo pipefail` |\n| [powershell/colony.ps1](powershell/colony.ps1) | Objects in pipelines, `Measure-Object`, `switch` |\n| [css/colony.css](css/colony.css) | Custom properties, pseudo-elements, media queries |\n| [scss/colony.scss](scss/colony.scss) | Maps, `@each`, mixins, nesting |\n| [less/colony.less](less/colony.less) | Mixins with arguments, variables, nesting |\n| [html/colony.html](html/colony.html) | Semantic table markup, inline style and script |\n| [xml/colony.xml](xml/colony.xml) | Elements, attributes, CDATA |\n| [json/colony.json](json/colony.json) | Nested objects, arrays, numbers, `null` |\n| [markdown/colony.md](markdown/colony.md) | Headings, tables, lists, quotes, code fences |\n| [julia/colony.jl](julia/colony.jl) | Typed structs, generators, `argmax` |\n| [perl/colony.pl](perl/colony.pl) | Hashes, `sort` blocks, `printf` |\n| [clojure/colony.clj](clojure/colony.clj) | Maps, destructuring, `cond`, `reduce` |\n| [fsharp/colony.fs](fsharp/colony.fs) | Records, pattern matching, pipelines |\n| [objective-c/colony.m](objective-c/colony.m) | Interfaces, message sends, blocks |\n| [pascal/colony.pas](pascal/colony.pas) | `program` structure, records, typed constants |\n| [solidity/Colony.sol](solidity/Colony.sol) | Contracts, enums, structs, events |\n| [protobuf/colony.proto](protobuf/colony.proto) | Messages, enums, `repeated`, `map`, a service |\n| [hcl/colony.tf](hcl/colony.tf) | Variables, locals, `for` expressions, outputs |\n\nTip: Open two files side by side with Ctrl/Cmd+\\\\ to compare.\n\nYou can run `python/colony.py`, `javascript/colony.js` and `typescript/colony.ts` in the terminal with `run python/colony.py`, `run javascript/colony.js` and `run typescript/colony.ts`.\n',"../language-tour/c/colony.c":`/* Penguin colony census: total, largest colony, and a status label per colony. */
#include <stdio.h>

typedef struct {
    const char *name;
    int birds;
} Colony;

static const char *status(int birds) {
    if (birds >= 1000) return "thriving";
    if (birds >= 200) return "stable";
    return "fragile";
}

int main(void) {
    const Colony colonies[] = {
        {"Ross Point", 1240},
        {"Cape Ardent", 860},
        {"Shelf Rock", 2310},
        {"Little Floe", 95},
    };
    const size_t count = sizeof colonies / sizeof colonies[0];

    int total = 0;
    const Colony *largest = &colonies[0];

    for (size_t i = 0; i < count; i++) {
        const Colony *c = &colonies[i];
        total += c->birds;
        if (c->birds > largest->birds) largest = c;
        printf("%-12s %5d  %s\\n", c->name, c->birds, status(c->birds));
    }

    printf("Total: %d\\n", total);
    printf("Largest: %s (%d)\\n", largest->name, largest->birds);
    return 0;
}
`,"../language-tour/clojure/colony.clj":`;; Penguin colony census: total, largest colony, and a status label per colony.
(ns colony)

(def colonies
  [{:name "Ross Point"  :birds 1240}
   {:name "Cape Ardent" :birds 860}
   {:name "Shelf Rock"  :birds 2310}
   {:name "Little Floe" :birds 95}])

(defn status [{:keys [birds]}]
  (cond
    (>= birds 1000) "thriving"
    (>= birds 200)  "stable"
    :else           "fragile"))

(let [total   (reduce + (map :birds colonies))
      largest (apply max-key :birds colonies)]
  (doseq [{:keys [name birds] :as colony} colonies]
    (println (format "%-12s %5d  %s" name birds (status colony))))
  (println "Total:" total)
  (println (str "Largest: " (:name largest) " (" (:birds largest) ")")))
`,"../language-tour/cpp/colony.cpp":`// Penguin colony census: total, largest colony, and a status label per colony.
#include <algorithm>
#include <cstdio>
#include <numeric>
#include <string>
#include <vector>

struct Colony {
    std::string name;
    int birds;
};

constexpr const char *status(int birds) {
    return birds >= 1000 ? "thriving" : birds >= 200 ? "stable" : "fragile";
}

int main() {
    const std::vector<Colony> colonies{
        {"Ross Point", 1240},
        {"Cape Ardent", 860},
        {"Shelf Rock", 2310},
        {"Little Floe", 95},
    };

    const int total = std::accumulate(
        colonies.begin(), colonies.end(), 0,
        [](int sum, const Colony &c) { return sum + c.birds; });

    const auto largest = std::max_element(
        colonies.begin(), colonies.end(),
        [](const Colony &a, const Colony &b) { return a.birds < b.birds; });

    for (const auto &[name, birds] : colonies) {
        std::printf("%-12s %5d  %s\\n", name.c_str(), birds, status(birds));
    }

    std::printf("Total: %d\\n", total);
    std::printf("Largest: %s (%d)\\n", largest->name.c_str(), largest->birds);
}
`,"../language-tour/csharp/Colony.cs":`// Penguin colony census: total, largest colony, and a status label per colony.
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
`,"../language-tour/css/colony.css":`/* Penguin colony census: a table with a color per status. */
:root {
  --ice: #eaf4fb;
  --ink: #12263a;
  --thriving: #1f9d55;
  --stable: #d99a1c;
  --fragile: #cf3b3b;
}

.census {
  width: 100%;
  max-width: 32rem;
  border-collapse: collapse;
  font: 0.95rem/1.5 system-ui, sans-serif;
  color: var(--ink);
  background: var(--ice);
}

.census th,
.census td {
  padding: 0.5rem 0.75rem;
  text-align: left;
  border-bottom: 1px solid color-mix(in srgb, var(--ink) 15%, transparent);
}

.census td.birds { text-align: right; font-variant-numeric: tabular-nums; }

.status::before {
  content: "";
  display: inline-block;
  width: 0.6em;
  height: 0.6em;
  margin-right: 0.4em;
  border-radius: 50%;
  background: currentColor;
}

.status.thriving { color: var(--thriving); }
.status.stable   { color: var(--stable); }
.status.fragile  { color: var(--fragile); }

@media (max-width: 480px) {
  .census { font-size: 0.85rem; }
}
`,"../language-tour/dart/colony.dart":`// Penguin colony census: total, largest colony, and a status label per colony.

enum Status { thriving, stable, fragile }

class Colony {
  const Colony(this.name, this.birds);

  final String name;
  final int birds;

  Status get status => switch (birds) {
        >= 1000 => Status.thriving,
        >= 200 => Status.stable,
        _ => Status.fragile,
      };
}

void main() {
  const colonies = [
    Colony('Ross Point', 1240),
    Colony('Cape Ardent', 860),
    Colony('Shelf Rock', 2310),
    Colony('Little Floe', 95),
  ];

  final total = colonies.fold<int>(0, (sum, c) => sum + c.birds);
  final largest = colonies.reduce((a, b) => b.birds > a.birds ? b : a);

  for (final c in colonies) {
    print('\${c.name.padRight(12)} \${c.birds.toString().padLeft(5)}  \${c.status.name}');
  }

  print('Total: $total');
  print('Largest: \${largest.name} (\${largest.birds})');
}
`,"../language-tour/docker/Dockerfile":`# Penguin colony census: a tiny service that serves the colony list and totals.
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .

FROM node:22-slim
LABEL org.opencontainers.image.title="colony-census" \\
      org.opencontainers.image.description="Counts penguins: total, largest colony, status per colony"

ENV NODE_ENV=production \\
    PORT=8080 \\
    THRIVING_MIN=1000 \\
    STABLE_MIN=200

WORKDIR /app
COPY --from=build /app /app
RUN useradd --system --no-create-home census
USER census

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s \\
  CMD node -e "fetch('http://localhost:8080/health').then(r => process.exit(r.ok ? 0 : 1))"

ENTRYPOINT ["node"]
CMD ["server.js"]
`,"../language-tour/elixir/colony.ex":`# Penguin colony census: total, largest colony, and a status label per colony.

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
`,"../language-tour/fsharp/colony.fs":`// Penguin colony census: total, largest colony, and a status label per colony.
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
`,"../language-tour/go/colony.go":`// Penguin colony census: total, largest colony, and a status label per colony.
package main

import "fmt"

type Colony struct {
	Name  string
	Birds int
}

func (c Colony) Status() string {
	switch {
	case c.Birds >= 1000:
		return "thriving"
	case c.Birds >= 200:
		return "stable"
	}
	return "fragile"
}

func main() {
	colonies := []Colony{
		{"Ross Point", 1240},
		{"Cape Ardent", 860},
		{"Shelf Rock", 2310},
		{"Little Floe", 95},
	}

	total, largest := 0, colonies[0]
	for _, c := range colonies {
		total += c.Birds
		if c.Birds > largest.Birds {
			largest = c
		}
		fmt.Printf("%-12s %5d  %s\\n", c.Name, c.Birds, c.Status())
	}

	fmt.Println("Total:", total)
	fmt.Printf("Largest: %s (%d)\\n", largest.Name, largest.Birds)
}
`,"../language-tour/graphql/colony.graphql":`# Penguin colony census: schema and a query for total, largest colony, and status.

enum Status { THRIVING STABLE FRAGILE }

"""
A breeding colony and its latest head count.
"""
type Colony {
  id: ID!
  name: String!
  birds: Int!
  status: Status!
}

type Census {
  colonies: [Colony!]!
  total: Int!
  largest: Colony
}

type Query {
  census(minBirds: Int = 0): Census!
}

query WholeCensus($minBirds: Int = 0) {
  census(minBirds: $minBirds) {
    total
    largest { ...ColonyLine }
    colonies { ...ColonyLine }
  }
}

fragment ColonyLine on Colony {
  name
  birds
  status
}
`,"../language-tour/hcl/colony.tf":`# Penguin colony census: colonies as data, with the total, largest colony, and status computed.

terraform {
  required_version = ">= 1.5"
}

variable "colonies" {
  description = "Head count per colony"
  type        = map(number)
  default = {
    "Ross Point"  = 1240
    "Cape Ardent" = 860
    "Shelf Rock"  = 2310
    "Little Floe" = 95
  }
}

locals {
  status  = {
    for name, birds in var.colonies :
    name => birds >= 1000 ? "thriving" : birds >= 200 ? "stable" : "fragile"
  }
  counts  = values(var.colonies)
  # Terraform has no sum(), so add the four counts by hand.
  total   = local.counts[0] + local.counts[1] + local.counts[2] + local.counts[3]
  largest = [for name, birds in var.colonies : name if birds == max(values(var.colonies)...)][0]
}

output "census" {
  value = [
    for name, birds in var.colonies : "\${name}: \${birds} (\${local.status[name]})"
  ]
}

output "total" {
  value = local.total
}

output "largest" {
  value = "\${local.largest} (\${var.colonies[local.largest]})"
}
`,"../language-tour/html/colony.html":`<!DOCTYPE html>
<!-- Penguin colony census: the table, with a status label per colony. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Penguin Colony Census</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; color: #12263a; }
    table { border-collapse: collapse; min-width: 20rem; }
    th, td { padding: 0.4rem 0.8rem; border-bottom: 1px solid #ccd8e2; text-align: left; }
    td.birds { text-align: right; }
    .thriving { color: #1f9d55; }
    .stable { color: #d99a1c; }
    .fragile { color: #cf3b3b; }
  </style>
</head>
<body>
  <h1>Penguin Colony Census</h1>
  <table id="census">
    <caption>Head counts by colony, 2026</caption>
    <thead>
      <tr><th scope="col">Colony</th><th scope="col">Birds</th><th scope="col">Status</th></tr>
    </thead>
    <tbody>
      <tr><td>Ross Point</td><td class="birds">1,240</td><td class="thriving">thriving</td></tr>
      <tr><td>Cape Ardent</td><td class="birds">860</td><td class="stable">stable</td></tr>
      <tr><td>Shelf Rock</td><td class="birds">2,310</td><td class="thriving">thriving</td></tr>
      <tr><td>Little Floe</td><td class="birds">95</td><td class="fragile">fragile</td></tr>
    </tbody>
    <tfoot>
      <tr><th scope="row">Total</th><td class="birds">4,505</td><td>Largest: Shelf Rock</td></tr>
    </tfoot>
  </table>
  <script>
    const rows = document.querySelectorAll("#census tbody tr");
    console.log(\`\${rows.length} colonies listed\`);
  <\/script>
</body>
</html>
`,"../language-tour/ini/colony.ini":`; Penguin colony census: total, largest colony, and a status label per colony.

[census]
year = 2026
total = 4505
largest = Shelf Rock

[thresholds]
thriving = 1000
stable = 200

[colony.ross_point]
name = "Ross Point"
birds = 1240
status = thriving

[colony.cape_ardent]
name = "Cape Ardent"
birds = 860
status = stable

[colony.shelf_rock]
name = "Shelf Rock"
birds = 2310
status = thriving

[colony.little_floe]
name = "Little Floe"
birds = 95
status = fragile
`,"../language-tour/java/Colony.java":`// Penguin colony census: total, largest colony, and a status label per colony.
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
`,"../language-tour/javascript/colony.js":`// Penguin colony census: total, largest colony, and a status label per colony.

const colonies = [
  { name: "Ross Point", birds: 1240 },
  { name: "Cape Ardent", birds: 860 },
  { name: "Shelf Rock", birds: 2310 },
  { name: "Little Floe", birds: 95 },
];

const status = ({ birds }) =>
  birds >= 1000 ? "thriving" : birds >= 200 ? "stable" : "fragile";

const total = colonies.reduce((sum, { birds }) => sum + birds, 0);
const largest = colonies.reduce((a, b) => (b.birds > a.birds ? b : a));

for (const colony of colonies) {
  const { name, birds } = colony;
  console.log(\`\${name.padEnd(12)} \${String(birds).padStart(5)}  \${status(colony)}\`);
}

console.log(\`Total: \${total}\`);
console.log(\`Largest: \${largest.name} (\${largest.birds})\`);
`,"../language-tour/json/colony.json":`{
  "census": {
    "year": 2026,
    "thresholds": { "thriving": 1000, "stable": 200 },
    "colonies": [
      { "name": "Ross Point", "birds": 1240, "status": "thriving" },
      { "name": "Cape Ardent", "birds": 860, "status": "stable" },
      { "name": "Shelf Rock", "birds": 2310, "status": "thriving" },
      { "name": "Little Floe", "birds": 95, "status": "fragile" }
    ],
    "summary": {
      "total": 4505,
      "largest": "Shelf Rock",
      "averageBirds": 1126.25,
      "reviewed": false,
      "reviewer": null
    }
  }
}
`,"../language-tour/julia/colony.jl":`# Penguin colony census: total, largest colony, and a status label per colony.

struct Colony
    name::String
    birds::Int
end

status(c::Colony) = c.birds >= 1000 ? "thriving" :
                    c.birds >= 200  ? "stable"   : "fragile"

colonies = [
    Colony("Ross Point", 1240),
    Colony("Cape Ardent", 860),
    Colony("Shelf Rock", 2310),
    Colony("Little Floe", 95),
]

total = sum(c.birds for c in colonies)
largest = argmax(c -> c.birds, colonies)

for c in colonies
    println(rpad(c.name, 12), " ", lpad(c.birds, 5), "  ", status(c))
end

println("Total: $total")
println("Largest: $(largest.name) ($(largest.birds))")
`,"../language-tour/kotlin/Colony.kt":`// Penguin colony census: total, largest colony, and a status label per colony.

data class Colony(val name: String, val birds: Int) {
    val status: String
        get() = when {
            birds >= 1000 -> "thriving"
            birds >= 200 -> "stable"
            else -> "fragile"
        }
}

fun main() {
    val colonies = listOf(
        Colony("Ross Point", 1240),
        Colony("Cape Ardent", 860),
        Colony("Shelf Rock", 2310),
        Colony("Little Floe", 95),
    )

    val total = colonies.sumOf { it.birds }
    val largest = colonies.maxBy { it.birds }

    colonies.forEach { c ->
        println("%-12s %5d  %s".format(c.name, c.birds, c.status))
    }

    println("Total: $total")
    println("Largest: \${largest.name} (\${largest.birds})")
}
`,"../language-tour/less/colony.less":`// Penguin colony census: a table with a color per status, built with mixins.
@ink: #12263a;
@thriving: #1f9d55;
@stable: #d99a1c;
@fragile: #cf3b3b;

.cell(@pad: 0.5rem) {
  padding: @pad (@pad * 1.5);
  border-bottom: 1px solid fade(@ink, 15%);
}

.dot(@color) {
  color: @color;
  &::before {
    content: "";
    display: inline-block;
    width: 0.6em;
    height: 0.6em;
    border-radius: 50%;
    background: currentColor;
  }
}

.census {
  width: 100%;
  max-width: 32rem;
  border-collapse: collapse;
  color: @ink;
  background: #eaf4fb;

  th,
  td {
    .cell();
    text-align: left;
  }

  .birds { text-align: right; }

  .status {
    &.thriving { .dot(@thriving); }
    &.stable   { .dot(@stable); }
    &.fragile  { .dot(@fragile); }
  }
}
`,"../language-tour/lua/colony.lua":`-- Penguin colony census: total, largest colony, and a status label per colony.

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
`,"../language-tour/markdown/colony.md":`# Penguin colony census

Head counts for **2026**, one row per colony. A colony is *thriving* at 1000 birds or more, *stable* at 200 or more, and *fragile* below that.

| Colony      | Birds | Status   |
| ----------- | ----: | -------- |
| Ross Point  |  1240 | thriving |
| Cape Ardent |   860 | stable   |
| Shelf Rock  |  2310 | thriving |
| Little Floe |    95 | fragile  |

- **Total:** 4505 birds
- **Largest:** Shelf Rock (2310)
- Smallest colony: \`Little Floe\`, which needs a follow-up count.

## Notes

1. Counts are taken from the ridge at dawn.
2. Chicks are not included.

> A colony that shrinks two years in a row gets flagged for review.

\`\`\`python
total = sum(c["birds"] for c in colonies)
\`\`\`

See the [full census](colony.md) for details.
`,"../language-tour/objective-c/colony.m":`// Penguin colony census: total, largest colony, and a status label per colony.
#import <Foundation/Foundation.h>

@interface Colony : NSObject
@property (nonatomic, copy, readonly) NSString *name;
@property (nonatomic, readonly) NSInteger birds;
- (instancetype)initWithName:(NSString *)name birds:(NSInteger)birds;
- (NSString *)status;
@end

@implementation Colony
- (instancetype)initWithName:(NSString *)name birds:(NSInteger)birds {
    if ((self = [super init])) {
        _name = [name copy];
        _birds = birds;
    }
    return self;
}

- (NSString *)status {
    return self.birds >= 1000 ? @"thriving" : self.birds >= 200 ? @"stable" : @"fragile";
}
@end

int main(void) {
    @autoreleasepool {
        NSArray<Colony *> *colonies = @[
            [[Colony alloc] initWithName:@"Ross Point" birds:1240],
            [[Colony alloc] initWithName:@"Cape Ardent" birds:860],
            [[Colony alloc] initWithName:@"Shelf Rock" birds:2310],
            [[Colony alloc] initWithName:@"Little Floe" birds:95],
        ];

        NSInteger total = [[colonies valueForKeyPath:@"@sum.birds"] integerValue];
        Colony *largest = colonies.firstObject;
        for (Colony *c in colonies) {
            if (c.birds > largest.birds) largest = c;
            NSString *name = [c.name stringByPaddingToLength:12 withString:@" " startingAtIndex:0];
            NSLog(@"%@ %5ld  %@", name, (long)c.birds, c.status);
        }

        NSLog(@"Total: %ld", (long)total);
        NSLog(@"Largest: %@ (%ld)", largest.name, (long)largest.birds);
    }
    return 0;
}
`,"../language-tour/pascal/colony.pas":`{ Penguin colony census: total, largest colony, and a status label per colony. }
program Colony;

{$mode objfpc}{$H+}

uses
  SysUtils;

type
  TColony = record
    Name: string;
    Birds: Integer;
  end;

const
  Colonies: array[0..3] of TColony = (
    (Name: 'Ross Point';  Birds: 1240),
    (Name: 'Cape Ardent'; Birds: 860),
    (Name: 'Shelf Rock';  Birds: 2310),
    (Name: 'Little Floe'; Birds: 95));

function Status(Birds: Integer): string;
begin
  if Birds >= 1000 then Result := 'thriving'
  else if Birds >= 200 then Result := 'stable'
  else Result := 'fragile';
end;

var
  I, Total, Largest: Integer;
begin
  Total := 0;
  Largest := 0;
  for I := Low(Colonies) to High(Colonies) do
  begin
    Total := Total + Colonies[I].Birds;
    if Colonies[I].Birds > Colonies[Largest].Birds then Largest := I;
    WriteLn(Format('%-12s %5d  %s', [Colonies[I].Name, Colonies[I].Birds, Status(Colonies[I].Birds)]));
  end;
  WriteLn('Total: ', Total);
  WriteLn('Largest: ', Colonies[Largest].Name, ' (', Colonies[Largest].Birds, ')');
end.
`,"../language-tour/perl/colony.pl":`#!/usr/bin/perl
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
    printf "%-12s %5d  %s\\n", $name, $colonies{$name}, status($colonies{$name});
}

print "Total: $total\\n";
print "Largest: $first ($colonies{$first})\\n";
`,"../language-tour/php/colony.php":`<?php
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
    printf("%-12s %5d  %s\\n", $c->name, $c->birds, Status::fromBirds($c->birds)->value);
}

echo "Total: {$total}\\n";
echo "Largest: {$largest->name} ({$largest->birds})\\n";
`,"../language-tour/powershell/colony.ps1":`# Penguin colony census: total, largest colony, and a status label per colony.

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
`,"../language-tour/protobuf/colony.proto":`// Penguin colony census: messages for colonies, the census, and a lookup service.
syntax = "proto3";

package penguins.census.v1;

enum Status {
  STATUS_UNSPECIFIED = 0;
  STATUS_THRIVING = 1;  // birds >= 1000
  STATUS_STABLE = 2;    // birds >= 200
  STATUS_FRAGILE = 3;   // birds < 200
}

message Colony {
  string name = 1;
  int32 birds = 2;
  Status status = 3;
}

message Census {
  int32 year = 1;
  repeated Colony colonies = 2;
  int32 total = 3;
  optional Colony largest = 4;
  map<string, int32> birds_by_name = 5;
}

message GetCensusRequest {
  int32 year = 1;
}

service CensusService {
  rpc GetCensus(GetCensusRequest) returns (Census);
  rpc WatchCensus(GetCensusRequest) returns (stream Census);
}
`,"../language-tour/python/colony.py":`"""Penguin colony census: total, largest colony, and a status label per colony."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Colony:
    name: str
    birds: int

    @property
    def status(self) -> str:
        if self.birds >= 1000:
            return "thriving"
        if self.birds >= 200:
            return "stable"
        return "fragile"


colonies = [
    Colony("Ross Point", 1240),
    Colony("Cape Ardent", 860),
    Colony("Shelf Rock", 2310),
    Colony("Little Floe", 95),
]

total = sum(c.birds for c in colonies)
largest = max(colonies, key=lambda c: c.birds)

for c in colonies:
    print(f"{c.name:<12} {c.birds:>5}  {c.status}")

print(f"Total: {total}")
print(f"Largest: {largest.name} ({largest.birds})")
`,"../language-tour/r/colony.R":`# Penguin colony census: total, largest colony, and a status label per colony.

colonies <- data.frame(
  name  = c("Ross Point", "Cape Ardent", "Shelf Rock", "Little Floe"),
  birds = c(1240, 860, 2310, 95)
)

colonies$status <- cut(
  colonies$birds,
  breaks = c(-Inf, 200, 1000, Inf),
  labels = c("fragile", "stable", "thriving"),
  right  = FALSE
)

for (i in seq_len(nrow(colonies))) {
  with(colonies[i, ], cat(sprintf("%-12s %5d  %s\\n", name, birds, status)))
}

total   <- sum(colonies$birds)
largest <- colonies[which.max(colonies$birds), ]

cat(sprintf("Total: %d\\n", total))
cat(sprintf("Largest: %s (%d)\\n", largest$name, largest$birds))
`,"../language-tour/ruby/colony.rb":`# Penguin colony census: total, largest colony, and a status label per colony.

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
`,"../language-tour/rust/colony.rs":`// Penguin colony census: total, largest colony, and a status label per colony.

struct Colony {
    name: &'static str,
    birds: u32,
}

fn status(birds: u32) -> &'static str {
    match birds {
        1000.. => "thriving",
        200..=999 => "stable",
        _ => "fragile",
    }
}

fn main() {
    let colonies = vec![
        Colony { name: "Ross Point", birds: 1240 },
        Colony { name: "Cape Ardent", birds: 860 },
        Colony { name: "Shelf Rock", birds: 2310 },
        Colony { name: "Little Floe", birds: 95 },
    ];

    let total: u32 = colonies.iter().map(|c| c.birds).sum();
    let largest = colonies
        .iter()
        .max_by_key(|c| c.birds)
        .expect("at least one colony");

    for c in &colonies {
        println!("{:<12} {:>5}  {}", c.name, c.birds, status(c.birds));
    }

    println!("Total: {total}");
    println!("Largest: {} ({})", largest.name, largest.birds);
}
`,"../language-tour/scala/Colony.scala":`// Penguin colony census: total, largest colony, and a status label per colony.

enum Status:
  case Thriving, Stable, Fragile

  def label: String = toString.toLowerCase

object Status:
  def of(birds: Int): Status = birds match
    case b if b >= 1000 => Thriving
    case b if b >= 200  => Stable
    case _              => Fragile

final case class Colony(name: String, birds: Int):
  def status: Status = Status.of(birds)

@main def colony(): Unit =
  val colonies = List(
    Colony("Ross Point", 1240),
    Colony("Cape Ardent", 860),
    Colony("Shelf Rock", 2310),
    Colony("Little Floe", 95),
  )

  val total   = colonies.map(_.birds).sum
  val largest = colonies.maxBy(_.birds)

  for c <- colonies do
    println(f"\${c.name}%-12s \${c.birds}%5d  \${c.status.label}")

  println(s"Total: $total")
  println(s"Largest: \${largest.name} (\${largest.birds})")
`,"../language-tour/scss/colony.scss":`// Penguin colony census: a table with a color per status, built with maps and mixins.
$ink: #12263a;
$statuses: (
  thriving: #1f9d55,
  stable: #d99a1c,
  fragile: #cf3b3b,
);

@mixin cell($pad: 0.5rem) {
  padding: $pad ($pad * 1.5);
  border-bottom: 1px solid rgba($ink, 0.15);
}

.census {
  width: 100%;
  max-width: 32rem;
  border-collapse: collapse;
  color: $ink;
  background: #eaf4fb;

  th,
  td {
    @include cell;
    text-align: left;
  }

  .birds { text-align: right; }

  @each $name, $color in $statuses {
    .status.#{$name} {
      color: $color;
      &::before {
        content: "";
        display: inline-block;
        width: 0.6em;
        height: 0.6em;
        border-radius: 50%;
        background: currentColor;
      }
    }
  }
}
`,"../language-tour/shell/colony.sh":`#!/usr/bin/env bash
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
  birds=\${colonies[$name]}
  total=$(( total + birds ))
  if (( birds > largest_birds )); then
    largest_name=$name
    largest_birds=$birds
  fi
  printf '%-12s %5d  %s\\n' "$name" "$birds" "$(status "$birds")"
done

echo "Total: $total"
echo "Largest: $largest_name ($largest_birds)"
`,"../language-tour/solidity/Colony.sol":`// SPDX-License-Identifier: UNLICENSED
// Penguin colony census: total, largest colony, and a status label per colony.
pragma solidity ^0.8.20;

contract Colony {
    enum Status { Thriving, Stable, Fragile }

    struct Entry {
        string name;
        uint256 birds;
    }

    Entry[] public colonies;

    event Counted(string name, uint256 birds, Status status);

    constructor() {
        colonies.push(Entry("Ross Point", 1240));
        colonies.push(Entry("Cape Ardent", 860));
        colonies.push(Entry("Shelf Rock", 2310));
        colonies.push(Entry("Little Floe", 95));
    }

    function statusOf(uint256 birds) public pure returns (Status) {
        if (birds >= 1000) return Status.Thriving;
        if (birds >= 200) return Status.Stable;
        return Status.Fragile;
    }

    function census() external returns (uint256 total, string memory largestName) {
        uint256 largest;
        for (uint256 i = 0; i < colonies.length; i++) {
            Entry storage c = colonies[i];
            total += c.birds;
            if (c.birds > largest) {
                largest = c.birds;
                largestName = c.name;
            }
            emit Counted(c.name, c.birds, statusOf(c.birds));
        }
    }
}
`,"../language-tour/sql/colony.sql":`-- Penguin colony census: total, largest colony, and a status label per colony.

CREATE TABLE colonies (
    id    INTEGER PRIMARY KEY,
    name  TEXT    NOT NULL UNIQUE,
    birds INTEGER NOT NULL CHECK (birds >= 0)
);

INSERT INTO colonies (name, birds) VALUES
    ('Ross Point',  1240),
    ('Cape Ardent', 860),
    ('Shelf Rock',  2310),
    ('Little Floe', 95);

-- One line per colony, with a label.
SELECT
    name,
    birds,
    CASE
        WHEN birds >= 1000 THEN 'thriving'
        WHEN birds >= 200  THEN 'stable'
        ELSE 'fragile'
    END AS status
FROM colonies
ORDER BY birds DESC;

-- Total and largest colony.
SELECT
    (SELECT SUM(birds) FROM colonies) AS total,
    name AS largest,
    birds
FROM colonies
WHERE birds = (SELECT MAX(birds) FROM colonies);
`,"../language-tour/swift/colony.swift":`// Penguin colony census: total, largest colony, and a status label per colony.
import Foundation

enum Status: String {
    case thriving, stable, fragile

    init(birds: Int) {
        switch birds {
        case 1000...: self = .thriving
        case 200..<1000: self = .stable
        default: self = .fragile
        }
    }
}

struct Colony {
    let name: String
    let birds: Int

    var status: Status { Status(birds: birds) }
}

let colonies = [
    Colony(name: "Ross Point", birds: 1240),
    Colony(name: "Cape Ardent", birds: 860),
    Colony(name: "Shelf Rock", birds: 2310),
    Colony(name: "Little Floe", birds: 95),
]

let total = colonies.map(\\.birds).reduce(0, +)

for colony in colonies {
    let name = colony.name.padding(toLength: 12, withPad: " ", startingAt: 0)
    let birds = String(format: "%5d", colony.birds)
    print("\\(name) \\(birds)  \\(colony.status.rawValue)")
}

print("Total: \\(total)")
if let largest = colonies.max(by: { $0.birds < $1.birds }) {
    print("Largest: \\(largest.name) (\\(largest.birds))")
}
`,"../language-tour/typescript/colony.ts":`// Penguin colony census: total, largest colony, and a status label per colony.

type Status = "thriving" | "stable" | "fragile";

interface Colony {
  readonly name: string;
  readonly birds: number;
}

const colonies: readonly Colony[] = [
  { name: "Ross Point", birds: 1240 },
  { name: "Cape Ardent", birds: 860 },
  { name: "Shelf Rock", birds: 2310 },
  { name: "Little Floe", birds: 95 },
];

function statusOf({ birds }: Colony): Status {
  if (birds >= 1000) return "thriving";
  if (birds >= 200) return "stable";
  return "fragile";
}

function largestOf<T extends Colony>(items: readonly T[]): T {
  return items.reduce((a, b) => (b.birds > a.birds ? b : a));
}

const total: number = colonies.reduce((sum, c) => sum + c.birds, 0);
const largest = largestOf(colonies);

for (const colony of colonies) {
  console.log(\`\${colony.name.padEnd(12)} \${String(colony.birds).padStart(5)}  \${statusOf(colony)}\`);
}

console.log(\`Total: \${total}\`);
console.log(\`Largest: \${largest.name} (\${largest.birds})\`);
`,"../language-tour/xml/colony.xml":`<?xml version="1.0" encoding="UTF-8"?>
<!-- Penguin colony census: total, largest colony, and a status label per colony. -->
<census year="2026">
  <colonies>
    <colony id="ross-point" status="thriving">
      <name>Ross Point</name>
      <birds>1240</birds>
    </colony>
    <colony id="cape-ardent" status="stable">
      <name>Cape Ardent</name>
      <birds>860</birds>
    </colony>
    <colony id="shelf-rock" status="thriving">
      <name>Shelf Rock</name>
      <birds>2310</birds>
      <note><![CDATA[Largest colony; counted from the ridge at dawn & dusk.]]></note>
    </colony>
    <colony id="little-floe" status="fragile">
      <name>Little Floe</name>
      <birds>95</birds>
    </colony>
  </colonies>
  <summary total="4505" largest="shelf-rock"/>
</census>
`,"../language-tour/yaml/colony.yaml":`# Penguin colony census: total, largest colony, and a status label per colony.
census:
  year: 2026
  thresholds: &thresholds
    thriving: 1000   # birds >= 1000
    stable: 200      # birds >= 200, otherwise fragile
  colonies:
    - name: Ross Point
      birds: 1240
      status: thriving
    - name: Cape Ardent
      birds: 860
      status: stable
    - name: Shelf Rock
      birds: 2310
      status: thriving
      notes: >
        Largest colony this year.
        Counted from the ridge at dawn.
    - name: Little Floe
      birds: 95
      status: fragile
  summary:
    total: 4505
    largest: Shelf Rock
    rules: *thresholds
    reviewed: true
    reviewer: null
`}),t=Object.assign({});export{t as binary,e as text};