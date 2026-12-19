"""Run from VIDEO_STORE with python3 tests/local_lab.py. No real models."""

import sys, tempfile, unittest, threading, time, types, json
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path.cwd()))
sys.modules["monitor"] = types.SimpleNamespace(
    status=lambda p: ({"name": p.parent.name, "state": "Rendering"}, None)
)
import local


class Queue(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.cli = self.root / "cli"
        self.cli.write_text("""#!/bin/bash
while [[ "$1" != "--output" ]]; do shift; done
out="$2"
case "$3" in
  --prompt=hold) exec sleep 30 ;;
  --prompt=bad) echo bad > "$out"; exit 0 ;;
esac
exec ffmpeg -v error -f lavfi -i color=s=576x384:r=24 -f lavfi -i anullsrc -t 3.041667 -c:v libx264 -c:a aac "$out"
""")
        self.cli.chmod(0o700)
        patcher = patch.multiple(
            local,
            root=self.root,
            cli=self.cli,
            external=lambda: False,
            machine=lambda: {"reason": ""},
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def add(self, prompt):
        return local.prepare(dict(prompt=prompt, seconds=3, wide=True, seed=42))

    def state(self, p):
        return json.loads((p / "lab.json").read_text())["state"]

    def test_serial_cancel_and_validation(self):
        a, b, c, d = map(self.add, ["hold", "skip", "bad", "ok"])
        thread = threading.Thread(target=local.worker)
        thread.start()
        for _ in range(100):
            if (a / "render.log").exists():
                break
            time.sleep(0.05)
        local.worker()
        self.assertEqual(self.state(b), "Queued")
        for p in [b, a]:
            with local.lock(".create.lock"):
                local.snapshot(dict(action="cancel", name=p.name))
        thread.join(12)
        self.assertEqual(
            list(map(self.state, [a, b, c, d])),
            ["Cancelled", "Cancelled", "Failed", "Saved"],
        )
        self.assertFalse((c / "output.mp4").exists())
        self.assertTrue((d / "output.mp4").is_file())

    def test_recovery_and_retry(self):
        p = self.add("recover")
        local.write(p, json.loads((p / "lab.json").read_text()), "Rendering")
        self.assertEqual(local.snapshot()["queue"][0]["state"], "Interrupted")
        with patch.object(local.subprocess, "Popen"):
            new = local.snapshot(dict(action="retry", name=p.name))["queue"][0]
        self.assertEqual((new["state"], new["seed"]), ("Queued", 42))
        self.assertNotEqual(new["name"], p.name)
        self.assertEqual(self.state(p), "Interrupted")

    def test_wan_counterpart(self):
        original = self.add("the same prompt")
        item = json.loads((original / "lab.json").read_text())
        (original / "opening.png").write_bytes(b"identical")
        item["mode"] = "Image"
        local.write(original, item, "Saved")
        with (
            patch.object(local.wan_backend, "check", return_value=""),
            patch.object(local.subprocess, "Popen"),
        ):
            local.snapshot(dict(action="counterpart", name=original.name))
        p, wan = next((p, i) for p, i in local.records() if i["state"] == "Queued")
        self.assertEqual(
            (wan["engine"], wan["steps"], wan["seed"], wan["frames"]),
            ("wan", 40, 42, 73),
        )
        for filename in ["prompt.txt", "opening.png"]:
            self.assertEqual(
                (p / filename).read_bytes(), (original / filename).read_bytes()
            )
        env = {}
        command = local.wan_backend.command(p, wan, p / "partial.mp4", env)
        self.assertIn("--no-negative-prompt", command)
        self.assertEqual(env["HF_HUB_OFFLINE"], "1")
        self.assertIn(str(p / "opening.png"), command)
        (p / "render.log").write_text(
            "Denoising (40 steps)...\nDiffusion:  20%|██        | 8/40 [00:15<01:00]"
        )
        self.assertEqual(local.wan_backend.progress(p / "render.log", wan)["done"], 8)

    def test_wan_limits(self):
        with self.assertRaises(ValueError):
            local.prepare(dict(engine="wan", prompt="test", seconds=120))
        with patch.object(local.wan_backend, "check", return_value="Incomplete"):
            with self.assertRaisesRegex(ValueError, "Incomplete"):
                local.prepare(dict(engine="wan", prompt="test", seconds=3))
        self.assertEqual(list(local.records()), [])

    def test_wan_silent(self):
        with patch.object(local.wan_backend, "check", return_value=""):
            p = local.prepare(dict(prompt="test", engine="wan", seconds=3, wide=True))
            # Ignore the final --prompt argument in this isolated encoder.
            with patch.object(
                local.wan_backend,
                "command",
                side_effect=lambda p, i, t, e: [
                    "/bin/bash",
                    "-c",
                    'exec ffmpeg -v error -f lavfi -i color=s=576x384:r=24 -frames:v 73 -c:v libx264 "$1"',
                    "test",
                    str(t),
                ],
            ):
                local.worker()
            self.assertEqual(self.state(p), "Saved")
            self.assertIn("peakGiB", json.loads((p / "lab.json").read_text()))

    def test_limits(self):
        with self.assertRaises(ValueError):
            local.prepare(dict(seconds=3, prompt="foo", seed=-1))
        for _ in range(8):
            self.add("waiting")
        with self.assertRaises(ValueError):
            local.snapshot(dict(prompt="overflow", seconds=3))


if __name__ == "__main__":
    unittest.main()
