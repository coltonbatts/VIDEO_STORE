"""Offline 3 s landscape finishing test. Run with Dennis-LTX runtime Python."""

import argparse, json, subprocess, time
from pathlib import Path
from PIL import Image, ImageOps
import numpy as np

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, help="73-frame 576x384 24 fps take")
parser.add_argument("still", type=Path)
parser.add_argument("output", type=Path, help="new directory")
parser.add_argument(
    "--depth", type=Path, help="optional white-near depth map aligned to still"
)
a = parser.parse_args()
a.output.mkdir(parents=True)
report = {}
ff = ["ffmpeg", "-v", "error", "-nostdin", "-n"]
W, H = 576, 384


def read(path):
    data = subprocess.check_output(
        ff
        + [
            "-i",
            str(path),
            "-an",
            "-frames:v",
            "73",
            "-pix_fmt",
            "gray",
            "-f",
            "rawvideo",
            "-",
        ]
    )
    return np.frombuffer(data, dtype=np.uint8).reshape(-1, H, W)


def encode(name, filters):
    start = time.perf_counter()
    path = a.output / (name + ".mp4")
    subprocess.run(
        ff
        + [
            "-i",
            str(a.source),
            "-vf",
            filters,
            "-frames:v",
            "73",
            "-c:v",
            "libx264",
            "-crf",
            "12",
            "-c:a",
            "copy",
            str(path),
        ],
        check=True,
    )
    report[name] = dict(
        seconds=round(time.perf_counter() - start, 3),
        bytes=path.stat().st_size,
        filter=filters,
    )
    return path


def score(name, path, selection):
    candidate = read(path)
    assert len(candidate) == 73
    err = candidate[selection].astype(float) - ref[selection]
    report[name].update(
        luma_psnr_db=round(float(10 * np.log10(255**2 / np.mean(err**2))), 3),
        frames_scored=len(err),
    )


def camera():
    # Inverse horizontal displacement avoids holes. Soft masks suit the lake composition.
    start = time.perf_counter()
    width, height = 1152, 768

    def fit(path, mode):
        return np.asarray(
            ImageOps.fit(
                Image.open(path).convert(mode),
                (width, height),
                method=Image.Resampling.LANCZOS,
            )
        )

    im = fit(a.still, "RGB")
    y, x = np.mgrid[:height, :width].astype("float32")
    if a.depth:
        depth = fit(a.depth, "L") / 255.0
    else:
        depth = np.maximum(
            np.clip((y / height - 0.47) * 1.8, 0, 1),
            np.clip((abs(x / width - 0.5) - 0.10) * 7, 0, 1),
        )
    out = a.output / "camera.mp4"
    cmd = ff + [
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        "1152x768",
        "-r",
        "24",
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        str(out),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        for t in np.linspace(0, 1, 73):
            u = t * t * (3 - 2 * t)
            zoom = 1.035 + 0.04 * u
            xx = (x - width / 2) / zoom + width / 2 + (u - 0.5) * (8 + 22 * depth)
            yy = (y - height / 2) / zoom + height / 2
            xi, yi = xx.astype(int), yy.astype(int)
            dx, dy = (xx - xi)[..., None], (yy - yi)[..., None]
            top = im[yi, xi] * (1 - dx) + im[yi, xi + 1] * dx
            bottom = im[yi + 1, xi] * (1 - dx) + im[yi + 1, xi + 1] * dx
            proc.stdin.write((top * (1 - dy) + bottom * dy).astype("uint8").tobytes())
    if proc.returncode:
        raise RuntimeError("Camera encode failed")
    report["camera"] = dict(
        seconds=round(time.perf_counter() - start, 3),
        bytes=out.stat().st_size,
        depth="supplied" if a.depth else "manual foreground gradient",
    )


probe = json.loads(
    subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_streams",
            "-of",
            "json",
            str(a.source),
        ]
    )
)["streams"][0]
if (probe["width"], probe["height"], probe["avg_frame_rate"], probe["nb_frames"]) != (
    W,
    H,
    "24/1",
    "73",
):
    parser.error("Expected 576x384, 24 fps, 73 frames")
ref = read(a.source)
for mode in ["dup", "blend", "mci"]:
    filt = (
        "select='not(mod(n,2))',setpts=N/(12*TB),fps=12,tpad=stop_mode=clone:stop=3,minterpolate=fps=24:mi_mode="
        + mode
    )
    score(mode, encode(mode, filt), slice(3, 70, 2))
for mode in ["bicubic", "lanczos"]:
    score(
        mode,
        encode(mode, "scale=288:192:flags=area,scale=576:384:flags=" + mode),
        slice(None),
    )
encode("finish", "hqdn3d=1:1:2:2,scale=1152:768:flags=lanczos,unsharp=5:5:0.35")
camera()
(a.output / "results.json").write_text(json.dumps(report, indent=2))
print(json.dumps(report, indent=2))
