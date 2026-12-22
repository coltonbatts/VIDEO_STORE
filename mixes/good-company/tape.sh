# Run finished takes through the VHS simulator. usage: sh mixes/good-company/tape.sh TAKE ...
cd "$(dirname "$0")/../.."; d=data/mixes/good-company
for t in "$@"; do
  ev=hand; case $t in raccoon-behind*) ev=behind;; raccoon*) ev=creep;; esac
  ../Dennis-LTX/runtime/.venv/bin/python mixes/vhs.py $d/takes/$t.mp4 $d/tape/$t-tape.mp4 --events mixes/good-company/$ev-events.json --wear 1.9 --seed ${t##*-}
  ffmpeg -nostdin -v error -y -i $d/tape/$t-tape.mp4 -vf "fps=2,scale=360:-1,tile=4x3" -frames:v 1 $d/tape/$t.png
done
