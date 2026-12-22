"""Keep the reflection asleep: from frame 78 the glass loops its own sleeping frames, slowly, back and forth.
Made for dream-still seed 29, where the camera is locked. usage: ../Dennis-LTX/runtime/.venv/bin/python mixes/infomercial/sleep.py IN.mp4 OUT.mp4"""
import subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, H, FIRST, LAST = 768, 576, 73, 78
raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
v = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
m = Image.new("L", (W, H))
ImageDraw.Draw(m).ellipse((450, 84, 748, 570), fill=255)
m = np.array(m.filter(ImageFilter.GaussianBlur(5)))[..., None] / 255
span = LAST - FIRST
p = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "24", "-i", "-",
    "-i", sys.argv[1], "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p", "-c:a", "copy", sys.argv[2]], stdin=subprocess.PIPE)
for n, frame in enumerate(v):
    if n > LAST:
        at = FIRST + span * (.5 + .5 * np.cos((n - LAST) / 19 * np.pi))   # eases at both ends
        i = min(int(at), LAST - 1)
        glass = v[i] * (1 - (at - i)) + v[i + 1] * (at - i)
        frame = (frame * (1 - m) + glass * m + .5).astype(np.uint8)
    p.stdin.write(frame.tobytes())
p.stdin.close()
sys.exit(p.wait())
