// リポジトリの最上位で `node scripts/check-renovate.ts <検査の名前>` として動かす。
// release-age は脆弱性の更新と pnpm の待つ期間のずれと、lockfile の作り直しが待たない設定のままかを確かめる。
// node-version は .node-version のバージョンとこの検査を動かしているバージョンが同じかと、ほかに Node.js のバージョンを書いた所が無いか、
// mise が .node-version を読む設定かを確かめる。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import {
  checkMiseReadsNodeVersion,
  checkNodeVersion,
  checkNoOtherNodeVersion,
} from "./lib/node-version.ts";
import { checkLockFileMaintenanceAge, checkReleaseAge, type CheckResult } from "./lib/release-age.ts";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function readIfExists(path: string): string | undefined {
  return existsSync(path) ? read(path) : undefined;
}

const checks: Record<string, () => CheckResult[]> = {
  "release-age": () => {
    const renovateJson = read("renovate.json");
    return [
      checkReleaseAge(renovateJson, read("pnpm-workspace.yaml")),
      checkLockFileMaintenanceAge(renovateJson),
    ];
  },
  "node-version": () => {
    const miseToml = readIfExists("mise.toml");
    return [
      checkNodeVersion(readIfExists(".node-version"), process.versions.node),
      checkNoOtherNodeVersion({
        miseToml: miseToml ?? "",
        packageJson: read("package.json"),
        rootFiles: readdirSync("."),
      }),
      checkMiseReadsNodeVersion(miseToml),
    ];
  },
};

const name = process.argv[2] ?? "";
const check = checks[name];
if (check === undefined) {
  console.error(`使い方: node scripts/check-renovate.ts <${Object.keys(checks).join("|")}>`);
  process.exit(2);
}

for (const result of check()) {
  if (result.ok) {
    console.log(result.message);
  } else {
    console.error(`::error::${result.message}`);
    process.exitCode = 1;
  }
}
