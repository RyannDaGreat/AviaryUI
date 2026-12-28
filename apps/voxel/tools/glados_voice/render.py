# /// script
# requires-python = ">=3.10"
# dependencies = ["piper-tts==1.9.2", "numpy", "fire"]
# ///
"""
Renders the recorded voice of SADOS (the test facility's steward): one small opus file per fixed line, plus manifest.json.

Run (from apps/voxel):  uv run tools/glados_voice/render.py            [--out public/audio/glados] [--model_dir tools/glados_voice/.model]

Inputs
  - the line table: `node tools/glados_voice/list_lines.mjs` (src/game/testlab/voice_lines.js, from lines.js and coop_lines.js)
  - the voice: Piper model "Stoned-Code/piper-en_US-glados-medium" (MIT on its model card), downloaded once into --model_dir (about 64 MB, not in git)
    and checked against the SHA-256 below. The phonemizer (eSpeak NG) comes inside the piper-tts package. Same model, revision and
    default scales as https://ryanndagreat.github.io/gladosvoice/ (noise 0.667, length 1, noise_w 0.8, 22050 Hz).
  - ffmpeg with libopus on PATH.
Output: <out>/<line id>.ogg (mono opus) and <out>/manifest.json {voice, lines: {id: {text, speech, seconds, bytes, rms_db, peak_db}}}.
Each clip is trimmed (leading and trailing silence under SILENCE_DB), faded, and levelled to TARGET_RMS_DB with its peak under PEAK_DB.
"""
import hashlib, json, subprocess, sys, urllib.request
from pathlib import Path

import fire
import numpy as np
import onnxruntime
from piper_tts import PiperVoice, SynthesisConfig

HERE = Path(__file__).resolve().parent
VOXEL = HERE.parent.parent
MODEL_REVISION = "5a76edfff8692cc30e2dfbe55fd781ca7baf85e1"
MODEL_URL = f"https://huggingface.co/Stoned-Code/piper-en_US-glados-medium/resolve/{MODEL_REVISION}/"
MODEL_FILES = {  # file in the repo -> (local name, sha256)
    "model.onnx": ("glados.onnx", "dd1d155f8871452a54fc7db399390691d0252e53a2c84042cd40d33e867890be"),
    "config.json": ("glados.onnx.json", "0ef07967fbdc8b9665b7a815dbe95f170408d3de0420b72bd72b43f97e20cbbb"),
}
SILENCE_DB = -45.0  # a sample under this level (dBFS) counts as silence when trimming the ends
LEAD_PAD, TAIL_PAD = 0.04, 0.12  # seconds of room kept before the first and after the last sound
SENTENCE_GAP = 0.28  # seconds of silence between two sentences of one line
FADE_IN, FADE_OUT = 0.006, 0.05  # seconds
TARGET_RMS_DB = -26.0  # loudness of the speech itself (RMS of the samples above SILENCE_DB); about -22 dB on the game's meter (sfx/samples.js windowLoudnessDb), the level of an explosion, over a creature call at -26
PEAK_DB = -1.5  # no sample above this after levelling
INFERENCE_THREADS = 8  # onnxruntime defaults to one thread per CPU of the machine, which crawls on a busy many-core host
OPUS_KBPS = 20  # speech at 22050 Hz: clear, and about 2.5 kB per second of speech


def db(x):
    """Pure function. Decibels of an amplitude: db(1.0) == 0.0, db(0.1) == -20.0 (floor at -200)."""
    return 20 * np.log10(max(float(x), 1e-10))


def trim(samples, rate):
    """
    Pure function. (T,) float32 mono -> (T',) float32 with the silence at both ends cut, LEAD_PAD and TAIL_PAD of room kept.
    A clip that is all silence raises.
    """
    loud = np.flatnonzero(np.abs(samples) > 10 ** (SILENCE_DB / 20))
    if not len(loud):
        raise ValueError("clip is silent")
    start = max(0, loud[0] - int(LEAD_PAD * rate))
    return samples[start : loud[-1] + int(TAIL_PAD * rate) + 1]


def level(samples):
    """Pure function. (T,) float32 -> (T,) float32 scaled to TARGET_RMS_DB (RMS of the non-silent samples), then held under PEAK_DB."""
    active = samples[np.abs(samples) > 10 ** (SILENCE_DB / 20)]
    gain = 10 ** ((TARGET_RMS_DB - db(np.sqrt(np.mean(active**2)))) / 20)
    gain = min(gain, 10 ** (PEAK_DB / 20) / np.abs(samples).max())
    return samples * gain


