"""Queue reproducible offline LTX and Wan trials, or export measurements without launching work."""

import argparse, csv, sys, time
from pathlib import Path
import local

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--prompt", help="omit to export prior lab runs as CSV")
parser.add_argument("--image", type=Path, help="PNG opening frame")
parser.add_argument("--seed", type=int, default=42)
parser.add_argument("--runs", type=int, choices=range(1, 9), default=1)
parser.add_argument("--seconds", type=int, default=3)
parser.add_argument("--square", action="store_true")
parser.add_argument("--engine", choices=["ltx", "wan"], default="ltx")
parser.add_argument("--steps", choices=[20, 40], type=int, default=40, help="Wan only")
args = parser.parse_args()
paths = []
if args.prompt is not None:
    if args.image and (
        args.image.stat().st_size > 8388608
        or args.image.read_bytes()[:8] != b"\x89PNG\r\n\x1a\n"
    ):
        parser.error("Use a PNG up to 8 MiB")
    with local.lock(".create.lock"):
        info = local.machine()
        if info["reason"]:
            parser.error(info["reason"])
        if args.runs + sum(i["state"] == "Queued" for p, i in local.records()) > 8:
            parser.error("Queue capacity exceeded")
        for _ in range(args.runs):
            paths.append(
                local.prepare(
                    dict(
                        prompt=args.prompt,
                        engine=args.engine,
                        steps=args.steps,
                        seed=args.seed,
                        seconds=args.seconds,
                        wide=not args.square,
                    ),
                    args.image,
                )
            )
        local.snapshot()
    print(
        "Follow or cancel these takes in Create.",
        *[p.name for p in paths],
        file=sys.stderr,
    )
    while True:
        with local.lock(".create.lock"):
            local.snapshot()
            remaining = [
                i
                for p, i in local.records()
                if p in paths and i["state"] in ("Queued", "Rendering")
            ]
        if not remaining:
            break
        time.sleep(5)

fields = "name engine mode state seed width height fps frames steps generation wall peakGiB rssGiB mb".split()
writer = csv.DictWriter(sys.stdout, fields, extrasaction="ignore")
writer.writeheader()
failed = False
for path, item in sorted(local.records()):
    if not paths or path in paths:
        writer.writerow(item)
        failed |= item["state"] != "Saved"
if paths and failed:
    sys.exit(1)
