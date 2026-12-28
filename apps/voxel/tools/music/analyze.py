"""
Checks of a shipped song file (opus), by measurement: nobody listens, so the numbers stand in for ears.

    python3 apps/voxel/tools/music/analyze.py apps/voxel/public/audio/music/meadow/morning-fields.opus
    python3 apps/voxel/tools/music/analyze.py --all          # every song under public/audio/music

It decodes the opus the way the game does (48 kHz) and reports: duration, size, integrated loudness (LUFS, ITU BS.1770 gated),
sample and true peak, the loop seam (the jump between the last sample and the first, as a multiple of the normal jump), the longest
silence, and the energy per frequency band. Exit code 1 when a FAIL line printed. The spec of the checks is in README.md.
"""
import json
import subprocess
import sys
from pathlib import Path

import einx
import fire
import numpy as np
import pyloudnorm
from scipy.signal import resample_poly, welch

SAMPLE_RATE = 48000  # the rate the file is decoded at (opus always plays at 48 kHz)
MUSIC_DIR = Path(__file__).resolve().parents[2] / "public" / "audio" / "music"

# The checks. Each limit has its reason next to it.
TARGET_LUFS = -18.0  # the loudness every song is rendered to (owner brief 287), so the songs sit at one level
LUFS_TOLERANCE = 1.5  # LU either side: opus coding and a peak-limited render move the loudness a little
PEAK_CEILING_DB = -1.0  # the owner's ceiling; measured as true peak (4x oversampled), since a player's resampler sees the inter-sample peaks
MIN_SECONDS, MAX_SECONDS = 30.0, 240.0  # owner brief 287: songs are 2 to 4 minutes; the sung songs that gnome performers sing (music295, R247) are 40 to 90 s
SILENCE_DB = -60.0  # a 100 ms window quieter than this is silence
MAX_SILENCE_SECONDS = 2.0  # a loop with more dead air than this stops sounding like music playing
SEAM_RATIO_LIMIT = 2.0  # a jump at the seam this many times the file's own p99.9 sample-to-sample jump is a click
SILENCE_WINDOW = 0.1  # seconds per loudness window for the silence check
OVERSAMPLE = 4  # true peak estimate factor (BS.1770 Annex 2 uses 4)
BANDS = [("sub 20-60", 20, 60), ("bass 60-250", 60, 250), ("low-mid 250-500", 250, 500), ("mid 500-2k", 500, 2000), ("high-mid 2k-6k", 2000, 6000), ("air 6k-20k", 6000, 20000)]


def db(x):
    """
    Pure function. Amplitude (or power ratio when squared first) to decibels, -inf for zero.

    Examples:
        >>> round(db(0.5), 2)
        -6.02
        >>> db(0.0)
        -inf
    """
    return float(20 * np.log10(x)) if x > 0 else float("-inf")


def seam_ratio(x):
    """
    Pure function. How rough the loop seam is: the jump from the last sample to the first, divided by the 99.9th percentile of the jumps
    between neighbouring samples in the whole file. About 1 or below is a continuous waveform; far above is a click. (The first difference,
    not the second: the opus coder leaves about -50 dBFS of noise at the file edges, which a second difference would count as a click.)

    Args:
        x: (T, C) float samples

    Returns:
        float

    Examples:
        >>> t = np.arange(48000) / 48000
        >>> sine = np.sin(2 * np.pi * 440 * t)[:, None]  # 440 Hz for exactly 1 s: 440 whole cycles, so the loop is continuous
        >>> seam_ratio(sine) <= 1
        True
        >>> seam_ratio(sine[:47990]) > 3  # cut mid-cycle: the wave jumps at the seam
        True
    """
    jump = np.abs(x[0] - x[-1])  # (C,)
    typical = np.percentile(np.abs(np.diff(x, axis=0)), 99.9, axis=0)  # (C,)
    return float(np.max(jump / np.maximum(typical, 1e-9)))


def longest_silence(x, sample_rate=SAMPLE_RATE, window=SILENCE_WINDOW, threshold_db=SILENCE_DB):
    """
    Pure function. The longest run of silent windows, in seconds (a window is silent when its RMS over all channels is below the threshold).

    Args:
        x: (T, C) float samples

    Examples:
        >>> sound = np.random.default_rng(0).uniform(-0.5, 0.5, (48000, 2))
        >>> longest_silence(np.concatenate([sound, np.zeros((24000, 2)), sound]))
        0.5
        >>> longest_silence(sound)
        0.0
    """
    size = int(window * sample_rate)
    frames = x[: len(x) // size * size].reshape(-1, size, x.shape[1])  # (windows, size, C)
    rms = np.sqrt(einx.mean("w [s c]", frames ** 2))  # (windows,)
    run = best = 0
    for quiet in rms < 10 ** (threshold_db / 20):
        run = run + 1 if quiet else 0
        best = max(best, run)
    return round(best * window, 3)


def band_levels(x, sample_rate=SAMPLE_RATE):
    """
    Pure function. Energy per frequency band in dB relative to the loudest band (0 dB is the loudest).

    Args:
        x: (T, C) float samples

    Returns:
        dict: band name to dB

    Examples:
        >>> t = np.arange(48000) / 48000
        >>> levels = band_levels(np.sin(2 * np.pi * 1000 * t)[:, None])
        >>> max(levels, key=levels.get)
        'mid 500-2k'
    """
    mono = einx.mean("t [c]", x)
    freqs, power = welch(mono, sample_rate, nperseg=8192)
    energy = {name: float(power[(freqs >= lo) & (freqs < hi)].sum()) for name, lo, hi in BANDS}
    top = max(energy.values())
    return {name: round(10 * np.log10(max(e, 1e-20) / top), 1) for name, e in energy.items()}


def decode(path):
    """
    Query. The samples of an audio file as the game hears them: 48 kHz float, the file's own channel count (ffmpeg decodes it).

    Returns:
        (T, C) float32 array
    """
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0", str(path)], capture_output=True, text=True, check=True)
    channels = int(probe.stdout.strip())
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(SAMPLE_RATE), "-ac", str(channels), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels)