def fade(samples, rate):
    """Pure function. (T,) float32 -> (T,) float32 with a linear fade in and out (no click at the cut)."""
    out = samples.copy()
    n_in, n_out = int(FADE_IN * rate), int(FADE_OUT * rate)
    out[:n_in] *= np.linspace(0, 1, n_in)
    out[-n_out:] *= np.linspace(1, 0, n_out)
    return out


def ensure_model(model_dir):
    """Command (network). Downloads the model files that are missing into model_dir and checks their SHA-256. Returns the .onnx path."""
    model_dir.mkdir(parents=True, exist_ok=True)
    for remote, (local, sha) in MODEL_FILES.items():
        path = model_dir / local
        if not path.exists():
            print(f"downloading {remote} -> {path}", flush=True)
            urllib.request.urlretrieve(MODEL_URL + remote, path)
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest != sha:
            raise ValueError(f"{path}: sha256 {digest} is not the expected {sha}")
    return model_dir / MODEL_FILES["model.onnx"][0]


def synthesize(voice, speech):
    """Command (runs the model). Text -> (T,) float32 mono at the voice's sample rate, sentences joined with SENTENCE_GAP of silence."""
    config = SynthesisConfig(normalize_audio=False)
    rate = voice.config.sample_rate
    parts = []
    for chunk in voice.synthesize(speech, config):
        parts += [chunk.audio_float_array, np.zeros(int(SENTENCE_GAP * rate), np.float32)]
    return np.concatenate(parts[:-1]).astype(np.float32)


def encode(samples, rate, path):
    """Command (runs ffmpeg). Writes (T,) float32 mono as an opus-in-ogg file."""
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes()
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-", "-c:a", "libopus", "-b:a", f"{OPUS_KBPS}k", "-vbr", "on", "-application", "audio", str(path)]
    subprocess.run(cmd, input=pcm, check=True)


def render(out="public/audio/glados", model_dir="tools/glados_voice/.model", only=None):
    """
    Command. Renders every line of the table (or only the ids in `only`, comma separated) into `out` and writes manifest.json there.
    Paths are relative to apps/voxel.
    """
    out, model_dir = VOXEL / out, VOXEL / model_dir
    out.mkdir(parents=True, exist_ok=True)
    table = json.loads(subprocess.run(["node", str(HERE / "list_lines.mjs")], check=True, capture_output=True, text=True).stdout)
    if only:
        table = [row for row in table if row["id"] in only.split(",")]
    model = ensure_model(model_dir)
    voice = PiperVoice.load(model)
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = INFERENCE_THREADS
    voice.session = onnxruntime.InferenceSession(model, sess_options=options, providers=["CPUExecutionProvider"])
    rate = voice.config.sample_rate
    lines = {}
    for row in table:
        samples = fade(level(trim(synthesize(voice, row["speech"]), rate)), rate)
        path = out / f"{row['id']}.ogg"
        encode(samples, rate, path)
        lines[row["id"]] = {"text": row["text"], "speech": row["speech"], "seconds": round(len(samples) / rate, 3), "bytes": path.stat().st_size,
                            "rms_db": round(db(np.sqrt(np.mean(samples**2))), 1), "peak_db": round(db(np.abs(samples).max()), 1)}
        print(f"{row['id']:16} {lines[row['id']]['seconds']:6.2f}s {lines[row['id']]['bytes']:6} B", flush=True)
    manifest = out / "manifest.json"
    if only and manifest.exists():  # a partial run updates the entries it rendered
        lines = {**json.loads(manifest.read_text())["lines"], **lines}
    voice_info = {"model": "Stoned-Code/piper-en_US-glados-medium", "revision": MODEL_REVISION, "sample_rate": rate, "opus_kbps": OPUS_KBPS}
    manifest.write_text(json.dumps({"voice": voice_info, "lines": lines}, indent=1) + "\n")
    print(f"{len(lines)} clips, {sum(v['bytes'] for v in lines.values())} bytes, {sum(v['seconds'] for v in lines.values()):.0f} s of speech", file=sys.stderr)


if __name__ == "__main__":
    fire.Fire(render)
