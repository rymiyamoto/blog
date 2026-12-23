// リポジトリの最上位で `node scripts/check-renovate.ts <release-age|pnpm-version>` として動かす。
import { readFileSync } from "node:fs";
import { checkPnpmVersion } from "./lib/pnpm-version.ts";
import { checkReleaseAge, type CheckResult } from "./lib/release-age.ts";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

const checks: Record<string, () => CheckResult> = {
  "release-age": () => checkReleaseAge(read("renovate.json"), read("pnpm-workspace.yaml")),
  "pnpm-version": () =>
    checkPnpmVersion(read("Dockerfile"), read("package.json"), read("renovate.json")),
};

const name = process.argv[2] ?? "";
const check = checks[name];
if (check === undefined) {
  console.error(`使い方: node scripts/check-renovate.ts <${Object.keys(checks).join("|")}>`);
  process.exit(2);
}

const result = check();
if (result.ok) {
  console.log(result.message);
} else {
  console.error(`::error::${result.message}`);
  process.exit(1);
}
