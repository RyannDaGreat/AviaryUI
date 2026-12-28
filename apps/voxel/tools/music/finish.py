"""
Turns a Penguin Beats render (WAV, with a reverb tail after the song) into the shipped opus: makes the loop seamless, sets the loudness,
encodes, then runs the analysis (analyze.py) on the result. render.mjs calls it; it also runs alone to re-finish a WAV you already have:

    python3 apps/voxel/tools/music/finish.py WAV OUT.opus --tail=6 [--target_lufs=-18] [--mono] [--bitrate=96k]

The loop: Beats renders the song once and then lets the last notes ring out for `tail` seconds. For a loop, those ringing seconds
must sound under the first seconds of the song, so the tail is added onto the start and cut off the end. The file is then exactly
the song's length, and its last sample flows into its first.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

import einx
import fire
import numpy as np
import pyloudnorm
import soundfile
from scipy.signal import resample_poly

from analyze import PEAK_CEILING_DB, TARGET_LUFS, SAMPLE_RATE, db, report

ENCODE_PEAK_MARGIN_DB = 0.5  # opus coding overshoots the input peak by up to about this much, so the WAV is held this far under the ceiling


def wrap_tail(x, tail_frames):
    """
    Pure function. A render made loopable: the last `tail_frames` (the ringing tail after the song) are added onto the first `tail_frames`
    and removed from the end.

    Args:
        x: (T, C) float samples, song then tail
        tail_frames: length of the tail in frames

    Returns:
        (T - tail_frames, C) float samples

    Examples:
        >>> x = np.array([[1.0], [2.0], [3.0], [0.5], [0.25]])  # a 3 frame song and a 2 frame tail
        >>> wrap_tail(x, 2).tolist()
        [[1.5], [2.25], [3.0]]
    """
    song = len(x) - tail_frames
    if not 0 < tail_frames < song:
        raise ValueError(f"the tail ({tail_frames} frames) must be shorter than the song ({song} frames)")
    return np.concatenate([x[:tail_frames] + x[song:], x[tail_frames:song]])


def gain_for(x, target_lufs, peak_ceiling_db, sample_rate=SAMPLE_RATE):
    """
    Pure function. The linear gain that brings `x` to the target loudness, held back so the sample peak stays under the ceiling.

    Args:
        x: (T, C) float samples

    Returns:
        (gain, limited): `limited` is True when the peak, not the loudness target, set the gain

    Examples:
        >>> t = np.arange(10 * 48000) / 48000
        >>> x = (0.05 * np.sin(2 * np.pi * 440 * t))[:, None]
        >>> gain, limited = gain_for(x, -18.0, -1.0)
        >>> limited, round(float(pyloudnorm.Meter(48000).integrated_loudness(x * gain)), 1)
        (False, -18.0)
        >>> gain_for(x, -3.0, -1.0)[1]  # a very loud target cannot be reached without clipping
        True
    """
    loudness = pyloudnorm.Meter(sample_rate).integrated_loudness(x.astype(np.float64))
    wanted = 10 ** ((target_lufs - loudness) / 20)
    allowed = 10 ** (peak_ceiling_db / 20) / float(np.abs(x).max())
    return float(min(wanted, allowed)), bool(allowed < wanted)


def finish(wav, out, tail=6.0, target_lufs=TARGET_LUFS, mono=False, bitrate="96k"):
    """
    Command. Reads the render, makes the loop, sets the loudness, writes the opus (replacing it) and prints the analysis. Exits 1 when a check fails.

    Args:
        wav: the Beats render (song + tail), any sample rate
        out: the opus file to write
        tail: seconds of ringing tail at the end of the render (render.mjs --tail)
        target_lufs: integrated loudness to reach
        mono: write one channel (the mix of both): half the size, for songs with little stereo
        bitrate: opus bitrate for the whole file
    """
    x, rate = soundfile.read(wav, dtype="float32")  # (T, C)
    x = wrap_tail(x, round(tail * rate))
    if rate != SAMPLE_RATE:  # the browser renders at its own rate (44.1 or 48 kHz); the game plays opus at 48 kHz
        divisor = np.gcd(rate, SAMPLE_RATE)
        x, rate = resample_poly(x, SAMPLE_RATE // divisor, rate // divisor, axis=0).astype(np.float32), SAMPLE_RATE
    if mono:
        x = einx.mean("t [c] -> t 1", x)
    gain, limited = gain_for(x, target_lufs, PEAK_CEILING_DB - ENCODE_PEAK_MARGIN_DB)
    print(f"finish: gain {db(gain):+.2f} dB" + (" (held back by the peak ceiling: the mix is too peaky to reach the target loudness)" if limited else ""))
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        scaled = Path(folder) / "scaled.wav"
        soundfile.write(scaled, x * gain, rate, subtype="FLOAT")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(scaled), "-c:a", "libopus", "-b:a", bitrate, "-vbr", "on", "-application", "audio", "-ar", str(SAMPLE_RATE), "-ac", str(x.shape[1]), str(out)], check=True)
    result = report(out, target_lufs)
    sys.exit(1 if result["failures"] else 0)


if __name__ == "__main__":
    fire.Fire(finish)
