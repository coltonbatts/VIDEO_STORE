"""usage: python3 mixes/hammer/shoot.py SHAPE:SEED ...   One still, one prompt, three frame shapes. Local LTX only. Skips finished takes."""
import json, os, subprocess, sys, time
from pathlib import Path
store = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(store))
os.chdir(store)
from local import external, lock, root
base = store / "data/mixes/hammer"
SHAPES = {"wide": (896, 384), "square": (640, 640), "tall": (448, 768)}
FRAMES = 97
PROMPT = ("Dark grainy fantasy film shot, live action, two colours only: deep red and cold grey-green, heavy black shadows. The camera is locked off and completely still. "
    "A huge man in a long ragged fur cloak stands on a hill of black skulls, seen as a silhouette, his head bowed and turned away, never looking at the camera. He holds a massive war hammer out to one side. "
    "A violent wind drives thick red dust sideways across the hill behind him and whips the fur of his cloak. White-hot lightning crawls and snaps over the hammer head, flickering red light across his back and the skulls. "
    "He breathes slowly, shoulders rising and falling. Then his grip tightens and he slowly, heavily starts to lift the hammer. Embers glow and pulse between the skulls. "
    "Roaring wind, crackling electricity, a deep low rumble. No music, no voices, no text, no cuts.")
with lock(".lab-worker", False) as lease:
    if lease is None or external():
        raise SystemExit("Local renderer busy.")
    for pick in sys.argv[1:]:
        shape, seed = pick.split(":")
        (w, h), out = SHAPES[shape], base / "takes" / f"{shape}-{seed}.mp4"
        if out.exists():
            continue
        still, part, log = base / "stills" / f"{shape}.png", out.with_suffix(".partial.mp4"), out.with_suffix(".log")
        env = dict(os.environ, HF_HUB_OFFLINE="1", LTX2_COMPUTE_DTYPE="float16", LTX2_SOL_TAU="1.0,1.25,1.5")
        args = ["/usr/bin/time", "-l", "caffeinate", "-i", root / "runtime/.venv/bin/ltx-2-mlx", "generate", "--video-decoder", "conv", "--model", root / "model",
                "--distilled", "--width", str(w), "--height", str(h), "--frames", str(FRAMES), "--frame-rate", "24", "--seed", seed,
                "--prompt", PROMPT, "--image", still, "--output", part]
        t = time.monotonic()
        with log.open("w") as f:
            code = subprocess.run(args, stdout=f, stderr=f, env=env).returncode
        if code or not part.exists():
            raise SystemExit(f"{out.name} failed ({code}), see {log}")
        part.replace(out)
        took = round(time.monotonic() - t, 1)
        out.with_suffix(".json").write_text(json.dumps(dict(shape=shape, seed=seed, size=[w, h], frames=FRAMES, seconds=took, prompt=PROMPT, image=str(still)), indent=1))
        print(out.name, took, flush=True)
