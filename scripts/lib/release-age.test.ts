import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkLockFileMaintenanceAge,
  checkReleaseAge,
  renovateDurationToMs,
} from "./release-age.ts";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

describe("renovateDurationToMs", () => {
  const cases: { time: string; want: number | null }[] = [
    { time: "2 days", want: 2 * DAY },
    { time: "2days", want: 2 * DAY },
    { time: "2 d", want: 2 * DAY },
    { time: "1 day", want: DAY },
    { time: "48 hours", want: 2 * DAY },
    { time: "2880 minutes", want: 2 * DAY },
    { time: "2879 minutes", want: 2 * DAY - MINUTE },
    { time: "1 week", want: 7 * DAY },
    { time: "1 month", want: 30 * DAY },
    { time: "2 months", want: 60 * DAY },
    { time: "1 year", want: 365.25 * DAY },
    { time: "1 day 24 hours", want: 2 * DAY },
    { time: "1.5 days", want: 1.5 * DAY },
    { time: "0 days", want: 0 },
    // 単位が無い数は ms の規則でミリ秒になる
    { time: "2880", want: 2880 },
    // ms は 100 文字を超える指定を読まない
    { time: `${"0".repeat(94)}2 days`, want: 2 * DAY },
    { time: `${"0".repeat(95)}2 days`, want: null },
    { time: "", want: null },
    { time: "   ", want: null },
    { time: "two days", want: null },
    { time: "2 fortnights", want: null },
    { time: "2 days later", want: null },
  ];
  for (const { time, want } of cases) {
    it(JSON.stringify(time), () => {
      assert.equal(renovateDurationToMs(time), want);
    });
  }
});

describe("checkReleaseAge", () => {
  const renovate = (age: unknown) =>
    JSON.stringify({ vulnerabilityAlerts: { enabled: true, minimumReleaseAge: age } });
  const cases: {
    name: string;
    renovateJson: string;
    workspaceYaml: string;
    ok: boolean;
    message?: RegExp;
  }[] = [
    {
      name: "一致する",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: true,
    },
    {
      name: "単位が違っても長さが同じなら一致する",
      renovateJson: renovate("48 hours"),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: true,
    },
    {
      name: "行末のコメントは読み飛ばす",
      renovateJson: renovate("2 days"),
      workspaceYaml: "# 2 日\nminimumReleaseAge: 2880 # 分\nallowBuilds:\n  esbuild: true\n",
      ok: true,
    },
    {
      name: "pnpm が 1 分短い",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: 2879\n",
      ok: false,
      message: /長さが違う/,
    },
    {
      name: "pnpm が 1 分長い",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: 2881\n",
      ok: false,
      message: /長さが違う/,
    },
    {
      name: "pnpm の値を日として書いてしまった (単位違い)",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: 2\n",
      ok: false,
      message: /長さが違う/,
    },
    {
      name: "Renovate 側に単位が無くミリ秒として読まれる",
      renovateJson: renovate("2880"),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /長さが違う/,
    },
    {
      name: "両方 0",
      renovateJson: renovate("0 days"),
      workspaceYaml: "minimumReleaseAge: 0\n",
      ok: true,
    },
    {
      name: "renovate.json に vulnerabilityAlerts が無い",
      renovateJson: JSON.stringify({}),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /vulnerabilityAlerts が無い/,
    },
    {
      name: "renovate.json に vulnerabilityAlerts.minimumReleaseAge が無い",
      renovateJson: JSON.stringify({ vulnerabilityAlerts: { enabled: true } }),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /minimumReleaseAge が無い/,
    },
    {
      name: "renovate.json の値が null",
      renovateJson: renovate(null),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /文字列でない/,
    },
    {
      name: "renovate.json の値が数",
      renovateJson: renovate(2880),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /文字列でない/,
    },
    {
      name: "renovate.json の値を Renovate の規則で読めない",
      renovateJson: renovate("two days"),
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /Renovate の規則で読めない/,
    },
    {
      name: "renovate.json が JSON でない",
      renovateJson: "{",
      workspaceYaml: "minimumReleaseAge: 2880\n",
      ok: false,
      message: /JSON として読めない/,
    },
    {
      name: "pnpm-workspace.yaml に無い",
      renovateJson: renovate("2 days"),
      workspaceYaml: "allowBuilds:\n  esbuild: true\n",
      ok: false,
      message: /最上位に minimumReleaseAge が無い/,
    },
    {
      name: "pnpm-workspace.yaml では入れ子にしか無い",
      renovateJson: renovate("2 days"),
      workspaceYaml: "catalog:\n  minimumReleaseAge: 2880\n",
      ok: false,
      message: /最上位に minimumReleaseAge が無い/,
    },
    {
      name: "pnpm-workspace.yaml の値が空 (null)",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge:\n",
      ok: false,
      message: /minimumReleaseAge が null$/,
    },
    {
      name: "pnpm-workspace.yaml の値が null",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: null\n",
      ok: false,
      message: /minimumReleaseAge が null$/,
    },
    {
      name: "pnpm-workspace.yaml の値が ~",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: ~\n",
      ok: false,
      message: /minimumReleaseAge が null$/,
    },
    {
      name: "pnpm-workspace.yaml の値が引用符付き",
      renovateJson: renovate("2 days"),
      workspaceYaml: 'minimumReleaseAge: "2880"\n',
      ok: false,
      message: /分の整数として読めない/,
    },
    {
      name: "pnpm-workspace.yaml の値に単位が付いている",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: 2 days\n",
      ok: false,
      message: /分の整数として読めない/,
    },
    {
      name: "pnpm-workspace.yaml の値が負",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: -2880\n",
      ok: false,
      message: /分の整数として読めない/,
    },
    {
      name: "pnpm-workspace.yaml に複数ある",
      renovateJson: renovate("2 days"),
      workspaceYaml: "minimumReleaseAge: 2880\nminimumReleaseAge: 2880\n",
      ok: false,
      message: /複数ある/,
    },
  ];
  for (const { name, renovateJson, workspaceYaml, ok, message } of cases) {
    it(name, () => {
      const result = checkReleaseAge(renovateJson, workspaceYaml);
      assert.equal(result.ok, ok, result.message);
      if (message !== undefined) {
        assert.match(result.message, message);
      }
    });
  }
});

