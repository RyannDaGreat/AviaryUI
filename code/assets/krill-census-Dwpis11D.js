var e=Object.assign({"../krill-census/README.md":"# Krill Census\n\nA small data project about one survey season in the Southern Ocean, November 2025 to March 2026.\nResearch ships towed plankton nets at 30 stations in four regions and counted what they caught.\nThe stations, ships and numbers are made up, but they follow patterns that real krill surveys report.\nFor example, warm water holds fewer krill and more salps.\n\nThe same analysis is written twice, once in Python and once in TypeScript. Both versions print the same numbers,\nso you can compare the two languages line by line.\n\n## What's in here\n\n| File | What it is |\n| :-- | :-- |\n| `data/stations.csv` | The 30 sampling stations |\n| `data/surveys.csv` | 361 net tows: where, when, water conditions, krill density |\n| `data/species.csv` | What each tow caught, counted by species |\n| `analyze.py` | The analysis in Python, standard library only |\n| `analyze.ts` | The same analysis in TypeScript |\n\nAbout ten rows in `surveys.csv` are bad on purpose: a missing value, an `n/a`, a negative depth, a 45 °C sea,\na date that does not exist, a duplicated survey. The scripts find these rows, drop them, and tell you why.\n\n### Columns\n\n| File | Column | Meaning |\n| :-- | :-- | :-- |\n| stations | `station_id` | Short code, region prefix + number (`WS-03`) |\n| stations | `name`, `region` | Station name and one of four regions |\n| stations | `lat`, `lon` | Position in decimal degrees (south and west are negative) |\n| surveys | `survey_id` | One net tow (`S-0123`) |\n| surveys | `station_id`, `date` | Where and when (ISO date) |\n| surveys | `depth_m` | Depth the net was towed at, in metres |\n| surveys | `water_temp_c` | Water temperature, °C |\n| surveys | `salinity` | Practical salinity units |\n| surveys | `krill_density` | Krill per m² of sea surface |\n| surveys | `notes` | Free text from the ship's log |\n| species | `survey_id`, `species`, `count` | Individuals of one species in one tow |\n\n## Run it\n\nIn the terminal, type:\n\n```\nrun analyze.py\n```\n\nor\n\n```\nrun analyze.ts\n```\n\nYou can also open either file and press **F5** to run the file that is open.\n\nThe script prints a cleaning report, a table per region, monthly trends with bar charts, weekly sparklines,\nthe species mix, and a short list of findings. It then writes two files:\n\n- `output/summary.json`: every number, for use in other scripts\n- `output/report.md`: a readable report. Open it and press **Ctrl+Shift+V** (**Cmd+Shift+V** on a Mac) to see the Markdown preview.\n\nBoth scripts write to the same two files. The last script you run overwrites them.\n\n## Things to try\n\n- Change `WARM_THRESHOLD_C` at the top of either script. More or fewer surveys and months count as \"warm\",\n  and the salp comparison changes with them.\n- Fix one of the bad rows in `data/surveys.csv` (for example, give `S-0050` a temperature) and run again.\n  It is now counted in the results.\n- Add a region: add a few stations to `stations.csv` with a new region name, then add surveys for them.\n  The scripts find regions in the data, so you do not have to change any code.\n- Make `MAX_PLAUSIBLE_TEMP_C` very low and see how many rows the cleaner drops.\n- In `analyze.ts`, hover over `Survey`, `Validation` or `groupBy` to see their types and docs.\n- Add a statistic to both scripts, for example mean salinity per region. Check that both scripts print the same value.\n","../krill-census/analyze.py":`"""
Krill Census: analyse one (fictional) Southern Ocean survey season.

Reads data/*.csv, drops bad rows (and says why), then prints per-region statistics,
the temperature/density correlation, monthly trends and species composition.
Writes output/summary.json and output/report.md.

Standard library only, so it runs in the browser (Pyodide) as well as on your machine:
    python3 analyze.py
"""
import csv
import json
import os
import statistics
import textwrap
from collections import Counter
from datetime import date
from pathlib import Path

# ── Settings worth playing with ──────────────────────────────────────────────
WARM_THRESHOLD_C = 0.5  # a survey or month is "warm" when it is this many °C above its region's season mean
SEASON_START = date(2025, 11, 1)
SEASON_END = date(2026, 3, 31)
MIN_PLAUSIBLE_TEMP_C = -2.5  # sea water freezes near -1.9 °C; allow a little sensor error below that
MAX_PLAUSIBLE_TEMP_C = 15.0  # warmer than any Southern Ocean surface water
STRONG_R = 0.5  # |r| at or above this is called a strong correlation
MODERATE_R = 0.3  # |r| at or above this (and below STRONG_R) is called moderate

# ── Layout ───────────────────────────────────────────────────────────────────
RULE_WIDTH = 80  # fits a classic 80-column terminal; every table is at most this wide
BAR_WIDTH = 14  # characters for the longest bar; keeps the region table within RULE_WIDTH
FINDING_INDENT = 5  # width of "  1. " in front of each finding
DAYS_PER_WEEK = 7
MISSING_MARKERS = {"", "n/a", "na", "nan", "null", "-"}
MONTH_NAMES = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
SALP = "Salpa thompsoni"

DATA_FILES = ("stations.csv", "surveys.csv", "species.csv")
OUTPUT_DIR = "output"

# ── ANSI colour ──────────────────────────────────────────────────────────────
USE_COLOR = "NO_COLOR" not in os.environ  # https://no-color.org convention
STYLES = {"bold": "1", "dim": "2", "cyan": "36", "green": "32", "yellow": "33", "red": "31", "heading": "1;36"}
BLOCKS = " ▏▎▍▌▋▊▉█"  # index = eighths of a cell
SPARKS = "▁▂▃▄▅▆▇█"


# ═════════════════════════════════════════════════════════════════════════════
# Text helpers
# ═════════════════════════════════════════════════════════════════════════════

def paint(text, style):
    """
    Pure function (reads the USE_COLOR constant). Wrap text in an ANSI style from STYLES; None means plain.

    >>> paint("hi", None)
    'hi'
    """
    if not style or not USE_COLOR:
        return text
    return f"\\x1b[{STYLES[style]}m{text}\\x1b[0m"


def bar(value, max_value, width=BAR_WIDTH):
    """
    Pure function. A horizontal bar of block characters, with eighth-cell precision.

    >>> bar(4, 4, 8)
    '████████'
    >>> bar(1, 3, 4)
    '█▍'
    """
    eighths = round(8 * width * value / max_value) if max_value > 0 else 0
    full, rest = divmod(eighths, 8)
    return "█" * full + (BLOCKS[rest] if rest else "")


def sparkline(values):
    """
    Pure function. One character per value, scaled between the smallest and largest value.

    >>> sparkline([1, 2, 3, 4, 5, 6, 7, 8])
    '▁▂▃▄▅▆▇█'
    >>> sparkline([3, 1, 3])
    '█▁█'
    """
    low, high = min(values), max(values)
    span = (high - low) or 1
    return "".join(SPARKS[round((v - low) / span * (len(SPARKS) - 1))] for v in values)


def pad(text, width, align):
    """
    Pure function. Pad text to width; align is "<" (left) or ">" (right).

    >>> pad("7", 3, ">")
    '  7'
    """
    return text.ljust(width) if align == "<" else text.rjust(width)


def render_table(headers, rows, aligns):
    """
    Pure function. Render an aligned text table. A cell is a str or a (str, style) tuple.

    Args:
        headers (list[str]): Column titles
        rows (list[list]): Cells
        aligns (str): One "<" or ">" per column

    Returns:
        list[str]: Lines, ready to print

    >>> for line in render_table(["Region", "n"], [["Ross", "4"], ["Weddell", "12"]], "<>")[2:]:
    ...     print(line)
      Ross      4
      Weddell  12
    """
    text = lambda c: c[0] if isinstance(c, tuple) else c
    style = lambda c: c[1] if isinstance(c, tuple) else None
    widths = [max(len(text(c)) for c in col) for col in zip(headers, *rows)]
    cell_widths = widths[:-1] + [0 if aligns[-1] == "<" else widths[-1]]  # no trailing pad on a left-aligned last column
    head = "  ".join(pad(h, w, a) for h, w, a in zip(headers, widths, aligns))
    rule = "  ".join("─" * w for w in widths)
    lines = ["  " + paint(head.rstrip(), "bold"), "  " + paint(rule, "dim")]
    for row in rows:
        cells = [paint(pad(text(c), w, a), style(c)) for c, w, a in zip(row, cell_widths, aligns)]
        lines.append(("  " + "  ".join(cells)).rstrip())
    return lines


def month_label(month_key):
    """
    Pure function. "2026-01" -> "Jan 2026".

    >>> month_label("2025-11")
    'Nov 2025'
    """
    year, month = month_key.split("-")
    return f"{MONTH_NAMES[int(month) - 1]} {year}"


def short_species(name):
    """
    Pure function. Abbreviate a binomial species name.

    >>> short_species("Euphausia superba")
    'E. superba'
    """
    genus, epithet = name.split()
    return f"{genus[0]}. {epithet}"


def correlation_strength(r):
    """
    Pure function. Describe a Pearson r in words, with a colour for the terminal.

    >>> correlation_strength(-0.62)
    ('strong', 'green')
    >>> correlation_strength(0.1)
    ('weak', 'dim')
    """
    if abs(r) >= STRONG_R:
        return "strong", "green"
    if abs(r) >= MODERATE_R:
        return "moderate", "yellow"
    return "weak", "dim"


# ═════════════════════════════════════════════════════════════════════════════
# Loading and cleaning
# ═════════════════════════════════════════════════════════════════════════════

def find_data_dir():
    """
    Query (looks at the file system). The folder holding the CSVs: data/ under the current
    directory, or under this script's folder when run from elsewhere.
    """
    candidates = [Path.cwd() / "data"]
    if "__file__" in globals():
        candidates.append(Path(__file__).resolve().parent / "data")
    for folder in candidates:
        if all((folder / name).is_file() for name in DATA_FILES):
            return folder
    raise FileNotFoundError(f"Cannot find {', '.join(DATA_FILES)} in: {', '.join(map(str, candidates))}")


def read_csv(path):
    """Query. Read a CSV file into a list of dicts (one per row, keyed by header)."""
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def parse_number(text):
    """
    Pure function. Parse a number; missing markers like "" or "n/a" give None.

    >>> parse_number(" 12.5 "), parse_number("n/a")
    (12.5, None)
    """
    text = text.strip()
    return None if text.lower() in MISSING_MARKERS else float(text)


def parse_date(text):
    """
    Pure function. Parse an ISO date (YYYY-MM-DD); anything else gives None.

    >>> parse_date("2026-01-14"), parse_date("2026-02-30"), parse_date("14/01/2026")
    (datetime.date(2026, 1, 14), None, None)
    """
    parts = text.strip().split("-")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        return None
    year, month, day = map(int, parts)
    if not 1 <= month <= 12 or not 1 <= day <= days_in_month(year, month):
        return None
    return date(year, month, day)


def days_in_month(year, month):
    """
    Pure function. Number of days in a month.

    >>> days_in_month(2026, 2), days_in_month(2024, 2), days_in_month(2025, 12)
    (28, 29, 31)
    """
    next_month = date(year + month // 12, month % 12 + 1, 1)
    return (next_month - date(year, month, 1)).days


def validate_survey(row, stations):
    """
    Pure function. Check one raw survey row.

    Args:
        row (dict): Raw CSV row
        stations (dict): station_id -> station row

    Returns:
        tuple: (survey dict, None) when valid, or (None, (reason, detail)) when not

    >>> st = {"WS-01": {"region": "Weddell Sea"}}
    >>> raw = {"survey_id": "S-1", "station_id": "WS-01", "date": "2026-01-02", "depth_m": "-35",
    ...        "water_temp_c": "-0.4", "salinity": "34.2", "krill_density": "40.1", "notes": ""}
    >>> validate_survey(raw, st)
    (None, ('negative depth', 'depth_m = -35'))
    """
    if row["station_id"] not in stations:
        return None, ("unknown station", f"station_id = {row['station_id']}")
    day = parse_date(row["date"])
    if day is None:
        return None, ("bad date", f"date = {row['date']}")
    if not SEASON_START <= day <= SEASON_END:
        return None, ("date outside season", f"date = {row['date']}")
    numbers = {}
    for field in ("depth_m", "water_temp_c", "salinity", "krill_density"):
        numbers[field] = parse_number(row[field])
        if numbers[field] is None:
            return None, ("missing value", f"{field} = {row[field] or '(empty)'}")
    if numbers["depth_m"] <= 0:
        return None, ("negative depth", f"depth_m = {row['depth_m']}")
    if not MIN_PLAUSIBLE_TEMP_C <= numbers["water_temp_c"] <= MAX_PLAUSIBLE_TEMP_C:
        return None, ("impossible temperature", f"water_temp_c = {row['water_temp_c']}")
    if numbers["krill_density"] < 0:
        return None, ("negative density", f"krill_density = {row['krill_density']}")
    survey = {
        "survey_id": row["survey_id"], "station_id": row["station_id"],
        "region": stations[row["station_id"]]["region"], "date": day, "month": day.isoformat()[:7],
        "depth": numbers["depth_m"], "temp": numbers["water_temp_c"],
        "salinity": numbers["salinity"], "density": numbers["krill_density"], "notes": row["notes"],
    }
    return survey, None


def clean_surveys(rows, stations):
    """
    Pure function. Validate every survey row; the first copy of a duplicated survey_id wins.

    Returns:
        tuple: (kept surveys, dropped list of {"survey_id", "line", "reason", "detail"})

    >>> st = {"RS-01": {"region": "Ross Shelf"}}
    >>> raw = {"survey_id": "S-9", "station_id": "RS-01", "date": "2026-02-02", "depth_m": "50",
    ...        "water_temp_c": "-1.5", "salinity": "34.2", "krill_density": "20.0", "notes": ""}
    >>> kept, dropped = clean_surveys([raw, raw], st)
    >>> len(kept), dropped
    (1, [{'survey_id': 'S-9', 'line': 3, 'reason': 'duplicate survey_id', 'detail': 'first seen on line 2'}])
    """
    kept, dropped, first_line = [], [], {}
    for index, row in enumerate(rows):
        line = index + 2  # line 1 is the header
        survey, problem = validate_survey(row, stations)
        if survey and survey["survey_id"] in first_line:
            survey, problem = None, ("duplicate survey_id", f"first seen on line {first_line[row['survey_id']]}")
        if survey:
            first_line[survey["survey_id"]] = line
            kept.append(survey)
        else:
            reason, detail = problem
            dropped.append({"survey_id": row["survey_id"], "line": line, "reason": reason, "detail": detail})
    return kept, dropped


def count_reasons(dropped):
    """
    Pure function. How many dropped rows per reason, most common first.

    >>> count_reasons([{"reason": "bad date"}, {"reason": "missing value"}, {"reason": "missing value"}])
    {'missing value': 2, 'bad date': 1}
    """
    return dict(Counter(d["reason"] for d in dropped).most_common())


def clean_species(rows, survey_ids):
    """
    Pure function. Keep species counts that are whole, non-negative and belong to a kept survey.

    Returns:
        tuple: (kept rows with int "count", Counter of drop reasons)

    >>> rows = [{"survey_id": "S-1", "species": "Salpa thompsoni", "count": "12"},
    ...         {"survey_id": "S-2", "species": "Salpa thompsoni", "count": "3"},
    ...         {"survey_id": "S-1", "species": "Thysanoessa macrura", "count": "n/a"}]
    >>> kept, reasons = clean_species(rows, {"S-1"})
    >>> kept[0]["count"], dict(reasons)
    (12, {'survey was dropped': 1, 'bad count': 1})
    """
    kept, reasons = [], Counter()
    for row in rows:
        count = parse_number(row["count"])
        if row["survey_id"] not in survey_ids:
            reasons["survey was dropped"] += 1
        elif count is None or count < 0 or count != int(count):
            reasons["bad count"] += 1
        else:
            kept.append({**row, "count": int(count)})
    return kept, reasons


# ═════════════════════════════════════════════════════════════════════════════
# Statistics
# ═════════════════════════════════════════════════════════════════════════════

def group_by(items, key):
    """
    Pure function. Group items into a dict of lists, keeping first-seen key order.

    >>> group_by([1, 2, 3, 4, 5], lambda n: n % 2)
    {1: [1, 3, 5], 0: [2, 4]}
    """
    groups = {}
    for item in items:
        groups.setdefault(key(item), []).append(item)
    return groups


def pearson(xs, ys):
    """
    Pure function. Pearson correlation coefficient of two equal-length sequences.

    >>> round(pearson([1, 2, 3, 4], [10, 8, 7, 3]), 3)
    -0.965
    """
    return statistics.correlation(xs, ys)


def region_stats(surveys, stations):
    """
    Pure function. Per-region counts, density, temperature and temp/density correlation.

    Returns:
        list[dict]: One dict per region, sorted by mean density (highest first)
    """
    station_count = Counter(s["region"] for s in stations.values())
    result = []
    for region, group in group_by(surveys, lambda s: s["region"]).items():
        temps, densities = [s["temp"] for s in group], [s["density"] for s in group]
        result.append({
            "region": region, "stations": station_count[region], "surveys": len(group),
            "mean_density": statistics.fmean(densities), "median_density": statistics.median(densities),
            "mean_temp": statistics.fmean(temps), "r_temp_density": pearson(temps, densities),
        })
    return sorted(result, key=lambda r: -r["mean_density"])


def temperature_anomalies(surveys, regions):
    """
    Pure function. Each survey's temperature minus its region's season mean, keyed by survey_id.

    >>> surveys = [{"survey_id": "S-1", "region": "Ross Shelf", "temp": -1.0}]
    >>> temperature_anomalies(surveys, [{"region": "Ross Shelf", "mean_temp": -1.5}])
    {'S-1': 0.5}
    """
    mean_temp = {r["region"]: r["mean_temp"] for r in regions}
    return {s["survey_id"]: s["temp"] - mean_temp[s["region"]] for s in surveys}


def monthly_stats(surveys, anomalies):
    """
    Pure function. Per-month survey count, mean temperature, mean anomaly and mean density.

    Returns:
        list[dict]: Sorted by month, each with "warm" set when the mean anomaly exceeds WARM_THRESHOLD_C
    """
    result = []
    for month, group in sorted(group_by(surveys, lambda s: s["month"]).items()):
        anomaly = statistics.fmean(anomalies[s["survey_id"]] for s in group)
        result.append({
            "month": month, "surveys": len(group), "mean_temp": statistics.fmean(s["temp"] for s in group),
            "mean_anomaly": anomaly, "mean_density": statistics.fmean(s["density"] for s in group),
            "warm": anomaly > WARM_THRESHOLD_C,
        })
    return result


def weekly_series(surveys):
    """
    Pure function. Mean density and mean temperature for each week of the season.

    Returns:
        dict: {"density": [...], "temp": [...]}, one value per week that has surveys
    """
    weeks = sorted(group_by(surveys, lambda s: (s["date"] - SEASON_START).days // DAYS_PER_WEEK).items())
    return {
        "density": [statistics.fmean(s["density"] for s in g) for _, g in weeks],
        "temp": [statistics.fmean(s["temp"] for s in g) for _, g in weeks],
    }


def species_composition(species_rows, surveys):
    """
    Pure function. Individuals counted per species, overall and per region.

    Returns:
        dict: {"overall": {species: count}, "by_region": {region: {species: count}}}, species sorted by total
    """
    region_of = {s["survey_id"]: s["region"] for s in surveys}
    overall = Counter()
    by_region = {}
    for row in species_rows:
        overall[row["species"]] += row["count"]
        by_region.setdefault(region_of[row["survey_id"]], Counter())[row["species"]] += row["count"]
    order = [name for name, _ in overall.most_common()]
    return {
        "overall": {name: overall[name] for name in order},
        "by_region": {region: {name: counts[name] for name in order} for region, counts in by_region.items()},
    }


def salps_vs_warmth(species_rows, surveys, anomalies):
    """
    Pure function. Mean salps per tow in warm surveys (anomaly > WARM_THRESHOLD_C) versus the rest.

    Returns:
        dict: {"warm_surveys", "other_surveys", "warm_mean", "other_mean", "r_anomaly_salps"}
    """
    salps = Counter()
    for row in species_rows:
        if row["species"] == SALP:
            salps[row["survey_id"]] += row["count"]
    warm = [salps[s["survey_id"]] for s in surveys if anomalies[s["survey_id"]] > WARM_THRESHOLD_C]
    other = [salps[s["survey_id"]] for s in surveys if anomalies[s["survey_id"]] <= WARM_THRESHOLD_C]
    return {
        "warm_surveys": len(warm), "other_surveys": len(other),
        "warm_mean": statistics.fmean(warm), "other_mean": statistics.fmean(other),
        "r_anomaly_salps": pearson([anomalies[s["survey_id"]] for s in surveys],
                                   [salps[s["survey_id"]] for s in surveys]),
    }


def findings(summary):
    """
    Pure function. Plain-English findings generated from the summary numbers.

    Returns:
        list[str]
    """
    regions, months = summary["regions"], summary["months"]
    cleaning, corr, salps = summary["cleaning"], summary["correlation"], summary["salps"]
    densest, sparsest = regions[0], regions[-1]
    strongest = min(regions, key=lambda r: r["r_temp_density"])
    peak = max(months, key=lambda m: m["mean_density"])
    warmest = max(months, key=lambda m: m["mean_anomaly"])
    others = [m["mean_density"] for m in months if m is not warmest]
    drop = 1 - warmest["mean_density"] / statistics.fmean(others)
    top_reason, top_count = next(iter(cleaning["reasons"].items()))
    direction = "fewer" if corr["overall"] < 0 else "more"
    return [
        f"{len(cleaning['dropped'])} of {cleaning['rows_read']} survey rows were dropped during cleaning "
        f"(most common reason: {top_reason}, {top_count} rows).",
        f"{densest['region']} had the densest krill (mean {densest['mean_density']:.1f}/m²), "
        f"{sparsest['region']} the sparsest ({sparsest['mean_density']:.1f}/m²).",
        f"Warmer water goes with {direction} krill: r = {corr['overall']:.2f} across all surveys "
        f"({correlation_strength(corr['overall'])[0]}), strongest in {strongest['region']} "
        f"(r = {strongest['r_temp_density']:.2f}).",
        f"{month_label(warmest['month'])} was the warmest month ({warmest['mean_anomaly']:+.2f} °C above normal); "
        f"mean density that month was {drop:.0%} below the other months.",
        f"Density peaked in {month_label(peak['month'])} at {peak['mean_density']:.1f}/m².",
        f"Salps follow the heat: {salps['warm_mean']:.1f} per tow in warm surveys versus "
        f"{salps['other_mean']:.1f} in the rest ({salps['warm_mean'] / salps['other_mean']:.1f}×).",
    ]


def build_summary(stations, survey_rows, species_rows):
    """
    Pure function. Clean the raw rows and compute every statistic the report needs.

    Args:
        stations (dict): station_id -> station row
        survey_rows (list[dict]): Raw survey CSV rows
        species_rows (list[dict]): Raw species CSV rows

    Returns:
        dict: JSON-ready summary (dates are not included in it)
    """
    surveys, dropped = clean_surveys(survey_rows, stations)
    species, species_reasons = clean_species(species_rows, {s["survey_id"] for s in surveys})
    regions = region_stats(surveys, stations)
    anomalies = temperature_anomalies(surveys, regions)
    summary = {
        "season": f"{SEASON_START.isoformat()} to {SEASON_END.isoformat()}",
        "warm_threshold_c": WARM_THRESHOLD_C,
        "cleaning": {
            "rows_read": len(survey_rows), "rows_kept": len(surveys),
            "reasons": count_reasons(dropped), "dropped": dropped,
            "species_rows_read": len(species_rows), "species_rows_kept": len(species),
            "species_dropped": dict(species_reasons),
        },
        "regions": regions,
        "correlation": {
            "overall": pearson([s["temp"] for s in surveys], [s["density"] for s in surveys]),
            "by_region": {r["region"]: r["r_temp_density"] for r in regions},
        },
        "months": monthly_stats(surveys, anomalies),
        "weekly": weekly_series(surveys),
        "species": species_composition(species, surveys),
        "salps": salps_vs_warmth(species, surveys, anomalies),
    }
    summary["findings"] = findings(summary)
    return summary


def rounded(value, digits=3):
    """
    Pure function. Round every float inside nested dicts/lists (for tidy JSON).

    >>> rounded({"r": -0.61234, "xs": [1.23456, 2]})
    {'r': -0.612, 'xs': [1.235, 2]}
    """
    if isinstance(value, float):
        return round(value, digits)
    if isinstance(value, dict):
        return {k: rounded(v, digits) for k, v in value.items()}
    if isinstance(value, list):
        return [rounded(v, digits) for v in value]
    return value


# ═════════════════════════════════════════════════════════════════════════════
# Markdown report
# ═════════════════════════════════════════════════════════════════════════════

def markdown_table(headers, rows, aligns):
    """
    Pure function. A GitHub-style Markdown table; aligns has one "<" or ">" per column.

    >>> print(markdown_table(["Region", "n"], [["Ross", "4"]], "<>"))
    | Region | n |
    | :-- | --: |
    | Ross | 4 |
    """
    rule = ["--:" if a == ">" else ":--" for a in aligns]
    lines = [headers, rule] + rows
    return "\\n".join("| " + " | ".join(line) + " |" for line in lines)


def report_markdown(summary):
    """
    Pure function. The full Markdown report for output/report.md.

    Returns:
        str
    """
    c, salps = summary["cleaning"], summary["salps"]
    species_names = list(summary["species"]["overall"])
    total = sum(summary["species"]["overall"].values())
    region_rows = [[r["region"], str(r["stations"]), str(r["surveys"]), f"{r['mean_density']:.1f}",
                    f"{r['median_density']:.1f}", f"{r['mean_temp']:.2f}", f"{r['r_temp_density']:.2f}"]
                   for r in summary["regions"]]
    month_rows = [[month_label(m["month"]), str(m["surveys"]), f"{m['mean_temp']:.2f}", f"{m['mean_anomaly']:+.2f}",
                   f"{m['mean_density']:.1f}", "warm" if m["warm"] else ""] for m in summary["months"]]
    species_rows = [[f"*{name}*", str(n), f"{n / total:.1%}"] for name, n in summary["species"]["overall"].items()]
    mix_rows = [[region] + [f"{counts[name] / sum(counts.values()):.0%}" for name in species_names]
                for region, counts in summary["species"]["by_region"].items()]
    dropped_rows = [[d["survey_id"], str(d["line"]), d["reason"], f"\`{d['detail']}\`"] for d in c["dropped"]]
    return "\\n".join([
        "# Krill Census: season report",
        "",
        f"Season {summary['season']}. {c['rows_kept']} clean surveys from {len(summary['regions'])} regions. "
        "Krill density is individuals per m² of sea surface.",
        "",
        "## Findings",
        "",
        *[f"- {line}" for line in summary["findings"]],
        "",
        "## Regions",
        "",
        markdown_table(["Region", "Stations", "Surveys", "Mean density", "Median density", "Mean temp °C",
                        "r (temp, density)"], region_rows, "<>>>>>>"),
        "",
        f"Overall correlation between water temperature and krill density: **r = {summary['correlation']['overall']:.2f}**.",
        "",
        "## Month by month",
        "",
        markdown_table(["Month", "Surveys", "Mean temp °C", "Anomaly °C", "Mean density", ""], month_rows, "<>>>><"),
        "",
        f"A month is marked *warm* when its mean anomaly (temperature above the region's season mean) "
        f"is more than {summary['warm_threshold_c']} °C.",
        "",
        "## Species",
        "",
        markdown_table(["Species", "Individuals", "Share"], species_rows, "<>>"),
        "",
        markdown_table(["Region"] + species_names, mix_rows, "<" + ">" * len(species_names)),
        "",
        f"Salps per tow: **{salps['warm_mean']:.1f}** in {salps['warm_surveys']} warm surveys, "
        f"**{salps['other_mean']:.1f}** in the other {salps['other_surveys']}.",
        "",
        "## Data cleaning",
        "",
        f"Kept {c['rows_kept']} of {c['rows_read']} survey rows and {c['species_rows_kept']} of "
        f"{c['species_rows_read']} species rows.",
        "",
        markdown_table(["Survey", "Line", "Reason", "Detail"], dropped_rows, "<><<"),
        "",
    ])


# ═════════════════════════════════════════════════════════════════════════════
# Terminal output
# ═════════════════════════════════════════════════════════════════════════════

def print_section(title):
    """Command. Print a section heading with a rule under it."""
    print()
    print(paint(f"▌ {title}", "heading"))
    print(paint("─" * RULE_WIDTH, "dim"))


def print_lines(lines):
    """Command. Print each line."""
    for line in lines:
        print(line)


def print_cleaning(c):
    """Command. Print the cleaning report: what was dropped and why."""
    print_section("Cleaning report")
    dropped = len(c["dropped"])
    print(f"  surveys  {paint(str(c['rows_kept']), 'green')} kept, {paint(str(dropped), 'red')} dropped "
          f"of {c['rows_read']} rows")
    species_dropped = ", ".join(f"{n} {reason}" for reason, n in c["species_dropped"].items())
    print(f"  species  {paint(str(c['species_rows_kept']), 'green')} kept, "
          f"{paint(str(c['species_rows_read'] - c['species_rows_kept']), 'red')} dropped ({species_dropped})")
    print()
    rows = [[d["survey_id"], str(d["line"]), (d["reason"], "yellow"), (d["detail"], "dim")] for d in c["dropped"]]
    print_lines(render_table(["Survey", "Line", "Reason", "Detail"], rows, "<><<"))


def print_regions(summary):
    """Command. Print the per-region table and the temperature/density correlation."""
    print_section("Regions  (krill per m², sorted by mean density)")
    regions = summary["regions"]
    top = max(r["mean_density"] for r in regions)
    rows = []
    for r in regions:
        style = correlation_strength(r["r_temp_density"])[1]
        rows.append([r["region"], str(r["stations"]), str(r["surveys"]), f"{r['mean_density']:.1f}",
                     f"{r['median_density']:.1f}", f"{r['mean_temp']:+.2f}",
                     (f"{r['r_temp_density']:+.2f}", style), (bar(r["mean_density"], top), "cyan")])
    print_lines(render_table(["Region", "Stns", "Surveys", "Mean", "Median", "Temp °C", "r", ""], rows, "<>>>>>><"))
    overall = summary["correlation"]["overall"]
    label, style = correlation_strength(overall)
    print()
    print(f"  all surveys  r = {paint(f'{overall:+.2f}', style)}  {label}"
          f"{': warmer water, fewer krill' if overall < 0 else ''}")
    print(paint(f"  r = temperature/density correlation; |r| ≥ {STRONG_R} strong, ≥ {MODERATE_R} moderate", "dim"))


def print_months(summary):
    """Command. Print the monthly trend table and weekly sparklines."""
    print_section(f"Month by month  (warm = anomaly above +{WARM_THRESHOLD_C} °C)")
    months = summary["months"]
    top = max(m["mean_density"] for m in months)
    rows = [[month_label(m["month"]), str(m["surveys"]), f"{m['mean_temp']:+.2f}",
             (f"{m['mean_anomaly']:+.2f}", "red" if m["warm"] else None), f"{m['mean_density']:.1f}",
             (bar(m["mean_density"], top), "red" if m["warm"] else "green"), ("▲ warm", "red") if m["warm"] else ""]
            for m in months]
    print_lines(render_table(["Month", "Surveys", "Temp °C", "Anomaly", "Density", "", ""], rows, "<>>>><<"))
    density, temp = summary["weekly"]["density"], summary["weekly"]["temp"]
    print()
    print(f"  density by week  {paint(sparkline(density), 'green')}  "
          f"{paint(f'{min(density):.0f}–{max(density):.0f} per m²', 'dim')}")
    print(f"  temp by week     {paint(sparkline(temp), 'red')}  "
          f"{paint(f'{min(temp):+.2f} to {max(temp):+.2f} °C', 'dim')}")


def print_species(summary):
    """Command. Print species composition overall, per region, and the salp/warmth comparison."""
    print_section("Species  (individuals counted in net tows)")
    overall = summary["species"]["overall"]
    total = sum(overall.values())
    top = max(overall.values())
    rows = [[name, str(n), f"{n / total:.1%}", (bar(n, top), "cyan")] for name, n in overall.items()]
    print_lines(render_table(["Species", "Count", "Share", ""], rows, "<>><"))
    print()
    names = list(overall)
    mix = [[region] + [f"{counts[n] / sum(counts.values()):.0%}" for n in names]
           for region, counts in summary["species"]["by_region"].items()]
    print_lines(render_table(["Region"] + [short_species(n) for n in names], mix, "<" + ">" * len(names)))
    s = summary["salps"]
    warm_mean, other_mean = f"{s['warm_mean']:.1f}", f"{s['other_mean']:.1f}"
    print()
    print(f"  salps per tow  {paint(warm_mean, 'red')} in {s['warm_surveys']} warm surveys, "
          f"{paint(other_mean, 'green')} in the other {s['other_surveys']}")
    print(f"                 r(temperature anomaly, salps) = {s['r_anomaly_salps']:+.2f}")


def print_findings(summary):
    """Command. Print the numbered findings."""
    print_section("Findings")
    for i, line in enumerate(summary["findings"], 1):
        first, *rest = textwrap.wrap(line, RULE_WIDTH - FINDING_INDENT, break_on_hyphens=False, break_long_words=False)
        print(f"  {paint(f'{i}.', 'cyan')} {first}")
        for more in rest:
            print(" " * FINDING_INDENT + more)


def write_outputs(summary, root):
    """
    Command. Write output/summary.json and output/report.md under root.

    Returns:
        list[Path]: The files written
    """
    out = root / OUTPUT_DIR
    os.makedirs(out, exist_ok=True)
    json_path, md_path = out / "summary.json", out / "report.md"
    json_path.write_text(json.dumps(rounded(summary), indent=2, ensure_ascii=False) + "\\n", encoding="utf-8")
    md_path.write_text(report_markdown(summary), encoding="utf-8")
    return [json_path, md_path]


def main():
    """Command. Load, clean, analyse, print, and write the outputs."""
    data = find_data_dir()
    stations = {row["station_id"]: row for row in read_csv(data / "stations.csv")}
    summary = build_summary(stations, read_csv(data / "surveys.csv"), read_csv(data / "species.csv"))
    regions = len({s["region"] for s in stations.values()})
    print(paint("  KRILL CENSUS", "heading") + paint(f"  ·  season {summary['season']}", "dim"))
    print(paint(f"  {len(stations)} stations in {regions} regions  ·  {summary['cleaning']['rows_read']} survey rows  ·  "
                f"{summary['cleaning']['species_rows_read']} species rows", "dim"))
    print_cleaning(summary["cleaning"])
    print_regions(summary)
    print_months(summary)
    print_species(summary)
    print_findings(summary)
    written = write_outputs(summary, data.parent)
    print()
    for path in written:
        print(paint(f"  wrote {path.relative_to(data.parent)}", "dim"))


if __name__ == "__main__":
    main()
`,"../krill-census/analyze.ts":`/**
 * Krill Census: analyse one (fictional) Southern Ocean survey season.
 *
 * The same pipeline as analyze.py, in TypeScript. Reads data/*.csv, drops bad rows (and says why),
 * then prints per-region statistics, the temperature/density correlation, monthly trends and
 * species composition. Writes output/summary.json and output/report.md.
 *
 * Run it from the terminal with \`run analyze.ts\`. Paths are relative to the project root.
 * Hover any function or type to see its docs; try renaming a field in \`Survey\`.
 */
import * as fs from "fs";
import * as path from "path";

// ── Settings worth playing with ──────────────────────────────────────────────

/** A survey or month is "warm" when it is this many °C above its region's season mean. */
const WARM_THRESHOLD_C = 0.5;
const SEASON_START = "2025-11-01";
const SEASON_END = "2026-03-31";
/** Sea water freezes near -1.9 °C; allow a little sensor error below that. */
const MIN_PLAUSIBLE_TEMP_C = -2.5;
/** Warmer than any Southern Ocean surface water. */
const MAX_PLAUSIBLE_TEMP_C = 15.0;
/** |r| at or above this is called a strong correlation. */
const STRONG_R = 0.5;
/** |r| at or above this (and below STRONG_R) is called moderate. */
const MODERATE_R = 0.3;

// ── Layout ───────────────────────────────────────────────────────────────────

/** Fits a classic 80-column terminal; every table is at most this wide. */
const RULE_WIDTH = 80;
/** Characters for the longest bar; keeps the region table within RULE_WIDTH. */
const BAR_WIDTH = 14;
/** Width of "  1. " in front of each finding. */
const FINDING_INDENT = 5;
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MISSING_MARKERS = new Set(["", "n/a", "na", "nan", "null", "-"]);
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SALP = "Salpa thompsoni";
const DATA_DIR = "data";
const OUTPUT_DIR = "output";

// ── ANSI colour ──────────────────────────────────────────────────────────────

/** Set to false for plain text (for example when piping the output to a file). */
const USE_COLOR = true;
const STYLES = { bold: "1", dim: "2", cyan: "36", green: "32", yellow: "33", red: "31", heading: "1;36" } as const;
/** Index = eighths of a cell. */
const BLOCKS = " ▏▎▍▌▋▊▉█";
const SPARKS = "▁▂▃▄▅▆▇█";

// ═════════════════════════════════════════════════════════════════════════════
// Types
// ═════════════════════════════════════════════════════════════════════════════

/** A raw CSV row: header name -> cell text. */
type RawRow = Record<string, string>;

/** One terminal style name, e.g. "cyan". */
type Style = keyof typeof STYLES;

/** A table cell: plain text, or text with a style. */
type Cell = string | [text: string, style: Style | null];

/** Column alignment: "<" left, ">" right. */
type Align = "<" | ">";

/** One sampling station (a row of data/stations.csv). */
interface Station {
  station_id: string;
  name: string;
  region: string;
  lat: string;
  lon: string;
}

/** One clean survey: a net tow at a station on a date. */
interface Survey {
  survey_id: string;
  station_id: string;
  region: string;
  /** ISO date, e.g. "2026-01-14". */
  date: string;
  /** Year and month, e.g. "2026-01". */
  month: string;
  depth: number;
  /** Water temperature in °C. */
  temp: number;
  /** Practical salinity units. */
  salinity: number;
  /** Krill per m² of sea surface. */
  density: number;
  notes: string;
}

/** Individuals of one species counted in one survey's tow. */
interface SpeciesCount {
  survey_id: string;
  species: string;
  count: number;
}

/** Why a survey row was dropped. */
type DropReason =
  | "unknown station"
  | "bad date"
  | "date outside season"
  | "missing value"
  | "negative depth"
  | "impossible temperature"
  | "negative density"
  | "duplicate survey_id";

/** The result of checking one row: the clean row, or why it was rejected. */
type Validation<T> = { ok: true; row: T } | { ok: false; reason: DropReason; detail: string };

/** A survey row that cleaning removed. */
interface DroppedRow {
  survey_id: string;
  /** Line number in the CSV file (line 1 is the header). */
  line: number;
  reason: DropReason;
  detail: string;
}

/** Statistics for one region. */
interface RegionStats {
  region: string;
  stations: number;
  surveys: number;
  mean_density: number;
  median_density: number;
  mean_temp: number;
  /** Pearson r between water temperature and krill density. */
  r_temp_density: number;
}

/** Statistics for one calendar month. */
interface MonthStats {
  /** e.g. "2026-01" */
  month: string;
  surveys: number;
  mean_temp: number;
  /** Mean temperature above each survey's regional season mean, °C. */
  mean_anomaly: number;
  mean_density: number;
  warm: boolean;
}

/** Salps per tow in warm surveys versus the rest. */
interface SalpStats {
  warm_surveys: number;
  other_surveys: number;
  warm_mean: number;
  other_mean: number;
  r_anomaly_salps: number;
}

/** Species name -> individuals counted. */
type SpeciesTotals = Record<string, number>;

/** Everything the report needs; written to output/summary.json. */
interface Summary {
  season: string;
  warm_threshold_c: number;
  cleaning: {
    rows_read: number;
    rows_kept: number;
    reasons: Partial<Record<DropReason, number>>;
    dropped: DroppedRow[];
    species_rows_read: number;
    species_rows_kept: number;
    species_dropped: Record<string, number>;
  };
  regions: RegionStats[];
  correlation: { overall: number; by_region: Record<string, number> };
  months: MonthStats[];
  weekly: { density: number[]; temp: number[] };
  species: { overall: SpeciesTotals; by_region: Record<string, SpeciesTotals> };
  salps: SalpStats;
  findings: string[];
}

// ═════════════════════════════════════════════════════════════════════════════
// Generic helpers
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Group items into a Map of arrays, keeping first-seen key order.
 *
 * @example groupBy([1, 2, 3, 4, 5], (n) => n % 2) // Map { 1 => [1, 3, 5], 0 => [2, 4] }
 */
function groupBy<T, K>(items: T[], key: (t: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

/**
 * Pure function. Count items per key, most common first (ties keep first-seen order).
 *
 * @example countBy(["b", "a", "a"], (s) => s) // { a: 2, b: 1 }
 */
function countBy<T, K extends string>(items: T[], key: (t: T) => K): Partial<Record<K, number>> {
  const counts = [...groupBy(items, key)].map(([k, group]) => [k, group.length] as const);
  return Object.fromEntries(counts.sort((a, b) => b[1] - a[1])) as Partial<Record<K, number>>;
}

/**
 * Pure function. Arithmetic mean of f over items.
 *
 * @example mean([{ t: 1 }, { t: 2 }, { t: 6 }], (s) => s.t) // 3
 */
function mean<T>(xs: T[], f: (t: T) => number): number {
  return xs.reduce((total, x) => total + f(x), 0) / xs.length;
}

/**
 * Pure function. Median of f over items (mean of the middle two for an even count).
 *
 * @example median([{ d: 5 }, { d: 1 }, { d: 3 }, { d: 9 }], (s) => s.d) // 4
 */
function median<T>(xs: T[], f: (t: T) => number): number {
  const sorted = xs.map(f).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Pure function. Pearson correlation coefficient of two equal-length arrays.
 *
 * @example pearson([1, 2, 3, 4], [10, 8, 7, 3]) // -0.965…
 */
function pearson(xs: number[], ys: number[]): number {
  const mx = mean(xs, (x) => x);
  const my = mean(ys, (y) => y);
  let sxy = 0, sxx = 0, syy = 0;
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my);
    sxx += (x - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  });
  return sxy / Math.sqrt(sxx * syy);
}

/**
 * Pure function. Sum of an object's values.
 *
 * @example sumValues({ a: 2, b: 5 }) // 7
 */
function sumValues(record: Record<string, number>): number {
  return Object.values(record).reduce((a, b) => a + b, 0);
}

// ═════════════════════════════════════════════════════════════════════════════
// Text helpers
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Fixed-point number, like Python's f"{x:.2f}".
 *
 * @example fixed(3.14159, 2) // "3.14"
 */
const fixed = (x: number, digits: number): string => x.toFixed(digits);

/**
 * Pure function. Fixed-point number with an explicit sign.
 *
 * @example signed(0.876, 2) // "+0.88"
 * @example signed(-1.5, 2)  // "-1.50"
 */
const signed = (x: number, digits: number): string => (x >= 0 ? "+" : "") + x.toFixed(digits);

/**
 * Pure function. A fraction as a percentage.
 *
 * @example percent(0.5612, 1) // "56.1%"
 */
const percent = (x: number, digits: number): string => (x * 100).toFixed(digits) + "%";

/**
 * Pure function. Wrap text in an ANSI style; null means plain.
 *
 * @example paint("Findings", "cyan") // "\\x1b[36mFindings\\x1b[0m"
 */
function paint(text: string, style: Style | null): string {
  if (!style || !USE_COLOR) return text;
  return \`\\x1b[\${STYLES[style]}m\${text}\\x1b[0m\`;
}

/**
 * Pure function. A horizontal bar of block characters, with eighth-cell precision.
 *
 * @example bar(4, 4, 8) // "████████"
 * @example bar(1, 3, 4) // "█▍"
 */
function bar(value: number, maxValue: number, width: number = BAR_WIDTH): string {
  const eighths = maxValue > 0 ? Math.round((8 * width * value) / maxValue) : 0;
  const full = Math.floor(eighths / 8);
  const rest = eighths % 8;
  return "█".repeat(full) + (rest ? BLOCKS[rest] : "");
}

/**
 * Pure function. One character per value, scaled between the smallest and largest value.
 *
 * @example sparkline([1, 2, 3, 4, 5, 6, 7, 8]) // "▁▂▃▄▅▆▇█"
 * @example sparkline([3, 1, 3])                // "█▁█"
 */
function sparkline(values: number[]): string {
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  return values.map((v) => SPARKS[Math.round(((v - low) / span) * (SPARKS.length - 1))]).join("");
}

/**
 * Pure function. Pad text to a width.
 *
 * @example pad("7", 3, ">") // "  7"
 */
function pad(text: string, width: number, align: Align): string {
  return align === "<" ? text.padEnd(width) : text.padStart(width);
}

/**
 * Pure function. Render an aligned text table.
 *
 * @param headers - Column titles
 * @param rows - Cells: plain strings or [text, style] pairs
 * @param aligns - One "<" or ">" per column, e.g. "<>>"
 * @returns Lines, ready to print
 *
 * @example renderTable(["Region", "n"], [["Ross", "4"], ["Weddell", "12"]], "<>").slice(2)
 *          // ["  Ross      4", "  Weddell  12"]
 */
function renderTable(headers: string[], rows: Cell[][], aligns: string): string[] {
  const text = (c: Cell): string => (typeof c === "string" ? c : c[0]);
  const style = (c: Cell): Style | null => (typeof c === "string" ? null : c[1]);
  const align = (i: number): Align => aligns[i] as Align;
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => text(r[i]).length)));
  const last = widths.length - 1;
  const cellWidths = widths.map((w, i) => (i === last && align(i) === "<" ? 0 : w)); // no trailing pad on a left-aligned last column
  const head = headers.map((h, i) => pad(h, widths[i], align(i))).join("  ");
  const rule = widths.map((w) => "─".repeat(w)).join("  ");
  const lines = ["  " + paint(head.trimEnd(), "bold"), "  " + paint(rule, "dim")];
  for (const row of rows) {
    const cells = row.map((c, i) => paint(pad(text(c), cellWidths[i], align(i)), style(c)));
    lines.push(("  " + cells.join("  ")).trimEnd());
  }
  return lines;
}

/**
 * Pure function. Greedy word wrap: split text into lines of at most \`width\` characters
 * (a single word longer than that gets a line of its own).
 *
 * @example wrapWords("warmer water, fewer krill", 13) // ["warmer water,", "fewer krill"]
 */
function wrapWords(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line ? \`\${line} \${word}\` : word;
  }
  return line ? [...lines, line] : lines;
}

/**
 * Pure function. "2026-01" -> "Jan 2026".
 *
 * @example monthLabel("2025-11") // "Nov 2025"
 */
function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  return \`\${MONTH_NAMES[Number(month) - 1]} \${year}\`;
}

/**
 * Pure function. Abbreviate a binomial species name.
 *
 * @example shortSpecies("Euphausia superba") // "E. superba"
 */
function shortSpecies(name: string): string {
  const [genus, epithet] = name.split(" ");
  return \`\${genus[0]}. \${epithet}\`;
}

/**
 * Pure function. Describe a Pearson r in words, with a colour for the terminal.
 *
 * @example correlationStrength(-0.62) // ["strong", "green"]
 * @example correlationStrength(0.1)   // ["weak", "dim"]
 */
function correlationStrength(r: number): [label: string, style: Style] {
  if (Math.abs(r) >= STRONG_R) return ["strong", "green"];
  if (Math.abs(r) >= MODERATE_R) return ["moderate", "yellow"];
  return ["weak", "dim"];
}

// ═════════════════════════════════════════════════════════════════════════════
// Loading and cleaning
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Parse CSV text (with "quoted, fields") into rows keyed by the header.
 *
 * @example parseCsv('id,notes\\nS-1,"fog, short tow"\\n') // [{ id: "S-1", notes: "fog, short tow" }]
 */
function parseCsv(text: string): RawRow[] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { record.push(field); field = ""; }
    else if (ch === "\\n") { record.push(field); records.push(record); record = []; field = ""; }
    else if (ch !== "\\r") field += ch;
  }
  if (field || record.length) { record.push(field); records.push(record); }
  const [header, ...body] = records;
  return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

/** Query. Read a CSV file into rows keyed by the header. */
function readCsv(file: string): RawRow[] {
  return parseCsv(fs.readFileSync(file, "utf8"));
}

/**
 * Pure function. Parse a number; missing markers like "" or "n/a" give null. Garbage throws.
 *
 * @example parseNumber(" 12.5 ") // 12.5
 * @example parseNumber("n/a")    // null
 */
function parseNumber(text: string): number | null {
  const t = text.trim();
  if (MISSING_MARKERS.has(t.toLowerCase())) return null;
  const n = Number(t);
  if (Number.isNaN(n)) throw new Error(\`Not a number: "\${text}"\`);
  return n;
}

/**
 * Pure function. Number of days in a month (month 1-12).
 *
 * @example daysInMonth(2026, 2) // 28
 * @example daysInMonth(2024, 2) // 29
 */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Pure function. Validate an ISO date (YYYY-MM-DD); anything else gives null.
 *
 * @example parseDate("2026-01-14") // "2026-01-14"
 * @example parseDate("2026-02-30") // null
 * @example parseDate("14/01/2026") // null
 */
function parseDate(text: string): string | null {
  const parts = text.trim().split("-");
  if (parts.length !== 3 || !parts.every((p) => /^\\d+$/.test(p))) return null;
  const [year, month, day] = parts.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}

/**
 * Pure function. Days since 1970-01-01 for an ISO date.
 *
 * @example dayNumber("1970-01-02") // 1
 */
function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / MS_PER_DAY;
}

/**
 * Pure function. Check one raw survey row.
 *
 * @example validateSurvey({ station_id: "WS-01", date: "2026-01-02", depth_m: "-35", ... }, stations)
 *          // { ok: false, reason: "negative depth", detail: "depth_m = -35" }
 */
function validateSurvey(row: RawRow, stations: Map<string, Station>): Validation<Survey> {
  const fail = (reason: DropReason, detail: string): Validation<Survey> => ({ ok: false, reason, detail });
  const station = stations.get(row.station_id);
  if (!station) return fail("unknown station", \`station_id = \${row.station_id}\`);
  const date = parseDate(row.date);
  if (date === null) return fail("bad date", \`date = \${row.date}\`);
  if (date < SEASON_START || date > SEASON_END) return fail("date outside season", \`date = \${row.date}\`);
  const numbers: Record<string, number> = {};
  for (const field of ["depth_m", "water_temp_c", "salinity", "krill_density"]) {
    const n = parseNumber(row[field]);
    if (n === null) return fail("missing value", \`\${field} = \${row[field] || "(empty)"}\`);
    numbers[field] = n;
  }
  if (numbers.depth_m <= 0) return fail("negative depth", \`depth_m = \${row.depth_m}\`);
  if (numbers.water_temp_c < MIN_PLAUSIBLE_TEMP_C || numbers.water_temp_c > MAX_PLAUSIBLE_TEMP_C)
    return fail("impossible temperature", \`water_temp_c = \${row.water_temp_c}\`);
  if (numbers.krill_density < 0) return fail("negative density", \`krill_density = \${row.krill_density}\`);
  return {
    ok: true,
    row: {
      survey_id: row.survey_id, station_id: row.station_id, region: station.region, date, month: date.slice(0, 7),
      depth: numbers.depth_m, temp: numbers.water_temp_c, salinity: numbers.salinity,
      density: numbers.krill_density, notes: row.notes,
    },
  };
}

/**
 * Pure function. Validate every survey row; the first copy of a duplicated survey_id wins.
 *
 * @example cleanSurveys([row, row], stations)
 *          // { kept: [survey], dropped: [{ survey_id: "S-9", line: 3, reason: "duplicate survey_id", ... }] }
 */
function cleanSurveys(rows: RawRow[], stations: Map<string, Station>): { kept: Survey[]; dropped: DroppedRow[] } {
  const kept: Survey[] = [];
  const dropped: DroppedRow[] = [];
  const firstLine = new Map<string, number>();
  rows.forEach((raw, index) => {
    const line = index + 2; // line 1 is the header
    let result = validateSurvey(raw, stations);
    if (result.ok && firstLine.has(result.row.survey_id)) {
      result = { ok: false, reason: "duplicate survey_id", detail: \`first seen on line \${firstLine.get(raw.survey_id)}\` };
    }
    if (result.ok) {
      firstLine.set(result.row.survey_id, line);
      kept.push(result.row);
    } else {
      dropped.push({ survey_id: raw.survey_id, line, reason: result.reason, detail: result.detail });
    }
  });
  return { kept, dropped };
}

/**
 * Pure function. Keep species counts that are whole, non-negative and belong to a kept survey.
 *
 * @example cleanSpecies([{ survey_id: "S-1", species: "Salpa thompsoni", count: "12" }], new Set(["S-1"]))
 *          // { kept: [{ survey_id: "S-1", species: "Salpa thompsoni", count: 12 }], reasons: {} }
 */
function cleanSpecies(rows: RawRow[], surveyIds: Set<string>): { kept: SpeciesCount[]; reasons: Record<string, number> } {
  const kept: SpeciesCount[] = [];
  const reasons: Record<string, number> = {};
  const note = (reason: string) => (reasons[reason] = (reasons[reason] ?? 0) + 1);
  for (const row of rows) {
    const count = parseNumber(row.count);
    if (!surveyIds.has(row.survey_id)) note("survey was dropped");
    else if (count === null || count < 0 || !Number.isInteger(count)) note("bad count");
    else kept.push({ survey_id: row.survey_id, species: row.species, count });
  }
  return { kept, reasons };
}

// ═════════════════════════════════════════════════════════════════════════════
// Statistics
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. Per-region counts, density, temperature and temp/density correlation,
 * sorted by mean density (highest first).
 *
 * @example regionStats(surveys, stations)[0] // { region: "Weddell Sea", surveys: 82, mean_density: 42.4, ... }
 */
function regionStats(surveys: Survey[], stations: Map<string, Station>): RegionStats[] {
  const stationCount = countBy([...stations.values()], (s) => s.region);
  const stats = [...groupBy(surveys, (s) => s.region)].map(([region, group]): RegionStats => ({
    region,
    stations: stationCount[region] ?? 0,
    surveys: group.length,
    mean_density: mean(group, (s) => s.density),
    median_density: median(group, (s) => s.density),
    mean_temp: mean(group, (s) => s.temp),
    r_temp_density: pearson(group.map((s) => s.temp), group.map((s) => s.density)),
  }));
  return stats.sort((a, b) => b.mean_density - a.mean_density);
}

/**
 * Pure function. Each survey's temperature minus its region's season mean, keyed by survey_id.
 *
 * @example temperatureAnomalies([{ survey_id: "S-1", region: "Ross Shelf", temp: -1.0, ... }],
 *                               [{ region: "Ross Shelf", mean_temp: -1.5, ... }]) // Map { "S-1" => 0.5 }
 */
function temperatureAnomalies(surveys: Survey[], regions: RegionStats[]): Map<string, number> {
  const meanTemp = new Map(regions.map((r) => [r.region, r.mean_temp]));
  return new Map(surveys.map((s) => [s.survey_id, s.temp - meanTemp.get(s.region)!]));
}

/**
 * Pure function. Per-month statistics, sorted by month; "warm" when the mean anomaly exceeds WARM_THRESHOLD_C.
 *
 * @example monthlyStats(surveys, anomalies)[2] // { month: "2026-01", mean_anomaly: 0.88, warm: true, ... }
 */
function monthlyStats(surveys: Survey[], anomalies: Map<string, number>): MonthStats[] {
  const months = [...groupBy(surveys, (s) => s.month)].sort(([a], [b]) => (a < b ? -1 : 1));
  return months.map(([month, group]) => {
    const anomaly = mean(group, (s) => anomalies.get(s.survey_id)!);
    return {
      month, surveys: group.length, mean_temp: mean(group, (s) => s.temp), mean_anomaly: anomaly,
      mean_density: mean(group, (s) => s.density), warm: anomaly > WARM_THRESHOLD_C,
    };
  });
}

/**
 * Pure function. Mean density and mean temperature for each week of the season that has surveys.
 *
 * @example weeklySeries(surveys) // { density: [31.2, 30.8, ...], temp: [-0.21, -0.18, ...] }
 */
function weeklySeries(surveys: Survey[]): Summary["weekly"] {
  const start = dayNumber(SEASON_START);
  const week = (s: Survey) => Math.floor((dayNumber(s.date) - start) / DAYS_PER_WEEK);
  const weeks = [...groupBy(surveys, week)].sort(([a], [b]) => a - b).map(([, group]) => group);
  return { density: weeks.map((g) => mean(g, (s) => s.density)), temp: weeks.map((g) => mean(g, (s) => s.temp)) };
}

/**
 * Pure function. Individuals counted per species, overall and per region (species sorted by total).
 *
 * @example speciesComposition(species, surveys).overall // { "Euphausia superba": 26569, ... }
 */
function speciesComposition(species: SpeciesCount[], surveys: Survey[]): Summary["species"] {
  const regionOf = new Map(surveys.map((s) => [s.survey_id, s.region]));
  const total = (rows: SpeciesCount[]) => rows.reduce((n, r) => n + r.count, 0);
  const totals = [...groupBy(species, (r) => r.species)].map(([name, rows]) => [name, total(rows)] as const);
  const order = totals.sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const byRegion = groupBy(species, (r) => regionOf.get(r.survey_id)!);
  const tally = (rows: SpeciesCount[]): SpeciesTotals =>
    Object.fromEntries(order.map((name) => [name, total(rows.filter((r) => r.species === name))]));
  return {
    overall: tally(species),
    by_region: Object.fromEntries([...byRegion].map(([region, rows]) => [region, tally(rows)])),
  };
}

/**
 * Pure function. Mean salps per tow in warm surveys (anomaly > WARM_THRESHOLD_C) versus the rest.
 *
 * @example salpsVsWarmth(species, surveys, anomalies) // { warm_mean: 46.9, other_mean: 8.5, ... }
 */
function salpsVsWarmth(species: SpeciesCount[], surveys: Survey[], anomalies: Map<string, number>): SalpStats {
  const salps = new Map<string, number>();
  for (const r of species) if (r.species === SALP) salps.set(r.survey_id, (salps.get(r.survey_id) ?? 0) + r.count);
  const salpsOf = (s: Survey) => salps.get(s.survey_id) ?? 0;
  const isWarm = (s: Survey) => anomalies.get(s.survey_id)! > WARM_THRESHOLD_C;
  const warm = surveys.filter(isWarm);
  const other = surveys.filter((s) => !isWarm(s));
  return {
    warm_surveys: warm.length, other_surveys: other.length,
    warm_mean: mean(warm, salpsOf), other_mean: mean(other, salpsOf),
    r_anomaly_salps: pearson(surveys.map((s) => anomalies.get(s.survey_id)!), surveys.map(salpsOf)),
  };
}

/**
 * Pure function. Plain-English findings generated from the summary numbers.
 *
 * @example findings(summary)[4] // "Density peaked in Feb 2026 at 47.0/m²."
 */
function findings(summary: Omit<Summary, "findings">): string[] {
  const { regions, months, cleaning, correlation: corr, salps } = summary;
  const densest = regions[0];
  const sparsest = regions[regions.length - 1];
  const strongest = regions.reduce((a, b) => (b.r_temp_density < a.r_temp_density ? b : a));
  const peak = months.reduce((a, b) => (b.mean_density > a.mean_density ? b : a));
  const warmest = months.reduce((a, b) => (b.mean_anomaly > a.mean_anomaly ? b : a));
  const others = months.filter((m) => m !== warmest);
  const drop = 1 - warmest.mean_density / mean(others, (m) => m.mean_density);
  const [topReason, topCount] = Object.entries(cleaning.reasons)[0];
  const direction = corr.overall < 0 ? "fewer" : "more";
  return [
    \`\${cleaning.dropped.length} of \${cleaning.rows_read} survey rows were dropped during cleaning \` +
      \`(most common reason: \${topReason}, \${topCount} rows).\`,
    \`\${densest.region} had the densest krill (mean \${fixed(densest.mean_density, 1)}/m²), \` +
      \`\${sparsest.region} the sparsest (\${fixed(sparsest.mean_density, 1)}/m²).\`,
    \`Warmer water goes with \${direction} krill: r = \${fixed(corr.overall, 2)} across all surveys \` +
      \`(\${correlationStrength(corr.overall)[0]}), strongest in \${strongest.region} \` +
      \`(r = \${fixed(strongest.r_temp_density, 2)}).\`,
    \`\${monthLabel(warmest.month)} was the warmest month (\${signed(warmest.mean_anomaly, 2)} °C above normal); \` +
      \`mean density that month was \${percent(drop, 0)} below the other months.\`,
    \`Density peaked in \${monthLabel(peak.month)} at \${fixed(peak.mean_density, 1)}/m².\`,
    \`Salps follow the heat: \${fixed(salps.warm_mean, 1)} per tow in warm surveys versus \` +
      \`\${fixed(salps.other_mean, 1)} in the rest (\${fixed(salps.warm_mean / salps.other_mean, 1)}×).\`,
  ];
}

/**
 * Pure function. Clean the raw rows and compute every statistic the report needs.
 *
 * @example buildSummary(stations, surveyRows, speciesRows).cleaning.rows_kept // 350
 */
function buildSummary(stations: Map<string, Station>, surveyRows: RawRow[], speciesRows: RawRow[]): Summary {
  const { kept: surveys, dropped } = cleanSurveys(surveyRows, stations);
  const { kept: species, reasons } = cleanSpecies(speciesRows, new Set(surveys.map((s) => s.survey_id)));
  const regions = regionStats(surveys, stations);
  const anomalies = temperatureAnomalies(surveys, regions);
  const partial: Omit<Summary, "findings"> = {
    season: \`\${SEASON_START} to \${SEASON_END}\`,
    warm_threshold_c: WARM_THRESHOLD_C,
    cleaning: {
      rows_read: surveyRows.length, rows_kept: surveys.length,
      reasons: countBy(dropped, (d) => d.reason), dropped,
      species_rows_read: speciesRows.length, species_rows_kept: species.length, species_dropped: reasons,
    },
    regions,
    correlation: {
      overall: pearson(surveys.map((s) => s.temp), surveys.map((s) => s.density)),
      by_region: Object.fromEntries(regions.map((r) => [r.region, r.r_temp_density])),
    },
    months: monthlyStats(surveys, anomalies),
    weekly: weeklySeries(surveys),
    species: speciesComposition(species, surveys),
    salps: salpsVsWarmth(species, surveys, anomalies),
  };
  return { ...partial, findings: findings(partial) };
}

/**
 * Pure function. JSON with every non-integer number rounded (for tidy output files).
 *
 * @example roundedJson({ r: -0.61234 }, 3) // '{\\n  "r": -0.612\\n}'
 */
function roundedJson(value: unknown, digits: number = 3): string {
  const scale = 10 ** digits;
  const round = (_key: string, v: unknown) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * scale) / scale : v);
  return JSON.stringify(value, round, 2) + "\\n";
}

// ═════════════════════════════════════════════════════════════════════════════
// Markdown report
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Pure function. A GitHub-style Markdown table; aligns has one "<" or ">" per column.
 *
 * @example markdownTable(["Region", "n"], [["Ross", "4"]], "<>")
 *          // "| Region | n |\\n| :-- | --: |\\n| Ross | 4 |"
 */
function markdownTable(headers: string[], rows: string[][], aligns: string): string {
  const rule = [...aligns].map((a) => (a === ">" ? "--:" : ":--"));
  return [headers, rule, ...rows].map((cells) => "| " + cells.join(" | ") + " |").join("\\n");
}

/**
 * Pure function. The full Markdown report for output/report.md.
 *
 * @example reportMarkdown(summary).split("\\n")[0] // "# Krill Census: season report"
 */
function reportMarkdown(summary: Summary): string {
  const c = summary.cleaning;
  const salps = summary.salps;
  const overall = summary.species.overall;
  const names = Object.keys(overall);
  const total = sumValues(overall);
  const regionRows = summary.regions.map((r) => [
    r.region, String(r.stations), String(r.surveys), fixed(r.mean_density, 1),
    fixed(r.median_density, 1), fixed(r.mean_temp, 2), fixed(r.r_temp_density, 2),
  ]);
  const monthRows = summary.months.map((m) => [
    monthLabel(m.month), String(m.surveys), fixed(m.mean_temp, 2), signed(m.mean_anomaly, 2),
    fixed(m.mean_density, 1), m.warm ? "warm" : "",
  ]);
  const speciesRows = names.map((name) => [\`*\${name}*\`, String(overall[name]), percent(overall[name] / total, 1)]);
  const mixRows = Object.entries(summary.species.by_region).map(([region, counts]) => [
    region, ...names.map((name) => percent(counts[name] / sumValues(counts), 0)),
  ]);
  const droppedRows = c.dropped.map((d) => [d.survey_id, String(d.line), d.reason, \`\\\`\${d.detail}\\\`\`]);
  return [
    "# Krill Census: season report",
    "",
    \`Season \${summary.season}. \${c.rows_kept} clean surveys from \${summary.regions.length} regions. \` +
      "Krill density is individuals per m² of sea surface.",
    "",
    "## Findings",
    "",
    ...summary.findings.map((line) => \`- \${line}\`),
    "",
    "## Regions",
    "",
    markdownTable(["Region", "Stations", "Surveys", "Mean density", "Median density", "Mean temp °C",
      "r (temp, density)"], regionRows, "<>>>>>>"),
    "",
    \`Overall correlation between water temperature and krill density: **r = \${fixed(summary.correlation.overall, 2)}**.\`,
    "",
    "## Month by month",
    "",
    markdownTable(["Month", "Surveys", "Mean temp °C", "Anomaly °C", "Mean density", ""], monthRows, "<>>>><"),
    "",
    "A month is marked *warm* when its mean anomaly (temperature above the region's season mean) " +
      \`is more than \${summary.warm_threshold_c} °C.\`,
    "",
    "## Species",
    "",
    markdownTable(["Species", "Individuals", "Share"], speciesRows, "<>>"),
    "",
    markdownTable(["Region", ...names], mixRows, "<" + ">".repeat(names.length)),
    "",
    \`Salps per tow: **\${fixed(salps.warm_mean, 1)}** in \${salps.warm_surveys} warm surveys, \` +
      \`**\${fixed(salps.other_mean, 1)}** in the other \${salps.other_surveys}.\`,
    "",
    "## Data cleaning",
    "",
    \`Kept \${c.rows_kept} of \${c.rows_read} survey rows and \${c.species_rows_kept} of \` +
      \`\${c.species_rows_read} species rows.\`,
    "",
    markdownTable(["Survey", "Line", "Reason", "Detail"], droppedRows, "<><<"),
    "",
  ].join("\\n");
}

// ═════════════════════════════════════════════════════════════════════════════
// Terminal output
// ═════════════════════════════════════════════════════════════════════════════

/** Command. Print a section heading with a rule under it. */
function printSection(title: string): void {
  console.log();
  console.log(paint(\`▌ \${title}\`, "heading"));
  console.log(paint("─".repeat(RULE_WIDTH), "dim"));
}

/** Command. Print each line. */
function printLines(lines: string[]): void {
  for (const line of lines) console.log(line);
}

/** Command. Print the cleaning report: what was dropped and why. */
function printCleaning(c: Summary["cleaning"]): void {
  printSection("Cleaning report");
  console.log(\`  surveys  \${paint(String(c.rows_kept), "green")} kept, \${paint(String(c.dropped.length), "red")} dropped \` +
    \`of \${c.rows_read} rows\`);
  const speciesDropped = Object.entries(c.species_dropped).map(([reason, n]) => \`\${n} \${reason}\`).join(", ");
  console.log(\`  species  \${paint(String(c.species_rows_kept), "green")} kept, \` +
    \`\${paint(String(c.species_rows_read - c.species_rows_kept), "red")} dropped (\${speciesDropped})\`);
  console.log();
  const rows: Cell[][] = c.dropped.map((d) => [d.survey_id, String(d.line), [d.reason, "yellow"], [d.detail, "dim"]]);
  printLines(renderTable(["Survey", "Line", "Reason", "Detail"], rows, "<><<"));
}

/** Command. Print the per-region table and the temperature/density correlation. */
function printRegions(summary: Summary): void {
  printSection("Regions  (krill per m², sorted by mean density)");
  const top = Math.max(...summary.regions.map((r) => r.mean_density));
  const rows: Cell[][] = summary.regions.map((r) => {
    const style = correlationStrength(r.r_temp_density)[1];
    return [r.region, String(r.stations), String(r.surveys), fixed(r.mean_density, 1), fixed(r.median_density, 1),
      signed(r.mean_temp, 2), [signed(r.r_temp_density, 2), style], [bar(r.mean_density, top), "cyan"]];
  });
  printLines(renderTable(["Region", "Stns", "Surveys", "Mean", "Median", "Temp °C", "r", ""], rows, "<>>>>>><"));
  const overall = summary.correlation.overall;
  const [label, style] = correlationStrength(overall);
  console.log();
  console.log(\`  all surveys  r = \${paint(signed(overall, 2), style)}  \${label}\` +
    \`\${overall < 0 ? ": warmer water, fewer krill" : ""}\`);
  console.log(paint(\`  r = temperature/density correlation; |r| ≥ \${STRONG_R} strong, ≥ \${MODERATE_R} moderate\`, "dim"));
}

/** Command. Print the monthly trend table and weekly sparklines. */
function printMonths(summary: Summary): void {
  printSection(\`Month by month  (warm = anomaly above +\${WARM_THRESHOLD_C} °C)\`);
  const top = Math.max(...summary.months.map((m) => m.mean_density));
  const rows: Cell[][] = summary.months.map((m) => [
    monthLabel(m.month), String(m.surveys), signed(m.mean_temp, 2), [signed(m.mean_anomaly, 2), m.warm ? "red" : null],
    fixed(m.mean_density, 1), [bar(m.mean_density, top), m.warm ? "red" : "green"], m.warm ? ["▲ warm", "red"] : "",
  ]);
  printLines(renderTable(["Month", "Surveys", "Temp °C", "Anomaly", "Density", "", ""], rows, "<>>>><<"));
  const { density, temp } = summary.weekly;
  console.log();
  console.log(\`  density by week  \${paint(sparkline(density), "green")}  \` +
    paint(\`\${fixed(Math.min(...density), 0)}–\${fixed(Math.max(...density), 0)} per m²\`, "dim"));
  console.log(\`  temp by week     \${paint(sparkline(temp), "red")}  \` +
    paint(\`\${signed(Math.min(...temp), 2)} to \${signed(Math.max(...temp), 2)} °C\`, "dim"));
}

/** Command. Print species composition overall, per region (as a console.table), and salps versus warmth. */
function printSpecies(summary: Summary): void {
  printSection("Species  (individuals counted in net tows)");
  const overall = summary.species.overall;
  const total = sumValues(overall);
  const top = Math.max(...Object.values(overall));
  const rows: Cell[][] = Object.entries(overall).map(([name, n]) => [name, String(n), percent(n / total, 1), [bar(n, top), "cyan"]]);
  printLines(renderTable(["Species", "Count", "Share", ""], rows, "<>><"));
  console.log();
  const mix = Object.fromEntries(Object.entries(summary.species.by_region).map(([region, counts]) => [
    region, Object.fromEntries(Object.keys(overall).map((name) => [shortSpecies(name), percent(counts[name] / sumValues(counts), 0)])),
  ]));
  console.table(mix);
  const s = summary.salps;
  console.log();
  console.log(\`  salps per tow  \${paint(fixed(s.warm_mean, 1), "red")} in \${s.warm_surveys} warm surveys, \` +
    \`\${paint(fixed(s.other_mean, 1), "green")} in the other \${s.other_surveys}\`);
  console.log(\`                 r(temperature anomaly, salps) = \${signed(s.r_anomaly_salps, 2)}\`);
}

/** Command. Print the numbered findings. */
function printFindings(summary: Summary): void {
  printSection("Findings");
  summary.findings.forEach((line, i) => {
    const [first, ...rest] = wrapWords(line, RULE_WIDTH - FINDING_INDENT);
    console.log(\`  \${paint(\`\${i + 1}.\`, "cyan")} \${first}\`);
    for (const more of rest) console.log(" ".repeat(FINDING_INDENT) + more);
  });
}

/** Command. Write output/summary.json and output/report.md; returns the paths written. */
function writeOutputs(summary: Summary): string[] {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const jsonPath = path.join(OUTPUT_DIR, "summary.json");
  const mdPath = path.join(OUTPUT_DIR, "report.md");
  fs.writeFileSync(jsonPath, roundedJson(summary));
  fs.writeFileSync(mdPath, reportMarkdown(summary));
  return [jsonPath, mdPath];
}

/** Command. Load, clean, analyse, print, and write the outputs. */
function main(): void {
  const stationRows = readCsv(path.join(DATA_DIR, "stations.csv")) as unknown as Station[];
  const stations = new Map(stationRows.map((s) => [s.station_id, s]));
  const summary = buildSummary(stations, readCsv(path.join(DATA_DIR, "surveys.csv")), readCsv(path.join(DATA_DIR, "species.csv")));
  const regions = new Set(stationRows.map((s) => s.region)).size;
  console.log(paint("  KRILL CENSUS", "heading") + paint(\`  ·  season \${summary.season}\`, "dim"));
  console.log(paint(\`  \${stations.size} stations in \${regions} regions  ·  \${summary.cleaning.rows_read} survey rows  ·  \` +
    \`\${summary.cleaning.species_rows_read} species rows\`, "dim"));
  printCleaning(summary.cleaning);
  printRegions(summary);
  printMonths(summary);
  printSpecies(summary);
  printFindings(summary);
  console.log();
  for (const file of writeOutputs(summary)) console.log(paint(\`  wrote \${file}\`, "dim"));
}

main();
`,"../krill-census/data/species.csv":`survey_id,species,count\r
S-0001,Euphausia superba,107\r
S-0001,Euphausia crystallorophias,6\r
S-0001,Thysanoessa macrura,12\r
S-0001,Salpa thompsoni,3\r
S-0002,Euphausia superba,29\r
S-0002,Thysanoessa macrura,3\r
S-0002,Salpa thompsoni,8\r
S-0003,Euphausia superba,43\r
S-0003,Thysanoessa macrura,6\r
S-0003,Salpa thompsoni,6\r
S-0004,Euphausia superba,104\r
S-0004,Euphausia crystallorophias,38\r
S-0004,Thysanoessa macrura,12\r
S-0004,Salpa thompsoni,2\r
S-0005,Euphausia superba,108\r
S-0005,Euphausia crystallorophias,10\r
S-0005,Thysanoessa macrura,26\r
S-0005,Salpa thompsoni,3\r
S-0006,Euphausia superba,67\r
S-0006,Euphausia crystallorophias,4\r
S-0006,Thysanoessa macrura,7\r
S-0006,Salpa thompsoni,1\r
S-0007,Euphausia superba,21\r
S-0007,Euphausia crystallorophias,55\r
S-0007,Thysanoessa macrura,9\r
S-0007,Salpa thompsoni,1\r
S-0008,Euphausia superba,118\r
S-0008,Euphausia crystallorophias,83\r
S-0008,Thysanoessa macrura,33\r
S-0008,Salpa thompsoni,1\r
S-0009,Euphausia superba,38\r
S-0009,Euphausia crystallorophias,33\r
S-0009,Thysanoessa macrura,10\r
S-0009,Salpa thompsoni,2\r
S-0010,Euphausia superba,123\r
S-0010,Euphausia crystallorophias,5\r
S-0010,Thysanoessa macrura,25\r
S-0010,Salpa thompsoni,6\r
S-0011,Euphausia superba,13\r
S-0011,Euphausia crystallorophias,36\r
S-0011,Thysanoessa macrura,8\r
S-0011,Salpa thompsoni,1\r
S-0012,Euphausia superba,78\r
S-0012,Thysanoessa macrura,9\r
S-0012,Salpa thompsoni,3\r
S-0013,Euphausia superba,67\r
S-0013,Euphausia crystallorophias,4\r
S-0013,Thysanoessa macrura,15\r
S-0013,Salpa thompsoni,1\r
S-0014,Euphausia superba,21\r
S-0014,Euphausia crystallorophias,63\r
S-0014,Thysanoessa macrura,12\r
S-0015,Euphausia superba,39\r
S-0015,Thysanoessa macrura,8\r
S-0015,Salpa thompsoni,5\r
S-0016,Euphausia superba,69\r
S-0016,Euphausia crystallorophias,5\r
S-0016,Thysanoessa macrura,14\r
S-0016,Salpa thompsoni,2\r
S-0017,Euphausia superba,50\r
S-0017,Thysanoessa macrura,11\r
S-0017,Salpa thompsoni,8\r
S-0018,Euphausia superba,59\r
S-0018,Thysanoessa macrura,11\r
S-0018,Salpa thompsoni,8\r
S-0019,Euphausia superba,88\r
S-0019,Euphausia crystallorophias,45\r
S-0019,Thysanoessa macrura,16\r
S-0019,Salpa thompsoni,1\r
S-0020,Euphausia superba,33\r
S-0020,Euphausia crystallorophias,75\r
S-0020,Thysanoessa macrura,11\r
S-0020,Salpa thompsoni,1\r
S-0021,Euphausia superba,18\r
S-0021,Euphausia crystallorophias,52\r
S-0021,Thysanoessa macrura,8\r
S-0021,Salpa thompsoni,2\r
S-0022,Euphausia superba,97\r
S-0022,Euphausia crystallorophias,7\r
S-0022,Thysanoessa macrura,11\r
S-0022,Salpa thompsoni,3\r
S-0023,Euphausia superba,17\r
S-0023,Euphausia crystallorophias,54\r
S-0023,Thysanoessa macrura,13\r
S-0023,Salpa thompsoni,1\r
S-0024,Euphausia superba,74\r
S-0024,Thysanoessa macrura,15\r
S-0024,Salpa thompsoni,6\r
S-0025,Euphausia superba,56\r
S-0025,Euphausia crystallorophias,27\r
S-0025,Thysanoessa macrura,12\r
S-0025,Salpa thompsoni,3\r
S-0026,Euphausia superba,71\r
S-0026,Euphausia crystallorophias,5\r
S-0026,Thysanoessa macrura,12\r
S-0026,Salpa thompsoni,4\r
S-0027,Euphausia superba,59\r
S-0027,Thysanoessa macrura,14\r
S-0027,Salpa thompsoni,3\r
S-0028,Euphausia superba,85\r
S-0028,Euphausia crystallorophias,57\r
S-0028,Thysanoessa macrura,28\r
S-0028,Salpa thompsoni,2\r
S-0029,Euphausia superba,55\r
S-0029,Euphausia crystallorophias,29\r
S-0029,Thysanoessa macrura,11\r
S-0029,Salpa thompsoni,3\r
S-0030,Euphausia superba,75\r
S-0030,Thysanoessa macrura,14\r
S-0030,Salpa thompsoni,10\r
S-0031,Euphausia superba,30\r
S-0031,Thysanoessa macrura,4\r
S-0031,Salpa thompsoni,20\r
S-0032,Euphausia superba,46\r
S-0032,Thysanoessa macrura,7\r
S-0032,Salpa thompsoni,5\r
S-0033,Euphausia superba,82\r
S-0033,Euphausia crystallorophias,80\r
S-0033,Thysanoessa macrura,27\r
S-0033,Salpa thompsoni,1\r
S-0034,Euphausia superba,84\r
S-0034,Euphausia crystallorophias,7\r
S-0034,Thysanoessa macrura,12\r
S-0034,Salpa thompsoni,1\r
S-0035,Euphausia superba,122\r
S-0035,Euphausia crystallorophias,47\r
S-0035,Thysanoessa macrura,23\r
S-0035,Salpa thompsoni,1\r
S-0036,Euphausia superba,111\r
S-0036,Euphausia crystallorophias,6\r
S-0036,Thysanoessa macrura,28\r
S-0036,Salpa thompsoni,1\r
S-0037,Euphausia superba,73\r
S-0037,Euphausia crystallorophias,63\r
S-0037,Thysanoessa macrura,21\r
S-0037,Salpa thompsoni,2\r
S-0038,Euphausia superba,235\r
S-0038,Euphausia crystallorophias,17\r
S-0038,Thysanoessa macrura,25\r
S-0038,Salpa thompsoni,6\r
S-0039,Euphausia superba,19\r
S-0039,Euphausia crystallorophias,66\r
S-0039,Thysanoessa macrura,12\r
S-0039,Salpa thompsoni,1\r
S-0040,Euphausia superba,25\r
S-0040,Euphausia crystallorophias,50\r
S-0040,Thysanoessa macrura,21\r
S-0041,Euphausia superba,13\r
S-0041,Euphausia crystallorophias,33\r
S-0041,Thysanoessa macrura,7\r
S-0041,Salpa thompsoni,1\r
S-0042,Euphausia superba,57\r
S-0042,Euphausia crystallorophias,4\r
S-0042,Thysanoessa macrura,11\r
S-0042,Salpa thompsoni,3\r
S-0043,Euphausia superba,60\r
S-0043,Euphausia crystallorophias,4\r
S-0043,Thysanoessa macrura,11\r
S-0043,Salpa thompsoni,6\r
S-0044,Euphausia superba,75\r
S-0044,Thysanoessa macrura,19\r
S-0044,Salpa thompsoni,3\r
S-0045,Euphausia superba,158\r
S-0045,Euphausia crystallorophias,12\r
S-0045,Thysanoessa macrura,29\r
S-0045,Salpa thompsoni,8\r
S-0046,Euphausia superba,52\r
S-0046,Thysanoessa macrura,10\r
S-0046,Salpa thompsoni,14\r
S-0047,Euphausia superba,68\r
S-0047,Euphausia crystallorophias,24\r
S-0047,Thysanoessa macrura,13\r
S-0047,Salpa thompsoni,3\r
S-0048,Euphausia superba,84\r
S-0048,Euphausia crystallorophias,5\r
S-0048,Thysanoessa macrura,11\r
S-0048,Salpa thompsoni,5\r
S-0049,Euphausia superba,129\r
S-0049,Thysanoessa macrura,19\r
S-0049,Salpa thompsoni,4\r
S-0050,Euphausia superba,49\r
S-0050,Thysanoessa macrura,10\r
S-0050,Salpa thompsoni,15\r
S-0051,Euphausia superba,47\r
S-0051,Thysanoessa macrura,6\r
S-0051,Salpa thompsoni,4\r
S-0052,Euphausia superba,84\r
S-0052,Euphausia crystallorophias,6\r
S-0052,Thysanoessa macrura,14\r
S-0052,Salpa thompsoni,4\r
S-0053,Euphausia superba,127\r
S-0053,Euphausia crystallorophias,7\r
S-0053,Thysanoessa macrura,15\r
S-0053,Salpa thompsoni,5\r
S-0054,Euphausia superba,19\r
S-0054,Euphausia crystallorophias,84\r
S-0054,Thysanoessa macrura,10\r
S-0054,Salpa thompsoni,1\r
S-0055,Euphausia superba,35\r
S-0055,Thysanoessa macrura,5\r
S-0055,Salpa thompsoni,54\r
S-0056,Euphausia superba,29\r
S-0056,Thysanoessa macrura,3\r
S-0056,Salpa thompsoni,15\r
S-0057,Euphausia superba,94\r
S-0057,Euphausia crystallorophias,41\r
S-0057,Thysanoessa macrura,16\r
S-0057,Salpa thompsoni,1\r
S-0058,Euphausia superba,23\r
S-0058,Euphausia crystallorophias,86\r
S-0058,Thysanoessa macrura,13\r
S-0059,Euphausia superba,59\r
S-0059,Thysanoessa macrura,8\r
S-0059,Salpa thompsoni,8\r
S-0060,Euphausia superba,84\r
S-0060,Euphausia crystallorophias,77\r
S-0060,Thysanoessa macrura,17\r
S-0060,Salpa thompsoni,1\r
S-0061,Euphausia superba,56\r
S-0061,Euphausia crystallorophias,28\r
S-0061,Thysanoessa macrura,7\r
S-0061,Salpa thompsoni,1\r
S-0062,Euphausia superba,66\r
S-0062,Euphausia crystallorophias,5\r
S-0062,Thysanoessa macrura,11\r
S-0062,Salpa thompsoni,11\r
S-0063,Euphausia superba,32\r
S-0063,Euphausia crystallorophias,84\r
S-0063,Thysanoessa macrura,12\r
S-0064,Euphausia superba,93\r
S-0064,Thysanoessa macrura,14\r
S-0064,Salpa thompsoni,7\r
S-0065,Euphausia superba,161\r
S-0065,Euphausia crystallorophias,75\r
S-0065,Thysanoessa macrura,59\r
S-0065,Salpa thompsoni,1\r
S-0066,Euphausia superba,99\r
S-0066,Euphausia crystallorophias,6\r
S-0066,Thysanoessa macrura,21\r
S-0066,Salpa thompsoni,4\r
S-0067,Euphausia superba,70\r
S-0067,Euphausia crystallorophias,43\r
S-0067,Thysanoessa macrura,16\r
S-0067,Salpa thompsoni,1\r
S-0068,Euphausia superba,69\r
S-0068,Euphausia crystallorophias,34\r
S-0068,Thysanoessa macrura,14\r
S-0068,Salpa thompsoni,1\r
S-0069,Euphausia superba,230\r
S-0069,Euphausia crystallorophias,16\r
S-0069,Thysanoessa macrura,22\r
S-0069,Salpa thompsoni,2\r
S-0070,Euphausia superba,30\r
S-0070,Euphausia crystallorophias,58\r
S-0070,Thysanoessa macrura,12\r
S-0070,Salpa thompsoni,1\r
S-0071,Euphausia superba,160\r
S-0071,Euphausia crystallorophias,7\r
S-0071,Thysanoessa macrura,13\r
S-0071,Salpa thompsoni,3\r
S-0072,Euphausia superba,70\r
S-0072,Thysanoessa macrura,9\r
S-0072,Salpa thompsoni,7\r
S-0073,Euphausia superba,18\r
S-0073,Euphausia crystallorophias,31\r
S-0073,Thysanoessa macrura,5\r
S-0073,Salpa thompsoni,1\r
S-0074,Euphausia superba,26\r
S-0074,Euphausia crystallorophias,66\r
S-0074,Thysanoessa macrura,11\r
S-0074,Salpa thompsoni,1\r
S-0075,Euphausia superba,51\r
S-0075,Thysanoessa macrura,10\r
S-0075,Salpa thompsoni,4\r
S-0076,Euphausia superba,70\r
S-0076,Euphausia crystallorophias,34\r
S-0076,Thysanoessa macrura,10\r
S-0076,Salpa thompsoni,3\r
S-0077,Euphausia superba,103\r
S-0077,Euphausia crystallorophias,7\r
S-0077,Thysanoessa macrura,20\r
S-0077,Salpa thompsoni,4\r
S-0078,Euphausia superba,40\r
S-0078,Euphausia crystallorophias,71\r
S-0078,Thysanoessa macrura,15\r
S-0078,Salpa thompsoni,1\r
S-0079,Euphausia superba,32\r
S-0079,Thysanoessa macrura,5\r
S-0079,Salpa thompsoni,21\r
S-0080,Euphausia superba,49\r
S-0080,Thysanoessa macrura,5\r
S-0080,Salpa thompsoni,12\r
S-0081,Euphausia superba,73\r
S-0081,Euphausia crystallorophias,46\r
S-0081,Thysanoessa macrura,17\r
S-0081,Salpa thompsoni,2\r
S-0082,Euphausia superba,27\r
S-0082,Euphausia crystallorophias,57\r
S-0082,Thysanoessa macrura,9\r
S-0083,Euphausia superba,68\r
S-0083,Thysanoessa macrura,11\r
S-0083,Salpa thompsoni,12\r
S-0084,Euphausia superba,91\r
S-0084,Euphausia crystallorophias,4\r
S-0084,Thysanoessa macrura,15\r
S-0084,Salpa thompsoni,4\r
S-0085,Euphausia superba,90\r
S-0085,Thysanoessa macrura,12\r
S-0085,Salpa thompsoni,21\r
S-0086,Euphausia superba,34\r
S-0086,Euphausia crystallorophias,22\r
S-0086,Thysanoessa macrura,7\r
S-0086,Salpa thompsoni,2\r
S-0087,Euphausia superba,72\r
S-0087,Euphausia crystallorophias,37\r
S-0087,Thysanoessa macrura,9\r
S-0087,Salpa thompsoni,3\r
S-0088,Euphausia superba,140\r
S-0088,Euphausia crystallorophias,9\r
S-0088,Thysanoessa macrura,13\r
S-0088,Salpa thompsoni,5\r
S-0089,Euphausia superba,9\r
S-0089,Euphausia crystallorophias,28\r
S-0089,Thysanoessa macrura,4\r
S-0089,Salpa thompsoni,3\r
S-0090,Euphausia superba,72\r
S-0090,Euphausia crystallorophias,43\r
S-0090,Thysanoessa macrura,10\r
S-0090,Salpa thompsoni,2\r
S-0091,Euphausia superba,99\r
S-0091,Euphausia crystallorophias,5\r
S-0091,Thysanoessa macrura,11\r
S-0091,Salpa thompsoni,3\r
S-0092,Euphausia superba,76\r
S-0092,Euphausia crystallorophias,5\r
S-0092,Thysanoessa macrura,14\r
S-0092,Salpa thompsoni,13\r
S-0093,Euphausia superba,51\r
S-0093,Thysanoessa macrura,4\r
S-0093,Salpa thompsoni,16\r
S-0094,Euphausia superba,82\r
S-0094,Thysanoessa macrura,13\r
S-0094,Salpa thompsoni,8\r
S-0095,Euphausia superba,108\r
S-0095,Euphausia crystallorophias,65\r
S-0095,Thysanoessa macrura,27\r
S-0095,Salpa thompsoni,1\r
S-0096,Euphausia superba,96\r
S-0096,Euphausia crystallorophias,3\r
S-0096,Thysanoessa macrura,20\r
S-0096,Salpa thompsoni,7\r
S-0097,Euphausia superba,86\r
S-0097,Euphausia crystallorophias,5\r
S-0097,Thysanoessa macrura,17\r
S-0097,Salpa thompsoni,8\r
S-0098,Euphausia superba,45\r
S-0098,Euphausia crystallorophias,4\r
S-0098,Thysanoessa macrura,4\r
S-0098,Salpa thompsoni,13\r
S-0099,Euphausia superba,67\r
S-0099,Euphausia crystallorophias,4\r
S-0099,Thysanoessa macrura,6\r
S-0099,Salpa thompsoni,16\r
S-0100,Euphausia superba,55\r
S-0100,Thysanoessa macrura,9\r
S-0100,Salpa thompsoni,8\r
S-0101,Euphausia superba,77\r
S-0101,Thysanoessa macrura,10\r
S-0101,Salpa thompsoni,13\r
S-0102,Euphausia superba,72\r
S-0102,Euphausia crystallorophias,49\r
S-0102,Thysanoessa macrura,17\r
S-0102,Salpa thompsoni,2\r
S-0103,Euphausia superba,31\r
S-0103,Euphausia crystallorophias,135\r
S-0103,Thysanoessa macrura,15\r
S-0103,Salpa thompsoni,1\r
S-0104,Euphausia superba,32\r
S-0104,Euphausia crystallorophias,68\r
S-0104,Thysanoessa macrura,18\r
S-0104,Salpa thompsoni,1\r
S-0105,Euphausia superba,65\r
S-0105,Euphausia crystallorophias,37\r
S-0105,Thysanoessa macrura,18\r
S-0105,Salpa thompsoni,9\r
S-0106,Euphausia superba,31\r
S-0106,Euphausia crystallorophias,59\r
S-0106,Thysanoessa macrura,19\r
S-0107,Euphausia superba,26\r
S-0107,Euphausia crystallorophias,83\r
S-0107,Thysanoessa macrura,13\r
S-0107,Salpa thompsoni,1\r
S-0108,Euphausia superba,10\r
S-0108,Euphausia crystallorophias,31\r
S-0108,Thysanoessa macrura,3\r
S-0108,Salpa thompsoni,2\r
S-0109,Euphausia superba,49\r
S-0109,Thysanoessa macrura,6\r
S-0109,Salpa thompsoni,9\r
S-0110,Euphausia superba,79\r
S-0110,Thysanoessa macrura,7\r
S-0110,Salpa thompsoni,24\r
S-0111,Euphausia superba,46\r
S-0111,Thysanoessa macrura,7\r
S-0111,Salpa thompsoni,27\r
S-0112,Euphausia superba,71\r
S-0112,Euphausia crystallorophias,5\r
S-0112,Thysanoessa macrura,11\r
S-0112,Salpa thompsoni,8\r
S-0113,Euphausia superba,62\r
S-0113,Euphausia crystallorophias,42\r
S-0113,Thysanoessa macrura,14\r
S-0113,Salpa thompsoni,2\r
S-0114,Euphausia superba,53\r
S-0114,Thysanoessa macrura,9\r
S-0114,Salpa thompsoni,10\r
S-0115,Euphausia superba,43\r
S-0115,Thysanoessa macrura,6\r
S-0115,Salpa thompsoni,17\r
S-0116,Euphausia superba,92\r
S-0116,Euphausia crystallorophias,30\r
S-0116,Thysanoessa macrura,7\r
S-0116,Salpa thompsoni,2\r
S-0117,Euphausia superba,87\r
S-0117,Euphausia crystallorophias,44\r
S-0117,Thysanoessa macrura,20\r
S-0117,Salpa thompsoni,1\r
S-0118,Euphausia superba,87\r
S-0118,Euphausia crystallorophias,49\r
S-0118,Thysanoessa macrura,19\r
S-0118,Salpa thompsoni,3\r
S-0119,Euphausia superba,26\r
S-0119,Euphausia crystallorophias,70\r
S-0119,Thysanoessa macrura,13\r
S-0119,Salpa thompsoni,1\r
S-0120,Euphausia superba,73\r
S-0120,Thysanoessa macrura,12\r
S-0120,Salpa thompsoni,10\r
S-0121,Euphausia superba,57\r
S-0121,Euphausia crystallorophias,29\r
S-0121,Thysanoessa macrura,11\r
S-0121,Salpa thompsoni,4\r
S-0122,Euphausia superba,189\r
S-0122,Euphausia crystallorophias,10\r
S-0122,Thysanoessa macrura,27\r
S-0122,Salpa thompsoni,6\r
S-0123,Euphausia superba,144\r
S-0123,Euphausia crystallorophias,12\r
S-0123,Thysanoessa macrura,20\r
S-0123,Salpa thompsoni,2\r
S-0124,Euphausia superba,93\r
S-0124,Euphausia crystallorophias,6\r
S-0124,Thysanoessa macrura,26\r
S-0124,Salpa thompsoni,8\r
S-0125,Euphausia superba,133\r
S-0125,Euphausia crystallorophias,7\r
S-0125,Thysanoessa macrura,20\r
S-0125,Salpa thompsoni,19\r
S-0126,Euphausia superba,39\r
S-0126,Thysanoessa macrura,7\r
S-0126,Salpa thompsoni,24\r
S-0127,Euphausia superba,80\r
S-0127,Thysanoessa macrura,16\r
S-0127,Salpa thompsoni,13\r
S-0128,Euphausia superba,87\r
S-0128,Euphausia crystallorophias,5\r
S-0128,Thysanoessa macrura,15\r
S-0128,Salpa thompsoni,4\r
S-0129,Euphausia superba,43\r
S-0129,Euphausia crystallorophias,25\r
S-0129,Thysanoessa macrura,9\r
S-0129,Salpa thompsoni,5\r
S-0130,Euphausia superba,61\r
S-0130,Euphausia crystallorophias,149\r
S-0130,Thysanoessa macrura,24\r
S-0130,Salpa thompsoni,1\r
S-0131,Euphausia superba,27\r
S-0131,Euphausia crystallorophias,98\r
S-0131,Thysanoessa macrura,13\r
S-0131,Salpa thompsoni,2\r
S-0132,Euphausia superba,234\r
S-0132,Thysanoessa macrura,20\r
S-0132,Salpa thompsoni,11\r
S-0133,Euphausia superba,17\r
S-0133,Euphausia crystallorophias,42\r
S-0133,Thysanoessa macrura,7\r
S-0133,Salpa thompsoni,2\r
S-0134,Euphausia superba,98\r
S-0134,Thysanoessa macrura,14\r
S-0134,Salpa thompsoni,19\r
S-0135,Euphausia superba,72\r
S-0135,Euphausia crystallorophias,42\r
S-0135,Thysanoessa macrura,18\r
S-0135,Salpa thompsoni,2\r
S-0136,Euphausia superba,83\r
S-0136,Euphausia crystallorophias,9\r
S-0136,Thysanoessa macrura,13\r
S-0136,Salpa thompsoni,6\r
S-0137,Euphausia superba,21\r
S-0137,Euphausia crystallorophias,65\r
S-0137,Thysanoessa macrura,7\r
S-0137,Salpa thompsoni,1\r
S-0138,Euphausia superba,65\r
S-0138,Thysanoessa macrura,14\r
S-0138,Salpa thompsoni,13\r
S-0139,Euphausia superba,100\r
S-0139,Euphausia crystallorophias,5\r
S-0139,Thysanoessa macrura,15\r
S-0139,Salpa thompsoni,15\r
S-0140,Euphausia superba,38\r
S-0140,Thysanoessa macrura,4\r
S-0140,Salpa thompsoni,20\r
S-0141,Euphausia superba,17\r
S-0141,Euphausia crystallorophias,45\r
S-0141,Thysanoessa macrura,9\r
S-0142,Euphausia superba,87\r
S-0142,Thysanoessa macrura,14\r
S-0142,Salpa thompsoni,12\r
S-0143,Euphausia superba,42\r
S-0143,Euphausia crystallorophias,16\r
S-0143,Thysanoessa macrura,10\r
S-0143,Salpa thompsoni,10\r
S-0144,Euphausia superba,42\r
S-0144,Euphausia crystallorophias,25\r
S-0144,Thysanoessa macrura,8\r
S-0144,Salpa thompsoni,8\r
S-0145,Euphausia superba,44\r
S-0145,Euphausia crystallorophias,3\r
S-0145,Thysanoessa macrura,7\r
S-0145,Salpa thompsoni,97\r
S-0146,Euphausia superba,49\r
S-0146,Euphausia crystallorophias,3\r
S-0146,Thysanoessa macrura,5\r
S-0146,Salpa thompsoni,38\r
S-0147,Euphausia superba,63\r
S-0147,Thysanoessa macrura,4\r
S-0147,Salpa thompsoni,36\r
S-0148,Euphausia superba,38\r
S-0148,Thysanoessa macrura,6\r
S-0148,Salpa thompsoni,64\r
S-0149,Euphausia superba,56\r
S-0149,Thysanoessa macrura,5\r
S-0149,Salpa thompsoni,30\r
S-0150,Euphausia superba,49\r
S-0150,Euphausia crystallorophias,24\r
S-0150,Thysanoessa macrura,6\r
S-0150,Salpa thompsoni,10\r
S-0151,Euphausia superba,77\r
S-0151,Euphausia crystallorophias,39\r
S-0151,Thysanoessa macrura,12\r
S-0151,Salpa thompsoni,4\r
S-0152,Euphausia superba,46\r
S-0152,Euphausia crystallorophias,3\r
S-0152,Thysanoessa macrura,6\r
S-0152,Salpa thompsoni,24\r
S-0153,Euphausia superba,7\r
S-0153,Euphausia crystallorophias,19\r
S-0153,Thysanoessa macrura,6\r
S-0153,Salpa thompsoni,9\r
S-0154,Euphausia superba,37\r
S-0154,Thysanoessa macrura,5\r
S-0154,Salpa thompsoni,41\r
S-0155,Euphausia superba,29\r
S-0155,Euphausia crystallorophias,13\r
S-0155,Thysanoessa macrura,7\r
S-0155,Salpa thompsoni,11\r
S-0156,Euphausia superba,88\r
S-0156,Euphausia crystallorophias,6\r
S-0156,Thysanoessa macrura,15\r
S-0156,Salpa thompsoni,18\r
S-0157,Euphausia superba,27\r
S-0157,Euphausia crystallorophias,3\r
S-0157,Thysanoessa macrura,5\r
S-0157,Salpa thompsoni,87\r
S-0158,Euphausia superba,134\r
S-0158,Euphausia crystallorophias,93\r
S-0158,Thysanoessa macrura,27\r
S-0158,Salpa thompsoni,6\r
S-0159,Euphausia superba,169\r
S-0159,Euphausia crystallorophias,12\r
S-0159,Thysanoessa macrura,33\r
S-0159,Salpa thompsoni,11\r
S-0160,Euphausia superba,56\r
S-0160,Euphausia crystallorophias,21\r
S-0160,Thysanoessa macrura,12\r
S-0160,Salpa thompsoni,9\r
S-0161,Euphausia superba,70\r
S-0161,Thysanoessa macrura,7\r
S-0161,Salpa thompsoni,69\r
S-0162,Euphausia superba,22\r
S-0162,Euphausia crystallorophias,56\r
S-0162,Thysanoessa macrura,7\r
S-0162,Salpa thompsoni,7\r
S-0163,Euphausia superba,14\r
S-0163,Euphausia crystallorophias,30\r
S-0163,Thysanoessa macrura,7\r
S-0163,Salpa thompsoni,5\r
S-0164,Euphausia superba,26\r
S-0164,Euphausia crystallorophias,2\r
S-0164,Thysanoessa macrura,2\r
S-0164,Salpa thompsoni,26\r
S-0165,Euphausia superba,46\r
S-0165,Euphausia crystallorophias,3\r
S-0165,Thysanoessa macrura,7\r
S-0165,Salpa thompsoni,31\r
S-0166,Euphausia superba,48\r
S-0166,Thysanoessa macrura,3\r
S-0166,Salpa thompsoni,42\r
S-0167,Euphausia superba,8\r
S-0167,Euphausia crystallorophias,13\r
S-0167,Thysanoessa macrura,5\r
S-0167,Salpa thompsoni,6\r
S-0168,Euphausia superba,16\r
S-0168,Euphausia crystallorophias,36\r
S-0168,Thysanoessa macrura,15\r
S-0168,Salpa thompsoni,7\r
S-0169,Euphausia superba,66\r
S-0169,Thysanoessa macrura,8\r
S-0169,Salpa thompsoni,43\r
S-0170,Euphausia superba,19\r
S-0170,Euphausia crystallorophias,69\r
S-0170,Thysanoessa macrura,8\r
S-0170,Salpa thompsoni,3\r
S-0171,Euphausia superba,58\r
S-0171,Thysanoessa macrura,4\r
S-0171,Salpa thompsoni,37\r
S-0172,Euphausia superba,43\r
S-0172,Thysanoessa macrura,5\r
S-0172,Salpa thompsoni,27\r
S-0173,Euphausia superba,17\r
S-0173,Euphausia crystallorophias,35\r
S-0173,Thysanoessa macrura,10\r
S-0173,Salpa thompsoni,4\r
S-0174,Euphausia superba,24\r
S-0174,Thysanoessa macrura,5\r
S-0174,Salpa thompsoni,268\r
S-0175,Euphausia superba,58\r
S-0175,Euphausia crystallorophias,3\r
S-0175,Thysanoessa macrura,7\r
S-0175,Salpa thompsoni,27\r
S-0176,Euphausia superba,51\r
S-0176,Euphausia crystallorophias,27\r
S-0176,Thysanoessa macrura,12\r
S-0176,Salpa thompsoni,9\r
S-0177,Euphausia superba,49\r
S-0177,Thysanoessa macrura,7\r
S-0177,Salpa thompsoni,81\r
S-0178,Euphausia superba,80\r
S-0178,Euphausia crystallorophias,42\r
S-0178,Thysanoessa macrura,19\r
S-0178,Salpa thompsoni,6\r
S-0179,Euphausia superba,83\r
S-0179,Euphausia crystallorophias,6\r
S-0179,Thysanoessa macrura,10\r
S-0179,Salpa thompsoni,26\r
S-0180,Euphausia superba,46\r
S-0180,Thysanoessa macrura,6\r
S-0180,Salpa thompsoni,70\r
S-0181,Euphausia superba,137\r
S-0181,Euphausia crystallorophias,63\r
S-0181,Thysanoessa macrura,27\r
S-0181,Salpa thompsoni,9\r
S-0182,Euphausia superba,38\r
S-0182,Euphausia crystallorophias,22\r
S-0182,Thysanoessa macrura,12\r
S-0182,Salpa thompsoni,18\r
S-0183,Euphausia superba,93\r
S-0183,Euphausia crystallorophias,5\r
S-0183,Thysanoessa macrura,8\r
S-0183,Salpa thompsoni,35\r
S-0184,Euphausia superba,68\r
S-0184,Euphausia crystallorophias,4\r
S-0184,Thysanoessa macrura,11\r
S-0184,Salpa thompsoni,25\r
S-0185,Euphausia superba,70\r
S-0185,Euphausia crystallorophias,27\r
S-0185,Thysanoessa macrura,19\r
S-0185,Salpa thompsoni,53\r
S-0186,Euphausia superba,101\r
S-0186,Euphausia crystallorophias,5\r
S-0186,Thysanoessa macrura,13\r
S-0186,Salpa thompsoni,13\r
S-0187,Euphausia superba,34\r
S-0187,Thysanoessa macrura,4\r
S-0187,Salpa thompsoni,58\r
S-0188,Euphausia superba,93\r
S-0188,Thysanoessa macrura,16\r
S-0188,Salpa thompsoni,42\r
S-0189,Euphausia superba,12\r
S-0189,Euphausia crystallorophias,31\r
S-0189,Thysanoessa macrura,6\r
S-0189,Salpa thompsoni,6\r
S-0190,Euphausia superba,34\r
S-0190,Euphausia crystallorophias,22\r
S-0190,Thysanoessa macrura,5\r
S-0190,Salpa thompsoni,12\r
S-0191,Euphausia superba,60\r
S-0191,Euphausia crystallorophias,32\r
S-0191,Thysanoessa macrura,12\r
S-0191,Salpa thompsoni,15\r
S-0192,Euphausia superba,48\r
S-0192,Euphausia crystallorophias,4\r
S-0192,Thysanoessa macrura,12\r
S-0192,Salpa thompsoni,102\r
S-0193,Euphausia superba,42\r
S-0193,Euphausia crystallorophias,3\r
S-0193,Thysanoessa macrura,8\r
S-0193,Salpa thompsoni,60\r
S-0194,Euphausia superba,9\r
S-0194,Euphausia crystallorophias,27\r
S-0194,Thysanoessa macrura,6\r
S-0194,Salpa thompsoni,24\r
S-0195,Euphausia superba,22\r
S-0195,Euphausia crystallorophias,80\r
S-0195,Thysanoessa macrura,11\r
S-0195,Salpa thompsoni,8\r
S-0196,Euphausia superba,11\r
S-0196,Euphausia crystallorophias,26\r
S-0196,Thysanoessa macrura,7\r
S-0196,Salpa thompsoni,10\r
S-0197,Euphausia superba,143\r
S-0197,Euphausia crystallorophias,13\r
S-0197,Thysanoessa macrura,36\r
S-0197,Salpa thompsoni,19\r
S-0198,Euphausia superba,69\r
S-0198,Thysanoessa macrura,13\r
S-0198,Salpa thompsoni,80\r
S-0199,Euphausia superba,27\r
S-0199,Euphausia crystallorophias,16\r
S-0199,Thysanoessa macrura,9\r
S-0199,Salpa thompsoni,23\r
S-0200,Euphausia superba,82\r
S-0200,Thysanoessa macrura,13\r
S-0200,Salpa thompsoni,67\r
S-0201,Euphausia superba,11\r
S-0201,Euphausia crystallorophias,36\r
S-0201,Thysanoessa macrura,7\r
S-0201,Salpa thompsoni,21\r
S-0202,Euphausia superba,37\r
S-0202,Thysanoessa macrura,5\r
S-0202,Salpa thompsoni,229\r
S-0203,Euphausia superba,53\r
S-0203,Thysanoessa macrura,4\r
S-0203,Salpa thompsoni,57\r
S-0204,Euphausia superba,57\r
S-0204,Euphausia crystallorophias,3\r
S-0204,Thysanoessa macrura,9\r
S-0204,Salpa thompsoni,161\r
S-0205,Euphausia superba,20\r
S-0205,Euphausia crystallorophias,43\r
S-0205,Thysanoessa macrura,6\r
S-0205,Salpa thompsoni,4\r
S-0206,Euphausia superba,61\r
S-0206,Thysanoessa macrura,8\r
S-0206,Salpa thompsoni,184\r
S-0207,Euphausia superba,69\r
S-0207,Euphausia crystallorophias,26\r
S-0207,Thysanoessa macrura,9\r
S-0207,Salpa thompsoni,14\r
S-0208,Euphausia superba,43\r
S-0208,Euphausia crystallorophias,22\r
S-0208,Thysanoessa macrura,8\r
S-0208,Salpa thompsoni,16\r
S-0209,Euphausia superba,30\r
S-0209,Thysanoessa macrura,4\r
S-0209,Salpa thompsoni,220\r
S-0210,Euphausia superba,44\r
S-0210,Euphausia crystallorophias,15\r
S-0210,Thysanoessa macrura,11\r
S-0210,Salpa thompsoni,26\r
S-0211,Euphausia superba,65\r
S-0211,Euphausia crystallorophias,5\r
S-0211,Thysanoessa macrura,4\r
S-0211,Salpa thompsoni,57\r
S-0212,Euphausia superba,18\r
S-0212,Thysanoessa macrura,3\r
S-0212,Salpa thompsoni,376\r
S-0213,Euphausia superba,62\r
S-0213,Euphausia crystallorophias,4\r
S-0213,Thysanoessa macrura,10\r
S-0213,Salpa thompsoni,33\r
S-0214,Euphausia superba,125\r
S-0214,Euphausia crystallorophias,7\r
S-0214,Thysanoessa macrura,15\r
S-0214,Salpa thompsoni,86\r
S-0215,Euphausia superba,81\r
S-0215,Euphausia crystallorophias,5\r
S-0215,Thysanoessa macrura,9\r
S-0215,Salpa thompsoni,21\r
S-0216,Euphausia superba,13\r
S-0216,Euphausia crystallorophias,41\r
S-0216,Thysanoessa macrura,6\r
S-0216,Salpa thompsoni,7\r
S-0217,Euphausia superba,33\r
S-0217,Thysanoessa macrura,4\r
S-0217,Salpa thompsoni,71\r
S-0218,Euphausia superba,114\r
S-0218,Euphausia crystallorophias,7\r
S-0218,Thysanoessa macrura,23\r
S-0218,Salpa thompsoni,23\r
S-0219,Euphausia superba,97\r
S-0219,Euphausia crystallorophias,7\r
S-0219,Thysanoessa macrura,19\r
S-0219,Salpa thompsoni,18\r
S-0220,Euphausia superba,73\r
S-0220,Euphausia crystallorophias,36\r
S-0220,Thysanoessa macrura,20\r
S-0220,Salpa thompsoni,13\r
S-0221,Euphausia superba,98\r
S-0221,Euphausia crystallorophias,37\r
S-0221,Thysanoessa macrura,13\r
S-0221,Salpa thompsoni,11\r
S-0222,Euphausia superba,65\r
S-0222,Thysanoessa macrura,9\r
S-0222,Salpa thompsoni,38\r
S-0223,Euphausia superba,71\r
S-0223,Euphausia crystallorophias,176\r
S-0223,Thysanoessa macrura,16\r
S-0223,Salpa thompsoni,1\r
S-0224,Euphausia superba,96\r
S-0224,Thysanoessa macrura,9\r
S-0224,Salpa thompsoni,26\r
S-0225,Euphausia superba,33\r
S-0225,Euphausia crystallorophias,103\r
S-0225,Thysanoessa macrura,28\r
S-0225,Salpa thompsoni,3\r
S-0226,Euphausia superba,86\r
S-0226,Euphausia crystallorophias,63\r
S-0226,Thysanoessa macrura,25\r
S-0226,Salpa thompsoni,3\r
S-0227,Euphausia superba,117\r
S-0227,Euphausia crystallorophias,6\r
S-0227,Thysanoessa macrura,12\r
S-0227,Salpa thompsoni,12\r
S-0228,Euphausia superba,32\r
S-0228,Euphausia crystallorophias,91\r
S-0228,Thysanoessa macrura,15\r
S-0228,Salpa thompsoni,3\r
S-0229,Euphausia superba,44\r
S-0229,Euphausia crystallorophias,159\r
S-0229,Thysanoessa macrura,22\r
S-0229,Salpa thompsoni,2\r
S-0230,Euphausia superba,86\r
S-0230,Thysanoessa macrura,8\r
S-0230,Salpa thompsoni,19\r
S-0231,Euphausia superba,61\r
S-0231,Euphausia crystallorophias,5\r
S-0231,Thysanoessa macrura,16\r
S-0231,Salpa thompsoni,14\r
S-0232,Euphausia superba,110\r
S-0232,Thysanoessa macrura,20\r
S-0232,Salpa thompsoni,33\r
S-0233,Euphausia superba,100\r
S-0233,Thysanoessa macrura,19\r
S-0233,Salpa thompsoni,21\r
S-0234,Euphausia superba,155\r
S-0234,Thysanoessa macrura,30\r
S-0234,Salpa thompsoni,18\r
S-0235,Euphausia superba,165\r
S-0235,Euphausia crystallorophias,93\r
S-0235,Thysanoessa macrura,52\r
S-0235,Salpa thompsoni,5\r
S-0236,Euphausia superba,138\r
S-0236,Euphausia crystallorophias,88\r
S-0236,Thysanoessa macrura,41\r
S-0236,Salpa thompsoni,6\r
S-0237,Euphausia superba,77\r
S-0237,Euphausia crystallorophias,6\r
S-0237,Thysanoessa macrura,15\r
S-0237,Salpa thompsoni,32\r
S-0238,Euphausia superba,205\r
S-0238,Euphausia crystallorophias,12\r
S-0238,Thysanoessa macrura,60\r
S-0238,Salpa thompsoni,11\r
S-0239,Euphausia superba,183\r
S-0239,Euphausia crystallorophias,7\r
S-0239,Thysanoessa macrura,20\r
S-0239,Salpa thompsoni,8\r
S-0240,Euphausia superba,197\r
S-0240,Euphausia crystallorophias,12\r
S-0240,Thysanoessa macrura,24\r
S-0240,Salpa thompsoni,3\r
S-0241,Euphausia superba,51\r
S-0241,Euphausia crystallorophias,107\r
S-0241,Thysanoessa macrura,26\r
S-0241,Salpa thompsoni,2\r
S-0242,Euphausia superba,172\r
S-0242,Euphausia crystallorophias,108\r
S-0242,Thysanoessa macrura,57\r
S-0242,Salpa thompsoni,6\r
S-0243,Euphausia superba,64\r
S-0243,Euphausia crystallorophias,29\r
S-0243,Thysanoessa macrura,16\r
S-0243,Salpa thompsoni,6\r
S-0244,Euphausia superba,58\r
S-0244,Thysanoessa macrura,5\r
S-0244,Salpa thompsoni,26\r
S-0245,Euphausia superba,84\r
S-0245,Thysanoessa macrura,9\r
S-0245,Salpa thompsoni,24\r
S-0246,Euphausia superba,199\r
S-0246,Euphausia crystallorophias,117\r
S-0246,Thysanoessa macrura,38\r
S-0246,Salpa thompsoni,1\r
S-0247,Euphausia superba,207\r
S-0247,Euphausia crystallorophias,15\r
S-0247,Thysanoessa macrura,19\r
S-0247,Salpa thompsoni,7\r
S-0248,Euphausia superba,65\r
S-0248,Euphausia crystallorophias,167\r
S-0248,Thysanoessa macrura,21\r
S-0248,Salpa thompsoni,2\r
S-0249,Euphausia superba,118\r
S-0249,Thysanoessa macrura,10\r
S-0249,Salpa thompsoni,63\r
S-0250,Euphausia superba,120\r
S-0250,Thysanoessa macrura,12\r
S-0250,Salpa thompsoni,n/a\r
S-0251,Euphausia superba,196\r
S-0251,Euphausia crystallorophias,157\r
S-0251,Thysanoessa macrura,51\r
S-0251,Salpa thompsoni,4\r
S-0252,Euphausia superba,163\r
S-0252,Euphausia crystallorophias,104\r
S-0252,Thysanoessa macrura,23\r
S-0252,Salpa thompsoni,3\r
S-0253,Euphausia superba,34\r
S-0253,Euphausia crystallorophias,101\r
S-0253,Thysanoessa macrura,14\r
S-0253,Salpa thompsoni,1\r
S-0254,Euphausia superba,120\r
S-0254,Euphausia crystallorophias,7\r
S-0254,Thysanoessa macrura,26\r
S-0254,Salpa thompsoni,10\r
S-0255,Euphausia superba,210\r
S-0255,Euphausia crystallorophias,9\r
S-0255,Thysanoessa macrura,29\r
S-0255,Salpa thompsoni,9\r
S-0256,Euphausia superba,43\r
S-0256,Euphausia crystallorophias,140\r
S-0256,Thysanoessa macrura,16\r
S-0256,Salpa thompsoni,1\r
S-0257,Euphausia superba,93\r
S-0257,Thysanoessa macrura,10\r
S-0257,Salpa thompsoni,23\r
S-0258,Euphausia superba,37\r
S-0258,Euphausia crystallorophias,90\r
S-0258,Thysanoessa macrura,15\r
S-0258,Salpa thompsoni,3\r
S-0259,Euphausia superba,74\r
S-0259,Thysanoessa macrura,14\r
S-0259,Salpa thompsoni,13\r
S-0260,Euphausia superba,72\r
S-0260,Thysanoessa macrura,11\r
S-0260,Salpa thompsoni,39\r
S-0261,Euphausia superba,107\r
S-0261,Thysanoessa macrura,19\r
S-0261,Salpa thompsoni,29\r
S-0262,Euphausia superba,178\r
S-0262,Euphausia crystallorophias,135\r
S-0262,Thysanoessa macrura,30\r
S-0262,Salpa thompsoni,10\r
S-0263,Euphausia superba,36\r
S-0263,Euphausia crystallorophias,173\r
S-0263,Thysanoessa macrura,27\r
S-0263,Salpa thompsoni,1\r
S-0264,Euphausia superba,133\r
S-0264,Thysanoessa macrura,17\r
S-0264,Salpa thompsoni,22\r
S-0265,Euphausia superba,24\r
S-0265,Euphausia crystallorophias,110\r
S-0265,Thysanoessa macrura,17\r
S-0265,Salpa thompsoni,1\r
S-0266,Euphausia superba,89\r
S-0266,Thysanoessa macrura,14\r
S-0266,Salpa thompsoni,18\r
S-0267,Euphausia superba,116\r
S-0267,Euphausia crystallorophias,54\r
S-0267,Thysanoessa macrura,24\r
S-0267,Salpa thompsoni,4\r
S-0268,Euphausia superba,155\r
S-0268,Euphausia crystallorophias,162\r
S-0268,Thysanoessa macrura,26\r
S-0268,Salpa thompsoni,3\r
S-0269,Euphausia superba,297\r
S-0269,Euphausia crystallorophias,16\r
S-0269,Thysanoessa macrura,51\r
S-0269,Salpa thompsoni,4\r
S-0270,Euphausia superba,88\r
S-0270,Euphausia crystallorophias,6\r
S-0270,Thysanoessa macrura,13\r
S-0270,Salpa thompsoni,30\r
S-0271,Euphausia superba,60\r
S-0271,Thysanoessa macrura,5\r
S-0271,Salpa thompsoni,61\r
S-0272,Euphausia superba,66\r
S-0272,Euphausia crystallorophias,38\r
S-0272,Thysanoessa macrura,20\r
S-0272,Salpa thompsoni,11\r
S-0273,Euphausia superba,237\r
S-0273,Euphausia crystallorophias,13\r
S-0273,Thysanoessa macrura,30\r
S-0273,Salpa thompsoni,3\r
S-0274,Euphausia superba,26\r
S-0274,Euphausia crystallorophias,41\r
S-0274,Thysanoessa macrura,11\r
S-0274,Salpa thompsoni,4\r
S-0275,Euphausia superba,87\r
S-0275,Thysanoessa macrura,16\r
S-0275,Salpa thompsoni,18\r
S-0276,Euphausia superba,116\r
S-0276,Thysanoessa macrura,24\r
S-0276,Salpa thompsoni,6\r
S-0277,Euphausia superba,153\r
S-0277,Euphausia crystallorophias,71\r
S-0277,Thysanoessa macrura,14\r
S-0277,Salpa thompsoni,1\r
S-0278,Euphausia superba,158\r
S-0278,Euphausia crystallorophias,11\r
S-0278,Thysanoessa macrura,19\r
S-0278,Salpa thompsoni,2\r
S-0279,Euphausia superba,115\r
S-0279,Euphausia crystallorophias,8\r
S-0279,Thysanoessa macrura,17\r
S-0279,Salpa thompsoni,11\r
S-0280,Euphausia superba,210\r
S-0280,Euphausia crystallorophias,8\r
S-0280,Thysanoessa macrura,24\r
S-0280,Salpa thompsoni,2\r
S-0281,Euphausia superba,30\r
S-0281,Euphausia crystallorophias,69\r
S-0281,Thysanoessa macrura,16\r
S-0281,Salpa thompsoni,2\r
S-0282,Euphausia superba,133\r
S-0282,Euphausia crystallorophias,-4\r
S-0282,Thysanoessa macrura,41\r
S-0282,Salpa thompsoni,5\r
S-0283,Euphausia superba,169\r
S-0283,Euphausia crystallorophias,38\r
S-0283,Thysanoessa macrura,42\r
S-0283,Salpa thompsoni,1\r
S-0284,Euphausia superba,121\r
S-0284,Euphausia crystallorophias,7\r
S-0284,Thysanoessa macrura,17\r
S-0284,Salpa thompsoni,16\r
S-0285,Euphausia superba,60\r
S-0285,Euphausia crystallorophias,123\r
S-0285,Thysanoessa macrura,25\r
S-0285,Salpa thompsoni,1\r
S-0286,Euphausia superba,16\r
S-0286,Euphausia crystallorophias,44\r
S-0286,Thysanoessa macrura,8\r
S-0286,Salpa thompsoni,5\r
S-0287,Euphausia superba,87\r
S-0287,Thysanoessa macrura,8\r
S-0287,Salpa thompsoni,18\r
S-0288,Euphausia superba,144\r
S-0288,Euphausia crystallorophias,14\r
S-0288,Thysanoessa macrura,33\r
S-0288,Salpa thompsoni,7\r
S-0289,Euphausia superba,63\r
S-0289,Thysanoessa macrura,10\r
S-0289,Salpa thompsoni,35\r
S-0290,Euphausia superba,112\r
S-0290,Thysanoessa macrura,22\r
S-0290,Salpa thompsoni,9\r
S-0291,Euphausia superba,43\r
S-0291,Thysanoessa macrura,6\r
S-0291,Salpa thompsoni,56\r
S-0292,Euphausia superba,95\r
S-0292,Thysanoessa macrura,14\r
S-0292,Salpa thompsoni,10\r
S-0293,Euphausia superba,66\r
S-0293,Euphausia crystallorophias,39\r
S-0293,Thysanoessa macrura,11\r
S-0293,Salpa thompsoni,8\r
S-0294,Euphausia superba,110\r
S-0294,Euphausia crystallorophias,7\r
S-0294,Thysanoessa macrura,32\r
S-0294,Salpa thompsoni,6\r
S-0295,Euphausia superba,40\r
S-0295,Euphausia crystallorophias,3\r
S-0295,Thysanoessa macrura,6\r
S-0295,Salpa thompsoni,30\r
S-0296,Euphausia superba,40\r
S-0296,Euphausia crystallorophias,131\r
S-0296,Thysanoessa macrura,13\r
S-0296,Salpa thompsoni,1\r
S-0297,Euphausia superba,94\r
S-0297,Euphausia crystallorophias,58\r
S-0297,Thysanoessa macrura,24\r
S-0297,Salpa thompsoni,6\r
S-0298,Euphausia superba,173\r
S-0298,Euphausia crystallorophias,13\r
S-0298,Thysanoessa macrura,23\r
S-0298,Salpa thompsoni,12\r
S-0299,Euphausia superba,76\r
S-0299,Thysanoessa macrura,17\r
S-0299,Salpa thompsoni,27\r
S-0300,Euphausia superba,34\r
S-0300,Euphausia crystallorophias,88\r
S-0300,Thysanoessa macrura,17\r
S-0300,Salpa thompsoni,2\r
S-0301,Euphausia superba,57\r
S-0301,Euphausia crystallorophias,49\r
S-0301,Thysanoessa macrura,10\r
S-0301,Salpa thompsoni,4\r
S-0302,Euphausia superba,80\r
S-0302,Euphausia crystallorophias,58\r
S-0302,Thysanoessa macrura,24\r
S-0302,Salpa thompsoni,5\r
S-0303,Euphausia superba,152\r
S-0303,Euphausia crystallorophias,9\r
S-0303,Thysanoessa macrura,15\r
S-0303,Salpa thompsoni,28\r
S-0304,Euphausia superba,171\r
S-0304,Euphausia crystallorophias,12\r
S-0304,Thysanoessa macrura,29\r
S-0304,Salpa thompsoni,10\r
S-0305,Euphausia superba,47\r
S-0305,Thysanoessa macrura,9\r
S-0305,Salpa thompsoni,15\r
S-0306,Euphausia superba,39\r
S-0306,Thysanoessa macrura,5\r
S-0306,Salpa thompsoni,73\r
S-0307,Euphausia superba,103\r
S-0307,Euphausia crystallorophias,69\r
S-0307,Thysanoessa macrura,41\r
S-0307,Salpa thompsoni,1\r
S-0308,Euphausia superba,103\r
S-0308,Euphausia crystallorophias,7\r
S-0308,Thysanoessa macrura,14\r
S-0308,Salpa thompsoni,2\r
S-0309,Euphausia superba,211\r
S-0309,Euphausia crystallorophias,11\r
S-0309,Thysanoessa macrura,36\r
S-0309,Salpa thompsoni,3\r
S-0310,Euphausia superba,116\r
S-0310,Euphausia crystallorophias,7\r
S-0310,Thysanoessa macrura,25\r
S-0310,Salpa thompsoni,10\r
S-0311,Euphausia superba,25\r
S-0311,Euphausia crystallorophias,115\r
S-0311,Thysanoessa macrura,18\r
S-0311,Salpa thompsoni,1\r
S-0312,Euphausia superba,44\r
S-0312,Euphausia crystallorophias,118\r
S-0312,Thysanoessa macrura,20\r
S-0312,Salpa thompsoni,1\r
S-0313,Euphausia superba,26\r
S-0313,Euphausia crystallorophias,73\r
S-0313,Thysanoessa macrura,15\r
S-0313,Salpa thompsoni,2\r
S-0314,Euphausia superba,59\r
S-0314,Thysanoessa macrura,5\r
S-0314,Salpa thompsoni,32\r
S-0315,Euphausia superba,155\r
S-0315,Euphausia crystallorophias,77\r
S-0315,Thysanoessa macrura,12\r
S-0315,Salpa thompsoni,2\r
S-0316,Euphausia superba,104\r
S-0316,Euphausia crystallorophias,64\r
S-0316,Thysanoessa macrura,27\r
S-0316,Salpa thompsoni,2\r
S-0317,Euphausia superba,85\r
S-0317,Thysanoessa macrura,13\r
S-0317,Salpa thompsoni,17\r
S-0318,Euphausia superba,57\r
S-0318,Thysanoessa macrura,10\r
S-0318,Salpa thompsoni,12\r
S-0319,Euphausia superba,62\r
S-0319,Thysanoessa macrura,7\r
S-0319,Salpa thompsoni,18\r
S-0320,Euphausia superba,114\r
S-0320,Euphausia crystallorophias,85\r
S-0320,Thysanoessa macrura,23\r
S-0320,Salpa thompsoni,2\r
S-0321,Euphausia superba,33\r
S-0321,Euphausia crystallorophias,77\r
S-0321,Thysanoessa macrura,9\r
S-0321,Salpa thompsoni,1\r
S-0322,Euphausia superba,101\r
S-0322,Euphausia crystallorophias,7\r
S-0322,Thysanoessa macrura,28\r
S-0322,Salpa thompsoni,8\r
S-0323,Euphausia superba,87\r
S-0323,Euphausia crystallorophias,6\r
S-0323,Thysanoessa macrura,10\r
S-0323,Salpa thompsoni,11\r
S-0324,Euphausia superba,18\r
S-0324,Euphausia crystallorophias,25\r
S-0324,Thysanoessa macrura,13\r
S-0324,Salpa thompsoni,2\r
S-0325,Euphausia superba,63\r
S-0325,Thysanoessa macrura,11\r
S-0325,Salpa thompsoni,16\r
S-0326,Euphausia superba,72\r
S-0326,Thysanoessa macrura,8\r
S-0326,Salpa thompsoni,9\r
S-0327,Euphausia superba,107\r
S-0327,Euphausia crystallorophias,61\r
S-0327,Thysanoessa macrura,29\r
S-0327,Salpa thompsoni,3\r
S-0328,Euphausia superba,23\r
S-0328,Euphausia crystallorophias,120\r
S-0328,Thysanoessa macrura,16\r
S-0328,Salpa thompsoni,1\r
S-0329,Euphausia superba,45\r
S-0329,Euphausia crystallorophias,22\r
S-0329,Thysanoessa macrura,11\r
S-0329,Salpa thompsoni,9\r
S-0330,Euphausia superba,76\r
S-0330,Euphausia crystallorophias,70\r
S-0330,Thysanoessa macrura,21\r
S-0330,Salpa thompsoni,3\r
S-0331,Euphausia superba,97\r
S-0331,Euphausia crystallorophias,5\r
S-0331,Thysanoessa macrura,17\r
S-0331,Salpa thompsoni,21\r
S-0332,Euphausia superba,32\r
S-0332,Thysanoessa macrura,7\r
S-0332,Salpa thompsoni,12\r
S-0333,Euphausia superba,128\r
S-0333,Euphausia crystallorophias,9\r
S-0333,Thysanoessa macrura,13\r
S-0333,Salpa thompsoni,2\r
S-0334,Euphausia superba,132\r
S-0334,Euphausia crystallorophias,7\r
S-0334,Thysanoessa macrura,15\r
S-0334,Salpa thompsoni,4\r
S-0335,Euphausia superba,76\r
S-0335,Thysanoessa macrura,9\r
S-0335,Salpa thompsoni,29\r
S-0336,Euphausia superba,106\r
S-0336,Euphausia crystallorophias,55\r
S-0336,Thysanoessa macrura,13\r
S-0336,Salpa thompsoni,3\r
S-0337,Euphausia superba,57\r
S-0337,Euphausia crystallorophias,4\r
S-0337,Thysanoessa macrura,13\r
S-0337,Salpa thompsoni,9\r
S-0338,Euphausia superba,21\r
S-0338,Euphausia crystallorophias,41\r
S-0338,Thysanoessa macrura,10\r
S-0338,Salpa thompsoni,1\r
S-0339,Euphausia superba,88\r
S-0339,Thysanoessa macrura,10\r
S-0339,Salpa thompsoni,29\r
S-0340,Euphausia superba,88\r
S-0340,Euphausia crystallorophias,37\r
S-0340,Thysanoessa macrura,19\r
S-0340,Salpa thompsoni,2\r
S-0341,Euphausia superba,95\r
S-0341,Euphausia crystallorophias,8\r
S-0341,Thysanoessa macrura,15\r
S-0341,Salpa thompsoni,5\r
S-0342,Euphausia superba,158\r
S-0342,Thysanoessa macrura,17\r
S-0342,Salpa thompsoni,10\r
S-0343,Euphausia superba,84\r
S-0343,Thysanoessa macrura,11\r
S-0343,Salpa thompsoni,9\r
S-0344,Euphausia superba,76\r
S-0344,Euphausia crystallorophias,50\r
S-0344,Thysanoessa macrura,11\r
S-0344,Salpa thompsoni,2\r
S-0345,Euphausia superba,20\r
S-0345,Euphausia crystallorophias,39\r
S-0345,Thysanoessa macrura,8\r
S-0345,Salpa thompsoni,2\r
S-0346,Euphausia superba,26\r
S-0346,Euphausia crystallorophias,59\r
S-0346,Thysanoessa macrura,10\r
S-0346,Salpa thompsoni,1\r
S-0347,Euphausia superba,17\r
S-0347,Euphausia crystallorophias,42\r
S-0347,Thysanoessa macrura,7\r
S-0347,Salpa thompsoni,2\r
S-0348,Euphausia superba,107\r
S-0348,Euphausia crystallorophias,7\r
S-0348,Thysanoessa macrura,13\r
S-0348,Salpa thompsoni,10\r
S-0349,Euphausia superba,101\r
S-0349,Thysanoessa macrura,12\r
S-0349,Salpa thompsoni,20\r
S-0350,Euphausia superba,160\r
S-0350,Euphausia crystallorophias,8\r
S-0350,Thysanoessa macrura,27\r
S-0350,Salpa thompsoni,7\r
S-0351,Euphausia superba,36\r
S-0351,Euphausia crystallorophias,49\r
S-0351,Thysanoessa macrura,16\r
S-0351,Salpa thompsoni,1\r
S-0352,Euphausia superba,53\r
S-0352,Euphausia crystallorophias,26\r
S-0352,Thysanoessa macrura,12\r
S-0352,Salpa thompsoni,4\r
S-0353,Euphausia superba,35\r
S-0353,Euphausia crystallorophias,22\r
S-0353,Thysanoessa macrura,12\r
S-0353,Salpa thompsoni,8\r
S-0354,Euphausia superba,78\r
S-0354,Thysanoessa macrura,6\r
S-0354,Salpa thompsoni,12\r
S-0355,Euphausia superba,66\r
S-0355,Euphausia crystallorophias,4\r
S-0355,Thysanoessa macrura,11\r
S-0355,Salpa thompsoni,8\r
S-0356,Euphausia superba,11\r
S-0356,Euphausia crystallorophias,31\r
S-0356,Thysanoessa macrura,6\r
S-0356,Salpa thompsoni,10\r
S-0357,Euphausia superba,118\r
S-0357,Thysanoessa macrura,15\r
S-0357,Salpa thompsoni,9\r
S-0358,Euphausia superba,97\r
S-0358,Thysanoessa macrura,10\r
S-0358,Salpa thompsoni,33\r
S-0359,Euphausia superba,28\r
S-0359,Thysanoessa macrura,6\r
S-0359,Salpa thompsoni,18\r
S-0360,Euphausia superba,98\r
S-0360,Euphausia crystallorophias,56\r
S-0360,Thysanoessa macrura,29\r
S-0360,Salpa thompsoni,1\r
`,"../krill-census/data/stations.csv":`station_id,name,region,lat,lon\r
BS-01,Deception Approach,Bransfield Strait,-62.95,-60.45\r
BS-02,Admiralty Bay Mouth,Bransfield Strait,-62.20,-58.30\r
BS-03,Nelson Strait,Bransfield Strait,-62.35,-59.10\r
BS-04,Hope Bay Shelf,Bransfield Strait,-63.30,-56.90\r
BS-05,Trinity Peninsula Edge,Bransfield Strait,-63.45,-58.20\r
BS-06,Bransfield Trough West,Bransfield Strait,-62.85,-59.40\r
BS-07,Bransfield Trough East,Bransfield Strait,-62.60,-57.70\r
BS-08,Livingston Shelf,Bransfield Strait,-62.75,-60.95\r
WS-01,Larsen Edge,Weddell Sea,-66.10,-59.20\r
WS-02,Joinville Shelf,Weddell Sea,-63.40,-55.30\r
WS-03,Erebus and Terror Gulf,Weddell Sea,-63.95,-56.60\r
WS-04,Powell Basin,Weddell Sea,-62.10,-49.30\r
WS-05,Weddell Front North,Weddell Sea,-64.80,-47.50\r
WS-06,Snow Hill Approach,Weddell Sea,-64.40,-56.70\r
WS-07,Dundee Sound,Weddell Sea,-63.55,-55.90\r
SA-01,Cumberland Bay Outer,Scotia Arc,-54.20,-36.30\r
SA-02,Bird Island Shelf,Scotia Arc,-53.95,-38.10\r
SA-03,Shag Rocks,Scotia Arc,-53.55,-42.00\r
SA-04,Signy Shelf,Scotia Arc,-60.75,-45.55\r
SA-05,Coronation Edge,Scotia Arc,-60.45,-45.20\r
SA-06,Laurie Island,Scotia Arc,-60.70,-44.55\r
SA-07,Saunders Approach,Scotia Arc,-57.80,-26.50\r
SA-08,Montagu Shelf,Scotia Arc,-58.45,-26.30\r
SA-09,Scotia Ridge Central,Scotia Arc,-56.90,-40.10\r
RS-01,McMurdo Sound,Ross Shelf,-77.55,166.20\r
RS-02,Cape Adare Shelf,Ross Shelf,-71.30,170.40\r
RS-03,Terra Nova Bay,Ross Shelf,-74.75,164.30\r
RS-04,Ross Bank,Ross Shelf,-76.40,-179.10\r
RS-05,Pennell Bank,Ross Shelf,-74.60,-179.70\r
RS-06,Coulman Approach,Ross Shelf,-73.45,170.10\r
`,"../krill-census/data/surveys.csv":`survey_id,station_id,date,depth_m,water_temp_c,salinity,krill_density,notes\r
S-0001,BS-02,2025-11-01,20,0.10,34.273,36.6,salp-heavy tow\r
S-0002,SA-05,2025-11-01,100,1.40,34.241,8.3,penguins feeding at surface\r
S-0003,SA-06,2025-11-01,30,1.10,34.294,13.1,"fog, short tow"\r
S-0004,WS-02,2025-11-01,120,-1.12,34.402,37.8,\r
S-0005,BS-05,2025-11-02,150,-0.11,34.385,41.5,\r
S-0006,BS-04,2025-11-03,20,-0.03,34.357,21.7,salp-heavy tow\r
S-0007,RS-04,2025-11-03,40,-1.90,34.371,30.5,\r
S-0008,WS-03,2025-11-03,30,-1.72,34.228,58.1,heavy swell\r
S-0009,WS-07,2025-11-03,60,-1.37,34.217,24.5,\r
S-0010,BS-03,2025-11-04,50,0.32,34.188,43.8,dense surface swarm\r
S-0011,RS-03,2025-11-05,60,-1.14,34.293,17.6,ice edge nearby\r
S-0012,SA-09,2025-11-05,20,1.07,34.291,23.3,dense surface swarm\r
S-0013,BS-06,2025-11-06,150,-0.04,34.371,23.2,\r
S-0014,RS-01,2025-11-06,20,-1.90,34.331,21.5,"fog, short tow"\r
S-0015,SA-04,2025-11-06,150,1.30,34.158,14.2,\r
S-0016,BS-01,2025-11-07,30,0.06,34.211,26.3,\r
S-0017,SA-01,2025-11-07,150,1.32,34.254,20.5,\r
S-0018,SA-08,2025-11-07,100,0.99,34.436,17.9,\r
S-0019,WS-01,2025-11-07,120,-1.11,34.242,41.8,salp-heavy tow\r
S-0020,RS-02,2025-11-08,60,-1.81,34.268,32.5,\r
S-0021,RS-06,2025-11-10,80,-1.33,34.252,25.3,whale sighting\r
S-0022,BS-02,2025-11-11,20,45.0,34.247,31.4,\r
S-0023,RS-05,14/01/2026,60,-1.37,34.153,21.8,\r
S-0024,SA-02,2025-11-11,50,1.24,34.347,19.3,heavy swell\r
S-0025,WS-04,2025-11-11,80,-0.83,34.322,29.0,\r
S-0026,BS-08,2025-11-12,50,0.60,34.343,22.0,\r
S-0027,SA-03,2025-11-12,50,1.06,34.127,21.6,\r
S-0028,WS-03,2025-11-12,40,-1.20,34.353,42.3,\r
S-0029,WS-06,2025-11-12,30,-0.74,34.273,26.9,penguins feeding at surface\r
S-0030,SA-05,2025-11-13,30,1.42,34.297,20.5,dense surface swarm\r
S-0031,SA-06,2025-11-13,120,1.68,34.245,9.4,\r
S-0032,SA-07,2025-11-13,80,1.09,34.266,15.4,\r
S-0033,WS-02,2025-11-13,20,-1.90,34.363,49.1,dense surface swarm\r
S-0034,BS-07,2025-11-14,120,-0.07,34.320,29.1,\r
S-0035,WS-07,2025-11-14,150,-1.50,34.400,53.4,\r
S-0036,BS-03,2025-11-15,120,-0.22,34.362,-12.4,\r
S-0037,WS-05,2025-11-15,120,-0.97,34.252,41.4,penguins feeding at surface\r
S-0038,BS-04,2025-11-16,50,-0.17,34.393,74.5,\r
S-0039,RS-04,2025-11-16,120,-1.57,34.082,27.8,penguins feeding at surface\r
S-0040,RS-01,2025-11-17,80,-1.75,34.357,28.6,\r
S-0041,RS-03,2025-11-17,20,-1.23,34.354,17.5,dense surface swarm\r
S-0042,BS-05,2025-11-18,30,0.33,34.226,19.4,salp-heavy tow\r
S-0043,BS-06,2025-11-18,60,0.59,34.142,19.3,\r
S-0044,SA-09,2025-11-18,20,0.62,34.464,28.8,\r
S-0045,BS-01,2025-11-19,30,0.03,34.162,48.4,\r
S-0046,SA-04,2025-11-19,120,1.55,34.245,16.2,\r
S-0047,WS-01,2025-11-19,150,-0.92,34.183,29.5,ice edge nearby\r
S-0048,BS-08,2025-11-21,60,0.40,34.381,26.4,whale sighting\r
S-0049,SA-01,2025-11-22,20,1.18,34.389,34.1,\r
S-0050,SA-02,2025-11-23,40,n/a,34.292,16.8,ice edge nearby\r
S-0051,SA-08,2026-02-30,120,0.91,34.307,15.3,ice edge nearby\r
S-0052,BS-02,2025-11-24,20,-0.14,34.296,27.8,whale sighting\r
S-0053,BS-07,2025-11-24,20,-0.07,34.329,37.9,\r
S-0054,RS-06,2025-11-24,20,-1.64,34.488,29.4,whale sighting\r
S-0055,SA-05,2025-11-24,80,2.22,34.124,9.9,salp-heavy tow\r
S-0056,SA-07,2025-11-24,30,1.89,34.247,8.7,\r
S-0057,WS-05,2025-11-24,120,-1.54,34.322,43.2,\r
S-0058,RS-02,2025-11-25,20,-1.68,34.252,29.2,\r
S-0059,SA-03,2025-11-25,60,1.36,34.177,21.7,whale sighting\r
S-0060,WS-04,2025-11-25,50,-1.16,34.178,52.5,\r
S-0061,WS-06,2025-11-25,30,-0.87,34.202,23.9,\r
S-0062,BS-03,2025-11-26,40,0.52,34.329,24.9,\r
S-0063,RS-05,2025-11-26,40,-1.89,34.302,34.3,\r
S-0064,SA-06,2025-11-26,100,1.05,34.419,23.6,\r
S-0065,WS-03,2025-11-26,20,-1.22,34.245,84.1,\r
S-0066,BS-04,2025-11-27,40,0.28,34.319,35.9,\r
S-0067,WS-02,2025-11-27,,-1.16,34.360,36.7,\r
S-0068,WS-07,2025-11-27,20,-0.88,34.277,25.7,\r
S-0069,BS-06,2025-11-28,120,-0.22,34.429,72.4,"fog, short tow"\r
S-0070,RS-04,2025-11-29,100,-1.32,34.234,26.4,salp-heavy tow\r
S-0071,BS-05,2025-11-30,30,-0.29,34.333,48.2,whale sighting\r
S-0072,SA-04,2025-11-30,100,1.17,34.443,23.8,\r
S-0073,RS-01,2025-12-01,20,-1.38,34.264,19.5,\r
S-0074,RS-03,2025-12-01,60,-1.56,34.335,25.8,\r
S-0075,SA-09,2025-12-01,100,1.13,34.359,17.7,\r
S-0076,WS-01,2025-12-03,150,-0.68,34.357,27.7,\r
S-0077,BS-01,2025-12-04,150,0.18,34.372,36.4,ice edge nearby\r
S-0078,RS-06,2025-12-05,200,-1.69,34.244,37.6,\r
S-0079,SA-01,2025-12-05,60,1.99,34.244,9.9,ice edge nearby\r
S-0080,SA-08,2025-12-05,20,1.33,34.450,14.5,\r
S-0078,RS-06,2025-12-05,200,-1.69,34.244,37.6,re-entered from paper log\r
S-0081,WS-05,2025-12-05,20,-1.10,34.213,42.5,\r
S-0082,RS-02,2025-12-06,40,-1.90,34.340,29.4,\r
S-0083,SA-03,2025-12-06,20,1.64,34.312,18.7,penguins feeding at surface\r
S-0084,BS-08,2025-12-07,30,0.20,34.329,25.8,ice edge nearby\r
S-0085,SA-02,2025-12-07,80,1.66,34.195,28.8,penguins feeding at surface\r
S-0086,WS-02,2025-12-07,80,-0.77,34.169,19.8,salp-heavy tow\r
S-0087,WS-04,2025-12-07,80,-0.79,34.232,32.0,\r
S-0088,BS-07,2025-12-08,120,0.52,34.348,49.1,\r
S-0089,RS-05,2025-12-08,40,-0.62,34.184,10.9,\r
S-0090,WS-06,2025-12-08,120,-0.73,34.194,40.3,ice edge nearby\r
S-0091,BS-02,2025-12-09,80,0.02,34.367,28.3,salp-heavy tow\r
S-0092,BS-03,2025-12-09,40,0.79,34.238,26.8,penguins feeding at surface\r
S-0093,SA-06,2025-12-09,100,1.73,34.310,16.5,\r
S-0094,SA-07,2025-12-09,200,1.39,34.202,24.8,"fog, short tow"\r
S-0095,WS-03,2025-12-09,20,-1.42,34.247,37.8,dense surface swarm\r
S-0096,BS-01,2025-12-12,150,0.67,34.246,23.9,dense surface swarm\r
S-0097,BS-04,2025-12-12,30,0.36,34.364,28.1,\r
S-0098,BS-05,2025-12-12,40,0.91,34.193,15.2,salp-heavy tow\r
S-0099,BS-06,2025-12-12,100,0.98,34.180,18.3,\r
S-0100,SA-05,2025-12-12,150,1.09,34.327,19.9,\r
S-0101,SA-09,2025-12-12,200,0.97,34.322,25.0,\r
S-0102,WS-07,2025-12-12,30,-0.96,34.199,34.5,\r
S-0103,RS-01,2025-12-14,80,-1.64,34.308,37.6,\r
S-0104,RS-04,2025-12-14,20,-1.45,34.284,36.7,\r
S-0105,WS-01,2025-12-14,60,-0.39,34.069,31.7,whale sighting\r
S-0106,RS-02,2025-12-15,80,-1.57,34.178,27.3,\r
S-0107,RS-06,2025-12-15,80,-1.43,34.361,33.5,\r
S-0108,RS-03,2025-12-16,80,-1.04,34.204,11.8,\r
S-0109,SA-01,2025-12-16,120,1.43,34.207,16.1,ice edge nearby\r
S-0110,SA-04,2025-12-16,40,1.70,34.345,20.4,dense surface swarm\r
S-0111,SA-03,2025-12-17,200,1.79,34.288,13.0,salp-heavy tow\r
S-0112,BS-08,2025-12-18,200,0.77,34.352,28.6,salp-heavy tow\r
S-0113,WS-05,2025-12-18,50,-1.09,34.269,33.1,salp-heavy tow\r
S-0114,SA-02,2025-12-19,50,1.33,34.234,13.1,penguins feeding at surface\r
S-0115,SA-08,2025-12-19,100,1.26,34.405,14.0,\r
S-0116,WS-02,2025-12-19,120,-0.93,34.369,29.9,\r
S-0117,WS-03,2025-12-19,20,-1.11,34.188,39.8,\r
S-0118,WS-06,2025-12-19,30,-0.81,34.220,44.1,heavy swell\r
S-0119,RS-05,2025-12-20,100,-1.42,34.074,34.9,\r
S-0120,SA-07,2025-12-20,200,1.50,34.225,24.8,\r
S-0121,WS-04,2025-12-20,80,-0.29,33.990,24.7,\r
S-0122,BS-02,2025-12-21,30,0.51,34.258,55.7,\r
S-0123,BS-04,2025-12-21,120,-0.05,34.354,57.8,"fog, short tow"\r
S-0124,BS-05,2025-12-21,50,0.59,34.236,30.6,\r
S-0125,BS-07,2025-12-22,20,1.09,34.008,42.9,penguins feeding at surface\r
S-0126,SA-05,2025-12-23,60,2.06,34.195,13.4,\r
S-0127,SA-06,2025-12-23,40,1.51,34.140,27.0,\r
S-0128,BS-14,2025-12-24,120,0.19,34.132,28.8,\r
S-0129,WS-07,2025-12-24,20,-0.34,34.208,22.1,whale sighting\r
S-0130,RS-01,2025-12-25,40,-1.72,34.210,57.6,\r
S-0131,RS-03,2025-12-26,80,-1.31,34.313,,"fog, short tow"\r
S-0132,SA-09,2025-12-26,20,1.10,34.223,60.2,whale sighting\r
S-0133,RS-04,2025-12-27,80,-0.88,34.188,16.3,salp-heavy tow\r
S-0134,SA-04,2025-12-27,200,1.61,34.338,30.3,whale sighting\r
S-0135,WS-01,2025-12-27,100,-0.76,34.175,49.8,penguins feeding at surface\r
S-0136,BS-06,2025-12-28,100,0.55,34.317,28.5,\r
S-0137,RS-06,2025-12-28,80,-1.51,34.230,25.0,"fog, short tow"\r
S-0138,SA-08,2025-12-28,20,1.51,34.156,24.6,whale sighting\r
S-0139,BS-01,2025-12-29,50,0.58,34.238,28.7,\r
S-0140,SA-02,2025-12-29,80,1.99,34.368,9.9,\r
S-0141,RS-02,2025-12-30,200,-1.21,34.271,21.1,heavy swell\r
S-0142,SA-01,2025-12-31,120,1.34,34.344,28.0,\r
S-0143,WS-04,2026-01-01,60,0.40,34.135,22.2,\r
S-0144,WS-06,2026-01-01,40,0.21,34.185,18.4,\r
S-0145,BS-07,2026-01-02,200,2.05,34.067,16.7,ice edge nearby\r
S-0146,BS-08,2026-01-02,30,2.04,34.055,15.5,salp-heavy tow\r
S-0147,SA-05,2026-01-02,80,2.53,34.168,20.4,whale sighting\r
S-0148,SA-07,2026-01-02,200,2.45,34.241,10.5,\r
S-0149,SA-03,2026-01-03,50,2.49,34.147,16.8,\r
S-0150,WS-02,2026-01-03,120,0.47,34.072,22.4,salp-heavy tow\r
S-0151,WS-05,2026-01-03,60,-0.38,34.046,38.9,\r
S-0152,BS-05,2026-01-04,80,1.67,34.113,15.1,penguins feeding at surface\r
S-0153,RS-05,2026-01-04,100,0.24,34.016,8.8,\r
S-0154,SA-06,2026-01-04,120,2.51,34.007,13.7,whale sighting\r
S-0155,WS-01,2026-01-04,80,0.32,34.140,14.5,\r
S-0156,BS-02,2026-01-05,60,1.32,33.923,28.0,\r
S-0157,BS-03,2026-01-05,200,2.35,34.106,11.5,\r
S-0158,WS-03,2026-01-05,60,-0.45,34.269,60.9,\r
S-0159,BS-04,2026-01-06,80,0.98,34.158,52.3,\r
S-0160,WS-07,2026-01-06,80,0.10,34.020,27.7,heavy swell\r
S-0161,SA-04,2026-01-07,40,2.74,34.107,19.2,ice edge nearby\r
S-0162,RS-01,2026-01-08,120,-0.40,34.195,21.5,dense surface swarm\r
S-0163,RS-04,2026-01-08,20,0.25,34.062,14.4,penguins feeding at surface\r
S-0164,BS-01,2026-01-09,120,1.80,34.060,10.0,penguins feeding at surface\r
S-0165,BS-06,2026-01-09,30,1.91,34.099,16.1,\r
S-0166,SA-08,2026-01-09,30,2.56,34.184,13.3,dense surface swarm\r
S-0167,RS-03,2026-01-10,120,-0.15,34.196,9.2,\r
S-0168,RS-06,2026-01-10,30,-0.28,34.135,19.8,\r
S-0169,SA-09,2026-01-10,30,2.51,34.204,20.5,\r
S-0170,RS-02,2026-01-11,100,-0.41,34.137,25.6,heavy swell\r
S-0171,SA-01,2026-01-11,60,2.68,34.326,15.6,\r
S-0172,SA-07,2026-01-11,150,2.16,34.266,13.0,\r
S-0173,RS-05,2026-01-12,80,0.05,34.012,19.3,whale sighting\r
S-0174,SA-03,2026-01-12,150,3.03,33.973,8.8,\r
S-0175,BS-08,2026-01-13,50,1.83,34.233,16.8,\r
S-0176,WS-05,2026-01-13,20,0.03,34.194,25.5,ice edge nearby\r
S-0177,SA-02,2026-01-14,100,2.54,34.170,13.4,salp-heavy tow\r
S-0178,WS-06,2026-01-14,40,0.47,33.995,36.9,penguins feeding at surface\r
S-0179,BS-04,2026-01-15,120,1.63,34.097,27.0,whale sighting\r
S-0180,SA-06,2026-01-15,120,2.58,34.071,10.3,\r
S-0181,WS-03,2026-01-15,60,-0.07,34.247,70.3,\r
S-0182,WS-04,2026-01-15,200,0.72,33.998,16.5,\r
S-0183,BS-02,2026-01-16,60,1.29,34.100,32.2,\r
S-0184,BS-07,2026-01-17,120,1.46,34.185,22.7,\r
S-0185,WS-02,2026-01-17,60,1.02,34.144,29.2,\r
S-0186,BS-03,2026-01-18,200,1.69,34.127,25.9,\r
S-0187,SA-05,2026-01-18,80,3.07,34.106,11.2,ice edge nearby\r
S-0188,SA-09,2026-01-18,100,2.17,34.167,29.8,penguins feeding at surface\r
S-0189,RS-03,2026-01-19,100,0.46,33.894,15.5,\r
S-0190,WS-01,2026-01-19,40,0.52,34.055,18.4,\r
S-0191,WS-07,2026-01-20,80,0.15,34.209,29.1,"fog, short tow"\r
S-0192,BS-05,2026-01-21,80,1.62,34.151,19.2,penguins feeding at surface\r
S-0193,BS-06,2026-01-21,150,1.56,33.971,15.0,salp-heavy tow\r
S-0194,RS-01,2026-01-21,50,0.31,34.093,12.0,\r
S-0195,RS-06,2026-01-21,150,-0.07,34.032,28.3,\r
S-0196,RS-04,2026-01-22,100,0.10,34.045,13.2,ice edge nearby\r
S-0197,BS-01,2026-01-23,30,1.24,34.194,50.2,\r
S-0198,SA-04,2026-01-23,200,2.90,34.064,21.6,\r
S-0199,WS-04,2026-01-23,50,0.88,34.139,18.3,salp-heavy tow\r
S-0200,SA-08,2026-01-24,100,2.50,34.083,24.8,\r
S-0201,RS-05,2026-01-25,60,0.42,33.884,13.9,\r
S-0202,SA-01,2026-01-25,60,3.09,34.043,11.5,heavy swell\r
S-0203,SA-02,2026-01-25,80,2.66,34.159,16.8,heavy swell\r
S-0204,BS-03,2026-01-26,40,2.25,33.987,17.4,\r
S-0205,RS-02,2026-01-26,80,-0.34,34.183,19.1,\r
S-0206,SA-07,2026-01-26,100,3.30,34.182,19.5,"fog, short tow"\r
S-0207,WS-02,2026-01-26,50,0.47,34.046,30.0,salp-heavy tow\r
S-0208,WS-06,2026-01-26,40,0.98,34.096,17.0,penguins feeding at surface\r
S-0209,SA-03,2026-01-27,40,3.68,33.958,9.2,ice edge nearby\r
S-0210,WS-05,2026-01-27,120,0.86,34.035,21.0,\r
S-0211,BS-07,2026-01-28,120,2.13,34.164,22.3,heavy swell\r
S-0212,SA-05,2026-01-28,50,3.39,34.074,5.2,dense surface swarm\r
S-0213,BS-06,2026-01-29,30,1.98,33.960,21.1,penguins feeding at surface\r
S-0214,BS-08,2026-01-29,150,1.69,34.174,30.6,salp-heavy tow\r
S-0215,BS-04,2026-01-30,200,1.63,33.953,24.8,"fog, short tow"\r
S-0216,RS-01,2026-01-30,20,0.00,34.086,12.6,heavy swell\r
S-0217,SA-06,2026-01-30,150,2.88,33.928,9.9,\r
S-0218,BS-02,2026-01-31,40,1.54,34.114,39.9,whale sighting\r
S-0219,BS-05,2026-01-31,120,1.67,34.040,32.9,"fog, short tow"\r
S-0220,WS-03,2026-01-31,20,0.02,34.180,37.0,\r
S-0221,WS-07,2026-01-31,20,-0.31,34.130,38.2,whale sighting\r
S-0222,SA-04,2026-02-01,120,2.12,34.210,21.1,salp-heavy tow\r
S-0223,RS-04,2026-02-02,30,-1.36,34.122,68.3,\r
S-0224,SA-08,2026-02-02,60,2.45,34.155,28.1,penguins feeding at surface\r
S-0225,RS-03,2026-02-03,120,-0.69,34.189,42.7,\r
S-0226,WS-01,2026-02-03,80,-0.28,34.268,49.4,\r
S-0227,BS-01,2026-02-04,120,1.29,34.220,37.5,"fog, short tow"\r
S-0228,RS-02,2026-02-04,20,-0.61,34.139,35.1,\r
S-0229,RS-06,2026-02-04,50,-0.95,34.208,47.1,\r
S-0230,SA-09,2026-02-05,20,1.73,34.260,29.0,"fog, short tow"\r
S-0231,BS-07,2026-02-06,100,0.86,34.276,28.5,\r
S-0232,SA-01,2026-02-07,60,1.96,34.307,33.8,\r
S-0233,SA-03,2026-02-07,50,2.20,34.245,29.9,\r
S-0234,SA-07,2026-02-07,120,1.81,34.335,45.8,\r
S-0235,WS-05,2026-02-07,30,-0.39,34.066,84.6,\r
S-0236,WS-06,2026-02-07,200,-0.26,34.165,83.8,\r
S-0237,BS-08,2026-02-08,30,1.42,34.168,27.2,"fog, short tow"\r
S-0238,BS-02,2026-02-09,40,0.86,34.376,67.2,dense surface swarm\r
S-0239,BS-03,2026-02-09,40,0.50,34.317,52.7,\r
S-0240,BS-04,2026-02-09,200,0.36,34.078,58.9,whale sighting\r
S-0241,RS-05,2026-02-09,50,-0.98,34.229,49.4,\r
S-0242,WS-02,2026-02-09,30,-0.38,34.160,72.6,penguins feeding at surface\r
S-0243,WS-04,2026-02-09,150,-0.09,34.171,30.4,salp-heavy tow\r
S-0244,SA-02,2026-02-10,40,2.39,34.281,15.7,\r
S-0245,SA-06,2026-02-10,60,2.08,34.274,28.9,dense surface swarm\r
S-0246,WS-01,2026-02-11,120,-1.10,34.400,112.2,\r
S-0247,BS-05,2026-02-12,200,0.91,34.098,57.1,penguins feeding at surface\r
S-0248,RS-01,2026-02-13,50,-1.35,34.445,61.9,\r
S-0249,SA-05,2026-02-13,150,2.36,34.175,26.9,\r
S-0250,SA-09,2026-02-13,200,1.61,34.142,38.8,\r
S-0251,WS-03,2026-02-13,100,-1.26,34.300,102.7,whale sighting\r
S-0252,WS-07,2026-02-13,60,-0.75,n/a,71.1,\r
S-0253,RS-03,2026-02-14,30,-0.69,34.199,33.4,ice edge nearby\r
S-0254,BS-01,2026-02-15,80,0.70,34.255,41.2,\r
S-0255,BS-06,2026-02-15,100,0.90,34.258,51.4,\r
S-0256,RS-06,2026-02-16,120,-1.40,34.151,51.2,whale sighting\r
S-0257,SA-04,2026-02-16,80,2.04,34.165,30.3,penguins feeding at surface\r
S-0258,RS-04,2026-02-17,20,-0.91,34.139,41.0,ice edge nearby\r
S-0259,SA-08,2026-02-17,50,1.54,34.169,17.7,penguins feeding at surface\r
S-0260,SA-01,2026-02-18,100,2.35,34.231,23.3,\r
S-0261,SA-02,2026-02-18,150,1.87,34.325,36.9,\r
S-0262,WS-06,2026-02-19,60,-0.15,34.260,80.9,\r
S-0263,RS-05,2026-02-20,60,-0.90,34.207,48.8,dense surface swarm\r
S-0264,SA-03,2026-02-20,120,1.77,34.165,34.1,\r
S-0265,RS-02,2026-02-21,80,-1.26,34.194,36.5,salp-heavy tow\r
S-0266,SA-07,2026-02-21,80,1.92,34.278,33.0,heavy swell\r
S-0267,WS-03,2026-02-21,40,-0.16,34.302,53.6,dense surface swarm\r
S-0268,WS-04,2026-02-21,80,-0.31,34.224,103.9,"fog, short tow"\r
S-0269,BS-07,2026-02-22,150,0.29,34.285,82.2,\r
S-0270,BS-08,2026-02-22,30,1.64,33.993,30.7,"fog, short tow"\r
S-0271,SA-05,2026-02-22,50,2.47,34.058,18.8,\r
S-0272,WS-07,2026-02-23,200,-0.04,34.157,30.4,\r
S-0273,BS-05,2026-02-24,60,0.30,34.317,70.7,penguins feeding at surface\r
S-0274,RS-04,2026-02-24,120,-0.81,34.041,29.4,"fog, short tow"\r
S-0275,SA-06,2026-02-24,120,2.21,34.144,26.5,\r
S-0276,SA-09,2026-02-24,40,1.35,34.220,41.0,penguins feeding at surface\r
S-0277,WS-05,2026-02-24,200,-0.97,34.238,59.7,ice edge nearby\r
S-0278,BS-02,2026-02-25,30,0.43,34.248,43.9,\r
S-0279,BS-03,2026-02-25,30,1.12,34.170,40.8,\r
S-0280,BS-04,2026-02-25,120,0.17,34.188,64.6,\r
S-0281,RS-01,2026-02-25,50,-1.08,34.167,26.9,\r
S-0282,WS-01,2026-02-25,60,-0.38,34.307,71.5,penguins feeding at surface\r
S-0283,WS-02,2026-02-25,120,-0.67,34.259,58.1,salp-heavy tow\r
S-0284,BS-06,2026-02-27,150,1.43,34.313,32.1,"fog, short tow"\r
S-0285,RS-02,2026-03-01,150,-1.21,34.245,64.7,\r
S-0286,RS-03,2026-03-01,60,-0.05,34.079,19.5,whale sighting\r
S-0287,SA-04,2026-03-01,200,1.70,34.243,32.3,penguins feeding at surface\r
S-0288,BS-01,2026-03-02,200,0.44,34.291,59.7,\r
S-0289,SA-01,2026-03-02,100,2.12,34.213,19.0,\r
S-0290,SA-08,2026-03-02,80,1.38,34.297,33.6,penguins feeding at surface\r
S-0291,SA-03,2026-03-03,200,2.63,34.058,14.5,penguins feeding at surface\r
S-0292,SA-07,2026-03-03,80,1.65,34.299,33.7,\r
S-0293,WS-06,2026-03-04,40,-0.07,34.062,31.6,\r
S-0294,BS-07,2026-03-05,60,1.02,34.273,36.1,\r
S-0295,BS-08,2026-03-05,40,1.87,34.141,12.6,penguins feeding at surface\r
S-0296,RS-06,2026-03-05,100,-1.15,34.192,46.0,"fog, short tow"\r
S-0297,WS-03,2026-03-05,50,-0.44,34.281,44.5,ice edge nearby\r
S-0298,BS-03,2026-03-06,150,1.10,34.113,63.7,ice edge nearby\r
S-0299,SA-02,2026-03-06,120,2.32,34.138,26.3,\r
S-0300,RS-05,2026-03-07,200,-0.91,34.367,42.0,\r
S-0301,WS-02,2026-03-07,200,-0.47,34.343,37.2,\r
S-0302,WS-04,2026-03-07,40,-0.41,34.216,44.8,\r
S-0303,BS-05,2026-03-08,80,1.22,34.183,44.1,salp-heavy tow\r
S-0304,BS-06,2026-03-08,80,0.97,34.177,50.1,\r
S-0305,SA-05,2026-03-08,30,1.76,34.361,18.0,\r
S-0306,SA-06,2026-03-08,20,2.24,34.115,11.7,\r
S-0307,WS-05,2026-03-09,100,-0.91,34.266,51.9,heavy swell\r
S-0308,BS-02,2026-03-10,150,0.19,34.298,38.2,penguins feeding at surface\r
S-0309,BS-04,2026-03-10,20,0.18,34.109,68.9,salp-heavy tow\r
S-0310,BS-01,2026-03-11,30,0.67,34.195,35.0,\r
S-0311,RS-01,2026-03-12,40,-0.78,34.148,33.9,ice edge nearby\r
S-0312,RS-03,2026-03-12,120,-1.28,34.251,48.2,\r
S-0313,RS-04,2026-03-12,80,-0.78,34.253,28.5,\r
S-0314,SA-09,2026-03-13,120,1.60,34.350,22.8,\r
S-0315,WS-01,2026-03-13,80,-0.75,34.160,66.9,\r
S-0316,WS-07,2026-03-13,100,-0.86,34.307,52.1,\r
S-0317,SA-01,2026-03-14,40,1.87,34.184,31.2,heavy swell\r
S-0318,SA-02,2026-03-15,50,1.84,34.300,19.1,\r
S-0319,SA-04,2026-03-15,20,2.02,34.188,20.1,ice edge nearby\r
S-0320,WS-06,2026-03-15,50,-0.51,34.313,50.7,\r
S-0321,RS-06,2026-03-16,150,-1.14,34.209,32.6,"fog, short tow"\r
S-0322,BS-07,2026-03-17,20,0.64,34.147,35.5,ice edge nearby\r
S-0323,BS-08,2026-03-17,100,0.95,34.246,26.1,\r
S-0324,RS-05,2026-03-17,50,-0.53,34.186,16.7,\r
S-0325,SA-03,2026-03-17,60,1.79,34.257,23.3,heavy swell\r
S-0326,SA-08,2026-03-17,150,1.39,34.242,27.4,\r
S-0327,WS-04,2026-03-17,20,-0.73,34.271,55.6,heavy swell\r
S-0328,RS-02,2026-03-18,20,-1.16,34.266,33.9,\r
S-0329,WS-02,2026-03-18,40,0.38,34.059,18.9,dense surface swarm\r
S-0330,WS-05,2026-03-18,120,-0.78,34.172,43.6,salp-heavy tow\r
S-0331,BS-03,2026-03-19,30,1.14,34.203,27.1,\r
S-0332,SA-07,2026-03-19,150,1.47,34.286,9.9,ice edge nearby\r
S-0333,BS-02,2026-03-20,100,0.02,34.390,41.1,dense surface swarm\r
S-0334,BS-04,2026-03-20,40,0.35,34.164,41.2,\r
S-0335,SA-05,2026-03-20,60,1.57,34.354,21.3,\r
S-0336,WS-03,2026-03-20,40,-0.66,34.226,51.7,\r
S-0337,BS-06,2026-03-21,-35,1.02,34.204,22.5,\r
S-0338,RS-04,2026-03-21,50,-1.20,34.279,19.3,\r
S-0339,SA-06,2026-03-21,40,2.07,34.323,23.0,\r
S-0340,WS-01,2026-03-21,20,-0.72,34.239,39.3,\r
S-0341,BS-05,2026-03-22,200,0.71,34.129,41.2,\r
S-0342,SA-09,2026-03-23,50,1.34,34.192,55.3,dense surface swarm\r
S-0343,SA-04,2026-03-24,40,1.58,34.266,25.3,whale sighting\r
S-0344,WS-07,2026-03-24,200,-0.91,34.287,38.6,\r
S-0345,RS-03,2026-03-25,30,-0.83,34.233,21.8,penguins feeding at surface\r
S-0346,RS-01,2026-03-26,30,-1.38,34.263,24.9,\r
S-0347,RS-06,2026-03-26,40,-0.87,34.208,16.6,heavy swell\r
S-0348,BS-01,2026-03-27,60,0.87,34.128,35.2,\r
S-0349,SA-08,2026-03-27,150,1.72,34.352,29.2,\r
S-0350,BS-07,2026-03-28,30,0.39,34.266,51.1,whale sighting\r
S-0351,RS-02,2026-03-29,30,-1.08,34.281,29.3,\r
S-0352,WS-04,2026-03-29,20,-0.26,34.196,23.3,whale sighting\r
S-0353,WS-06,2026-03-29,200,-0.18,34.131,20.5,\r
S-0354,SA-01,2026-03-30,80,1.69,34.156,19.6,\r
S-0355,BS-08,2026-03-31,150,0.45,34.303,23.9,\r
S-0356,RS-05,2026-03-31,40,-0.33,34.232,11.3,\r
S-0357,SA-02,2026-03-31,150,1.56,34.341,34.4,\r
S-0358,SA-03,2026-03-31,80,1.84,34.065,23.8,\r
S-0359,SA-07,2026-03-31,200,1.82,34.209,9.9,\r
S-0360,WS-05,2026-03-31,50,-1.15,34.180,43.0,\r
`}),t=Object.assign({});export{t as binary,e as text};