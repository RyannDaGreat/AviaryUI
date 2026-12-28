#!/bin/bash
# Usage: fetch-models.sh <outdir>   (downloads Whisper tiny/base ONNX files used by the app)
OUT="$1"
for size in tiny base; do
  repo="onnx-community/whisper-${size}_timestamped"
  dir="$OUT/whisper-$size"
  mkdir -p "$dir/onnx"
  for f in config.json generation_config.json preprocessor_config.json tokenizer.json tokenizer_config.json special_tokens_map.json added_tokens.json normalizer.json \
    onnx/encoder_model_quantized.onnx onnx/decoder_model_merged_quantized.onnx onnx/encoder_model_fp16.onnx onnx/decoder_model_merged_q4f16.onnx; do
    if [ ! -s "$dir/$f" ]; then
      curl -sL --fail -o "$dir/$f" "https://huggingface.co/$repo/resolve/main/$f" || echo "FAILED $repo $f"
    fi
  done
done
ls -laR "$OUT" | grep -v "^total"
