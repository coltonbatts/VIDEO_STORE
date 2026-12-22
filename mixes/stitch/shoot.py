"""usage: python3 mixes/stitch/shoot.py IDEA:SEED ...   Animate the embroidered woman and bull. Local LTX only. Skips finished takes."""
import json, os, subprocess, sys, time
from pathlib import Path
store = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(store))
os.chdir(store)
from local import external, lock, root
base = store / "data/mixes/stitch"
W, H, FRAMES = 640, 832, 73
LOOK = ("Close film of a real hand embroidery on plain cream linen, every shape made of visible raised thread and satin stitches. Flat even daylight. The camera is locked off and completely still. "
    "A pale woman in profile with her eyes closed, a crown of blue, cream and red stitched flowers, long flowing black hair, and a black bull's head behind her. Fine red threads hang down. "
    "Everything stays made of thread the whole time and the empty cream background never changes. ")
END = " Very quiet room, soft rustle of thread and cloth. No music, no voices, no text, no cuts."
IDEAS = {
    "breath": LOOK + "Only the thread moves. The long black hair drifts and curls slowly as if underwater. The loose red threads sway gently. The flowers tremble slightly. Her face stays perfectly still and asleep." + END,
    "bull": LOOK + "The woman never moves and her eyes stay closed. Behind her the bull slowly wakes: its dark eye blinks, its ear flicks and its nostril flares with one slow breath. The hanging red threads swing from the movement. The black hair barely stirs." + END,
}
with lock(".lab-worker", False) as lease:
    if lease is None or external():
        raise SystemExit("Local renderer busy.")
    for pick in sys.argv[1:]:
        idea, seed = pick.split(":")
        out = base / "takes" / f"{idea}-{seed}.mp4"
        if out.exists():
            continue
        part, log = out.with_suffix(".partial.mp4"), out.with_suffix(".log")
        env = dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16", LTX2_SOL_TAU="1.0,1.25,1.5")
        args = ["/usr/bin/time", "-l", "caffeinate", "-i", root / "runtime/.venv/bin/ltx-2-mlx", "generate", "--video-decoder", "conv", "--model", root / "model",
                "--distilled", "--width", str(W), "--height", str(H), "--frames", str(FRAMES), "--frame-rate", "24", "--seed", seed,
                "--prompt", IDEAS[idea], "--image", base / "stills/start.png", "--output", part]
        t = time.monotonic()
        with log.open("w") as f:
            code = subprocess.run(args, stdout=f, stderr=f, env=env).returncode
        if code or not part.exists():
            raise SystemExit(f"{out.name} failed ({code}), see {log}")
        part.replace(out)
        took = round(time.monotonic() - t, 1)
        out.with_suffix(".json").write_text(json.dumps(dict(idea=idea, seed=seed, size=[W, H], frames=FRAMES, seconds=took, prompt=IDEAS[idea]), indent=1))
        print(out.name, took, flush=True)
