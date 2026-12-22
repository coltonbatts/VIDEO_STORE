# Clean clips, false TV corners cropped off, titles redrawn, then played back off tape. usage: bash finish.sh v001
set -eu
cd "$(dirname "$0")/../.."
out="$PWD/data/mixes/channel-14/$1"
src="$HOME/Documents/Codex/2026-12-19/run-a-comprehensive-research-and-engineering/outputs/Channel 14"
py=../Dennis-LTX/runtime/.venv/bin/python
mkdir -p "$out/scene" "$out/review"
$py mixes/channel-14/titles.py "$out/scene"
fmt="scale=512:384:flags=lanczos,setsar=1,format=yuv420p,setpts=PTS-STARTPTS"
t="$out/scene/title"
ffmpeg -nostdin -v error -y -i "$src/Channel 14.mp4" -i "$src/01 - Local Conditions.mp4" -i "$src/02 - Supper for One.mp4" \
 -i "$src/03 - Chair Aerobics.mp4" -i "$src/04 - The Garden Line.mp4" -i "$src/05 - Evening Recital.mp4" \
 -i $t-1.png -i $t-2.png -i $t-3.png -i $t-4.png -i $t-5.png -filter_complex "
[0:v]trim=end_frame=48,$fmt[v0];
[1:v]crop=460:345:26:24,$fmt[c1];[c1][6:v]overlay=enable='lt(t,1.9)'[v1];
[2:v]crop=432:324:52:26,$fmt[c2];[c2][7:v]overlay=enable='lt(t,1.9)'[v2];
[3:v]crop=440:330:36:32,$fmt[c3];[c3][8:v]overlay=enable='lt(t,1.9)'[v3];
[4:v]$fmt[c4];[c4][9:v]overlay=enable='lt(t,1.9)'[v4];
[5:v]crop=484:363:14:12,$fmt[c5];[c5][10:v]overlay=enable='lt(t,2.1)'[v5];
[0:a]atrim=0:2,asetpts=PTS-STARTPTS,aresample=48000[a0];
$(for i in 1 2 3 4 5; do echo "[$i:a]aresample=48000,apad=whole_dur=5.04167,atrim=0:5.04167,asetpts=PTS-STARTPTS[a$i];"; done)
[v0][a0][v1][a1][v2][a2][v3][a3][v4][a4][v5][a5]concat=n=6:v=1:a=1[j][a];[j]setpts=N/24/TB[v]" \
 -map '[v]' -map '[a]' -c:v libx264 -crf 8 -pix_fmt yuv420p -c:a pcm_s16le "$out/scene/clean.mov"
cp mixes/channel-14/events.json "$out/events.json"
$py mixes/vhs.py "$out/scene/clean.mov" "$out/review/Channel 14 Tape $1.mp4" --events "$out/events.json"
