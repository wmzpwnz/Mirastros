#!/usr/bin/env bash
# Explicit offline provisioning. The API never fetches a model.
set -euo pipefail
root=${1:?Supply a writable directory outside releases}
fetch_model() {
  local name=$1 repo=$2 rev=$3 weights=$4 tokenizer=$5 dir file target sha
  dir="$root/$name"
  mkdir -p "$dir"
  for file in tokenizer.json onnx/model_quantized.onnx; do
    target="$dir/${file##*/}"
    sha=$weights
    if [[ $file == tokenizer.json ]]; then sha=$tokenizer; fi
    if [[ -f $target ]] && printf '%s  %s\n' "$sha" "$target" | sha256sum --check --status; then continue; fi
    tmp=$(mktemp "$dir/.partial.XXXXXXXX")
    curl -fsSL --proto '=https' --retry 2 "https://huggingface.co/$repo/resolve/$rev/$file" -o "$tmp"
    printf '%s  %s\n' "$sha" "$tmp" | sha256sum --check
    chmod 644 "$tmp"
    mv -f "$tmp" "$target"
  done
}
fetch_model bge Xenova/bge-m3 4de13258303883538bd53b696b452bf8099f0858 \
  0826f8c1ab9edf1801db86c61919d4d108e8bfc0b809ec823ad366882ff0b77d \
  6710678b12670bc442b99edc952c4d996ae309a7020c1fa0096dd245c2faf790
fetch_model bger onnx-community/bge-reranker-v2-m3-ONNX 6f5ff65298512715a1e669753bc754d2bc8f367b \
  912fc1215c2dbff6499700534bd8d31253af01573861abbfc43afd1fab6cce5d \
  8bf8afbfd11306bd872018c53bfdf2e160a56f8edbcf49933324404791c148d3
