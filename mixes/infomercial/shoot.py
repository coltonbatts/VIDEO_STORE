"""Shoot local LTX versions of the Seedance infomercials. Skips finished takes.
usage: python3 mixes/infomercial/shoot.py SHOT:SEED ...   (shots are in shots.json)"""
import json, os, subprocess, sys, time
from pathlib import Path
here = Path(__file__).resolve().parent
store = here.parents[1]
sys.path.insert(0, str(store))
os.chdir(store)
from local import external, lock, root

takes = store / "data/mixes/infomercial/takes"
takes.mkdir(parents=True, exist_ok=True)
with lock(".lab-worker", False) as lease:
    if lease is None or external():
        raise SystemExit("Local renderer busy.")
    for pick in sys.argv[1:]:
        shot, seed = pick.split(":")
        spec = json.loads((here / "shots.json").read_text())[shot]
        out = takes / f"{shot}-{seed}.mp4"
        if out.exists():
            continue
        part = out.with_suffix(".partial.mp4")
        env = dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16", LTX2_SOL_TAU="1.0,1.25,1.5")
        args = ["/usr/bin/time", "-l", "caffeinate", "-i", root / "runtime/.venv/bin/ltx-2-mlx", "generate",
            "--model", root / "model", "--distilled", "--video-decoder", "conv", "--width", "768", "--height", "576",
            "--frames", "97", "--frame-rate", "24", "--seed", seed, "--prompt", spec["prompt"], "--output", part]
        if spec.get("image"):
            args += ["--image", store / spec["image"]]
        for text, n in spec.get("segments", []):
            args += ["--segment", text, str(n)]
        start = time.monotonic()
        log = out.with_suffix(".log")
        for attempt in range(2):
            with log.open("w") as f:
                code = subprocess.run(args, stdout=f, stderr=f, env=env).returncode
            # Another app crashing the GPU kills this render too. That alone earns one retry.
            if not code or "InnocentVictim" not in log.read_text():
                break
            time.sleep(10)
        if code or not part.exists():
            raise SystemExit(f"{out.name} failed ({code}), see {out.with_suffix('.log')}")
        part.replace(out)
        out.with_suffix(".json").write_text(json.dumps({"seed": seed, **spec}, indent=1))
        row = {"take": out.name, "seconds": round(time.monotonic() - start, 1)}
        with (takes / "times.jsonl").open("a") as f:
            f.write(json.dumps(row) + "\n")
        print(row, flush=True)
