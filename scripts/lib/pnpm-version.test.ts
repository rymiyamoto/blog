import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  checkPnpmVersion,
  extractDockerfilePnpmVersions,
  readPnpmMatchStrings,
} from "./pnpm-version.ts";

// regex の当たり方はリポジトリの renovate.json そのもので確かめる
const renovateJson = readFileSync(new URL("../../renovate.json", import.meta.url), "utf8");
const matchStrings = readPnpmMatchStrings(renovateJson);
if (typeof matchStrings === "string") {
  throw new Error(matchStrings);
}

describe("extractDockerfilePnpmVersions (renovate.json の regex)", () => {
  const cases: { name: string; dockerfile: string; want: string[] }[] = [
    {
      name: "今の Dockerfile の書き方",
      dockerfile:
        "FROM node:26.12.1-bookworm AS base\nRUN apt-get update && apt-get install -y git \\\n    && npm install -g pnpm@12.14.0 \\\n    && echo done\n",
      want: ["12.14.0"],
    },
    { name: "ファイルの先頭", dockerfile: "npm install -g pnpm@12.14.0", want: ["12.14.0"] },
    { name: "npm i", dockerfile: "RUN npm i -g pnpm@12.14.0\n", want: ["12.14.0"] },
    { name: "--global", dockerfile: "RUN npm install --global pnpm@12.14.0\n", want: ["12.14.0"] },
    { name: "空白が 2 つ", dockerfile: "RUN npm  install  -g  pnpm@12.14.0\n", want: ["12.14.0"] },
    { name: "タブ", dockerfile: "RUN npm\tinstall\t-g\tpnpm@12.14.0\n", want: ["12.14.0"] },
    {
      name: "-g の後で行継続",
      dockerfile: "RUN npm install -g \\\n    pnpm@12.14.0\n",
      want: ["12.14.0"],
    },
    {
      name: "CRLF の行継続",
      dockerfile: "RUN npm install -g \\\r\n    pnpm@12.14.0\r\n",
      want: ["12.14.0"],
    },
    {
      name: "CRLF の行継続の後にフラグ",
      dockerfile: "RUN npm install -g \\\r\n    --no-fund \\\r\n    pnpm@12.14.0\r\n",
      want: ["12.14.0"],
    },
    {
      name: "-g の前後にほかのフラグ",
      dockerfile: "RUN npm install --no-fund -g --no-audit pnpm@12.14.0\n",
      want: ["12.14.0"],
    },
    { name: "-rc 付き", dockerfile: "RUN npm install -g pnpm@12.14.0-rc.1\n", want: ["12.14.0-rc.1"] },
    { name: "後ろに ;", dockerfile: "RUN npm install -g pnpm@12.14.0; echo\n", want: ["12.14.0"] },
    { name: "後ろに &&", dockerfile: "RUN npm install -g pnpm@12.14.0&& echo\n", want: ["12.14.0"] },
    {
      name: "後ろにほかのパッケージ",
      dockerfile: "RUN npm install -g pnpm@12.14.0 tsx@4.1.0\n",
      want: ["12.14.0"],
    },
    {
      name: "複数ある",
      dockerfile: "RUN npm install -g pnpm@12.14.0\nRUN npm i -g pnpm@12.15.0\n",
      want: ["12.14.0", "12.15.0"],
    },
    { name: "コメント行", dockerfile: "# RUN npm install -g pnpm@9.0.0\n", want: [] },
    {
      name: "字下げしたコメント行",
      dockerfile: "RUN echo \\\n    # npm install -g pnpm@9.0.0\n",
      want: [],
    },
    { name: "-g が無い", dockerfile: "RUN npm install pnpm@12.14.0\n", want: [] },
    { name: "pnpm install", dockerfile: "RUN pnpm install -g pnpm@12.14.0\n", want: [] },
    { name: "版が範囲", dockerfile: "RUN npm install -g pnpm@^12.14.0\n", want: [] },
    { name: "版が latest", dockerfile: "RUN npm install -g pnpm@latest\n", want: [] },
    { name: "版が 2 つの数", dockerfile: "RUN npm install -g pnpm@12.14\n", want: [] },
    { name: "版の後ろに続きがある", dockerfile: "RUN npm install -g pnpm@12.14.0/x\n", want: [] },
    { name: "pnpm が無い", dockerfile: "FROM node:26.12.1-bookworm\n", want: [] },
  ];
  for (const { name, dockerfile, want } of cases) {
    it(name, () => {
      assert.deepEqual(extractDockerfilePnpmVersions(dockerfile, matchStrings), want);
    });
  }
});

