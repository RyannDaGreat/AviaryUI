# Language Tour

Every file here does the same small job: count penguins. Each one holds a few colonies, adds up the birds, finds the largest colony, and prints one line per colony labelled "thriving" (1000 or more), "stable" (200 or more) or "fragile" (fewer than 200). The task is tiny on purpose, so you can look at the language and not the problem. Open a few files and compare how each one says the same thing.

| File | What it shows |
| --- | --- |
| [rust/colony.rs](rust/colony.rs) | Structs, enums, range patterns in `match`, iterator chains |
| [go/colony.go](go/colony.go) | Structs with methods, `for range`, expressionless `switch`, `fmt` |
| [c/colony.c](c/colony.c) | `typedef struct`, pointers, `printf` |
| [cpp/colony.cpp](cpp/colony.cpp) | STL algorithms, lambdas, structured bindings, `constexpr` |
| [csharp/Colony.cs](csharp/Colony.cs) | Top-level statements, records, switch expressions, LINQ |
| [java/Colony.java](java/Colony.java) | Records, streams, method references |
| [kotlin/Colony.kt](kotlin/Colony.kt) | Data classes, `when`, collection functions |
| [swift/colony.swift](swift/colony.swift) | Structs, enums with an initializer, key paths |
| [ruby/colony.rb](ruby/colony.rb) | `Struct`, `case`/`when` with ranges, blocks |
| [php/colony.php](php/colony.php) | Enums, constructor promotion, `match`, typed properties |
| [lua/colony.lua](lua/colony.lua) | Tables as records, local functions, `ipairs` |
| [r/colony.R](r/colony.R) | Data frames, vectorised `cut`, `with` |
| [scala/Colony.scala](scala/Colony.scala) | Scala 3 enums, case classes, pattern guards, `f` interpolator |
| [elixir/colony.ex](elixir/colony.ex) | Pipes, pattern matching, function guards |
| [dart/colony.dart](dart/colony.dart) | Switch expressions with relational patterns, `const` constructors |
| [python/colony.py](python/colony.py) | Frozen dataclasses, properties, f-strings |
| [javascript/colony.js](javascript/colony.js) | Arrow functions, destructuring, template literals |
| [typescript/colony.ts](typescript/colony.ts) | Union types, interfaces, generics |
| [sql/colony.sql](sql/colony.sql) | Table definition, `CASE`, subqueries |
| [graphql/colony.graphql](graphql/colony.graphql) | Schema types, an enum, a query with a fragment |
| [yaml/colony.yaml](yaml/colony.yaml) | Anchors and aliases, folded text, nested lists |
| [ini/colony.ini](ini/colony.ini) | Sections and key-value pairs |
| [docker/Dockerfile](docker/Dockerfile) | Multi-stage build, `ENV`, `HEALTHCHECK`, `ENTRYPOINT` |
| [shell/colony.sh](shell/colony.sh) | Associative arrays, arithmetic, `set -euo pipefail` |
| [powershell/colony.ps1](powershell/colony.ps1) | Objects in pipelines, `Measure-Object`, `switch` |
| [css/colony.css](css/colony.css) | Custom properties, pseudo-elements, media queries |
| [scss/colony.scss](scss/colony.scss) | Maps, `@each`, mixins, nesting |
| [less/colony.less](less/colony.less) | Mixins with arguments, variables, nesting |
| [html/colony.html](html/colony.html) | Semantic table markup, inline style and script |
| [xml/colony.xml](xml/colony.xml) | Elements, attributes, CDATA |
| [json/colony.json](json/colony.json) | Nested objects, arrays, numbers, `null` |
| [markdown/colony.md](markdown/colony.md) | Headings, tables, lists, quotes, code fences |
| [julia/colony.jl](julia/colony.jl) | Typed structs, generators, `argmax` |
| [perl/colony.pl](perl/colony.pl) | Hashes, `sort` blocks, `printf` |
| [clojure/colony.clj](clojure/colony.clj) | Maps, destructuring, `cond`, `reduce` |
| [fsharp/colony.fs](fsharp/colony.fs) | Records, pattern matching, pipelines |
| [objective-c/colony.m](objective-c/colony.m) | Interfaces, message sends, blocks |
| [pascal/colony.pas](pascal/colony.pas) | `program` structure, records, typed constants |
| [solidity/Colony.sol](solidity/Colony.sol) | Contracts, enums, structs, events |
| [protobuf/colony.proto](protobuf/colony.proto) | Messages, enums, `repeated`, `map`, a service |
| [hcl/colony.tf](hcl/colony.tf) | Variables, locals, `for` expressions, outputs |

Tip: Open two files side by side with Ctrl/Cmd+\\ to compare.

You can run `python/colony.py`, `javascript/colony.js` and `typescript/colony.ts` in the terminal with `run python/colony.py`, `run javascript/colony.js` and `run typescript/colony.ts`.
