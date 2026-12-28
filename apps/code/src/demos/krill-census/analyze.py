"""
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
    return f"\x1b[{STYLES[style]}m{text}\x1b[0m"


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
    return "\n".join("| " + " | ".join(line) + " |" for line in lines)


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
    dropped_rows = [[d["survey_id"], str(d["line"]), d["reason"], f"`{d['detail']}`"] for d in c["dropped"]]
    return "\n".join([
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
    json_path.write_text(json.dumps(rounded(summary), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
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