def measure(x, bytes_on_disk=0):
    """
    Pure function. Every number of the report for decoded samples.

    Args:
        x: (T, C) float samples
        bytes_on_disk: size of the file

    Returns:
        dict: seconds, channels, kilobytes, lufs, sample_peak_db, true_peak_db, seam_ratio, longest_silence_s, bands

    Examples:
        >>> t = np.arange(10 * 48000) / 48000
        >>> m = measure((0.1 * np.sin(2 * np.pi * 440 * t))[:, None])
        >>> m["seconds"], round(m["sample_peak_db"], 1)
        (10.0, -20.0)
    """
    meter = pyloudnorm.Meter(SAMPLE_RATE)
    oversampled = resample_poly(x, OVERSAMPLE, 1, axis=0)
    return {
        "seconds": round(len(x) / SAMPLE_RATE, 2), "channels": x.shape[1], "kilobytes": round(bytes_on_disk / 1024),
        "lufs": round(float(meter.integrated_loudness(x.astype(np.float64))), 2),
        "sample_peak_db": round(db(float(np.abs(x).max())), 2), "true_peak_db": round(db(float(np.abs(oversampled).max())), 2),
        "seam_ratio": round(seam_ratio(x), 2), "longest_silence_s": longest_silence(x), "bands": band_levels(x),
    }


def verdicts(m, target_lufs=TARGET_LUFS):
    """
    Pure function. The pass and fail lines for a measurement.

    Args:
        m: result of `measure`

    Returns:
        list of (ok, text)

    Examples:
        >>> good = {"seconds": 150, "lufs": -18.2, "true_peak_db": -2.0, "seam_ratio": 0.8, "longest_silence_s": 0.2}
        >>> [ok for ok, _ in verdicts(good)]
        [True, True, True, True, True]
        >>> [ok for ok, _ in verdicts({**good, "true_peak_db": -0.2, "seconds": 60})]
        [False, True, False, True, True]
    """
    return [
        (MIN_SECONDS <= m["seconds"] <= MAX_SECONDS, f"duration {m['seconds']} s (want {MIN_SECONDS:.0f} to {MAX_SECONDS:.0f})"),
        (abs(m["lufs"] - target_lufs) <= LUFS_TOLERANCE, f"loudness {m['lufs']} LUFS (want {target_lufs} +- {LUFS_TOLERANCE})"),
        (m["true_peak_db"] <= PEAK_CEILING_DB, f"true peak {m['true_peak_db']} dBFS (want at most {PEAK_CEILING_DB})"),
        (m["seam_ratio"] <= SEAM_RATIO_LIMIT, f"loop seam jump {m['seam_ratio']}x the normal sample-to-sample jump (want at most {SEAM_RATIO_LIMIT}x)"),
        (m["longest_silence_s"] <= MAX_SILENCE_SECONDS, f"longest silence {m['longest_silence_s']} s (want at most {MAX_SILENCE_SECONDS})"),
    ]


def report(path, target_lufs=TARGET_LUFS):
    """
    Command. Measures one file, prints the report, returns the measurement with its failures.

    Args:
        path: an opus (or any audio) file

    Returns:
        dict: the measure() numbers plus "failures" (list of strings)
    """
    path = Path(path)
    m = measure(decode(path), path.stat().st_size)
    print(f"{path.name}: {m['seconds']} s, {m['channels']} ch, {m['kilobytes']} kB, {m['lufs']} LUFS, true peak {m['true_peak_db']} dBFS (sample {m['sample_peak_db']}), seam {m['seam_ratio']}x, silence {m['longest_silence_s']} s")
    print("  bands (dB below loudest): " + ", ".join(f"{name} {level}" for name, level in m["bands"].items()))
    failures = [text for ok, text in verdicts(m, target_lufs) if not ok]
    for text in failures:
        print(f"  FAIL {text}")
    return {**m, "failures": failures}


def main(*files, all=False, json_out=None, target_lufs=TARGET_LUFS):
    """
    Command. Reports on the given files (or every song with --all); exit code 1 when any check failed. `--json_out=PATH` also writes the numbers.
    """
    paths = sorted(MUSIC_DIR.glob("*/*.opus")) if all else [Path(f) for f in files]
    if not paths:
        raise SystemExit("analyze.py: no files (give paths, or --all)")
    results = {str(p): report(p, target_lufs) for p in paths}
    if json_out:
        Path(json_out).write_text(json.dumps(results, indent=1))
    bad = [p for p, r in results.items() if r["failures"]]
    print(f"{len(paths) - len(bad)} of {len(paths)} files pass")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    fire.Fire(main)
