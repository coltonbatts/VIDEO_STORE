ffmpeg -v error -y -i "${1:-burst.mp4}" -vf 'select=not(mod(n\,7)),scale=236:-2,tile=5x5' -frames:v 1 /tmp/pull9409.jpg
