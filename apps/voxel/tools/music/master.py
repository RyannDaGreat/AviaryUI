"""
Mixing and mastering of a composition (compose_render.mjs calls it): the stems of the instruments (and the sung stem) become one opus.

    python3 apps/voxel/tools/music/master.py PLAN.json [--target_lufs=-18]

The chain, in order, and why:
  1. per stem: a high-pass (rumble out), a family EQ (keys, strings, winds, bass, voice each get their own curve), a light compressor, the track level;
  2. pan (equal power) and a send to the ROOM: a convolution reverb whose impulse response is made here (hall, cave, open, chapel, chamber), so each place has its own space;
  3. the room's return is high-passed (a muddy low tail masks the bass) and added to the dry sum;
  4. tape: a slow wow and a faint flutter (a time warp of a few cents) and a soft tanh saturation, for warmth;
  5. the master: a gentle bus compressor, a limiter under the ceiling, then the loudness target (one level for all songs, like finish.py);
  6. the tail is cut where the room has died away, with a short fade; opus 96 kbps (48 kHz), and a numbers file for the listening page.
"""
import json
import subprocess
from pathlib import Path

import fire
import numpy as np
import pyloudnorm
import soundfile
from pedalboard import Compressor, Convolution, HighShelfFilter, HighpassFilter, Limiter, LowpassFilter, LowShelfFilter, Pedalboard, PeakFilter
from scipy.signal import butter, resample_poly, sosfilt

from analyze import PEAK_CEILING_DB, SAMPLE_RATE, TARGET_LUFS, band_levels, db, decode, measure, verdicts

