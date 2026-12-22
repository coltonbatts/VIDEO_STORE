"""Paint and grain pass. usage: paint.py IN OUT [--paint 1] [--grain 1] [--hold 3] [--scan FILE]
IN is a still (.png .jpg .webp) or a clip. Output is twice the size, so the surface is finer than the AI picture underneath.
Strokes follow the forms, are lit like raised paint, and are held for HOLD frames like hand-painted animation.
--scan takes a photo of a real painted surface, lit from one side, and uses its relief instead of the made-up canvas."""
import argparse, json, subprocess
from pathlib import Path
import numpy as np
from PIL import Image
p = argparse.ArgumentParser()
p.add_argument("src"); p.add_argument("out"); p.add_argument("--scan")
p.add_argument("--paint", type=float, default=1); p.add_argument("--grain", type=float, default=1); p.add_argument("--hold", type=int, default=3)
a = p.parse_args()
F = np.float32

def blur(x, s):
    r = max(1, int(s * 3)); k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s)); k /= k.sum()
    for ax in (0, 1):
        n = x.shape[ax]
        pad = np.pad(x, [(r, r) if i == ax else (0, 0) for i in range(x.ndim)], mode="symmetric")
        m = n + 2 * r
        shape = [1] * x.ndim; shape[ax] = -1
        f = np.fft.rfft(pad, axis=ax) * np.fft.rfft(np.roll(np.pad(k, (0, m - len(k))), -r)).reshape(shape)
        x = np.take(np.fft.irfft(f, m, axis=ax), range(r, r + n), axis=ax).astype(F)
    return x

unit = lambda x: ((x - x.mean()) / (x.std() + 1e-6)).astype(F)
noise = lambda seed, h, w: np.random.default_rng(seed).standard_normal((h, w), dtype=F)
gray = lambda im: im @ np.array([.299, .587, .114], F)
held = {}

def stroke_noise(i, h, w):
    s = 100 + i // a.hold
    if held.get("s") != s:
        held.update(s=s, bristle=unit(unit(blur(noise(s, h, w), 1.3)) + 1.3 * unit(blur(noise(s + 900, h, w), 3.2))), wander=unit(blur(noise(s + 5000, h, w), 28)) * .45)
    return held["bristle"], held["wander"]

def strokes(im, i):
    """Smear the picture and a noise field along the local edges: one gives brush marks, the other bristle ridges."""
    h, w = im.shape[:2]
    bristle, wander = stroke_noise(i, h, w)
    gy, gx = np.gradient(blur(gray(im), 2))
    ang = .5 * np.arctan2(2 * blur(gx * gy, 9), blur(gx * gx - gy * gy, 9)) + np.pi / 2 + wander
    dx, dy = np.cos(ang), np.sin(ang)
    Y, X = np.mgrid[:h, :w].astype(F)
    flat, col, rid, N = im.reshape(-1, 3), np.zeros((h * w, 3), F), np.zeros(h * w, F), 25
    for t in np.linspace(-26, 26, N):
        at = (np.clip(np.rint(Y + dy * t), 0, h - 1).astype(np.int32) * w + np.clip(np.rint(X + dx * t), 0, w - 1).astype(np.int32)).ravel()
        rid += bristle.ravel()[at]; col += flat[at]
    return (col / N).reshape(h, w, 3), unit(rid.reshape(h, w))

def canvas(h, w):
    if a.scan:
        s = Image.open(a.scan).convert("L"); k = max(h / s.height, w / s.width)
        s = np.asarray(s.resize((int(np.ceil(s.width * k)), int(np.ceil(s.height * k))), Image.LANCZOS), F)[:h, :w]
        return unit(s - blur(s, 24))
    Y, X = np.mgrid[:h, :w].astype(F)
    j = unit(blur(noise(7, h, w), 6)) * .7
    return unit(np.sin((X + j) * 1.55) + np.sin((Y - j) * 1.55) + .8 * unit(blur(noise(8, h, w), .8)))

def frame(im, i):
    im = np.asarray(im.resize((im.width * 2, im.height * 2), Image.BICUBIC), F) / 255
    h, w = im.shape[:2]
    if "cloth" not in held:
        held["cloth"] = canvas(h, w)
    if a.paint:
        col, rid = strokes(im, i)
        # Keep small bright detail and hard edges: smear only where the picture is already loose.
        g = gray(im); d = blur(np.abs(g - blur(g, 5)), 4)
        keep = np.clip((d - .006) / .018, 0, 1)
        # Reach past an outline by a full stroke, or the sky gets dragged into the head and hammer.
        keep = np.maximum(keep, np.clip((blur(np.abs(g - blur(g, 14)), 12) - .01) / .012, 0, 1))
        im = im + (col - im) * (min(1, .85 * a.paint) * (1 - .97 * keep))[..., None]
        # Paint is thick in the lights and thin in the darks, where the canvas shows through.
        lum = gray(col); thick = np.clip((lum - .1) * 2.6, 0, 1) * (1 - .6 * keep)
        # Uneven pressure, so some passages are loaded and others are nearly bare.
        thick = thick * np.clip(.6 + .4 * unit(blur(noise(31, h, w), 60)), .1, 1.3)
        height = rid * thick * .6 + held["cloth"] * ((1 - thick) * .22 + (.5 if a.scan else 0))
        rake = np.clip(height - np.roll(height, (2, 2), (0, 1)), -3, 3)[..., None]
        im = im * (1 + rake * .11 * a.paint) + rake * .003 * a.paint
    if a.grain:
        n = unit(blur(noise(9000 + 2 * i, h, w), .9)) + .6 * unit(blur(noise(9001 + 2 * i, h, w), 2.2))
        lum = np.clip(gray(im), 0, 1)
        im = im + (n * (.007 + .055 * np.sqrt(lum * (1 - lum)) * np.clip(lum * 4, 0, 1)) * a.grain)[..., None]
    return (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)

if __name__ == "__main__":
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    if Path(a.src).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
        Image.fromarray(frame(Image.open(a.src).convert("RGB"), 0)).save(a.out); raise SystemExit
    s = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "json", a.src]))["streams"][0]
    w, h, fps = s["width"], s["height"], s["r_frame_rate"]
    rd = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-i", a.src, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    wr = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w*2}x{h*2}", "-r", fps, "-i", "-", "-i", a.src, "-map", "0:v", "-map", "1:a?",
        "-c:v", "libx264", "-crf", "15", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    i = 0
    while len(b := rd.stdout.read(w * h * 3)) == w * h * 3:
        wr.stdin.write(frame(Image.frombytes("RGB", (w, h), b), i).tobytes()); i += 1
    wr.stdin.close()
    if wr.wait() or rd.wait() or not i:
        raise SystemExit("ffmpeg failed")
    print(a.out, i, "frames")
