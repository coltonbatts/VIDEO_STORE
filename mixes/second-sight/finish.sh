set -euo pipefail
cd "$(dirname "$0")/../.."
d=data/mixes/second-sight/v001
p=mixes/second-sight
mkdir -p "$d"/{scene,review}
py=${PYTHON:-/tmp/jet9409/bin/python}
"$py" "$p/ring.py" 7.08 "$d/scene/ring.wav"
"$py" "$p/glow.py" data/mixes/second-sight/takes/burst-2004.mp4 | ffmpeg -v error -y -f rawvideo -pix_fmt bgr24 -s 512x384 -r 24 -i - -i "$d/scene/ring.wav" -shortest -c:v libx264 -pix_fmt yuv420p -crf 8 -c:a pcm_s16le "$d/scene/clean.mov"
cp "$p/events.json" "$d/"
../Dennis-LTX/runtime/.venv/bin/python mixes/vhs.py "$d/scene/clean.mov" "$d/review/Second Sight.mp4" --events "$d/events.json"
