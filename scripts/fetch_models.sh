#!/usr/bin/env bash
# Command. Put the Whisper ONNX weights that both Transcribe apps ship (public/models/whisper-{tiny,base}/onnx/*.onnx) in place: download each from
# Hugging Face at a pinned repository revision, check its sha256, copy it into apps/transcribe and apps-noskill/transcribe. A file already present
# with the right hash is left alone, so this is safe to run again (./setup.sh runs it when a Transcribe app is installed).
# Why: the biggest weights are 68 MB, over the size a git host accepts comfortably, so the public source repo leaves them out and fetches them.
# Usage: scripts/fetch_models.sh       Network: huggingface.co (only for files that are missing or differ).
set -euo pipefail
. "$(dirname "$0")/lib.sh"
cd "$ROOT"

DESTS=(apps/transcribe/public/models apps-noskill/transcribe/public/models)  # the two apps ship identical files (the no-skill build checks that)
# model folder | Hugging Face repo | revision (commit) | file | sha256 (= the repo's LFS oid; also the hash of the files committed before 2026-12-27)
MODELS="
whisper-base onnx-community/whisper-base_timestamped 608c49e61301901684bc36cac8f74b95ff6b5a8e onnx/decoder_model_merged_q4f16.onnx 3632b9165f4cf210be96c63cb7f18f7b676ea1c667877fa1e6250e44b5d0c3c4
whisper-base onnx-community/whisper-base_timestamped 608c49e61301901684bc36cac8f74b95ff6b5a8e onnx/decoder_model_merged_quantized.onnx cf9a8d5bcddc0917a0078135b484cedcaf44f28909cd91910abd29dced9171db
whisper-base onnx-community/whisper-base_timestamped 608c49e61301901684bc36cac8f74b95ff6b5a8e onnx/encoder_model_fp16.onnx 2d31aa4b0c8c74c2e49a5c8d8a5640e38e75aac493cf15290f8c1466ee8c1845
whisper-base onnx-community/whisper-base_timestamped 608c49e61301901684bc36cac8f74b95ff6b5a8e onnx/encoder_model_quantized.onnx 2714484ebe1bae7c1646e8eadb768bb9d415cf11763466d21f23039a29c62e6f
whisper-tiny onnx-community/whisper-tiny_timestamped 517244293732ee2d58139af5814231b7e6830a0d onnx/decoder_model_merged_q4f16.onnx db1e4c0398139194c41668adaa674f733f171928a86d52a9a578af647c0bc0a4
whisper-tiny onnx-community/whisper-tiny_timestamped 517244293732ee2d58139af5814231b7e6830a0d onnx/decoder_model_merged_quantized.onnx ced2053c1aa8ff7048927197416a5c169f50010e7b280e5d564b46a991fca011
whisper-tiny onnx-community/whisper-tiny_timestamped 517244293732ee2d58139af5814231b7e6830a0d onnx/encoder_model_fp16.onnx d0e0e8a97d1c35092d457e446dc7312bfd31b1b7c511cebd083c92a25da03759
whisper-tiny onnx-community/whisper-tiny_timestamped 517244293732ee2d58139af5814231b7e6830a0d onnx/encoder_model_quantized.onnx d4397fbfed1975bb5dd1bedb748808367331c85293f54cbc927774728daec2b2
"

# Query. Succeeds when the file exists and has the sha256.
has_hash() { [ -f "$1" ] && [ "$(sha256sum "$1" | cut -d' ' -f1)" = "$2" ]; }

while read -r folder repo revision file sha; do
  [ -n "$folder" ] || continue
  source=""  # a destination that already holds the right bytes, so the network is used at most once per file
  for dest in "${DESTS[@]}"; do has_hash "$dest/$folder/$file" "$sha" && source="$dest/$folder/$file"; done
  if [ -z "$source" ]; then
    source="${DESTS[0]}/$folder/$file"; mkdir -p "$(dirname "$source")"
    echo "downloading $repo@${revision:0:8} $file"
    curl -fL --retry 3 --progress-bar -o "$source.part" "https://huggingface.co/$repo/resolve/$revision/$file" || die "download failed: $repo $file"
    has_hash "$source.part" "$sha" || { rm -f "$source.part"; die "sha256 mismatch for $repo $file (expected $sha)"; }
    mv "$source.part" "$source"
  fi
  for dest in "${DESTS[@]}"; do
    target="$dest/$folder/$file"
    [ "$target" = "$source" ] || has_hash "$target" "$sha" || { mkdir -p "$(dirname "$target")"; cp "$source" "$target"; echo "copied $target"; }
  done
  echo "ok $folder/$file"
done <<< "$MODELS"
