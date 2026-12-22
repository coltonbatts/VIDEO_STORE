"""usage: python3 mixes/good-company/shoot.py SHOT:SEED ...   Local LTX only. Skips finished takes."""
import json, os, subprocess, sys, time
from pathlib import Path
here = Path(__file__).resolve().parent
store = here.parents[1]
sys.path[:0] = [str(store), str(here)]
os.chdir(store)
from local import external, lock, root
from shots import SHOTS
takes = store / "data/mixes/good-company/takes"
takes.mkdir(parents=True, exist_ok=True)
with lock(".lab-worker", False) as lease:
    if lease is None or external():
        raise SystemExit("Local renderer busy.")
    for pick in sys.argv[1:]:
        shot, seed = pick.split(":")
        s, out = SHOTS[shot], takes / f"{shot}-{seed}.mp4"
        if out.exists():
            continue
        part, log = out.with_suffix(".partial.mp4"), out.with_suffix(".log")
        env = dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16", LTX2_SOL_TAU="1.0,1.25,1.5")
        w, h = s.get("size", (768, 576))
        frames = s.get("frames") or (sum(n for _, n in s["beats"]) - 1) * 8 + 1
        mode = ["a2v", "--audio", store / s["audio"]] if s.get("audio") else ["generate", "--video-decoder", "conv"]
        args = ["/usr/bin/time", "-l", "caffeinate", "-i", root / "runtime/.venv/bin/ltx-2-mlx", *mode, "--model", root / "model",
                "--distilled", "--width", str(w), "--height", str(h), "--frames", str(frames),
                "--frame-rate", "24", "--seed", seed, "--prompt", s["scene"], "--output", part]
        if s.get("image"):
            args += ["--image", store / s["image"]]
        for text, n in s["beats"]:
            args += ["--segment", text, str(n)]
        t = time.monotonic()
        with log.open("w") as f:
            code = subprocess.run(args, stdout=f, stderr=f, env=env).returncode
        if code or not part.exists():
            raise SystemExit(f"{out.name} failed ({code}), see {log}")
        part.replace(out)
        out.with_suffix(".json").write_text(json.dumps(dict(seed=seed, seconds=round(time.monotonic() - t, 1), **s), indent=1))
        print(out.name, round(time.monotonic() - t, 1), flush=True)
