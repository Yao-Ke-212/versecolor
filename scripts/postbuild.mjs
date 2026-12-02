import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve(process.cwd(), "dist");
const index = resolve(dist, "index.html");
const fallback = resolve(dist, "404.html");

if (!existsSync(index)) {
  console.error("postbuild: dist/index.html not found, skip 404.html");
  process.exit(0);
}

copyFileSync(index, fallback);
writeFileSync(resolve(dist, ".nojekyll"), "");
console.log("postbuild: dist/404.html and dist/.nojekyll generated");
