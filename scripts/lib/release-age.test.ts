import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkLockFileMaintenanceAge,
  checkReleaseAge,
  renovateDurationToMs,
} from "./release-age.ts";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
  // lockFileMaintenance は待たない設定にして、ほかのキーだけを変える
  const withNull = (config: Record<string, unknown>) =>
    JSON.stringify({ lockFileMaintenance: { minimumReleaseAge: null }, ...config });
  const presets = ["config:recommended", ":semanticCommits", ":semanticCommitTypeAll(chore)"];
  // 期待値は Renovate 45.49.8 のシミュレーションで確かめた。null は待たない (通る)
  const A = { minimumReleaseAge: "3 days" };
  const M = { matchManagers: ["npm"] };
  const LFM = { minimumReleaseAge: null };
  const LFM_RULES_NEST = {
    ...M,
    lockFileMaintenance: { packageRules: [A] },
    packageRules: [{ lockFileMaintenance: { packageRules: [{ matchUpdateTypes: ["major"] }] } }],
  };
  // 言語のキー (js) の中の待つ設定は、入れ子のどの段のルールでも当たる
  const jsInNest: [string, Record<string, unknown>, string][] = [
    [
      "入れ子の外のルールの js の lockFileMaintenance",
      { ...M, js: { lockFileMaintenance: A }, packageRules: [M] },
      "[0].js.lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "入れ子の内のルールの js の lockFileMaintenance",
      { ...M, packageRules: [{ ...M, js: { lockFileMaintenance: A } }] },
      "[0].packageRules[0].js.lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "入れ子の内のルールの js のルールの期間",
      { ...M, packageRules: [{ ...M, js: { packageRules: [A] } }] },
      "[0].packageRules[0].js.packageRules[0] の minimumReleaseAge",
    ],
  ];
  const simulated: [string, Record<string, unknown>, string | null][] = [
    ...jsInNest.flatMap(([name, rule, at]): [string, Record<string, unknown>, string][] => [
      [name, { packageRules: [rule] }, `packageRules${at}`],
      [
        `lockFileMaintenance の中の${name}`,
        { lockFileMaintenance: { ...LFM, packageRules: [rule] } },
        `lockFileMaintenance.packageRules${at}`,
      ],
      [`マネージャーの${name}`, { npm: { packageRules: [rule] } }, `npm.packageRules${at}`],
    ]),
    [
      "マネージャーの lockFileMaintenance の中のルールの期間",
      { npm: { lockFileMaintenance: { packageRules: [{ ...M, ...A }] } } },
      "npm.lockFileMaintenance.packageRules[0] の minimumReleaseAge",
    ],
    [
      "マネージャーの lockFileMaintenance の中のルールの lockFileMaintenance",
      { npm: { lockFileMaintenance: { packageRules: [{ ...M, lockFileMaintenance: A }] } } },
      "npm.lockFileMaintenance.packageRules[0].lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "マネージャーの lockFileMaintenance の中のルールの stabilityDays",
      { npm: { lockFileMaintenance: { packageRules: [{ ...M, stabilityDays: 3 }] } } },
      "npm.lockFileMaintenance.packageRules[0] の stabilityDays",
    ],
    [
      "ルールの lockFileMaintenance の中のルールの期間",
      { packageRules: [{ ...M, lockFileMaintenance: { packageRules: [{ ...M, ...A }] } }] },
      "packageRules[0].lockFileMaintenance.packageRules[0] の minimumReleaseAge",
    ],
    [
      "ルールの lockFileMaintenance の中のルールの stabilityDays",
      { packageRules: [{ ...M, lockFileMaintenance: { packageRules: [{ stabilityDays: 3 }] } }] },
      "packageRules[0].lockFileMaintenance.packageRules[0] の stabilityDays",
    ],
    [
      "入れ子のルールの期間",
      { packageRules: [{ ...M, packageRules: [{ ...M, ...A }] }] },
      "packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "入れ子のルールの stabilityDays",
      { packageRules: [{ ...M, packageRules: [{ stabilityDays: 3 }] }] },
      "packageRules[0].packageRules[0] の stabilityDays",
    ],
    [
      "入れ子のルールの lockFileMaintenance",
      { packageRules: [{ ...M, packageRules: [{ ...M, lockFileMaintenance: A }] }] },
      "packageRules[0].packageRules[0] の lockFileMaintenance",
    ],
    [
      "lockFileMaintenance の中の入れ子のルールの期間",
      { lockFileMaintenance: { ...LFM, packageRules: [{ ...M, packageRules: [{ ...M, ...A }] }] } },
      "lockFileMaintenance.packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "入れ子の 2 つ目のルールの期間",
      { packageRules: [{ ...M, packageRules: [{ matchUpdateTypes: ["major"] }, A] }] },
      "packageRules[0].packageRules[1] の minimumReleaseAge",
    ],
    [
      "3 段の入れ子のルールの期間",
      { packageRules: [{ ...M, packageRules: [{ ...M, packageRules: [A] }] }] },
      "packageRules[0].packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "外の lockFileMaintenance を内のルールが引き継ぐ",
      { packageRules: [{ lockFileMaintenance: A, packageRules: [M] }] },
      "packageRules[0] の lockFileMaintenance",
    ],
    [
      "外と内の lockFileMaintenance は中身ごとに重なる",
      {
        packageRules: [
          { lockFileMaintenance: A, packageRules: [{ lockFileMaintenance: { enabled: true } }] },
        ],
      },
      "packageRules[0] の lockFileMaintenance",
    ],
    [
      "外の lockFileMaintenance の期間は、内の lockFileMaintenance: true と重なっても残る",
      {
        packageRules: [
          { ...M, lockFileMaintenance: A, packageRules: [{ lockFileMaintenance: true }] },
        ],
      },
      "packageRules[0] の lockFileMaintenance",
    ],
    [
      "外の lockFileMaintenance と内の patch の matchUpdateTypes はつながる",
      {
        packageRules: [
          {
            matchUpdateTypes: ["lockFileMaintenance"],
            ...A,
            packageRules: [{ matchUpdateTypes: ["patch"] }],
          },
        ],
      },
      "packageRules[0] の minimumReleaseAge",
    ],
    [
      "外と内の lockFileMaintenance.packageRules はつながる",
      { packageRules: [LFM_RULES_NEST] },
      "packageRules[0] の lockFileMaintenance",
    ],
    [
      "lockFileMaintenance の中で、外と内の lockFileMaintenance.packageRules はつながる",
      { lockFileMaintenance: { ...LFM, packageRules: [LFM_RULES_NEST] } },
      "lockFileMaintenance.packageRules[0] の lockFileMaintenance",
    ],
    [
      "期間の無い入れ子のルール",
      { packageRules: [{ ...M, packageRules: [{ matchPackageNames: ["x"], enabled: false }] }] },
      null,
    ],
    [
      "入れ子の 1 つ目のルールが期間を持ち、2 つ目は持たない",
      { packageRules: [{ ...M, packageRules: [{ ...M, ...A }, M] }] },
      "packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "1 つ目のルールが期間を持ち、2 つ目は持たない",
      { packageRules: [{ ...M, ...A }, M] },
      "packageRules[0] の minimumReleaseAge",
    ],
    [
      "外の major を内の lockFileMaintenance が上書きする",
      {
        packageRules: [
          {
            matchUpdateTypes: ["major"],
            packageRules: [{ matchUpdateTypes: ["lockFileMaintenance"], ...A }],
          },
        ],
      },
      "packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "lockFileMaintenance の中の major のルール",
      { lockFileMaintenance: { ...LFM, packageRules: [{ matchUpdateTypes: ["major"], ...A }] } },
      null,
    ],
    [
      "major に絞ったルールの lockFileMaintenance",
      { packageRules: [{ matchUpdateTypes: ["major"], lockFileMaintenance: A }] },
      null,
    ],
    [
      "minor・patch に絞ったルールの lockFileMaintenance",
      { packageRules: [{ matchUpdateTypes: ["minor", "patch"], lockFileMaintenance: A }] },
      null,
    ],
    [
      "lockFileMaintenance に絞ったルールの lockFileMaintenance",
      { packageRules: [{ matchUpdateTypes: ["lockFileMaintenance"], lockFileMaintenance: A }] },
      "packageRules[0].lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "major と lockFileMaintenance のルールの lockFileMaintenance",
      {
        packageRules: [
          { matchUpdateTypes: ["major", "lockFileMaintenance"], lockFileMaintenance: A },
        ],
      },
      "packageRules[0].lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "matchUpdateTypes の無いルールの lockFileMaintenance",
      { packageRules: [{ lockFileMaintenance: A }] },
      "packageRules[0].lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "!major のルールの lockFileMaintenance",
      { packageRules: [{ matchUpdateTypes: ["!major"], lockFileMaintenance: A }] },
      "packageRules[0].lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "2 つ目のルールの lockFileMaintenance",
      { packageRules: [{ matchUpdateTypes: ["major"] }, { ...M, lockFileMaintenance: A }] },
      "packageRules[1].lockFileMaintenance.minimumReleaseAge",
    ],
    [
      "マネージャーの 2 つ目のルールの lockFileMaintenance",
      { npm: { packageRules: [M, { ...M, lockFileMaintenance: { stabilityDays: 3 } }] } },
      "npm.packageRules[1].lockFileMaintenance.stabilityDays",
    ],
    [
      "ルールの中の vulnerabilityAlerts",
      { packageRules: [{ ...M, vulnerabilityAlerts: A }] },
      null,
    ],
  ];
  // Renovate は待たないが、入れ子の重ね方を写さずに済むよう、わざと落とすもの
  const stricter: [string, Record<string, unknown>, string][] = [
    [
      "外の major を内のルールが引き継ぐ",
      { packageRules: [{ matchUpdateTypes: ["major"], packageRules: [{ ...M, ...A }] }] },
      "packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "間の major を内のルールが引き継ぐ",
      {
        packageRules: [
          { ...M, packageRules: [{ matchUpdateTypes: ["major"], packageRules: [A] }] },
        ],
      },
      "packageRules[0].packageRules[0].packageRules[0] の minimumReleaseAge",
    ],
    [
      "外のルールの期間は、内のルールが major に絞れば当たらない",
      { packageRules: [{ ...A, packageRules: [{ matchUpdateTypes: ["major"] }] }] },
      "packageRules[0] の minimumReleaseAge",
    ],
    [
      "内のルールが無ければ外のルールは残らない",
      { packageRules: [{ ...A, packageRules: [] }] },
      "packageRules[0] の minimumReleaseAge",
    ],
  ];
  // 入れ子のどの段でも、major に絞っても、待つ期間 (null を除く) と lockFileMaintenance (null も) は落とす。
  // Renovate は major に絞ったルールでは待たないので、落とすものはどれも Renovate より厳しい
  const nestedRuleAt: [string, (rule: Record<string, unknown>) => unknown][] = [
    ["packageRules[0]", (rule) => ({ ...rule, packageRules: [M] })],
    ["packageRules[0].packageRules[0]", (rule) => ({ ...M, packageRules: [rule, M] })],
    ["packageRules[0].packageRules[1]", (rule) => ({ ...M, packageRules: [M, rule] })],
    [
      "packageRules[0].packageRules[0].packageRules[0]",
      (rule) => ({ ...M, packageRules: [{ ...M, packageRules: [rule] }] }),
    ],
  ];
  const nestedValues: [string, unknown, boolean][] = [
    ["minimumReleaseAge", null, true],
    ["minimumReleaseAge", "0 days", false],
    ["minimumReleaseAge", "3 days", false],
    ["stabilityDays", null, true],
    ["stabilityDays", 0, false],
    ["stabilityDays", 3, false],
    ["lockFileMaintenance", null, false],
    ["lockFileMaintenance", true, false],
    ["lockFileMaintenance", false, false],
    ["lockFileMaintenance", { enabled: true }, false],
    ["lockFileMaintenance", { minimumReleaseAge: null }, false],
  ];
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
    ...(
      [
        [0, /packageRules\[0\] の stabilityDays 0 が lockFileMaintenance にも当たる/],
        [null, undefined],
        [3, /packageRules\[0\] の stabilityDays 3 が lockFileMaintenance にも当たる/],
      ] as [unknown, RegExp | undefined][]
    ).map(([days, message]) => ({
      name: `ルールの stabilityDays: ${JSON.stringify(days)}`,
      renovateJson: renovate({ minimumReleaseAge: null }, [{ stabilityDays: days }]),
      ok: message === undefined,
      message,
    })),
    {
      name: "ルールの stabilityDays も matchUpdateTypes で絞れば当たらない",
      renovateJson: renovate({ minimumReleaseAge: null }, [
        { matchUpdateTypes: ["major"], stabilityDays: 14 },
      ]),
      ok: true,
    },
    ...(
      [
        [0, /lockFileMaintenance.stabilityDays 0 が lockFileMaintenance を待たせる/],
        [null, undefined],
        [3, /lockFileMaintenance.stabilityDays 3 が lockFileMaintenance を待たせる/],
      ] as [unknown, RegExp | undefined][]
    ).map(([days, message]) => ({
      name: `lockFileMaintenance.stabilityDays: ${JSON.stringify(days)}`,
      renovateJson: renovate({ minimumReleaseAge: null, stabilityDays: days }),
      ok: message === undefined,
      message,
    })),
    ...["npm", "pnpm", "dockerfile", "github-actions"].flatMap((manager) => [
      {
        name: `${manager} の matchUpdateTypes の無いルールが期間を持つ`,
        renovateJson: withNull({
          [manager]: {
            packageRules: [{ matchUpdateTypes: ["major"] }, { minimumReleaseAge: "3 days" }],
          },
        }),
        ok: false,
        message: new RegExp(
          `${manager}\\.packageRules\\[1\\] の minimumReleaseAge "3 days" が lockFileMaintenance にも当たる`,
        ),
      },
      {
        name: `${manager} の matchUpdateTypes で絞ったルールは当たらない`,
        renovateJson: withNull({
          [manager]: {
            packageRules: [{ matchUpdateTypes: ["major"], minimumReleaseAge: "3 days" }],
          },
        }),
        ok: true,
      },
    ]),
    {
      name: "マネージャーのルールの stabilityDays",
      renovateJson: withNull({ npm: { packageRules: [{ stabilityDays: 3 }] } }),
      ok: false,
      message: /npm\.packageRules\[0\] の stabilityDays 3/,
    },
    {
      name: "マネージャーの lockFileMaintenance に期間",
      renovateJson: withNull({ npm: { lockFileMaintenance: { minimumReleaseAge: "3 days" } } }),
      ok: false,
      message: /npm\.lockFileMaintenance\.minimumReleaseAge "3 days" が lockFileMaintenance を待たせる/,
    },
    {
      name: "マネージャーの lockFileMaintenance に stabilityDays",
      renovateJson: withNull({ pnpm: { lockFileMaintenance: { stabilityDays: 3 } } }),
      ok: false,
      message: /pnpm\.lockFileMaintenance\.stabilityDays 3/,
    },
    {
      name: "マネージャーの lockFileMaintenance が null・無しなら通る",
      renovateJson: withNull({
        npm: { lockFileMaintenance: { minimumReleaseAge: null, stabilityDays: null } },
        pnpm: { lockFileMaintenance: { enabled: true } },
        dockerfile: { enabled: true },
      }),
      ok: true,
    },
    ...(
      [
        [{ minimumReleaseAge: "3 days" }, /minimumReleaseAge "3 days"/],
        [{ minimumReleaseAge: null }, undefined],
        [{ enabled: true }, undefined],
        [{ stabilityDays: 3 }, /stabilityDays 3/],
      ] as [unknown, RegExp | undefined][]
    ).flatMap(([lockFileMaintenance, message]) =>
      (
        [
          ["", (rule: unknown) => withNull({ packageRules: [rule] })],
          ["npm.", (rule: unknown) => withNull({ npm: { packageRules: [rule] } })],
        ] as [string, (rule: unknown) => string][]
      ).map(([prefix, config]) => ({
        name: `${prefix}packageRules の lockFileMaintenance: ${JSON.stringify(lockFileMaintenance)}`,
        renovateJson: config({ matchManagers: ["npm"], lockFileMaintenance }),
        ok: message === undefined,
        message:
          message === undefined
            ? undefined
            : new RegExp(
                `^renovate.json の ${prefix.replace(".", "\\.")}packageRules\\[0\\]\\.lockFileMaintenance\\.${message.source}`,
              ),
      })),
    ),
    {
      name: "lockFileMaintenance の中の packageRules も見る",
      renovateJson: JSON.stringify({
        lockFileMaintenance: {
          minimumReleaseAge: null,
          packageRules: [{ minimumReleaseAge: "3 days" }],
        },
      }),
      ok: false,
      message: /lockFileMaintenance\.packageRules\[0\] の minimumReleaseAge/,
    },
    {
      name: "vulnerabilityAlerts は lockFileMaintenance に当たらないので見ない",
      renovateJson: withNull({
        vulnerabilityAlerts: {
          minimumReleaseAge: "2 days",
          lockFileMaintenance: { minimumReleaseAge: "2 days" },
          packageRules: [{ minimumReleaseAge: "2 days" }],
        },
      }),
      ok: true,
    },
    { name: "いまの extends は通る", renovateJson: withNull({ extends: presets }), ok: true },
    {
      name: "文字列 1 つの extends も通る",
      renovateJson: withNull({ extends: "config:recommended" }),
      ok: true,
    },
    { name: "空の extends は通る", renovateJson: withNull({ extends: [] }), ok: true },
    {
      name: "config:best-practices を足した",
      renovateJson: withNull({ extends: [...presets, "config:best-practices"] }),
      ok: false,
      message:
        /extends の "config:best-practices" は確かめていないプリセット。.*KNOWN_PRESETS に足す$/,
    },
    {
      name: "文字列 1 つの知らない extends",
      renovateJson: withNull({ extends: "config:best-practices" }),
      ok: false,
      message: /extends の "config:best-practices" は確かめていない/,
    },
    {
      name: "引数だけ違うプリセット",
      renovateJson: withNull({ extends: [":semanticCommitTypeAll(fix)"] }),
      ok: false,
      message: /":semanticCommitTypeAll\(fix\)" は確かめていない/,
    },
    {
      name: "配列でも文字列でもない extends",
      renovateJson: withNull({ extends: { preset: "config:recommended" } }),
      ok: false,
      message: /extends の \{"preset":"config:recommended"\} は確かめていない/,
    },
    {
      name: "マネージャーの中の extends",
      renovateJson: withNull({ npm: { extends: ["config:best-practices"] } }),
      ok: false,
      message: /npm\.extends の "config:best-practices"/,
    },
    {
      name: "packageRules の中の extends",
      renovateJson: withNull({ packageRules: [{ extends: ["config:best-practices"] }] }),
      ok: false,
      message: /packageRules\[0\]\.extends の "config:best-practices"/,
    },
    ...simulated.map(([name, config, at]) => ({
      name: `Renovate と同じ結果: ${name}`,
      renovateJson: withNull(config),
      ok: at === null,
      message: at === null ? undefined : new RegExp(`^renovate\\.json の ${escapeRegExp(at)}`),
    })),
    ...stricter.map(([name, config, at]) => ({
      name: `Renovate より厳しく落とす: ${name}`,
      renovateJson: withNull(config),
      ok: false,
      message: new RegExp(`^renovate\\.json の ${escapeRegExp(at)} .*入れ子の packageRules の中では`),
    })),
    {
      name: "Renovate より厳しく落とす: 入れ子の内のルールを major に絞っても、js の中は探す",
      renovateJson: withNull({
        packageRules: [
          { ...M, packageRules: [{ matchUpdateTypes: ["major"], js: { lockFileMaintenance: A } }] },
        ],
      }),
      ok: false,
      message:
        /^renovate\.json の packageRules\[0\]\.packageRules\[0\]\.js\.lockFileMaintenance\.minimumReleaseAge/,
    },
    ...nestedRuleAt.flatMap(([at, place]) =>
      nestedValues.map(([key, value, ok]) => ({
        name: `入れ子の ${at} の ${key}: ${JSON.stringify(value)}`,
        renovateJson: withNull({
          packageRules: [place({ matchUpdateTypes: ["major"], [key]: value })],
        }),
        ok,
        message: ok
          ? undefined
          : new RegExp(
              `^renovate\\.json の ${escapeRegExp(`${at} の ${key} ${JSON.stringify(value)}`)} が入れ子の packageRules の中にある。` +
                "入れ子の packageRules の中では待つ期間と lockFileMaintenance を書かない",
            ),
      })),
    ),
    {
      name: "入れ子の内のルールが null",
      renovateJson: withNull({ packageRules: [{ ...M, packageRules: [null, M] }] }),
      ok: true,
    },
    {
      name: "入れ子の内のルールが null でも、後のルールを見る",
      renovateJson: withNull({ packageRules: [{ ...M, packageRules: [null, { ...M, ...A }] }] }),
      ok: false,
      message: /^renovate\.json の packageRules\[0\]\.packageRules\[1\] の minimumReleaseAge/,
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
  // 入れ子の段ごとに辿り直すと時間が 2 の累乗で増え、24 段で数秒かかる。もっと深くすると、壊れたときに
  // 落ちずに終わらなくなるので、この深さで時間を測る
  it("24 段の入れ子も 1 秒以内に見終わる", () => {
    let rule: Record<string, unknown> = M;
    for (let i = 0; i < 24; i++) {
      rule = { ...M, packageRules: [rule] };
    }
    const start = performance.now();
    const result = checkLockFileMaintenanceAge(withNull({ packageRules: [rule] }));
    const elapsed = performance.now() - start;
    assert.equal(result.ok, true, result.message);
    assert.ok(elapsed < 1000, `${elapsed} ms かかった`);
  });
});