ENCODE_PEAK_MARGIN_DB = 0.5  # opus coding overshoots the input peak by up to about this much (finish.py)
TAIL_FLOOR_DB = -70.0  # the tail is cut where the 100 ms RMS falls under this
TAIL_DECAY_DB = 60.0  # the usual RT60 definition of a reverberation time
TAIL_WINDOW = 0.1  # seconds per RMS window of the tail search
END_FADE = 0.8  # seconds of fade at the cut, so it cannot click
START_FADE = 0.02  # seconds of fade-in at the very start (a sample bank can start on a non-zero sample)
SHIPPED_BITRATE = "96k"  # as finish.py
SIDE_WIDTH = 1.08  # mid/side: the side signal is raised this much (a little wider than the sample bank's own stereo)
WOW_HZ, WOW_MS, FLUTTER_HZ, FLUTTER_MS = 0.35, 1.2, 6.0, 0.03  # tape: a slow drift of 4.6 cents peak and a 0.1 percent flutter
SATURATION_DRIVE = 1.4  # tanh drive of the tape stage: harmonics only on the loudest peaks
ROOM_RETURN_HIGHPASS_HZ = 200
TARGET_TILT = -8.0  # dB per octave: between a solo piano recording (about -9) and a pop master (about -4); the sample bank mixes come out around -12
TILT_OCTAVES, MAX_TILT_SHELF_DB, TILT_SHELF_HZ = 3.0, 6.0, 2500  # the shelf's gain per dB of tilt error (it acts over about 3 octaves), its limit, and its corner
PEAK_Q = 0.8  # width of the family EQ bells: broad, so they colour and do not ring
# Rooms: reverberation time of the low band (s), the factor of the high band's time (air absorbs highs), pre-delay (s), and the number of early reflections.
ROOMS = {
    "hall": {"rt60": 3.8, "high": 0.55, "predelay": 0.028, "early": 14},
    "cave": {"rt60": 5.6, "high": 0.35, "predelay": 0.045, "early": 22},
    "open": {"rt60": 1.3, "high": 0.8, "predelay": 0.012, "early": 6},
    "chapel": {"rt60": 6.2, "high": 0.5, "predelay": 0.035, "early": 18},
    "chamber": {"rt60": 1.9, "high": 0.6, "predelay": 0.015, "early": 10},
}
# Family curves per instrument: high-pass Hz, then (kind, Hz, gain dB) bells and shelves, then the compressor threshold dB (None: none), a level in dB.
FAMILIES = {
    "keys": (70, [("low", 200, -1.0), ("peak", 3500, 1.0)], -26, 0.0),
    "plucked": (80, [("peak", 250, -1.5), ("high", 6000, -1.0)], -26, 0.0),
    "strings": (110, [("peak", 300, -2.0), ("high", 6500, -2.5)], -28, 0.0),
    "winds": (150, [("peak", 500, -1.0), ("high", 8000, -1.5)], -26, 0.0),
    "brass": (120, [("peak", 800, -1.0), ("high", 6000, -2.0)], -24, 0.0),
    "pad": (130, [("peak", 400, -2.0), ("high", 5500, -3.0)], None, -1.0),
    "bass": (35, [("peak", 120, 1.0), ("high", 3000, -4.0)], -22, 0.0),
    "bells": (200, [("peak", 3000, -1.5), ("high", 9000, -2.0)], None, -2.0),
    "voice": (120, [("peak", 300, -1.5), ("peak", 3200, 2.0), ("high", 9000, -1.0)], -22, 0.0),
}
FAMILY_OF = {
    "piano": "keys", "bright-piano": "keys", "electric-piano": "keys", "celesta": "bells", "glockenspiel": "bells", "music-box": "bells", "vibraphone": "bells", "marimba": "plucked",
    "tubular-bells": "bells", "accordion": "winds", "harmonica": "winds", "nylon-guitar": "plucked", "steel-guitar": "plucked", "acoustic-bass": "bass", "fretless-bass": "bass",
    "violin": "strings", "viola": "strings", "cello": "strings", "contrabass": "bass", "pizzicato": "plucked", "harp": "plucked", "timpani": "bass", "strings": "strings",
    "slow-strings": "strings", "choir": "pad", "voice-oohs": "pad", "horn": "brass", "trumpet": "brass", "trombone": "brass", "oboe": "winds", "bassoon": "winds", "clarinet": "winds",
    "flute": "winds", "recorder": "winds", "pan-flute": "winds", "ocarina": "winds", "warm-pad": "pad", "bowed-pad": "pad", "halo-pad": "pad", "fiddle": "strings", "bagpipe": "winds",
    "steel-drums": "bells", "voice": "voice",
    "harpsichord": "plucked", "xylophone": "bells", "dulcimer": "plucked", "church-organ": "winds", "reed-organ": "winds", "tremolo-strings": "strings", "synth-strings": "strings", "brass-section": "brass", "english-horn": "winds", "piccolo": "winds", "blown-bottle": "winds", "shakuhachi": "winds", "whistle": "winds", "new-age-pad": "pad", "space-voice": "pad", "sweep-pad": "pad", "crystal": "bells", "atmosphere": "pad", "echo-drops": "bells", "sitar": "plucked", "banjo": "plucked", "shamisen": "plucked", "koto": "plucked", "kalimba": "bells",
}


def room_impulse(name, rate=SAMPLE_RATE, seed=1):
    """
    Pure function (seeded). A stereo impulse response of a room: pre-delay, early reflections, then a diffuse tail whose high band dies faster than its low band.

    Args:
        name: a key of ROOMS
        rate: sample rate
        seed: random seed (left and right use different noise: the width of the room)

    Returns:
        (T, 2) float32 impulse response, its energy normalised to 1

    Examples:
        >>> ir = room_impulse("open")
        >>> ir.shape[1], bool(len(ir) / SAMPLE_RATE > 1.3)
        (2, True)
        >>> bool(np.abs(room_impulse("hall")[: int(0.02 * SAMPLE_RATE)]).max() == 0)  # nothing before the pre-delay
        True
    """
    room = ROOMS[name]
    rng = np.random.default_rng(seed)
    length = int(rate * room["rt60"] * 1.15)
    t = np.arange(length) / rate
    ir = np.zeros((length, 2))
    low_sos, high_sos = butter(2, 1200, "lowpass", fs=rate, output="sos"), butter(2, 1200, "highpass", fs=rate, output="sos")
    for ch in range(2):
        noise = rng.standard_normal(length)
        low, high = sosfilt(low_sos, noise), sosfilt(high_sos, noise)
        decay = lambda rt: np.exp(-6.9078 * t / rt)  # -60 dB at t = rt
        ir[:, ch] = low * decay(room["rt60"]) + high * decay(room["rt60"] * room["high"]) * 0.7
        for _ in range(room["early"]):  # early reflections: sparse taps in the first 80 ms, fading with distance
            tap = int(rng.uniform(room["predelay"], 0.08) * rate)
            ir[tap, ch] += rng.choice([-1, 1]) * rng.uniform(0.3, 1.0) * 3.0 * np.exp(-tap / rate * 18)
    ir[: int(room["predelay"] * rate)] = 0
    ir /= np.sqrt((ir ** 2).sum() / 2)
    return ir.astype(np.float32)


