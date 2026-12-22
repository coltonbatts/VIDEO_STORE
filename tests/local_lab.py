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

    def test_large_and_timed_lines(self):
        lines = ['Dana says: "Blank."', '- Ray says: "Director\'s cut."', " ", "--output=/tmp/no"]
        p = local.prepare(
            dict(prompt="ok", seconds=7, wide=True, large=True, lines=lines, seed=42)
        )
        item = json.loads((p / "lab.json").read_text())
        clean = ['Dana says: "Blank."', 'Ray says: "Director\'s cut."', "output=/tmp/no"]
        self.assertEqual((item["width"], item["height"]), (1024, 576))
        self.assertEqual(item["lines"], clean)
        self.cli.write_text("""#!/bin/bash
echo "tau=$LTX2_SOL_TAU"
printf 'arg=%s\\n' "$@"
while [[ "$1" != "--output" ]]; do shift; done
exec ffmpeg -v error -f lavfi -i color=s=1024x576:r=24 -f lavfi -i anullsrc -t 7.041667 -c:v libx264 -c:a aac "$2"
""")
        local.worker()
        self.assertEqual(self.state(p), "Saved")
        log = (p / "render.log").read_text().splitlines()
        self.assertIn("tau=1.0,1.25,1.5", log)
        args = [s[4:] for s in log if s.startswith("arg=")]
        at = [i for i, s in enumerate(args) if s == "--segment"]
        self.assertEqual([args[i + 1] for i in at], clean)
        self.assertEqual([args[i + 2] for i in at], ["7", "7", "8"])
        with patch.object(local.subprocess, "Popen"):
            new = local.snapshot(dict(action="retry", name=p.name))["queue"][0]
        self.assertEqual((new["width"], new["lines"]), (1024, clean))

    def test_plain_takes_stay_plain(self):
        p = self.add("ok")
        item = json.loads((p / "lab.json").read_text())
        self.assertEqual((item["width"], item["large"], item["lines"]), (576, False, []))
        local.worker()
        self.assertEqual(self.state(p), "Saved")
        self.assertNotIn("--segment", (p / "run.sh").read_text())

    def test_large_and_timed_limits(self):
        two = ["one", "two"]
        for bad in [
            dict(seconds=15, large=True),
            dict(seconds=3, lines=["one"]),
            dict(seconds=3, lines=["one", "two", "three"]),
            dict(seconds=3, lines="one"),
            dict(seconds=3, lines=[1, 2]),
            dict(seconds=7, lines=["x" * 2500, "y" * 2500]),
        ]:
            with self.assertRaises(ValueError):
                local.prepare(dict(prompt="ok", **bad))
        with patch.object(local.wan_backend, "check", return_value=""):
            for extra in [dict(large=True), dict(lines=two)]:
                with self.assertRaises(ValueError):
                    local.prepare(dict(prompt="ok", seconds=3, engine="wan", **extra))
        self.assertEqual(list(local.records()), [])
        p = local.prepare(dict(prompt="ok", seconds=3, lines=two))
        local.write(p, json.loads((p / "lab.json").read_text()), "Saved")
        with self.assertRaisesRegex(ValueError, "Wan"):
            local.snapshot(dict(action="counterpart", name=p.name))

    def test_bridge_and_audio_to_video(self):
        import base64, io, wave, subprocess as sp

        png_path = self.root / "tiny.png"
        sp.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "color=c=red:s=16x16:d=0.1",
                "-frames:v",
                "1",
                str(png_path),
            ],
            check=True,
        )
        png_url = "data:image/png;base64," + base64.b64encode(png_path.read_bytes()).decode()

        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            w.writeframes(b"\x00\x00" * 16000)
        wav_url = "data:audio/wav;base64," + base64.b64encode(buf.getvalue()).decode()

        # 1. Start -> End Bridge
        bridge = local.prepare(
            dict(
                prompt="bridge shot",
                seconds=3,
                wide=True,
                seed=7,
                image=png_url,
                endImage=png_url,
            )
        )
        b_item = json.loads((bridge / "lab.json").read_text())
        self.assertEqual(b_item["mode"], "Bridge")
        self.assertTrue(b_item["hasStart"] and b_item["hasEnd"])
        self.cli.write_text("""#!/bin/bash
printf 'arg=%s\\n' "$@"
while [[ "$1" != "--output" ]]; do shift; done
exec ffmpeg -v error -f lavfi -i color=s=576x384:r=24 -f lavfi -i anullsrc -t 3.041667 -c:v libx264 -c:a aac "$2"
""")
        local.worker()
        self.assertEqual(self.state(bridge), "Saved")
        b_args = [
            s[4:]
            for s in (bridge / "render.log").read_text().splitlines()
            if s.startswith("arg=")
        ]
        self.assertEqual(b_args[0], "generate")
        self.assertIn("last", b_args)
        self.assertIn("guide", b_args)
        with patch.object(local.subprocess, "Popen"):
            retried = local.snapshot(dict(action="retry", name=bridge.name))["queue"][0]
        self.assertEqual(retried["mode"], "Bridge")
        self.assertTrue((self.root / retried["name"] / "ending.png").is_file())
        with self.assertRaisesRegex(ValueError, "Wan"):
            local.snapshot(dict(action="counterpart", name=bridge.name))

        # 2. Audio-to-video + End frame
        a2v = local.prepare(
            dict(
                prompt="sound driven",
                seconds=3,
                wide=True,
                seed=9,
                endImage=png_url,
                audio=wav_url,
                audioStart=0.5,
            )
        )
        a_item = json.loads((a2v / "lab.json").read_text())
        self.assertEqual(a_item["mode"], "Audio + End")
        self.assertEqual(a_item["audioStart"], 0.5)
        self.assertTrue((a2v / "audio.wav").is_file())
        local.worker()
        self.assertEqual(self.state(a2v), "Saved")
        a_args = [
            s[4:]
            for s in (a2v / "render.log").read_text().splitlines()
            if s.startswith("arg=")
        ]
        self.assertEqual(a_args[0], "a2v")
        self.assertIn("--audio", a_args)
        self.assertIn("--audio-start", a_args)
        self.assertIn("0.5", a_args)
        self.assertNotIn("--video-decoder", a_args)
        self.assertNotIn("--segment", a_args)

        # 3. Validation guards
        with self.assertRaisesRegex(ValueError, "Timed lines"):
            local.prepare(
                dict(
                    prompt="conflict",
                    seconds=3,
                    wide=True,
                    audio=wav_url,
                    lines=["one", "two"],
                )
            )
        with patch.object(local.wan_backend, "check", return_value=""):
            with self.assertRaisesRegex(ValueError, "LTX-2.5"):
                local.prepare(
                    dict(prompt="wan end", seconds=3, engine="wan", endImage=png_url)
                )
            with self.assertRaisesRegex(ValueError, "LTX-2.5"):
                local.prepare(
                    dict(prompt="wan audio", seconds=3, engine="wan", audio=wav_url)
                )

    def test_limits(self):
        with self.assertRaises(ValueError):
            local.prepare(dict(seconds=3, prompt="foo", seed=-1))
        for _ in range(8):
            self.add("waiting")
        with self.assertRaises(ValueError):
            local.snapshot(dict(prompt="overflow", seconds=3))


if __name__ == "__main__":
    unittest.main()
