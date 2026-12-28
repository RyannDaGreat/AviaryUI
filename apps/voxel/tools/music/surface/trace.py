"""
Loudness trace and pitch-class profile of a finished song (WAV or Opus), the "does it have the shape and the key I wrote" check.

Usage:
    python3 trace.py <file> [--window=8]
Prints the short-term loudness (LUFS-ish, K-weighted mean square over `window` seconds) per window and the average chroma:
the 12 pitch classes (C..B) as dB relative to the strongest one, from the 100 Hz to 2 kHz range.
"""
import subprocess
import tempfile
from pathlib import Path

import fire
import numpy as np
import pyloudnorm
from scipy.io import wavfile

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
CHROMA_LOW_HZ, CHROMA_HIGH_HZ = 100, 2000
FRAME = 16384  # about 0.37 s at 44.1 kHz: resolves semitones from 100 Hz up (bin width 2.7 Hz)
A4_HZ = 440.0


def load(path):
    """Command. (N, 2) float32 samples and rate from a WAV or any file ffmpeg reads."""
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "in.wav"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "2", "-ar", "44100", "-c:a", "pcm_f32le", str(wav)], check=True)
        rate, data = wavfile.read(wav)
    return data.astype(np.float32), rate


def chroma(samples, rate):
    """Pure function. Mean pitch-class energy (12,) of a mono mix, 100 Hz to 2 kHz."""
    mono = samples.mean(axis=1)
    window = np.hanning(FRAME)
    freqs = np.fft.rfftfreq(FRAME, 1 / rate)
    keep = (freqs >= CHROMA_LOW_HZ) & (freqs <= CHROMA_HIGH_HZ)
    classes = (np.round(12 * np.log2(freqs[keep] / A4_HZ)).astype(int) + 9) % 12  # 9 = A is pitch class 9 above C
    total = np.zeros(12)
    for start in range(0, len(mono) - FRAME, FRAME):
        spectrum = np.abs(np.fft.rfft(mono[start:start + FRAME] * window)) ** 2
        total += np.bincount(classes, weights=spectrum[keep], minlength=12)
    return total


def trace(path, window=8):
    """Command. Print loudness per window and the chroma profile."""
    samples, rate = load(path)
    meter = pyloudnorm.Meter(rate)
    step = int(window * rate)
    print("loudness per window (LUFS):", [round(float(meter.integrated_loudness(samples[i:i + step].astype(np.float64))), 1) for i in range(0, len(samples) - step + 1, step)])
    energy = chroma(samples, rate)
    profile = 10 * np.log10(energy / energy.max() + 1e-12)
    print("chroma (dB re strongest):", {name: round(float(db), 1) for name, db in zip(NOTE_NAMES, profile)})


if __name__ == "__main__":
    fire.Fire(trace)
