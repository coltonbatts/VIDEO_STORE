"""One offline renderer per Dennis-LTX installation. Use from VIDEO_STORE."""

import base64, contextlib, fcntl, json, os, re, secrets, shutil, signal, subprocess, sys, time
from pathlib import Path
import wan_backend

root = Path("../Dennis-LTX").resolve()
sys.path.insert(0, str(root / "monitor"))
from monitor import status

cli = root / "runtime/.venv/bin/ltx-2-mlx"
GiB = 2**30


def sysval(key):
    return subprocess.check_output(["sysctl", "-n", key], text=True).strip()


def machine():
    ram = int(sysval("hw.memsize")) / GiB
    free = shutil.disk_usage(root).free / GiB
    missing, size = [], 0
    try:
        files = json.loads((root / "manifest.json").read_text())["siblings"]
        if not any(
            f["rfilename"] == "transformer-distilled.safetensors" for f in files
        ):
            raise ValueError
        for f in files:
            p = root / "model" / f["rfilename"]
            size += f["size"]
            if not p.is_file() or p.stat().st_size != f["size"]:
                missing.append(p.name)
    except (ValueError, OSError, KeyError):
        missing.append("model manifest")
    if not os.access(cli, os.X_OK):
        missing.append("ltx-2-mlx")
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        missing.append("FFmpeg and FFprobe")
    reason = (
        "Check " + ", ".join(missing)
        if missing
        else "Use a 64 GiB Apple Silicon Mac for this Q8 profile"
        if ram < 64 or os.uname().machine != "arm64"
        else "Keep 12 GiB free for renders and swap"
        if free < 12
        else "Waiting for normal memory pressure"
        if sysval("kern.memorystatus_vm_pressure_level") != "1"
        else ""
    )
    return dict(
        chip=sysval("machdep.cpu.brand_string"),
        ram=ram,
        free=int(free),
        size=round(size / GiB, 1),
        reason=reason,
        wanReason=wan_backend.check(),
    )


@contextlib.contextmanager
def lock(name, wait=True):
    with (root / name).open("a") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
        except BlockingIOError:
            yield None
        else:
            yield handle


def records():
    for p in root.glob("take-*/lab.json"):
        if p.resolve().parent.parent == root and not p.parent.is_symlink():
            item = json.loads(p.read_text())
            item.setdefault("engine", "ltx")
            item.setdefault("steps", 11)
            yield p.parent, item


def write(folder, item, state):
    item["state"] = state
    tmp = folder / "lab.tmp"
    tmp.write_text(json.dumps(item))
    tmp.replace(folder / "lab.json")


def external():
    return (
        subprocess.run(
            [
                "pgrep",
                "-f",
                "[l]tx-2-mlx (generate|a2v|extend|retake)|[m]lx_video.models.wan_2.generate --model-dir",
            ],
            capture_output=True,
        ).returncode
        == 0
    )


