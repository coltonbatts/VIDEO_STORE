L=../../../Dennis-LTX
HF_HUB_OFFLINE=1 LTX2_COMPUTE_DTYPE=float16 caffeinate -i "$L/runtime/.venv/bin/ltx-2-mlx" generate --model "$L/model" --distilled --video-decoder conv --image start.png --width 512 --height 384 --frames 169 --frame-rate 24 --seed 142049 --prompt "$(cat prompt.txt)" --output burst.mp4
