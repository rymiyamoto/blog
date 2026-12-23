// Dockerfile の npm install -g pnpm@x.y.z と package.json の packageManager の pnpm が同じ版かを確かめる。
// Dockerfile の版は renovate.json の customManagers の regex で読む。Renovate と同じ regex で読めなければ
// Renovate もその行を更新しないので、読めないことも失敗にして regex が外れたことに気づけるようにする。

import type { CheckResult } from "./release-age.ts";

const DEP_NAME = "pnpm";

export function readPnpmMatchStrings(renovateJson: string): string[] | string {
  let config: unknown;
  try {
    config = JSON.parse(renovateJson);
  } catch (err) {
    return `renovate.json を JSON として読めない: ${(err as Error).message}`;
  }
  const managers = (config as { customManagers?: unknown } | null)?.customManagers;
  if (!Array.isArray(managers)) {
    return "renovate.json に customManagers が無い";
  }
  const pnpmManagers = managers.filter(
    (m: { customType?: unknown; depNameTemplate?: unknown }) =>
      m?.customType === "regex" && m?.depNameTemplate === DEP_NAME,
  );
  if (pnpmManagers.length !== 1) {
    return `renovate.json の customManagers に depNameTemplate が pnpm の regex がちょうど 1 つでない (${pnpmManagers.length} 個)`;
  }
  const matchStrings: unknown = pnpmManagers[0].matchStrings;
  if (
    !Array.isArray(matchStrings) ||
    matchStrings.length === 0 ||
    !matchStrings.every((s) => typeof s === "string")
  ) {
    return "renovate.json の pnpm の customManagers に matchStrings が無い";
  }
  return matchStrings;
}

// Renovate の regex マネージャーは matchStrings を g だけ付けて (m は付けずに) ファイル全体に当てる。
export function extractDockerfilePnpmVersions(dockerfile: string, matchStrings: string[]): string[] {
  return matchStrings.flatMap((s) =>
    [...dockerfile.matchAll(new RegExp(s, "g"))].map((m) => m.groups?.currentValue ?? ""),
  );
}

// corepack の書き方 (pnpm@x.y.z+sha512.…) では + の後ろはハッシュなので版に含めない。
const packageManagerRegex = /^pnpm@(?<version>[^+]+)(?:\+.*)?$/;

function readPackageManagerVersion(packageJson: string): string | { error: string } {
  let pkg: unknown;
  try {
    pkg = JSON.parse(packageJson);
  } catch (err) {
    return { error: `package.json を JSON として読めない: ${(err as Error).message}` };
  }
  const packageManager = (pkg as { packageManager?: unknown } | null)?.packageManager;
  if (typeof packageManager !== "string") {
    return { error: "package.json に packageManager が無い" };
  }
  const version = packageManagerRegex.exec(packageManager)?.groups?.version;
  if (version === undefined) {
    return { error: `package.json の packageManager が pnpm@<版> でない: ${JSON.stringify(packageManager)}` };
  }
  return version;
}

export function checkPnpmVersion(
  dockerfile: string,
  packageJson: string,
  renovateJson: string,
): CheckResult {
  const matchStrings = readPnpmMatchStrings(renovateJson);
  if (typeof matchStrings === "string") {
    return { ok: false, message: matchStrings };
  }
  const expected = readPackageManagerVersion(packageJson);
  if (typeof expected !== "string") {
    return { ok: false, message: expected.error };
  }
  const found = extractDockerfilePnpmVersions(dockerfile, matchStrings);
  if (found.length === 0) {
    return {
      ok: false,
      message:
        "Dockerfile から pnpm の版を読めない (renovate.json の customManagers の regex が当たらない)",
    };
  }
  const mismatched = found.filter((v) => v !== expected);
  if (mismatched.length > 0) {
    return {
      ok: false,
      message: `版が違う: Dockerfile の pnpm ${found.join(", ")}、package.json の packageManager ${expected}`,
    };
  }
  return { ok: true, message: `一致: pnpm ${expected} (Dockerfile ${found.length} か所と package.json)` };
}
