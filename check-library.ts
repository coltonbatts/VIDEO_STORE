import { checkLibrary } from "./library.ts";
const report = await checkLibrary(process.argv[2] ?? "data");
console.log(JSON.stringify(report, null, 2));
if (
  Object.entries(report).some(
    ([key, items]) =>
      !["verified", "noDigest", "unregistered", "unverified"].includes(key) &&
      items.length,
  )
)
  process.exitCode = 1;
else if (report.unverified.length) process.exitCode = 2;
