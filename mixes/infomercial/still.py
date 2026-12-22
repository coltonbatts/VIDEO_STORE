"""First frame of a titled clip with the static title removed, sized for the local renderer.
usage: ../Dennis-LTX/runtime/.venv/bin/python mixes/infomercial/still.py IN.mp4 OUT.png"""
import subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
W, H = 752, 560
raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vf", f"scale={W}:{H}", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
v = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(float)
top, end = int(H * .79), int(H * .93)
still = v[::4, top:end].std(0).mean(-1)            # the title holds still while the shot moves behind it
gold = v[::4, top:end].mean(0)
mask = np.zeros((H, W), bool)
mask[top:end] = (still < 11) & (gold[..., 0] > gold[..., 2] + 35) & (gold[..., 0] > 95)
m = Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.MaxFilter(9))
grow = np.array(m) > 0
for n in (2, 4, 6):                                # drop shadow falls down and right
    grow |= np.roll(np.roll(np.array(m) > 0, n, 0), n, 1)
im = v[0].copy()
known = ~grow
fill = np.where(known[..., None], im, 0)
weight = known.astype(float)
for r in (3, 6, 12, 24):                           # rough fill, nearest detail first
    k = np.ones(2 * r + 1)
    blur = lambda a: np.apply_along_axis(lambda x: np.convolve(x, k, "same"), 1, np.apply_along_axis(lambda x: np.convolve(x, k, "same"), 0, a))
    w = blur(known.astype(float))
    est = np.stack([blur(np.where(known, im[..., c], 0)) for c in range(3)], -1) / np.maximum(w, 1e-6)[..., None]
    need = (weight == 0) & (w > 2)
    fill[need] = est[need]
    weight[need] = 1
for _ in range(400):                               # then relax until it meets the edges smoothly
    avg = (np.roll(fill, 1, 0) + np.roll(fill, -1, 0) + np.roll(fill, 1, 1) + np.roll(fill, -1, 1)) / 4
    fill[grow] = avg[grow]
out = Image.fromarray(np.clip(fill, 0, 255).astype("uint8")).resize((774, 576), Image.LANCZOS).crop((3, 0, 771, 576))
out.save(sys.argv[2])