def beat_lengths(count, frames):
    """Split the clip evenly in latent frames (8 video frames each)."""
    total = (frames - 1) // 8 + 1
    return [total // count] * (count - 1) + [total - total // count * (count - 1)]


def timed_lines(value, frames):
    """Clean the timed lines. Each needs about 1.3 s for the engine to separate it."""
    if not value:
        return []
    if not isinstance(value, list) or not all(
        isinstance(s, str) and "\0" not in s for s in value
    ):
        raise ValueError("Enter timed lines as text.")
    # A leading dash would read as a renderer option.
    lines = [s for s in (re.sub(r"^[\s\-–—•*]+", "", s).strip() for s in value) if s]
    if len(lines) == 1:
        raise ValueError("Add at least two timed lines.")
    if lines and (len(lines) > 12 or beat_lengths(len(lines), frames)[0] < 4):
        raise ValueError("Use fewer timed lines or a longer duration.")
    return lines


def decode_image(value, label="starting image"):
    if not value:
        return None
    if not isinstance(value, str):
        raise ValueError(f"Choose a {label}.")
    match = re.fullmatch(
        r"data:image/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)", value
    )
    if not match:
        raise ValueError("Choose a PNG, JPEG or WebP.")
    raw = base64.b64decode(match[1], validate=True)
    if len(raw) > 8388608:
        raise ValueError("Choose an image under 8 MB.")
    return raw


def decode_audio(value):
    if not value:
        return None
    if not isinstance(value, str):
        raise ValueError("Choose an audio file.")
    match = re.fullmatch(
        r"data:audio/(?:wav|x-wav|wave|mpeg|mp3|mp4|x-m4a|aac|ogg|webm|flac);base64,([A-Za-z0-9+/=]+)",
        value,
    )
    if not match:
        raise ValueError("Choose a WAV, MP3, M4A, OGG, FLAC or WebM audio file.")
    raw = base64.b64decode(match[1], validate=True)
    if len(raw) > 12582912:
        raise ValueError("Choose an audio file under 12 MB.")
    return raw


def save_png(folder, raw, target, temp_name):
    original = folder / temp_name
    original.write_bytes(raw)
    try:
        subprocess.run(
            ["sips", "-s", "format", "png", "--out", str(target), str(original)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except subprocess.CalledProcessError as err:
        raise ValueError("Could not read that image file.") from err
    finally:
        if original.exists():
            original.unlink()


def save_wav(folder, raw, target):
    original = folder / "source.audio"
    original.write_bytes(raw)
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-y",
                "-i",
                str(original),
                "-map",
                "0:a:0",
                "-ac",
                "2",
                "-ar",
                "48000",
                "-c:a",
                "pcm_s16le",
                str(target),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except subprocess.CalledProcessError as err:
        raise ValueError("Could not decode that audio track.") from err
    finally:
        if original.exists():
            original.unlink()


def prepare(data, source=None, end_source=None, audio_source=None):
    prompt, seconds = data.get("prompt"), data.get("seconds")
    seed = data.get("seed", secrets.randbelow(2147483647))
    if (
        not isinstance(prompt, str)
        or not 0 < len(prompt.strip()) <= 4000
        or "\0" in prompt
    ):
        raise ValueError("Enter a prompt up to 4,000 characters.")
    if type(seconds) != int or seconds not in (3, 4, 5, 7, 15, 30, 60, 120):
        raise ValueError("Choose a supported duration.")
    if type(seed) != int or not 0 <= seed < 2147483648:
        raise ValueError("Seed must be an integer from 0 to 2147483647.")
    engine = data.get("engine", "ltx")
    steps = data.get("steps", 40)
    if engine not in ("ltx", "wan"):
        raise ValueError("Unknown local model.")
    if engine == "wan":
        if type(steps) != int or steps not in (20, 40) or seconds > 5:
            raise ValueError("Wan supports 3–5 seconds at 20 or 40 steps.")
        reason = wan_backend.check()
        if reason:
            raise ValueError(reason)
    image = decode_image(data.get("image"), "starting image")
    end_image = decode_image(data.get("endImage"), "ending image")
    audio = decode_audio(data.get("audio"))
    has_end = bool(end_source or end_image)
    has_audio = bool(audio_source or audio)
    if has_end and engine != "ltx":
        raise ValueError("Ending frames need LTX-2.5.")
    if has_audio and engine != "ltx":
        raise ValueError("Sound-driven video needs LTX-2.5.")
    audio_start = data.get("audioStart", 0)
    if audio_start in ("", None):
        audio_start = 0
    if (
        isinstance(audio_start, bool)
        or not isinstance(audio_start, (int, float))
        or audio_start < 0
        or audio_start > 3600
    ):
        raise ValueError("Audio start must be between 0 and 3,600 seconds.")
    audio_start = round(float(audio_start), 2)
    large = data.get("large") is True
    if large and (engine != "ltx" or seconds > 7):
        raise ValueError("1024 × 576 supports LTX clips up to 7 seconds.")
    wide = data.get("wide") is True and seconds <= 15
    w, h, fps = (
        (1024, 576, 24)
        if large
        else (576, 384, 24)
        if wide
        else (576, 576, 24)
        if seconds <= 15
        else (512, 384, 24)
        if seconds == 30
        else (448, 320, 24)
        if seconds == 60
        else (384, 256, 18)
    )
    frames = round(seconds * fps / 8) * 8 + 1
    lines = timed_lines(data.get("lines"), frames)
    if lines and engine != "ltx":
        raise ValueError("Timed lines need LTX-2.5.")
    if lines and has_audio:
        raise ValueError("Timed lines cannot be combined with an input audio track.")
    if len(prompt) + sum(map(len, lines)) > 4000:
        raise ValueError("Keep the prompt and timed lines under 4,000 characters.")
    name = "take-" + time.strftime("%Y%m%d-%H%M%S") + "-" + secrets.token_hex(3)
    folder = root / name
    folder.mkdir(mode=0o700)
    try:
        (folder / "prompt.txt").write_text(prompt)
        frame = folder / "opening.png"
        if source:
            shutil.copyfile(source, frame)
        elif image:
            save_png(folder, image, frame, "source.img")
        end_frame = folder / "ending.png"
        if end_source:
            shutil.copyfile(end_source, end_frame)
        elif end_image:
            save_png(folder, end_image, end_frame, "end.img")
        sound_file = folder / "audio.wav"
        if audio_source:
            shutil.copyfile(audio_source, sound_file)
        elif audio:
            save_wav(folder, audio, sound_file)
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    has_start = frame.exists()
    has_end = end_frame.exists()
    has_audio = sound_file.exists()
    if has_audio:
        mode = (
            "Audio + Bridge"
            if has_start and has_end
            else "Audio + Image"
            if has_start
            else "Audio + End"
            if has_end
            else "Audio"
        )
    else:
        mode = (
            "Bridge"
            if has_start and has_end
            else "Image"
            if has_start
            else "End frame"
            if has_end
            else "Text"
        )
    item = dict(
        name=name,
        engine=engine,
        steps=steps if engine == "wan" else 11,
        created=time.time_ns(),
        seconds=seconds,
        seed=seed,
        width=w,
        height=h,
        wide=wide,
        large=large,
        lines=lines,
        fps=fps,
        frames=frames,
        mode=mode,
        hasStart=has_start,
        hasEnd=has_end,
        hasAudio=has_audio,
        audioStart=audio_start if has_audio else 0,
    )
    write(folder, item, "Queued")
    return folder


def render(folder, item, handle):
    has_audio = (folder / "audio.wav").is_file()
    has_start = (folder / "opening.png").is_file()
    has_end = (folder / "ending.png").is_file()
    if has_audio:
        args = [
            str(cli),
            "a2v",
            "--model",
            str(root / "model"),
            "--distilled",
            "--audio",
            str(folder / "audio.wav"),
        ]
        if item.get("audioStart"):
            args += ["--audio-start", str(item["audioStart"])]
    else:
        args = [
            str(cli),
            "generate",
            "--model",
            str(root / "model"),
            "--distilled",
            "--video-decoder",
            "conv",
        ]
    if has_start and has_end:
        args += ["--image", str(folder / "opening.png"), "0", "1.0"]
    elif has_start:
        args += ["--image", str(folder / "opening.png")]
    if has_end:
        args += ["--image", str(folder / "ending.png"), "last", "1.0", "guide"]
    for flag, key in [
        ("width", "width"),
        ("height", "height"),
        ("frames", "frames"),
        ("frame-rate", "fps"),
        ("seed", "seed"),
    ]:
        args += ["--" + flag, str(item[key])]
    lines = [] if has_audio else (item.get("lines") or [])
    for line, length in zip(lines, beat_lengths(len(lines) or 1, item["frames"])):
        args += ["--segment", line, str(length)]
    temp = folder / "partial.mp4"
    args += ["--output", str(temp)]
    import shlex

    env = dict(
        os.environ,
        HF_HUB_OFFLINE="1",
        LTX2_COMPUTE_DTYPE="float16",
        PYTHONUNBUFFERED="1",
    )
    if item.get("large"):
        env["LTX2_SOL_TAU"] = "1.0,1.25,1.5"  # Faster second pass at this size.
    wan = item.get("engine") == "wan"
    if wan:
        args = wan_backend.command(folder, item, temp, env)
    (folder / "run.sh").write_text(
        "# Offline run record only\n# " + shlex.join(args) + "\n"
    )
    args.append("--prompt=" + (folder / "prompt.txt").read_text())
    started = time.monotonic()
    cancel = folder / "cancel"
    with (folder / "render.log").open("xb") as log:
        commands = [
            ["/usr/bin/time", "-l", *args],
            [
                "ffmpeg",
                "-v",
                "error",
                "-xerror",
                "-i",
                str(temp),
                "-map",
                "0:v:0",
                "-map",
                "0:a:0?" if wan else "0:a:0",
                "-f",
                "null",
                "-",
            ],
        ]
        for command in commands:
            if cancel.exists():
                return "Cancelled"
            proc = subprocess.Popen(
                command,
                cwd=root,
                env=env,
                stdout=log,
                stderr=log,
                start_new_session=True,
                pass_fds=(handle.fileno(),),
            )
            while proc.poll() is None:
                if cancel.exists():
                    os.killpg(proc.pid, signal.SIGTERM)
                    try:
                        proc.wait(timeout=8)
                    except subprocess.TimeoutExpired:
                        os.killpg(proc.pid, signal.SIGKILL)
                        proc.wait()
                    return "Cancelled"
                time.sleep(0.4)
            if proc.returncode:
                return "Failed"
    video = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_streams",
                "-of",
                "json",
                str(temp),
            ]
        )
    )["streams"][0]
    if any(
        int(video[field]) != item[key]
        for field, key in [
            ("width", "width"),
            ("height", "height"),
            ("nb_frames", "frames"),
        ]
    ):
        raise ValueError("Unexpected geometry or frame count")
    from fractions import Fraction

    if Fraction(video["avg_frame_rate"]) != item["fps"]:
        raise ValueError("Unexpected frame rate")
    log_text = (folder / "render.log").read_text(errors="replace")
    for field, pattern in [
        ("generation", r"([0-9.]+) real\s+"),
        ("rssGiB", r"(\d+)\s+maximum resident set size"),
    ]:
        match = re.search(pattern, log_text)
        if match:
            item[field] = round(float(match[1]) / (GiB if field == "rssGiB" else 1), 2)
    peak = re.search(
        r"(\d+)\s+peak memory footprint",
        (folder / "render.log").read_text(errors="replace"),
    )
    if peak:
        item["peakGiB"] = round(int(peak[1]) / GiB, 2)
    item.update(
        wall=round(time.monotonic() - started, 2),
        mb=round(temp.stat().st_size / 1e6, 2),
    )
    with lock(".create.lock"):
        if cancel.exists():
            return "Cancelled"
        temp.rename(folder / "output.mp4")
        write(folder, item, "Saved")
    return "Saved"


