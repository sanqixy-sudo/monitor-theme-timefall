import { mkdirSync, readdirSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
const files = ["theme.json", "preview.png", ...readdirSync("dist", { recursive: true }).map(s => "dist/" + s.replaceAll("\\", "/")).filter(p => statSync(p).isFile())];
let total = 0;
for (const name of files) {
  const { size } = statSync(name);
  if (size > 8 * 1024 ** 2 || !/^[a-zA-Z\d./_-]+$/.test(name)) throw new Error("Invalid file " + name);
  total += size;
}
if (total > 64 * 1024 ** 2) throw new Error("Unpacked theme exceeds 64 MiB");
mkdirSync("release", { recursive: true });
const output = "release/theme.tar.gz";
execFileSync("tar", ["-czf", output, ...files]);
if (statSync(output).size > 32 * 1024 ** 2) throw new Error("Compressed theme exceeds 32 MiB");
console.log(output, files.length, "files,", total, "bytes unpacked");
