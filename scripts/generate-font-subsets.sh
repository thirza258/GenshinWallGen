#!/usr/bin/env bash
# Regenerate the landing-page font subsets from frontend/font/zh-cn.ttf.
# Uses the running backend container so no local Python/fonttools install is needed.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose cp frontend/font/zh-cn.ttf backend:/tmp/zh-cn.ttf
docker compose exec -T backend sh -lc '
python -m pip install --quiet fonttools brotli
pyftsubset /tmp/zh-cn.ttf \
  --output-file=/tmp/zh-cn-latin.woff2 \
  --flavor=woff2 \
  --unicodes="U+0020-007E,U+00A0-00FF,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2700-27BF" \
  --layout-features="kern,liga,clig,calt"
pyftsubset /tmp/zh-cn.ttf \
  --output-file=/tmp/zh-cn-cjk.woff2 \
  --flavor=woff2 \
  --unicodes="U+2E80-2FFF,U+3000-303F,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF00-FFEF" \
  --layout-features="kern,liga,clig,calt"
'
mkdir -p frontend/public/font
docker compose cp backend:/tmp/zh-cn-latin.woff2 frontend/public/font/zh-cn-latin.woff2
docker compose cp backend:/tmp/zh-cn-cjk.woff2 frontend/public/font/zh-cn-cjk.woff2
ls -lh frontend/public/font/zh-cn-latin.woff2 frontend/public/font/zh-cn-cjk.woff2