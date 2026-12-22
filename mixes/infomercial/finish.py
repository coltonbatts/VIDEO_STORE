"""Title, light tape picture, and a quiet FM synth and hiss bed. Effects are held to speech level.
usage: ../Dennis-LTX/runtime/.venv/bin/python mixes/infomercial/finish.py IN.mp4 OUT.mp4 "ASTRAL LINE" """
import subprocess, sys, tempfile
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
src, out, text = sys.argv[1:4]
W, H = 752, 560                                   # Seedance's 480p 4:3 frame
FONT, k = "/System/Library/Fonts/Supplemental/Optima.ttc", 4
dream = len(text) > 13                            # thin small caps for the long title, bold for the short one
im = Image.new("RGBA", (W * k, H * k))
d = ImageDraw.Draw(im)
face = {ImageFont.truetype(FONT, 20, index=i).getname()[1]: i for i in range(5)}
index = face["Regular" if dream else "Bold"]
big, small = (ImageFont.truetype(FONT, s * k, index=index) for s in ((47, 39) if dream else (59, 59)))
letters = [(c, big if i == 0 or text[i - 1] == " " else small) for i, c in enumerate(text)]
gap = .6 * k
total = sum(f.getlength(c) + gap for c, f in letters)
base = H * k * (.89 if dream else .893)


def write(dx, dy, fill, stroke=0):
    x = (W * k - total) / 2 + dx
    for c, f in letters:
        d.text((x, base + dy), c, font=f, fill=fill, anchor="ls", stroke_width=stroke)
        x += f.getlength(c) + gap


for i in range(int(2.5 * k), 0, -1):              # hard character-generator shadow
    write(i, i, "#1a0c10", 2 if dream else 0)
write(-k * .7, -k * .7, "#f3dc9c")
write(0, 0, "#dba52f" if dream else "#c9a04e", 2 if dream else 0)
# Sound: hold loud effects down to the voice, then lay a glassy FM chord and hiss under it.
R = 48000
v = np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-i", src, "-ac", "1", "-ar", str(R), "-f", "f32le", "-"]), "f").astype(float)
hop = 480
rms = np.sqrt(np.add.reduceat(v * v, np.arange(0, len(v), hop)) / hop) + 1e-6
voice = np.percentile(rms[:200], 90)               # she speaks in the first two seconds
gain = np.convolve(np.pad(np.minimum(1, .8 * voice / rms), 2, "edge"), np.ones(5) / 5, "valid")
v *= np.interp(np.arange(len(v)), np.arange(len(gain)) * hop, gain) * .1 / voice
T = np.arange(len(v)) / R
bed = np.zeros(len(v))
chord = [261.6, 329.6, 392.0, 493.9] if not dream else [220.0, 261.6, 329.6, 392.0]
for start in (0, 2.05):                            # opening chord, then a chime after the line
    for i, f in enumerate(chord):
        u = np.clip(T - start - i * (.16 if dream else .07), 0, None)
        env = np.minimum(u / .012, 1) * np.exp(-u / 1.1)
        for det in (-.0015, .0015):
            w = 2 * np.pi * f * 2 * (1 + det) * u
            bed += env * np.sin(w + 1.6 * np.exp(-u / .35) * np.sin(w * 3.5)) * (.0035 if start == 0 else .008)
if dream:                                          # one low detuned chime at the end
    u = np.clip(T - 3.0, 0, None)
    bed += .02 * np.minimum(u / .01, 1) * np.exp(-u / .8) * (np.sin(690 * u) + np.sin(702 * u) + .4 * np.sin(1911 * u))
x = v + bed + np.random.default_rng(94).normal(0, .0022, len(v))
with tempfile.TemporaryDirectory() as t:
    sound = Path(t) / "sound.f32"
    np.clip(x, -.95, .95).astype("f").tofile(sound)
    title = Path(t) / "title.png"
    im.resize((W, H), Image.LANCZOS).save(title)
    # Soften luma to tape bandwidth, smear and delay colour, lift blacks, add noise and a thin line structure.
    vf = (f"[0:v]scale={W}:{H}:flags=bicubic,eq=gamma=0.94:saturation=1.0[v];[v][1:v]overlay=format=auto,format=yuv444p,"
          "gblur=sigma=0.75:sigmaV=0.3:planes=1,gblur=sigma=3.2:sigmaV=0.6:planes=6,chromashift=cbh=2:crh=2,"
          "unsharp=5:3:0.35:3:3:0,noise=c0s=5:c0f=t:c1s=4:c1f=t:c2s=4:c2f=t,curves=all='0/0.035 1/0.97',format=yuv420p[o]")
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", src, "-i", str(title), "-f", "f32le", "-ar", str(R), "-ac", "1", "-i", str(sound), "-filter_complex", vf,
        "-map", "[o]", "-map", "2:a", "-af", "lowpass=f=9000,loudnorm=I=-20:TP=-2", "-ar", "48000", "-c:v", "libx264", "-crf", "15", "-preset", "slow",
        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out], check=True)
print(out)
