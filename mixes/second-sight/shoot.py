"""Render a locked-off text-to-video take. Run python3 shoot.py prompt 2004."""
import os, subprocess, sys
from pathlib import Path
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1]))
os.chdir(here.parents[1])   # local.py resolves its paths from VIDEO_STORE
from local import lock, external, root
name = sys.argv[1]
prefix = name.replace("prompt", "burst")
takes = here.parents[1] / "data/mixes/second-sight/takes"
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
                "--width", "512", "--height", "384",
                "--frames", "241", "--frame-rate", "24", "--seed", seed,
                "--prompt", (here / f"{name}.txt").read_text(),
                "--nag", "--negative-prompt", "zoom, camera movement, pan, tilt, dolly, wide shot, smartphone, touching phone, multiple phones, scene change, CGI, titles, captions",
                "--output", out], check=True, stdout=log, stderr=log,
                env=dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16"))
        print("saved", out, flush=True)
