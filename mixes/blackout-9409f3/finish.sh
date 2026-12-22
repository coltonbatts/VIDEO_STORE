set -eu
out=../../data/mixes/blackout-9409f3/v001/review/Blackout.mp4
/tmp/jet9409/bin/python sound.py "$1" "$2" "$3"
ffmpeg -v error -y -i ../../../Dennis-LTX/take-20261220-222441-9409f3/output.mp4 -i "${4:-burst.mp4}" -i mix.wav -filter_complex "[0:v]trim=end_frame=276,setpts=PTS-STARTPTS[x];[1:v]trim=start_frame=$1:end_frame=$3,setpts=PTS-STARTPTS[y];[x][y]concat=n=2:v=1:a=0[v]" -map '[v]' -map 2:a -c:v libx264 -crf 15 -pix_fmt yuv420p -c:a aac -b:a 224k -movflags +faststart "$out"
ffmpeg -hide_banner -i "$out" -af volumedetect -f null - 2>&1 | tail -5