FILTER_BLOCK = 0.01  # seconds per step of a moving filter: the cutoff changes every 10 ms (fast enough that a sweep is smooth, slow enough to stay cheap)
FILTER_Q_ORDER = 2  # a gentle 12 dB/octave low-pass, like an analogue synth filter or a felt damper
ECHO_FLOOR = 0.001  # the echo repeats stop when their level falls under -60 dB
ECHO_TONE_HZ = 3500  # each repeat is low-passed here: a tape echo loses its top on every pass
WOBBLE_DEPTH_MS_PER_UNIT = 3.0  # a track's `wobble` of 1 swings its pitch by about 3 ms of time warp (about 18 cents at 0.5 Hz): a worn cassette


def cutoff_curve(points, frames, bpm, rate=SAMPLE_RATE):
    """
    Pure function. A cutoff frequency for every FILTER_BLOCK of a stem from automation points [[beat, hz], ...] (sorted by beat): linear in log frequency between points,
    held before the first and after the last. A single number is a fixed cutoff.

    Args:
        points: a number (Hz) or a list of [beat, hz]
        frames: samples in the stem
        bpm: the song's tempo (beats to seconds)

    Returns:
        (blocks,) float array of Hz

    Examples:
        >>> cutoff_curve(800, 4800, 60).round().tolist()
        [800.0, 800.0, 800.0, 800.0, 800.0, 800.0, 800.0, 800.0, 800.0, 800.0]
        >>> c = cutoff_curve([[0, 400], [1, 1600]], 96000, 60)
        >>> int(round(c[0])), int(round(c[50])), int(round(c[-1]))
        (400, 800, 1600)
    """
    blocks = int(np.ceil(frames / (FILTER_BLOCK * rate)))
    if isinstance(points, (int, float)):
        return np.full(blocks, float(points))
    t = (np.arange(blocks) * FILTER_BLOCK) * bpm / 60
    beats = np.array([p[0] for p in points], float)
    logs = np.log(np.array([p[1] for p in points], float))
    return np.exp(np.interp(t, beats, logs))


def moving_lowpass(x, curve, rate=SAMPLE_RATE):
    """
    Pure function. A low-pass filter whose cutoff follows `curve` (one Hz value per FILTER_BLOCK), the filter state carried across blocks so a sweep does not click.

    Args:
        x: (T, 2) float samples
        curve: (blocks,) Hz

    Returns:
        (T, 2) float32

    Examples:
        >>> t = np.arange(48000) / 48000
        >>> x = np.stack([np.sin(2 * np.pi * 5000 * t)] * 2, axis=1)
        >>> bool(np.abs(moving_lowpass(x, np.full(100, 500.0))[24000:]).max() < 0.05)  # 5 kHz under a 500 Hz low-pass is gone
        True
    """
    step = int(FILTER_BLOCK * rate)
    out = np.empty_like(x, dtype=np.float32)
    nyquist_safe = rate * 0.45
    zi = None
    for b, hz in enumerate(curve):
        a, e = b * step, min(len(x), (b + 1) * step)
        if a >= len(x):
            break
        sos = butter(FILTER_Q_ORDER, min(float(hz), nyquist_safe), "lowpass", fs=rate, output="sos")
        if zi is None:
            zi = np.zeros((sos.shape[0], 2, x.shape[1]))
        y, zi = sosfilt(sos, x[a:e], axis=0, zi=zi)
        out[a:e] = y
    return out


