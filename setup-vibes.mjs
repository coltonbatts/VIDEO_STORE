import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  existsSync,
  renameSync,
  rmSync,
} from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
const models = [
  [
    "clip-vit-base-patch32",
    "6b7c523703ae26e39be4b03774966f8571c7f523",
    {
      "preprocessor_config.json": null,
      "onnx/text_model_quantized.onnx":
        "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
      "onnx/vision_model_quantized.onnx":
        "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299",
    },
  ],
  [
    "all-MiniLM-L6-v2",
    "751bff37182d3f1213fa05d7196b954e230abad9",
    {
      "onnx/model_quantized.onnx":
        "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
    },
  ],
];
const hash = (file) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
for (const [name, version, files] of models) {
  const dir = "data/models/Xenova/" + name + "/";
  mkdirSync(dir + "onnx", { recursive: true });
  await Promise.all(
    Object.entries({
      "config.json": null,
      "tokenizer.json": null,
      "tokenizer_config.json": null,
      ...files,
    }).map(async ([file, checksum]) => {
      const path = dir + file;
      if (existsSync(path) && (!checksum || hash(path) === checksum)) return;
      const tmp = path + ".part";
      try {
        await run("curl", [
          "-q",
          "-fsSL",
          "--retry",
          "3",
          "--max-time",
          "300",
          "https://huggingface.co/Xenova/" +
            name +
            "/resolve/" +
            version +
            "/" +
            file,
          "-o",
          tmp,
        ]);
        if (checksum) {
          if (hash(tmp) !== checksum)
            throw Error("Checksum failed for " + file);
        } else JSON.parse(readFileSync(tmp, "utf8"));
        renameSync(tmp, path);
      } finally {
        rmSync(tmp, { force: true });
      }
    }),
  );
  console.log("Ready:", name);
}
