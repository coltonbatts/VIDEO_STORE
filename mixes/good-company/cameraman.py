"""Stand-in cameraman: macOS voice, lowered, roughened with breath, close to the mic. Writes voice/cameraman.wav (9.05 s)."""
import subprocess
from pathlib import Path
import numpy as np
R, N = 48000, int(9.05 * 48000)
d = Path(__file__).resolve().parents[2] / "data/mixes/good-company/voice"
rng = np.random.default_rng(7)
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / R)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (f / hi) ** 6) * (f / lo) ** 2 / (1 + (f / lo) ** 2), len(x))
def say(text, rate):
    subprocess.run(["say", "-v", "Grandpa (English (US))", "-r", str(rate), "-o", d / "line.aiff", text], check=True)
    raw = subprocess.check_output(["ffmpeg", "-nostdin", "-v", "error", "-i", d / "line.aiff", "-af", f"aresample={R},asetrate={R}*0.84,aresample={R}", "-ac", "1", "-f", "f32le", "-"])
    x = np.frombuffer(raw, "f").astype(float)
    on = np.flatnonzero(np.abs(x) > .01)
    x = x[on[0]:on[-1]]
    return x / np.abs(x).max()
out, t = np.zeros(N), .75
def breath(at, dur, amp):
    i, n = int(at * R), int(dur * R)
    n = min(n, N - i)
    if n > 0:
        out[i:i + n] += band(rng.normal(0, 1, n), 500, 2600) * np.sin(np.linspace(0, np.pi, n)) ** 1.5 * amp
breath(.1, .55, .16)
for text, rate, gap, amp in [("he knows the door.", 185, .5, .8), ("he knows the door.", 195, .4, .85), ("he knows the door.", 215, .1, .9),
                             ("he knows the door.", 230, .06, .95), ("knows the door.", 230, .08, .9), ("he knows.", 185, 0, .7)]:
    x = say(text, rate)
    env = np.sqrt(np.convolve(x * x, np.ones(960) / 960, "same"))
    x = .75 * x + band(rng.normal(0, 1, len(x)), 900, 4500) * env * .9
    i = int(t * R); n = min(len(x), N - i)
    out[i:i + n] += x[:n] * amp
    t += len(x) / R
    if gap > .3:
        breath(t + .05, gap - .05, .16)
    t += gap
print("voice ends", round(t, 2))
breath(t + .9, .8, .10)
out = band(out, 90, 5000)
out = np.tanh(out / np.abs(out).max() * 1.8) * .75
subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar", str(R), "-ac", "1", "-i", "-", "-ac", "2", d / "cameraman.wav"], input=out.astype("f").tobytes(), check=True)
(d / "line.aiff").unlink()
