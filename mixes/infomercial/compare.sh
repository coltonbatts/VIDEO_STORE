#!/bin/sh
# Seedance left, local right; then each with its own sound. usage: compare.sh SEEDANCE.mp4 LOCAL.mp4 OUT.mp4
set -eu
F=/System/Library/Fonts/Supplemental/Arial.ttf
ffmpeg -nostdin -v error -y -i "$1" -i "$2" -filter_complex "
[0:v]trim=end_frame=97,setpts=PTS-STARTPTS,scale=752:560,setsar=1,pad=752:600:0:40:black,split=2[a1][a2];
[1:v]trim=end_frame=97,setpts=PTS-STARTPTS,scale=752:560,setsar=1,pad=752:600:0:40:black,split=2[b1][b2];
[b1]colorchannelmixer=rr=.35:gg=.35:bb=.35[bd];[a2]colorchannelmixer=rr=.35:gg=.35:bb=.35[ad];
[a1][bd]hstack[p1];[ad][b2]hstack[p2];[p1][p2]concat=n=2:v=1:a=0[v];
[0:a]aresample=48000,aformat=channel_layouts=mono,loudnorm=I=-20:TP=-2,aresample=48000,apad,atrim=0:4.0416667,asetpts=PTS-STARTPTS[x];
[1:a]aresample=48000,aformat=channel_layouts=mono,apad,atrim=0:4.0416667,asetpts=PTS-STARTPTS[y];
[x][y]concat=n=2:v=0:a=1[s]" -map "[v]" -map "[s]" -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$3"
