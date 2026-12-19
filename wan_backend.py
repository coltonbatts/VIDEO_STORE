"""Wan TI2V offline adapter. Uses an independent, pinned MLX environment."""

import json
import os
from pathlib import Path
import re
import time

home = Path("../Wan-Lab").resolve()
revision = "9624723c94ddf509832555c45e223a035baa7d1c"
tokenizer_revision = "66cb9e7e85526fe440a945569e42c72fb6cbc0ad"


def check():
    try:
        manifest = json.loads((home / "manifest.json").read_text())
        if manifest.get("sha") != revision:
            return "Check the Wan Q8 revision."
        size = received = 0
        complete = True
        for entry in manifest["siblings"]:
            path = home / "model" / entry["rfilename"]
            length = path.stat().st_size if path.is_file() else 0
            size += entry["size"]
            received += min(length, path.stat().st_blocks * 512) if length else 0
            complete &= length == entry["size"]
        if not complete:
            return f"Wan installation incomplete · {received / 2**30:.1f} of {size / 2**30:.1f} GiB present."
        stamp = home / "verified.log"
        if not stamp.is_file() or not all(
            "verified model/" + f["rfilename"] in stamp.read_text().splitlines()
            for f in manifest["siblings"]
        ):
            return "Waiting for Wan weight verification."
        cache = home / "cache/hub/models--google--umt5-xxl"
        if (cache / "refs/main").read_text().strip() != tokenizer_revision or not (
            cache / "snapshots" / tokenizer_revision / "tokenizer.json"
        ).is_file():
            return "Check the local UMT5 tokenizer."
        if (
            not os.access(home / ".venv/bin/python", os.X_OK)
            or not (home / "runtime/mlx_video/models/wan_2/generate.py").is_file()
        ):
            return "Check the Wan MLX installation."
    except (OSError, ValueError, KeyError):
        return "Install the Wan Q8 pack and tokenizer in Wan-Lab."
    return ""


def command(folder, item, temp, env):
    env.update(
        HF_HOME=str(home / "cache"),
        HF_HUB_CACHE=str(home / "cache/hub"),
        HF_HUB_OFFLINE="1",
        PYTHONPATH=str(home / "runtime"),
        TRANSFORMERS_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1",
    )
    args = [
        str(home / ".venv/bin/python"),
        "-m",
        "mlx_video.models.wan_2.generate",
        "--model-dir",
        str(home / "model"),
        "--guide-scale",
        "5.0",
        "--no-negative-prompt",
        "--tiling",
        "aggressive",
        "--steps",
        str(item["steps"]),
        "--width",
        str(item["width"]),
        "--height",
        str(item["height"]),
        "--num-frames",
        str(item["frames"]),
        "--seed",
        str(item["seed"]),
        "--output-path",
        str(temp),
    ]
    if item["mode"] == "Image":
        args.extend(["--image", str(folder / "opening.png")])
    return args


def progress(log, item):
    data = log.read_text(errors="replace")
    matches = re.findall(r"Diffusion:[^\n]*?\|\s*(\d+)/(\d+)", data)
    phase = (
        4
        if item["state"] == "Saved"
        else 3
        if "Decoding with VAE" in data
        else 2
        if "Denoising (" in data
        else 1
        if "Encoding input image" in data or "Loading transformer" in data
        else 0
    )
    stat = log.stat()
    elapsed = item.get("wall", time.time() - stat.st_birthtime)
    eta = None
    if phase == 2 and len(matches) >= 4:
        times = re.findall(r"Diffusion:[^\n]*?<(\d+(?::\d+)+),", data)
        if times:
            eta = sum(
                int(part) * 60**i
                for i, part in enumerate(reversed(times[-1].split(":")))
            ) - int(time.time() - stat.st_mtime)
    return dict(
        item,
        phase=phase,
        elapsed=int(elapsed),
        remaining=eta,
        done=int(matches[-1][0]) if matches else 0,
        total=item["steps"],
    )
