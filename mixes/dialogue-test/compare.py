"""Side-by-side of current setup vs 1024x576 timed. Each pair plays twice: left sound, then right sound."""
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
store = Path(__file__).resolve().parents[2]
base = store / "data/mixes/dialogue-test"
out = base / "v001/review/Dialogue Test.mp4"
work = base / "v001/work"
work.mkdir(parents=True, exist_ok=True); out.parent.mkdir(exist_ok=True)
font = lambda n: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", n)
run = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, a)], check=True)
parts = []
for take, seed in enumerate(("1994", "142049"), 1):
    left, right = (base / f"takes/{a}-{seed}.mp4" for a in ("small-plain", "large-timed"))
    for heard in (0, 1):
        bar = Image.new("RGB", (2240, 80), "#141619"); d = ImageDraw.Draw(bar)
        for i, (x, w, label) in enumerate([(0, 960, "Current: 512 x 384, one prompt"), (960, 1280, "New: 1024 x 576, timed lines")]):
            on = i == heard
            if on: d.rectangle((x, 72, x + w, 80), fill="#ffb000")
            d.text((x + 28, 38), label, fill="white" if on else "#7d858b", font=font(32), anchor="lm")
            d.text((x + w - 28, 38), f"Take {take}  SOUND ON" if on else f"Take {take}  muted", fill="#ffb000" if on else "#7d858b", font=font(26), anchor="rm")
        png = work / f"bar-{take}{heard}.png"; bar.save(png)
        part = work / f"{take}{heard}.mov"
        run("-i", left, "-i", right, "-i", png, "-filter_complex",
            "[0:v]scale=960:720:flags=lanczos,setsar=1[a];[1:v]scale=1280:720:flags=lanczos,setsar=1[b];[a][b]hstack[p];[2:v][p]vstack,format=yuv420p[v];"
            f"[{heard}:a]aresample=48000,apad,atrim=end_sample={193*2000}[s]",
            "-map", "[v]", "-map", "[s]", "-r", "24", "-frames:v", "193", "-c:v", "libx264", "-crf", "14", "-c:a", "pcm_s16le", part)
        parts.append(part)
args = [x for p in parts for x in ("-i", p)]
run(*args, "-filter_complex", "".join(f"[{i}:v][{i}:a]" for i in range(4)) + "concat=n=4:v=1:a=1[v][a]",
    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out)
print(out)