def worker():
    with lock(".lab-worker", False) as handle:
        if handle is None:
            return
        while True:
            with lock(".create.lock"):
                queue = sorted(
                    ((p, i) for p, i in records() if i["state"] == "Queued"),
                    key=lambda pair: pair[1]["created"],
                )
                if not queue or external() or machine()["reason"]:
                    return
                folder, item = queue[0]
                if item.get("engine") == "wan" and (reason := wan_backend.check()):
                    (folder / "error.txt").write_text(reason)
                    write(folder, item, "Failed")
                    continue
                write(folder, item, "Rendering")
            try:
                result = render(folder, item, handle)
            except Exception as error:
                (folder / "error.txt").write_text(str(error))
                result = "Failed"
            if result != "Saved":
                with lock(".create.lock"):
                    write(folder, item, result)


def snapshot(data=None):
    info = machine()
    entries = sorted(records(), key=lambda pair: -pair[1]["created"])
    with lock(".lab-worker", False) as lease:
        busy = lease is None or external()
        for folder, item in entries:
            if item["state"] == "Rendering" and not busy:
                write(
                    folder,
                    item,
                    "Saved" if (folder / "output.mp4").exists() else "Interrupted",
                )
    if data is not None:
        if not isinstance(data, dict):
            raise ValueError("Expected a local request.")
        action = data.get("action", "enqueue")
        match = next(((p, i) for p, i in entries if p.name == data.get("name")), None)
        if action == "cancel" and match:
            p, i = match
            if i["state"] == "Queued":
                write(p, i, "Cancelled")
            elif i["state"] == "Rendering":
                (p / "cancel").touch()
        elif info["reason"]:
            raise ValueError(info["reason"])
        elif sum(i["state"] == "Queued" for p, i in entries) >= 8:
            raise ValueError("Eight takes already waiting.")
        elif (
            action in ("retry", "counterpart")
            and match
            and match[1]["state"] in ("Failed", "Interrupted", "Cancelled", "Saved")
        ):
            p, i = match
            settings = dict(i, prompt=(p / "prompt.txt").read_text())
            if action == "counterpart":
                if i["state"] != "Saved" or i["seconds"] > 5:
                    raise ValueError("Choose a completed 3–5 second take.")
                if i.get("large") or i.get("lines") or i.get("hasEnd") or i.get("hasAudio"):
                    raise ValueError(
                        "Wan can't match 1024 × 576, timed lines, ending frames or audio tracks."
                    )
                settings.update(
                    engine="ltx" if i["engine"] == "wan" else "wan", steps=40
                )
            prepare(
                settings,
                p / "opening.png" if (p / "opening.png").is_file() else None,
                p / "ending.png" if (p / "ending.png").is_file() else None,
                p / "audio.wav" if (p / "audio.wav").is_file() else None,
            )
        elif action == "enqueue":
            prepare(data)
        else:
            raise ValueError("Refresh the take list.")
        return snapshot()
    jobs = []
    index = {p.name: i for p, i in entries}
    for log in sorted(root.glob("*/render.log"), key=lambda p: -p.stat().st_mtime):
        if log.resolve().parent.parent != root:
            continue
        item = index.get(log.parent.name)
        if item and item["state"] not in ("Rendering", "Saved"):
            continue
        if item and item.get("engine") == "wan":
            jobs.append(wan_backend.progress(log, item))
            continue
        job, _ = status(log)
        if item:
            job.update(item)
        jobs.append(job)
    active = next((j for j in jobs if j["state"] == "Rendering"), None)
    pending = [i for p, i in reversed(entries) if i["state"] in ("Queued", "Rendering")]
    if pending and not busy and not active and not info["reason"]:
        subprocess.Popen(
            [sys.executable, __file__, "worker"],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    return dict(
        machine=info,
        busy=bool(active or busy or pending),
        queue=pending + [i for p, i in entries if i not in pending][:12],
        job=active or next((j for j in jobs if j["name"].startswith("take-")), None),
        saved=[
            j
            for j in jobs
            if re.fullmatch(r"take-\d{8}-\d{6}-[a-f0-9]{6}", j["name"])
            and j["state"] == "Saved"
            and (root / j["name"] / "output.mp4").is_file()
        ],
    )


if __name__ == "__main__":
    if sys.argv[1] == "worker":
        awake = subprocess.Popen(
            ["caffeinate", "-i", "-w", str(os.getpid())],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            worker()
        finally:
            awake.terminate()
            awake.wait()
    else:
        with lock(".create.lock"):
            try:
                print(
                    json.dumps(
                        snapshot(
                            json.load(sys.stdin) if sys.argv[1] == "start" else None
                        )
                    )
                )
            except ValueError as error:
                print(json.dumps(dict(error=str(error))))
