# Cut: 9 s of the pitch, a tape jump to the lean-in, then the locked burst with its last look held. 
# usage: bash finish.sh v001 [take] [slow]   slow = ease the last 8 frames to a near stop, for takes that turn to camera late
set -eu
cd "$(dirname "$0")/../.."
out="data/mixes/blackout-tape/$1"; take="${2:-burst-1994}"
src=../Dennis-LTX/take-20261220-222441-9409f3/output.mp4
hold="[1:v]split=3[b0][b1][b2];[b0]setpts=PTS-STARTPTS[v2];
[b1]trim=start_frame=148:end_frame=168,setpts=PTS-STARTPTS,reverse[v3];[b2]trim=start_frame=149:end_frame=169,setpts=PTS-STARTPTS[v4];[v2][v3][v4]concat=n=3:v=1[v5];"
[ "${3:-}" != slow ] || hold="[1:v]split=2[b0][b1];[b0]trim=end_frame=161,setpts=PTS-STARTPTS[v2];
[b1]trim=start_frame=161,setpts=(PTS-STARTPTS)*6,minterpolate=fps=24:scd=none,tpad=stop=48:stop_mode=clone,trim=end_frame=48,setpts=N/24/TB[v3];[v2][v3]concat=n=2:v=1[v5];"
mkdir -p "$out/scene" "$out/review"
ffmpeg -nostdin -v error -y -i $src -i "data/mixes/blackout-tape/takes/$take.mp4" -filter_complex "
[0:v]trim=end_frame=216,setpts=PTS-STARTPTS[v0];[0:v]trim=start_frame=408:end_frame=462,setpts=PTS-STARTPTS[v1];
$hold
[0:a]atrim=0:9,asetpts=PTS-STARTPTS,aresample=48000[a0];[0:a]atrim=17:19.25,asetpts=PTS-STARTPTS,aresample=48000[a1];[1:a]apad=whole_dur=8.708,atrim=0:8.708,asetpts=PTS-STARTPTS,aresample=48000[a2];
[v0][a0][v1][a1][v5][a2]concat=n=3:v=1:a=1[j][a];[j]setpts=N/24/TB[v]" -map '[v]' -map '[a]' -t 19.92 -c:v libx264 -crf 8 -pix_fmt yuv420p -c:a pcm_s16le "$out/scene/clean.mov"
cp mixes/blackout-tape/events.json "$out/events.json"
../Dennis-LTX/runtime/.venv/bin/python mixes/vhs.py "$out/scene/clean.mov" "$out/review/Blackout Tape $1.mp4" --events "$out/events.json"