describe("checkLockFileMaintenanceAge", () => {
  const renovate = (lockFileMaintenance: unknown, packageRules?: unknown) =>
    JSON.stringify({ minimumReleaseAge: "7 days", lockFileMaintenance, packageRules });
  const cases: { name: string; renovateJson: string; ok: boolean; message?: RegExp }[] = [
    {
      name: "null なら通る",
      renovateJson: renovate({ enabled: true, minimumReleaseAge: null }),
      ok: true,
    },
    {
      name: "値が無い (全体の 7 日を引き継ぐ)",
      renovateJson: renovate({ enabled: true }),
      ok: false,
      message: /lockFileMaintenance.minimumReleaseAge が null でない: 無し$/,
    },
    {
      name: "lockFileMaintenance が無い",
      renovateJson: JSON.stringify({ minimumReleaseAge: "7 days" }),
      ok: false,
      message: /null でない: 無し$/,
    },
    {
      name: "lockFileMaintenance が null",
      renovateJson: renovate(null),
      ok: false,
      message: /null でない: 無し$/,
    },
    {
      name: "期間を書いた",
      renovateJson: renovate({ minimumReleaseAge: "7 days" }),
      ok: false,
      message: /null でない: "7 days"$/,
    },
    {
      name: "0 日でも null ではない",
      renovateJson: renovate({ minimumReleaseAge: "0 days" }),
      ok: false,
      message: /null でない: "0 days"$/,
    },
    {
      name: "絞ったルールの minimumReleaseAge は当たらない",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: ["major"], minimumReleaseAge: "14 days" },
        { matchUpdateTypes: ["minor", "patch"], minimumReleaseAge: "3 days" },
      ]),
      ok: true,
    },
    {
      name: "minimumReleaseAge を持たないルールは見ない",
      renovateJson: renovate({ minimumReleaseAge: null }, [{ matchManagers: ["npm"], groupName: "npm" }]),
      ok: true,
    },
    {
      name: "lockFileMaintenance に null を当てるルールは通す",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: ["lockFileMaintenance"], minimumReleaseAge: null },
      ]),
      ok: true,
    },
    {
      name: "ルールの側だけに null を書いても、ブロックに無ければ落とす",
      renovateJson: renovate({ enabled: true }, [
        { matchUpdateTypes: ["lockFileMaintenance"], minimumReleaseAge: null },
      ]),
      ok: false,
      message: /lockFileMaintenance.minimumReleaseAge が null でない/,
    },
    {
      name: "matchUpdateTypes の無いルールが期間を持つ",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: ["major"], minimumReleaseAge: "14 days" },
        { matchManagers: ["npm"], minimumReleaseAge: "3 days" },
      ]),
      ok: false,
      message: /packageRules\[1\] の minimumReleaseAge "3 days" が lockFileMaintenance にも当たる/,
    },
    {
      name: "matchUpdateTypes が空のルールが期間を持つ",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: [], minimumReleaseAge: "3 days" },
      ]),
      ok: false,
      message: /packageRules\[0\]/,
    },
    {
      name: "lockFileMaintenance に期間を当てるルール",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: ["patch", "lockFileMaintenance"], minimumReleaseAge: "1 day" },
      ]),
      ok: false,
      message: /packageRules\[0\] の minimumReleaseAge "1 day"/,
    },
    ...(
      [
        ["!major"],
        ["*"],
        ["/.*/"],
        ["lock*"],
        ["lockFileMaint?nance"],
        ["LockFileMaintenance"],
        ["lockfilemaintenance"],
        ["major", "lockFileMAINTENANCE"],
        ["major", "!minor"],
        [1],
      ] as unknown[][]
    ).map((types) => ({
      name: `matchUpdateTypes ${JSON.stringify(types)} は lockFileMaintenance に当たりうる`,
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: types, minimumReleaseAge: "3 days" },
      ]),
      ok: false,
      message: /packageRules\[0\] の minimumReleaseAge "3 days"/,
    })),
    {
      name: "字面どおりの種類を並べたルールは当たらない",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: ["minor", "patch"], minimumReleaseAge: "3 days" },
        { matchUpdateTypes: ["pin", "digest", "pinDigest", "major"], minimumReleaseAge: "3 days" },
      ]),
      ok: true,
    },
    {
      name: "renovate.json が JSON でない",
      renovateJson: "{",
      ok: false,
      message: /JSON として読めない/,
    },
  ];
  for (const { name, renovateJson, ok, message } of cases) {
    it(name, () => {
      const result = checkLockFileMaintenanceAge(renovateJson);
      assert.equal(result.ok, ok, result.message);
      if (message !== undefined) {
        assert.match(result.message, message);
      }
    });
  }
});
