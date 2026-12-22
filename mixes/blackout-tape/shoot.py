"""Shoot locked-camera bursts, one at a time, holding the shared renderer lock.
usage: python3 shoot.py PROMPT_NAME SEED [SEED ...]   e.g. prompt 1994, or prompt-goo 1994"""
import os, subprocess, sys
from pathlib import Path
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1]))
os.chdir(here.parents[1])   # local.py resolves its paths from VIDEO_STORE
from local import lock, external, root
name = sys.argv[1]
prefix = name.replace("prompt", "burst")
takes = here.parents[1] / "data/mixes/blackout-tape/takes"
takes.mkdir(parents=True, exist_ok=True)
with lock(".lab-worker", False) as lease:
    if lease is None or external():
        raise SystemExit("Local renderer busy.")
    for seed in sys.argv[2:]:
        out = takes / f"{prefix}-{seed}.mp4"
        if out.exists():
            continue
        with open(takes / f"{prefix}-{seed}.log", "w") as log:
            subprocess.run(["caffeinate", "-i", root / "runtime/.venv/bin/ltx-2-mlx", "generate",
                "--model", root / "model", "--distilled", "--video-decoder", "conv",
                "--image", here / "start.png", "--width", "512", "--height", "384",
                "--frames", "169", "--frame-rate", "24", "--seed", seed,
                "--prompt", (here / f"{name}.txt").read_text(),
                "--nag", "--negative-prompt", "zoom, camera movement, pan, tilt, dolly, wide shot, stage, scaffolding, darkness, scene change, clean face, bare skin",
                "--output", out], check=True, stdout=log, stderr=log,
                env=dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16"))
        print("saved", out, flush=True)
