// リポジトリの最上位で `node scripts/check-renovate.ts <検査の名前>` として動かす。
// release-age は脆弱性の更新と pnpm の待つ期間のずれと、lockfile の作り直しが待たない設定のままかを確かめる。
// node-version は mise.toml の Node.js の版と、この検査を動かしている版が同じかを確かめる。
import { readFileSync } from "node:fs";
import { checkNodeVersion } from "./lib/node-version.ts";
import { checkLockFileMaintenanceAge, checkReleaseAge, type CheckResult } from "./lib/release-age.ts";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

const checks: Record<string, () => CheckResult[]> = {
  "release-age": () => {
    const renovateJson = read("renovate.json");
    return [
      checkReleaseAge(renovateJson, read("pnpm-workspace.yaml")),
      checkLockFileMaintenanceAge(renovateJson),
    ];
  },
  "node-version": () => [checkNodeVersion(read("mise.toml"), process.versions.node)],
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