def echo(x, beats, feedback, bpm, rate=SAMPLE_RATE):
    """
    Pure function. A tempo-synced feedback echo (the wet signal only): repeats every `beats` beats, each `feedback` times the last and darker (ECHO_TONE_HZ), until under ECHO_FLOOR.
    Repeats alternate a little left and right (a ping-pong of 0.3), so the echo opens the stereo field.

    Args:
        x: (T, 2) float samples (the send)
        beats: delay time in beats (0.75 = a dotted eighth)
        feedback: 0 .. 0.95, the level of each repeat relative to the one before
        bpm: tempo

    Returns:
        (T, 2) float32, the same length (repeats past the end are dropped)

    Examples:
        >>> x = np.zeros((48000, 2)); x[0] = 1
        >>> y = echo(x, 1, 0.5, 120)  # half a second at 120 BPM
        >>> int(np.argmax(np.abs(y[:, 0]) > 0.1)), round(float(np.abs(y[24000]).sum()), 2) > 0
        (24000, True)
    """
    if not 0 <= feedback < 0.95:
        raise ValueError(f"echo feedback {feedback} is not in [0, 0.95) (1 or more would never die away)")
    delay = int(round(beats * 60 / bpm * rate))
    out = np.zeros_like(x, dtype=np.float32)
    tone = butter(1, ECHO_TONE_HZ, "lowpass", fs=rate, output="sos")
    repeat, level, k = x.astype(np.float32), 1.0, 0
    while level > ECHO_FLOOR and (k + 1) * delay < len(x):
        k += 1
        repeat = sosfilt(tone, repeat, axis=0).astype(np.float32)
        shifted = np.zeros_like(repeat)
        shifted[k * delay:] = repeat[: len(x) - k * delay]
        side = 0.3 if k % 2 else -0.3
        out += shifted * level * np.array([1 - side, 1 + side], np.float32)
        level *= feedback
    return out


def wobble(x, depth, rate=SAMPLE_RATE):
    """
    Pure function. A slow, uneven pitch drift for one stem (a worn tape or a detuned old keyboard): the signal read at a time that wanders by `depth` x WOBBLE_DEPTH_MS_PER_UNIT ms
    (two slow sines, 0.5 and 0.21 Hz). The master's tape stage still adds its own small wow to the whole mix.

    Args:
        x: (T, 2) float samples
        depth: 0 .. about 1

    Returns:
        (T, 2) float32

    Examples:
        >>> wobble(np.zeros((10, 2)), 0.5).shape
        (10, 2)
    """
    n = len(x)
    t = np.arange(n) / rate
    warp = depth * WOBBLE_DEPTH_MS_PER_UNIT / 1000 * rate * (0.7 * np.sin(2 * np.pi * 0.5 * t) + 0.3 * np.sin(2 * np.pi * 0.21 * t + 1.3))
    read = np.clip(np.arange(n) + warp, 0, n - 1)
    return np.stack([np.interp(read, np.arange(n), x[:, c]) for c in range(x.shape[1])], axis=1).astype(np.float32)


def equal_power_pan(x, pan):
    """
    Pure function. A stereo signal panned: pan -1 is the left channel's signal only, 0 is both at -3 dB each (equal power), 1 the right. A stereo input keeps its own width.

    Args:
        x: (T, 2) float samples
        pan: -1 .. 1

    Returns:
        (T, 2)

    Examples:
        >>> x = np.ones((4, 2))
        >>> equal_power_pan(x, -1.0).round(3).tolist()[0]
        [1.414, 0.0]
        >>> equal_power_pan(x, 0.0).round(3).tolist()[0]
        [1.0, 1.0]
    """
    angle = (pan + 1) * np.pi / 4
    return x * np.array([np.cos(angle), np.sin(angle)]) * np.sqrt(2)


