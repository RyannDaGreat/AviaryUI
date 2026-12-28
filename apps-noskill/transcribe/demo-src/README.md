# Demo recordings

All scripts in this folder (`<id>.txt`) are original text written for this project. The audio in `public/demos/<id>.mp3` was synthesized from these scripts with Kokoro-82M (via `kokoro-onnx`, model files `kokoro-v1.0.onnx` and `voices-v1.0.bin`), which is released under the Apache-2.0 license. Output is mono, 24 kHz, 48 kbps mp3, peak-normalized to about -3 dB, with 0.4 s leading and 0.6 s trailing silence.

| id | title | language | voice(s) | TTS model / license |
|----|-------|----------|----------|---------------------|
| `penguin-lecture` | How emperor penguins survive the Antarctic winter | English (en-us) | `af_heart` (narrator) | Kokoro-82M v1.0, Apache-2.0 |
| `two-voices` | Listening to the ocean (radio host and scientist) | English (en-us) | `af_heart` (A, host), `am_michael` (B, scientist); 0.35 s silence between turns | Kokoro-82M v1.0, Apache-2.0 |
| `hola-pinguino` | Welcome to the penguin colony (tour guide) | Spanish (es) | `ef_dora` | Kokoro-82M v1.0, Apache-2.0 |
| `bonjour-banquise` | Weather forecast for a polar research station | French (fr-fr) | `ff_siwis` | Kokoro-82M v1.0, Apache-2.0 |

Script format: one line per sentence or turn. Dialogue lines carry a speaker prefix ("A: ", "B: ") that is not spoken; single-voice scripts use "A: " on every line.

## Ready transcripts (`public/demos/<id>.json`)

Produced with `tools/node-asr.mjs` (the same `src/lib/asr-core.js` the browser worker uses, Whisper **base**, int8) and `tools/build-demo-json.mjs` (paragraphs, speaker turns for `two-voices` matched to the script). The English and Spanish transcripts are raw recognition output, including its small mistakes (e.g. “the mother’s finally return”), which is what makes Find & Replace a good demo. For `bonjour-banquise` the base model garbles proper nouns, so the text was replaced with the script text using Whisper's word timings (`tools/align-script.mjs`, `"aligned": "script"` in the JSON); re-running recognition in the app shows the model's own output.
