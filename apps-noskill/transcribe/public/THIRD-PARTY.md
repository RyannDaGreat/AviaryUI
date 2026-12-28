# Third-party components shipped with Penguin Transcribe

| Component | Where | License |
|-----------|-------|---------|
| OpenAI Whisper tiny / base weights (ONNX exports from `onnx-community/whisper-*_timestamped`, int8 and fp16/q4f16 variants) | `models/` | MIT (Whisper), Apache-2.0 / MIT (ONNX conversions) |
| transformers.js (`@huggingface/transformers`) | bundled in the worker | Apache-2.0 |
| ONNX Runtime Web (`onnxruntime-web`) WASM binaries | `assets/*.wasm`, `assets/*.mjs` | MIT |
| Svelte, Vite | bundled / build tool | MIT |
| Demo speech (`demos/*.mp3`) synthesised with Kokoro-82M via `kokoro-onnx` from original scripts written for this project | `demos/` | Kokoro: Apache-2.0; scripts and audio are free to redistribute |

No component is loaded from a CDN or a remote model hub at runtime.
