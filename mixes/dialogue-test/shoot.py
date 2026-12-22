"""Two-person dialogue test: size x timed lines, same words and seeds. Skips finished takes.
usage: python3 mixes/dialogue-test/shoot.py [SEED ...]"""
import json, os, re, subprocess, sys, time
from pathlib import Path
here = Path(__file__).resolve().parent
store = here.parents[1]
sys.path.insert(0, str(store))
os.chdir(store)
from local import external, lock, root

SCENE = ("1994 video rental store interior at night, live action, consumer camcorder look, flat fluorescent light, "
  "shelves of plastic tape cases behind them. Locked camera, medium two shot from the waist up, both faces large and clearly visible. "
  "On the left is Dana, a woman in her forties with curly red hair and a green cardigan. On the right, behind the counter, is Ray, "
  "a heavyset man in his fifties with a grey mustache and a maroon work vest. They look at each other. Deadpan performances, "
  "close-miked dialogue, quiet room hum. One continuous shot, camera absolutely motionless. No music, titles or cuts.")
LINES = [  # text, length in latent frames (25 in total for 193 frames)
  ('Dana holds up a black VHS tape and Dana says flatly: "This tape is completely blank." Ray is silent, mouth closed.', 8),
  ('Ray leans in and Ray says gravely: "That\'s the director\'s cut." Dana is silent, mouth closed.', 8),
  ('Dana\'s eyes fill with tears and Dana says, voice cracking: "I know. I watched it twice." Ray is silent, mouth closed.', 9)]
ARMS = {"small-plain": (512, 384, False), "large-timed": (1024, 576, True),
        "small-timed": (512, 384, True), "large-plain": (1024, 576, False)}
takes = store / "data/mixes/dialogue-test/takes"
seeds = sys.argv[1:] or ["1994", "142049"]

with lock(".lab-worker", False) as lease:
    if lease is None or external():
        raise SystemExit("Local renderer busy.")
    for seed in seeds:
        for arm, (w, h, timed) in ARMS.items():
            out = takes / f"{arm}-{seed}.mp4"
            if out.exists():
                continue
            part = takes / f"{arm}-{seed}.partial.mp4"
            env = dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16")
            env.pop("LTX2_SOL_TAU", None)
            if w == 1024:
                env["LTX2_SOL_TAU"] = "1.0,1.25,1.5"
            prompt = SCENE if timed else " ".join([SCENE] + [t for t, _ in LINES])
            args = ["/usr/bin/time", "-l", "caffeinate", "-i", root / "runtime/.venv/bin/ltx-2-mlx", "generate",
                "--model", root / "model", "--distilled", "--video-decoder", "conv",
                "--width", str(w), "--height", str(h), "--frames", "193", "--frame-rate", "24", "--seed", seed,
                "--prompt", prompt, "--output", part]
            if timed:
                for text, n in LINES:
                    args += ["--segment", text, str(n)]
            log = out.with_suffix(".log")
            start = time.monotonic()
            with log.open("w") as f:
                code = subprocess.run(args, stdout=f, stderr=f, env=env).returncode
            if code or not part.exists():
                raise SystemExit(f"{out.name} failed ({code}), see {log}")
            part.replace(out)
            row = {"take": out.name, "seconds": round(time.monotonic() - start, 1)}
            with (takes / "times.jsonl").open("a") as f:
                f.write(json.dumps(row) + "\n")
            print(row, flush=True)