describe("checkPnpmVersion", () => {
  const pkg = (packageManager: unknown) => JSON.stringify({ name: "x", packageManager });
  const dockerfile = (version: string) => `RUN npm install -g pnpm@${version}\n`;
  const cases: {
    name: string;
    dockerfile: string;
    packageJson: string;
    renovate?: string;
    ok: boolean;
    message?: RegExp;
  }[] = [
    { name: "一致する", dockerfile: dockerfile("12.14.0"), packageJson: pkg("pnpm@12.14.0"), ok: true },
    {
      name: "packageManager にハッシュが付いていても一致する",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg("pnpm@12.14.0+sha512.0123abcd"),
      ok: true,
    },
    {
      name: "パッチが 1 つ違う",
      dockerfile: dockerfile("12.14.1"),
      packageJson: pkg("pnpm@12.14.0"),
      ok: false,
      message: /版が違う/,
    },
    {
      name: "Dockerfile だけ -rc 付き",
      dockerfile: dockerfile("12.14.0-rc.1"),
      packageJson: pkg("pnpm@12.14.0"),
      ok: false,
      message: /版が違う/,
    },
    {
      name: "両方 -rc 付き",
      dockerfile: dockerfile("12.14.0-rc.1"),
      packageJson: pkg("pnpm@12.14.0-rc.1"),
      ok: true,
    },
    {
      name: "複数あって両方一致する",
      dockerfile: `${dockerfile("12.14.0")}${dockerfile("12.14.0")}`,
      packageJson: pkg("pnpm@12.14.0"),
      ok: true,
    },
    {
      name: "複数あって 1 つ違う",
      dockerfile: `${dockerfile("12.14.0")}${dockerfile("12.13.0")}`,
      packageJson: pkg("pnpm@12.14.0"),
      ok: false,
      message: /版が違う/,
    },
    {
      name: "Dockerfile に無い",
      dockerfile: "FROM node:26.12.1-bookworm\n",
      packageJson: pkg("pnpm@12.14.0"),
      ok: false,
      message: /Dockerfile から pnpm の版を読めない/,
    },
    {
      name: "Dockerfile ではコメントにしか無い",
      dockerfile: "# RUN npm install -g pnpm@12.14.0\n",
      packageJson: pkg("pnpm@12.14.0"),
      ok: false,
      message: /Dockerfile から pnpm の版を読めない/,
    },
    {
      name: "packageManager が無い",
      dockerfile: dockerfile("12.14.0"),
      packageJson: JSON.stringify({ name: "x" }),
      ok: false,
      message: /packageManager が無い/,
    },
    {
      name: "packageManager が null",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg(null),
      ok: false,
      message: /packageManager が無い/,
    },
    {
      name: "packageManager が pnpm でない",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg("yarn@4.0.0"),
      ok: false,
      message: /pnpm@<版> でない/,
    },
    {
      name: "package.json が JSON でない",
      dockerfile: dockerfile("12.14.0"),
      packageJson: "{",
      ok: false,
      message: /package.json を JSON として読めない/,
    },
    {
      name: "renovate.json に pnpm の customManagers が無い",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg("pnpm@12.14.0"),
      renovate: JSON.stringify({ customManagers: [] }),
      ok: false,
      message: /ちょうど 1 つでない \(0 個\)/,
    },
    {
      name: "renovate.json の pnpm でない customManagers は読まない",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg("pnpm@12.14.0"),
      renovate: JSON.stringify({
        customManagers: [
          { customType: "regex", depNameTemplate: "node", matchStrings: ["x"] },
          JSON.parse(renovateJson).customManagers[0],
        ],
      }),
      ok: true,
    },
    {
      name: "renovate.json に customManagers が無い",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg("pnpm@12.14.0"),
      renovate: JSON.stringify({}),
      ok: false,
      message: /customManagers が無い/,
    },
    {
      name: "renovate.json の pnpm の matchStrings が空",
      dockerfile: dockerfile("12.14.0"),
      packageJson: pkg("pnpm@12.14.0"),
      renovate: JSON.stringify({
        customManagers: [{ customType: "regex", depNameTemplate: "pnpm", matchStrings: [] }],
      }),
      ok: false,
      message: /matchStrings が無い/,
    },
  ];
  for (const { name, dockerfile, packageJson, renovate, ok, message } of cases) {
    it(name, () => {
      const result = checkPnpmVersion(dockerfile, packageJson, renovate ?? renovateJson);
      assert.equal(result.ok, ok, result.message);
      if (message !== undefined) {
        assert.match(result.message, message);
      }
    });
  }
});