def tape(x, rate=SAMPLE_RATE):
    """
    Pure function. Tape warmth: a slow wow and a faint flutter (the signal read at a slowly wandering time) and a soft tanh saturation.

    Args:
        x: (T, 2) float samples

    Returns:
        (T, 2) float samples, the same length

    Examples:
        >>> y = tape(np.zeros((100, 2)))
        >>> y.shape
        (100, 2)
    """
    n = len(x)
    t = np.arange(n) / rate
    warp = (WOW_MS * np.sin(2 * np.pi * WOW_HZ * t) + FLUTTER_MS * np.sin(2 * np.pi * FLUTTER_HZ * t)) / 1000 * rate
    read = np.clip(np.arange(n) + warp, 0, n - 1)
    warped = np.stack([np.interp(read, np.arange(n), x[:, c]) for c in range(x.shape[1])], axis=1)
    return np.tanh(warped * SATURATION_DRIVE) / SATURATION_DRIVE


def trim_tail(x, last_note_seconds, rate=SAMPLE_RATE):
    """
    Pure function. The mix cut where its tail has died away (the first 100 ms window after the last note under TAIL_FLOOR_DB), with a fade.

    Args:
        x: (T, 2) float samples
        last_note_seconds: where the last note ends

    Returns:
        (T', 2), T' <= T

    Examples:
        >>> x = np.concatenate([np.ones((48000, 2)), np.zeros((96000, 2))])
        >>> len(trim_tail(x, 1.0)) < len(x)
        True
    """
    window = int(TAIL_WINDOW * rate)
    start = int(last_note_seconds * rate)
    for at in range(start, len(x) - window, window):
        if db(float(np.sqrt((x[at: at + window] ** 2).mean()))) < TAIL_FLOOR_DB:
            x = x[: at + window]
            break
    fade = min(int(END_FADE * rate), len(x))
    x = x.copy()
    x[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return x


def tilt_to_target(x):
    """
    Pure function. The mix with its overall brightness brought toward TARGET_TILT (a high shelf; the spectral tilt is the slope in dB per octave of the power spectrum between 80 Hz and 10 kHz).
    The shelf is limited to MAX_TILT_SHELF_DB: more than that is a different sound, not a balance (a technical choice: beyond it the shelf's own phase shift and the noise of the sample bank's top end dominate).

    Args:
        x: (T, 2) float samples

    Returns:
        (T, 2) float samples
    """
    gain = float(np.clip((TARGET_TILT - spectral_tilt(x)) * TILT_OCTAVES, -MAX_TILT_SHELF_DB, MAX_TILT_SHELF_DB))
    print(f"master: spectral tilt {spectral_tilt(x):+.1f} dB/oct, target {TARGET_TILT:+.1f}: high shelf {gain:+.1f} dB")
    return Pedalboard([HighShelfFilter(TILT_SHELF_HZ, gain_db=gain)])(x.T, SAMPLE_RATE).T


def spectral_tilt(x):
    """
    Pure function. The slope (dB per octave) of the power spectrum of the mono mix between 80 Hz and 10 kHz: pink noise is -3, a dull recording -12, a bright pop master about -4.

    Args:
        x: (T, 2) float samples

    Returns:
        float
    """
    spectrum = np.abs(np.fft.rfft(x.mean(axis=1))) ** 2
    freq = np.fft.rfftfreq(len(x), 1 / SAMPLE_RATE)
    octave = (freq > 80) & (freq < 10000)
    return float(np.polyfit(np.log2(freq[octave]), 10 * np.log10(spectrum[octave] + 1e-20), 1)[0])


def stem_chain(instrument):
    """Pure function. The pedalboard of an instrument's family (FAMILIES), and its level in dB. Returns (Pedalboard, level_db)."""
    highpass, curves, threshold, level = FAMILIES[FAMILY_OF[instrument]]
    plugins = [HighpassFilter(highpass)]
    for kind, hz, gain in curves:
        plugins.append(PeakFilter(hz, gain_db=gain, q=PEAK_Q) if kind == "peak" else LowShelfFilter(hz, gain_db=gain) if kind == "low" else HighShelfFilter(hz, gain_db=gain))
    if threshold is not None:
        plugins.append(Compressor(threshold_db=threshold, ratio=2.0, attack_ms=20, release_ms=200))
    return Pedalboard(plugins), level


def read_stem(path, frames):
    """Query. A stem's samples as (frames, 2) float32 at 48 kHz, padded with silence or cut to `frames`."""
    x, rate = soundfile.read(path, dtype="float32", always_2d=True)
    if rate != SAMPLE_RATE:
        divisor = np.gcd(rate, SAMPLE_RATE)
        x = resample_poly(x, SAMPLE_RATE // divisor, rate // divisor, axis=0).astype(np.float32)
    x = x[:, :2] if x.shape[1] >= 2 else np.repeat(x, 2, axis=1)
    return np.pad(x, ((0, max(0, frames - len(x))), (0, 0)))[:frames]


def mix(plan):
    """
    Query (reads the stem files). The mixed stereo signal (T, 2) of a plan, before the tape stage: dry stems and the room's return.

    Args:
        plan: dict with stems [{file, instrument, pan, level, reverb, filter?, wobble?, delay?}], optional voice {file, tracks: [{name, pan, level, reverb}]}, room, seconds, bpm.
            filter: a low-pass cutoff in Hz or automation [[beat, hz], ...] (moving_lowpass); wobble: tape pitch drift 0..1 (wobble);
            delay: {send, beats, feedback} a tempo echo whose return joins the dry mix and the room send (echo)
    """
    frames = int((plan["seconds"] + 12) * SAMPLE_RATE)
    dry, send = np.zeros((frames, 2), np.float32), np.zeros((frames, 2), np.float32)
    entries = [(s["file"], s["instrument"], s["pan"], s["level"], s["reverb"], s) for s in plan["stems"]]
    if plan.get("voice"):
        first = plan["voice"]["tracks"][0]
        entries.append((plan["voice"]["file"], "voice", first["pan"], first["level"], first["reverb"], {}))
    for path, instrument, pan, level, reverb, fx in entries:
        board, family_level = stem_chain(instrument)
        x = board(read_stem(path, frames).T, SAMPLE_RATE).T
        if fx.get("filter") is not None:
            x = moving_lowpass(x, cutoff_curve(fx["filter"], len(x), plan["bpm"]))
        if fx.get("wobble"):
            x = wobble(x, fx["wobble"])
        x = equal_power_pan(x * 10 ** ((level + family_level) / 20), pan)
        if fx.get("delay"):
            d = fx["delay"]
            x = x + echo(x * d["send"], d["beats"], d["feedback"], plan["bpm"])
        dry += x
        send += x * reverb
    ir_path = Path(plan["out"]).with_suffix(".ir.wav")
    soundfile.write(ir_path, room_impulse(plan["room"]), SAMPLE_RATE)
    try:
        wet = Pedalboard([Convolution(str(ir_path), mix=1.0), HighpassFilter(ROOM_RETURN_HIGHPASS_HZ)])(send.T, SAMPLE_RATE).T
    finally:
        ir_path.unlink()
    out = dry + wet
    mid, side = (out[:, 0] + out[:, 1]) / 2, (out[:, 0] - out[:, 1]) / 2 * SIDE_WIDTH
    return np.stack([mid + side, mid - side], axis=1)


def gain_for(x, target_lufs, peak_ceiling_db):
    """Pure function. The linear gain to the target loudness, held under the peak ceiling (finish.py gain_for). Returns (gain, limited)."""
    loudness = pyloudnorm.Meter(SAMPLE_RATE).integrated_loudness(x.astype(np.float64))
    wanted = 10 ** ((target_lufs - loudness) / 20)
    allowed = 10 ** (peak_ceiling_db / 20) / float(np.abs(x).max())
    return float(min(wanted, allowed)), bool(allowed < wanted)


def numbers(x, plan):
    """
    Pure function. The objective measures of a finished mix for the report and the listening page (nobody here can hear it).

    Args:
        x: (T, 2) float samples at 48 kHz
        plan: the plan (seconds, noteCount, stats)

    Returns:
        dict: analyze.measure's numbers plus short-term loudness range, stereo correlation, tail seconds and spectral tilt
    """
    m = measure(x)
    meter = pyloudnorm.Meter(SAMPLE_RATE)
    short = np.array([meter.integrated_loudness(x[i: i + 3 * SAMPLE_RATE].astype(np.float64)) for i in range(0, len(x) - 3 * SAMPLE_RATE, SAMPLE_RATE) if np.abs(x[i: i + 3 * SAMPLE_RATE]).max() > 1e-4])
    short = short[np.isfinite(short)]
    m["loudness_range_lu"] = round(float(np.percentile(short, 95) - np.percentile(short, 10)), 1) if len(short) else 0.0
    m["stereo_correlation"] = round(float(np.corrcoef(x[:, 0], x[:, 1])[0, 1]), 3)
    window = int(TAIL_WINDOW * SAMPLE_RATE)
    last = int(plan["lastOnset"] * SAMPLE_RATE)
    level = lambda at: db(float(np.sqrt((x[at: at + window] ** 2).mean())))
    reference = max(level(at) for at in range(last, min(len(x) - window, last + SAMPLE_RATE), window))  # the level of the last note in its first second
    tail = next((((at - last) / SAMPLE_RATE) for at in range(last, len(x) - window, window) if level(at) < reference - TAIL_DECAY_DB), (len(x) - last) / SAMPLE_RATE)
    m["reverb_tail_s"] = round(max(0.0, tail), 1)  # seconds from the start of the last note until the mix is TAIL_DECAY_DB under its level in the note's first second: sample release plus the room
    m["spectral_tilt_db_per_octave"] = round(spectral_tilt(x), 2)
    return {**m, "notes": plan["noteCount"], "notes_per_minute": round(plan["noteCount"] / plan["seconds"] * 60, 1), **plan.get("stats", {})}


def encode(x, path, bitrate, work):
    """Command. Writes `x` (T, 2) as opus (48 kHz) at `path` through ffmpeg."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    soundfile.write(work, x, SAMPLE_RATE, subtype="FLOAT")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(work), "-c:a", "libopus", "-b:a", bitrate, "-vbr", "on", "-application", "audio", "-ar", str(SAMPLE_RATE), "-ac", "2", str(path)], check=True)


def master(plan_file, target_lufs=TARGET_LUFS):
    """
    Command. Mixes and masters the plan, writes the opus (plan["out"]), the preview and the numbers (plan["report"]), prints the checks. Exits 1 when a check fails.

    Args:
        plan_file: the JSON written by compose_render.mjs
        target_lufs: integrated loudness to reach
    """
    plan = json.loads(Path(plan_file).read_text())
    x = tilt_to_target(tape(mix(plan)))
    bus = Pedalboard([Compressor(threshold_db=-20, ratio=2.0, attack_ms=30, release_ms=250), Limiter(threshold_db=-2.0, release_ms=150)])
    x = bus(x.T, SAMPLE_RATE).T
    x = trim_tail(x, plan["seconds"])
    x[: int(START_FADE * SAMPLE_RATE)] *= np.linspace(0, 1, int(START_FADE * SAMPLE_RATE))[:, None]
    gain, limited = gain_for(x, target_lufs, PEAK_CEILING_DB - ENCODE_PEAK_MARGIN_DB)
    print(f"master: gain {db(gain):+.2f} dB" + (" (held back by the peak ceiling)" if limited else ""))
    x = (x * gain).astype(np.float32)
    work = Path(plan_file).with_suffix(".final.wav")
    encode(x, plan["out"], SHIPPED_BITRATE, work)
    work.unlink()
    decoded = decode(plan["out"])
    m = numbers(decoded, plan)
    bad = [text for ok, text in verdicts(m, target_lufs) if not ok and "loop seam" not in text and "silence" not in text]  # played once, not looped: no seam; rests are on purpose (the number is reported)
    Path(plan["report"]).write_text(json.dumps({**m, "id": plan["id"], "title": plan["title"], "moods": plan["moods"], "failures": bad}, indent=1))
    print(json.dumps(m))
    for text in bad:
        print("  FAIL", text)
    raise SystemExit(1 if bad else 0)


if __name__ == "__main__":
    fire.Fire(master)
