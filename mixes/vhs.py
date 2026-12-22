"""Play a clip back off a worn VHS tape. Works field by field, like the machine did.

../Dennis-LTX/runtime/.venv/bin/python mixes/vhs.py IN.mp4 OUT.mp4 [--events events.json] [--wear 1] [--seed 94]

24 fps becomes 59.94 interlaced fields, so motion reads as video, not film. Luma and colour
get their real tape bandwidths. Events are seconds into the clip:
  {"type":"tracking","t":0,"dur":2,"from":0.3,"to":1.1,"strength":1}   noise band sliding (0 top, 1 bottom)
  {"type":"roll","t":8,"dur":0.4,"turns":1}     picture loses vertical hold
  {"type":"loss","t":12,"dur":0.3}              signal drops into snow
  {"type":"bump","t":11.5,"dur":0.6,"px":5}     somebody or something knocks the tripod
"""
import argparse, json, subprocess
from pathlib import Path
import numpy as np

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("source", type=Path)
p.add_argument("output", type=Path)
p.add_argument("--events", type=Path)
p.add_argument("--wear", type=float, default=1)
p.add_argument("--seed", type=int, default=94)
a = p.parse_args()
events = json.loads(a.events.read_text()) if a.events else []
rng = np.random.default_rng(a.seed)
W, H, L = 640, 480, 240          # L = lines in one field
FPS = 60000 / 1001
NYQ = W / 52.6 / 2               # MHz across the visible line
ff = ["ffmpeg", "-nostdin", "-v", "error"]


def lowpass(x, mhz, rate=None, order=4):
    """Smooth rolloff along the last axis. MHz for picture lines, Hz when rate is given."""
    n = x.shape[-1]
    pad = min(64, n - 1) if rate is None else 0
    if pad:
        x = np.concatenate([x[..., pad:0:-1], x, x[..., -2:-pad - 2:-1]], -1)
    f = np.fft.rfftfreq(x.shape[-1]) * (2 * NYQ if rate is None else rate)
    y = np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (f / mhz) ** (2 * order)), x.shape[-1])
    return y[..., pad:pad + n]


def shift(x, dx):
    """Move every line sideways by its own fractional amount."""
    pos = np.clip(np.arange(W)[None] - dx[:, None], 0, W - 1.001)
    i = pos.astype(int)
    f = pos - i
    r = np.arange(L)[:, None]
    return x[..., r, i] * (1 - f) + x[..., r, i + 1] * f


def active(kind, t):
    for e in events:
        if e["type"] == kind and e["t"] <= t < e["t"] + e["dur"]:
            yield e, (t - e["t"]) / e["dur"]


