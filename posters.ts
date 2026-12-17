import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { link, mkdtemp, unlink, rmdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { digest, fileInfo } from "./library.ts";

const run = promisify(execFile);
export async function makePoster(
  source: string,
  target: string,
  format: string,
  seconds: number,
  expected?: { hash?: string; bytes?: number },
) {
  for (const folder of new Set([dirname(source), dirname(target)]))
    if (!(await fileInfo(folder))?.isDirectory())
      throw Error("Check the archive folders first.");
  if (await fileInfo(target))
    throw Error("Poster path already occupied. Nothing replaced.");
  const info = await fileInfo(source);
  if (!info?.isFile() || !info.size) throw Error("Restore the original first.");
  if (expected?.bytes && info.size !== expected.bytes)
    throw Error("Original size differs. Check the library.");
  if (expected?.hash && (await digest(source)) !== expected.hash)
    throw Error("Original digest differs. Check the library.");
  const input = [
    "-nostdin",
    "-v",
    "error",
    "-xerror",
    "-protocol_whitelist",
    "file",
    "-f",
    format,
    "-i",
    source,
  ];
  // UUID originals have no historical digest. Verify decodability before a manual repair.
  if (expected && !expected.hash) {
    try {
      await run("ffmpeg", [...input, "-map", "0:V:0", "-f", "null", "-"], {
        timeout: 120000,
      });
    } catch {
      throw Error("Could not verify the source movie.");
    }
  }
  const dir = await mkdtemp(join(dirname(target), ".poster-"));
  const temp = join(dir, "poster.jpg");
  try {
    await run(
      "ffmpeg",
      [
        ...input,
        ...(seconds ? ["-ss", String(seconds)] : []),
        "-map",
        "0:V:0",
        "-frames:v",
        "1",
        "-vf",
        "scale=640:640:force_original_aspect_ratio=decrease",
        "-q:v",
        "3",
        temp,
      ],
      { timeout: 30000 },
    );
    if (!(await fileInfo(temp))?.size) throw Error();
    await link(temp, target);
  } catch {
    throw Error("Could not create a poster. Check the source and FFmpeg.");
  } finally {
    await unlink(temp).catch(() => {});
    await rmdir(dir).catch(() => {});
  }
}
