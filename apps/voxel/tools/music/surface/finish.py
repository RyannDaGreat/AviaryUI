"""
Finish a rendered song: wrap the reverb tail onto the head (a loop with no seam), normalise loudness, limit the peak,
encode Opus, and print an analysis (loudness, peak, seam, spectrum balance, silence, duration) of the DECODED Opus file.

Usage (also called by render.cjs):
    python3 finish.py <rendered.wav> <out.opus> --seconds=<song length in seconds> [--lufs=-18] [--peak_db=-1.5] [--kbps=56]
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import fire
import numpy as np
import pyloudnorm
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, resample_poly, sosfilt

LIMITER_LOOKAHEAD_SECONDS = 0.005  # a 5 ms look-ahead limiter: short enough to be inaudible on music, long enough to avoid clicks
BANDS_HZ = [(20, 120), (120, 500), (500, 2000), (2000, 6000), (6000, 16000)]
SILENCE_DB = -60  # a window quieter than this counts as silence
SILENCE_WINDOW_SECONDS = 0.05
TRUE_PEAK_OVERSAMPLE = 4  # the BS.1770 true-peak estimate uses 4x oversampling


def read_wav(path):
    """Command-free reader. Returns (samples (N, 2) float32 in [-1, 1], sample rate)."""
    rate, data = wavfile.read(path)
    if data.dtype == np.int16:
        data = data.astype(np.float32) / 32768
    return data.astype(np.float32), rate


def wrap_tail(samples, loop_frames):
    """
    Pure function. (N, 2) rendered song + tail -> (loop_frames, 2): the part after loop_frames is added onto the start,
    so the last note's reverb decay and release sound under bar 1, exactly as in a continuous loop.
    """
    if len(samples) < loop_frames:
        raise ValueError(f"render has {len(samples)} frames, song needs {loop_frames}")
    out = samples[:loop_frames].copy()
    tail = samples[loop_frames:loop_frames + loop_frames]
    out[:len(tail)] += tail
    return out


def limit_peak(samples, ceiling, rate):
    """
    Pure function. Look-ahead limiter (circular, so the loop point stays smooth): (N, 2) -> (N, 2) with |x| <= ceiling.
    """
    window = max(1, int(LIMITER_LOOKAHEAD_SECONDS * rate))
    envelope = np.abs(samples).max(axis=1)
    need = np.minimum(1.0, ceiling / np.maximum(envelope, 1e-9))
    gain = minimum_filter1d(need, size=2 * window + 1, mode="wrap")
    gain = uniform_filter1d(gain, size=window, mode="wrap")
    gain = np.minimum(gain, need)
    return samples * gain[:, None]


def integrated_lufs(samples, rate):
    """Pure function. Integrated loudness (LUFS, BS.1770) of (N, 2) samples."""
    return pyloudnorm.Meter(rate).integrated_loudness(samples.astype(np.float64))


def true_peak_db(samples):
    """Pure function. True peak in dBFS (4x oversampled) of (N, 2) samples."""
    over = resample_poly(samples, TRUE_PEAK_OVERSAMPLE, 1, axis=0)
    return float(20 * np.log10(np.abs(over).max() + 1e-12))


def seam_report(samples):
    """
    Pure function. How big the jump from the last sample to the first is, against the file's own sample-to-sample steps.
    ratio <= 1 means the seam is no bigger than the 99th percentile of ordinary steps (inaudible).
    """
    steps = np.abs(np.diff(samples, axis=0)).max(axis=1)
    jump = np.abs(samples[0] - samples[-1]).max()
    p99 = float(np.percentile(steps, 99))
    return {"jump": float(jump), "step_p99": p99, "ratio": float(jump / max(p99, 1e-9)), "max_step": float(steps.max())}


def band_balance(samples, rate):
    """Pure function. Share of energy per band (dB relative to the loudest band) for the mono mix."""
    mono = samples.mean(axis=1)
    energies = []
    for low, high in BANDS_HZ:
        sos = butter(4, [low, min(high, rate / 2 - 1)], btype="band", fs=rate, output="sos")
        energies.append(float(np.mean(sosfilt(sos, mono) ** 2)))
    top = max(energies)
    return {f"{low}-{high}Hz": round(float(10 * np.log10(e / top + 1e-12)), 1) for (low, high), e in zip(BANDS_HZ, energies)}


def longest_silence(samples, rate):
    """Pure function. Longest run (seconds) of windows quieter than SILENCE_DB."""
    window = int(SILENCE_WINDOW_SECONDS * rate)
    count = len(samples) // window
    rms = np.sqrt((samples[:count * window].mean(axis=1).reshape(count, window) ** 2).mean(axis=1))
    quiet = 20 * np.log10(rms + 1e-12) < SILENCE_DB
    longest = run = 0
    for flag in quiet:
        run = run + 1 if flag else 0
        longest = max(longest, run)
    return float(longest * SILENCE_WINDOW_SECONDS)


def encode_opus(samples, rate, out_path, kbps):
    """Command. Write an Opus file (VBR, music mode) from float samples via ffmpeg."""
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "mix.wav"
        wavfile.write(wav, rate, samples.astype(np.float32))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-c:a", "libopus", "-b:a", f"{kbps}k", "-application", "audio", str(out_path)], check=True)


def decode_opus(path, rate):
    """Command. Decode an Opus file to (N, 2) float32 at `rate` via ffmpeg."""
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "decoded.wav"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "2", "-ar", str(rate), "-c:a", "pcm_f32le", str(wav)], check=True)
        rate_out, data = wavfile.read(wav)
        return data.astype(np.float32), rate_out


def finish(wav, out, seconds, lufs=-18.0, peak_db=-1.5, kbps=56):
    """Command. Run the whole finish for one song and print the analysis as JSON. `lufs` is the target integrated loudness."""
    samples, rate = read_wav(wav)
    loop_frames = round(seconds * rate)
    looped = wrap_tail(samples, loop_frames)
    gain_db = lufs - integrated_lufs(looped, rate)
    looped = limit_peak(looped * 10 ** (gain_db / 20), 10 ** (peak_db / 20), rate)
    gain_db += lufs - integrated_lufs(looped, rate)  # the limiter took a little loudness: one correction pass
    looped = limit_peak(wrap_tail(samples, loop_frames) * 10 ** (gain_db / 20), 10 ** (peak_db / 20), rate)
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    encode_opus(looped, rate, out, kbps)
    decoded, decoded_rate = decode_opus(out, rate)
    report = {
        "file": str(out), "bytes": out.stat().st_size, "kbps": kbps, "seconds": round(len(decoded) / decoded_rate, 3), "gain_db": round(float(gain_db), 2),
        "lufs_wav": round(float(integrated_lufs(looped, rate)), 2), "lufs_opus": round(float(integrated_lufs(decoded, decoded_rate)), 2),
        "true_peak_db_opus": round(true_peak_db(decoded), 2), "seam_wav": seam_report(looped), "seam_opus": seam_report(decoded),
        "bands_db": band_balance(decoded, decoded_rate), "longest_silence_s": longest_silence(decoded, decoded_rate),
    }
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    fire.Fire(finish)