YIQ = np.array([[.299, .587, .114], [.596, -.274, -.322], [.211, -.523, .312]])
RGB = np.linalg.inv(YIQ)
line = np.arange(L)
src = subprocess.Popen(ff + ["-i", a.source, "-an", "-vf",
    f"minterpolate=fps=60000/1001:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=fdiff:scd_threshold=6,scale={W}:{H}:flags=bicubic,format=rgb24",
    "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
a.output.parent.mkdir(parents=True, exist_ok=True)
silent = a.output.with_suffix(".picture.mp4")
dst = subprocess.Popen(ff + ["-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "60000/1001", "-i", "-",
    "-vf", "scale=1440:1080:flags=bicubic", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", silent], stdin=subprocess.PIPE)
gain, wander, n = 1.0, 0.0, 0
prev = None
while len(raw := src.stdout.read(W * H * 3)) == W * H * 3:
    t, odd = n / FPS, n % 2
    full = np.frombuffer(raw, np.uint8).reshape(H, W, 3) / 255.
    # Camera: a tripod that can be knocked, slow auto exposure, a tube-like highlight knee
    for e, u in active("bump", t):
        k = e["px"] * np.exp(-4 * u) * np.array([np.sin(u * 31), np.cos(u * 23)])
        full = np.roll(full, np.round(k).astype(int), (0, 1))
    pic = (full[odd::2] + full[np.minimum(np.arange(odd, H, 2) + 1, H - 1)]) / 2
    v = np.einsum("ij,yxj->iyx", YIQ, pic)
    gain += (np.clip(.44 / max(v[0].mean(), .1), .85, 1.3) - gain) * .012
    y = v[0] * gain
    y = np.where(y > .78, .78 + .2 * np.tanh((y - .78) / .2), y)
    glow = lowpass(np.maximum(y - .62, 0), .22, order=1)
    y = .055 + .9 * y + .35 * glow
    if prev is not None:                       # slow pickup lag
        y = .86 * y + .14 * prev
    prev = y
    c = v[1:] * np.array([.86, .86])[:, None, None] * gain
    c[0] -= .012; c[1] -= .014                 # fluorescent green under the warm balance
    # Tape: 2.7 MHz luma, about 0.4 MHz colour that lands late and low, then the VCR's crude sharpening
    y = lowpass(y, 2.7)
    soft = lowpass(y, 1.0, order=2)
    y = y + .75 * (y - soft)
    y[:, 7:] -= .10 * (y - soft)[:, :-7]       # trailing ring
    c = lowpass(c, .42, order=2)
    c = np.roll(c, 4, 2)
    c = (c + np.roll(c, 1, 1) + np.roll(c, 2, 1)) / 3
    # Timebase: lines never quite line up
    wander = .985 * wander + rng.normal(0, .05)
    dx = lowpass(rng.normal(0, 1.5, L), 1.6) * .33 * a.wear + wander
    dx += .55 * np.sin(line / 37 + t * 3.1) + .3 * np.sin(line / 9.1 - t * 7)
    dx += 5 * a.wear * np.exp(-line / 5.) * (.6 + .4 * np.sin(t * 5.3))   # flagging at the top
    grain = lowpass(rng.normal(0, 1, (L, W)), 1.9, order=2) * .034 * a.wear
    blotch = lowpass(rng.normal(0, 1, (2, L, W)), .16, order=2) * .10 * a.wear
    blotch = (blotch + np.roll(blotch, 1, 1)) / 1.6
    colour = np.ones(L)
    snow = np.zeros(L)
    # Head switching at the foot of the picture
    k = np.clip(line - (L - 7 - rng.integers(0, 2)), 0, None)
    dx += np.where(k > 0, 26 + 9 * k + rng.normal(0, 5, L), 0)
    snow = np.maximum(snow, np.where(k > 0, .35, 0))
    for e, u in active("tracking", t):
        s = e.get("strength", 1)
        centre = L * (e["from"] + (e["to"] - e["from"]) * u) + 3 * np.sin(t * 19)
        d = np.abs(line - centre) / (L * .075 * (.7 + .6 * s))
        band = np.exp(-d ** 2) * s
        snow = np.maximum(snow, band * rng.uniform(.35, 1, L))
        dx += band * (rng.normal(0, 9, L) + 22 * np.sin(line / 6 + t * 40))
        below = np.exp(-np.clip(line - centre, 0, None) / 30) * (line > centre) * s
        dx += below * 7
        colour *= 1 - np.clip(band * 1.3, 0, 1)
        colour *= 1 - .4 * s * np.clip(np.sin(t * 9) + .5 * np.sin(t * 23), 0, 1)   # colour lock drifts
    for e, u in active("loss", t):
        edge = min(1, 5 * u, 5 * (1 - u))
        snow = np.maximum(snow, edge * rng.uniform(.5, 1.15, L))
        dx += edge * (rng.normal(0, 14, L) + 40 * np.sin(line / 50 + t * 25))
        colour *= 1 - edge
    y, c = shift(y, dx), shift(c, dx)
    c = c * colour[:, None] + blotch * np.clip(.25 + colour, 0, 1)[:, None]
    y = y + grain
    # Snow is ragged horizontal dashes, not television static
    dash = lowpass(rng.normal(0, 1, (L, W)), .55, order=2)
    dash = np.clip(dash / dash.std() * .5 + .28, 0, 1.05)
    s = np.clip(snow, 0, 1)[:, None]
    mask = np.clip(s * 1.5 - lowpass(rng.random((L, W)), .3, order=2) * .7, 0, 1)
    y = y * (1 - mask) + dash * mask
    c = c * (1 - .85 * mask)
    # Dropouts: oxide missing from the tape
    for _ in range(rng.poisson(.22 * a.wear + 3 * (snow[:L - 10].max() > .3))):
        r, x0, w = rng.integers(0, L - 8), rng.integers(0, W - 40), int(rng.exponential(55)) + 8
        tail = np.exp(-np.arange(min(w, W - x0)) / (w * .5))
        y[r, x0:x0 + len(tail)] += tail * rng.choice([.75, .75, -.35])
    for e, u in active("roll", t):
        off = int(L * e.get("turns", 1) * (u * u * (3 - 2 * u))) % L
        y[-9:] = .02; c[:, -9:] = 0
        y, c = np.roll(y, -off, 0), np.roll(c, -off, 1)
    edge = np.clip(np.minimum(np.arange(W) - 5, W - 8 - np.arange(W)) / 3., 0, 1)
    out = np.einsum("ij,jyx->yxi", RGB, np.concatenate([y[None], c]) * edge)
    # Weave this field back onto its own scan lines
    up = np.empty((H, W, 3))
    up[odd::2] = out
    up[1 - odd::2] = (out + np.roll(out, 1 if not odd else -1, 0)) / 2 if odd else (out + np.concatenate([out[1:], out[-1:]])) / 2
    dst.stdin.write((np.clip(up, 0, 1) * 255 + .5).astype(np.uint8).tobytes())
    n += 1
dst.stdin.close()
if dst.wait() or src.wait() or not n:
    raise SystemExit("Picture pass failed.")

# Sound: one narrow mono track, automatic level control, hiss, mains hum, a motor that isn't steady
R = 48000
x = np.frombuffer(subprocess.check_output(ff + ["-i", a.source, "-vn", "-ac", "1", "-ar", str(R), "-f", "f32le", "-"]), "f").astype(float)
N = int(n / FPS * R)
x = np.pad(x[:N], (0, max(0, N - len(x))))
T = np.arange(N) / R
slip = np.cumsum(.0011 * np.sin(6.283 * .7 * T) + .0007 * np.sin(6.283 * 6.3 * T + 1))
x = np.interp(np.arange(N) + slip, np.arange(N), x)
hop = 480
env = np.sqrt(np.add.reduceat(x * x, np.arange(0, N, hop)) / hop)
g, level = [], 1.
for q in env:                                  # clamps fast, recovers slowly
    want = np.clip(.11 / max(q, 1e-5), .25, 5)
    level += (want - level) * (.55 if want < level else .006)
    g.append(level)
g = np.interp(np.arange(N), np.arange(len(g)) * hop, g)
hum = sum(b * np.sin(6.283 * f * T + f) for f, b in [(60, .006), (120, .009), (180, .003), (240, .0035), (360, .002)])
x = np.tanh(1.5 * (x + hum * .5 + rng.normal(0, .0011, N)) * g) / 1.25
x = lowpass(x, 7600, R, 3)
x -= lowpass(x, 85, R, 2)
for e in events:
    if e["type"] in ("tracking", "loss"):
        i, j = int(e["t"] * R), min(N, int((e["t"] + e["dur"]) * R))
        if j <= i:
            continue
        s = np.hanning(j - i) ** .5 * e.get("strength", 1)
        chop = .75 + .25 * np.sign(np.sin(6.283 * 59.94 * T[i:j]))
        rasp = lowpass(rng.normal(0, 1, j - i), 5200, R, 2) * (.035 if e["type"] == "tracking" else .11)
        x[i:j] = x[i:j] * (1 - (.3 if e["type"] == "tracking" else .85) * s) + rasp * chop * s
x += rng.normal(0, .0028, N) + hum * .25
subprocess.run(ff + ["-y", "-i", silent, "-f", "f32le", "-ar", str(R), "-ac", "1", "-i", "-", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
    "-movflags", "+faststart", a.output], input=np.clip(x, -.98, .98).astype("f").tobytes(), check=True)
silent.unlink()
print("RESULT", a.output, n, "fields")
