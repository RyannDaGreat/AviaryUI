# Krill Census

A small data project about one survey season in the Southern Ocean, November 2025 to March 2026.
Research ships towed plankton nets at 30 stations in four regions and counted what they caught.
The stations, ships and numbers are made up, but they follow patterns that real krill surveys report.
For example, warm water holds fewer krill and more salps.

The same analysis is written twice, once in Python and once in TypeScript. Both versions print the same numbers,
so you can compare the two languages line by line.

## What's in here

| File | What it is |
| :-- | :-- |
| `data/stations.csv` | The 30 sampling stations |
| `data/surveys.csv` | 361 net tows: where, when, water conditions, krill density |
| `data/species.csv` | What each tow caught, counted by species |
| `analyze.py` | The analysis in Python, standard library only |
| `analyze.ts` | The same analysis in TypeScript |

About ten rows in `surveys.csv` are bad on purpose: a missing value, an `n/a`, a negative depth, a 45 °C sea,
a date that does not exist, a duplicated survey. The scripts find these rows, drop them, and tell you why.

### Columns

| File | Column | Meaning |
| :-- | :-- | :-- |
| stations | `station_id` | Short code, region prefix + number (`WS-03`) |
| stations | `name`, `region` | Station name and one of four regions |
| stations | `lat`, `lon` | Position in decimal degrees (south and west are negative) |
| surveys | `survey_id` | One net tow (`S-0123`) |
| surveys | `station_id`, `date` | Where and when (ISO date) |
| surveys | `depth_m` | Depth the net was towed at, in metres |
| surveys | `water_temp_c` | Water temperature, °C |
| surveys | `salinity` | Practical salinity units |
| surveys | `krill_density` | Krill per m² of sea surface |
| surveys | `notes` | Free text from the ship's log |
| species | `survey_id`, `species`, `count` | Individuals of one species in one tow |

## Run it

In the terminal, type:

```
run analyze.py
```

or

```
run analyze.ts
```

You can also open either file and press **F5** to run the file that is open.

The script prints a cleaning report, a table per region, monthly trends with bar charts, weekly sparklines,
the species mix, and a short list of findings. It then writes two files:

- `output/summary.json`: every number, for use in other scripts
- `output/report.md`: a readable report. Open it and press **Ctrl+Shift+V** (**Cmd+Shift+V** on a Mac) to see the Markdown preview.

Both scripts write to the same two files. The last script you run overwrites them.

## Things to try

- Change `WARM_THRESHOLD_C` at the top of either script. More or fewer surveys and months count as "warm",
  and the salp comparison changes with them.
- Fix one of the bad rows in `data/surveys.csv` (for example, give `S-0050` a temperature) and run again.
  It is now counted in the results.
- Add a region: add a few stations to `stations.csv` with a new region name, then add surveys for them.
  The scripts find regions in the data, so you do not have to change any code.
- Make `MAX_PLAUSIBLE_TEMP_C` very low and see how many rows the cleaner drops.
- In `analyze.ts`, hover over `Survey`, `Validation` or `groupBy` to see their types and docs.
- Add a statistic to both scripts, for example mean salinity per region. Check that both scripts print the same value.
