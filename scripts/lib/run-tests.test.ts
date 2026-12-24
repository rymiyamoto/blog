// scripts/run-tests.ts を別のプロセスで動かし、終了コードを確かめる。テストのファイルは
// scripts/lib/fixtures/run-tests/ に置き、テストの glob (scripts/lib/*.test.ts) には当てない
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = join(import.meta.dirname, "..", "..");
const fixture = (name: string) => `scripts/lib/fixtures/run-tests/${name}`;

describe("run-tests の終了コード", () => {
  const cases: { name: string; patterns: string[]; want: number }[] = [
    { name: "通るテストだけなら 0", patterns: [fixture("pass.ts")], want: 0 },
    { name: "glob で当てても通れば 0", patterns: [fixture("pas*.ts")], want: 0 },
    { name: "落ちるテストがあれば 1", patterns: [fixture("pass.ts"), fixture("fail.ts")], want: 1 },
    {
      name: "テストが 0 件のファイルがあれば 1",
      patterns: [fixture("pass.ts"), fixture("empty.ts")],
      want: 1,
    },
    {
      name: "describe だけでテストが 0 件のファイルがあれば 1",
      patterns: [fixture("pass.ts"), fixture("suite-only.ts")],
      want: 1,
    },
    {
      name: "skip・todo のテストしか無いファイルがあれば 1",
      patterns: [fixture("pass.ts"), fixture("skip-only.ts")],
      want: 1,
    },
    {
      name: "skip のテストがあっても走るテストがあれば 0",
      patterns: [fixture("skip-and-pass.ts")],
      want: 0,
    },
    { name: "当たるファイルが無ければ 1", patterns: [fixture("nothing-*.ts")], want: 1 },
    {
      name: "ほかの glob が当たっていても、何にも当たらない glob があれば 1",
      patterns: [fixture("pass.ts"), fixture("nothing-*.ts")],
      want: 1,
    },
    { name: "絶対パスで渡しても通れば 0", patterns: [join(root, fixture("pass.ts"))], want: 0 },
    {
      name: "絶対パスの glob で当てても通れば 0",
      patterns: [join(root, fixture("pas*.ts"))],
      want: 0,
    },
    {
      name: "絶対パスで渡しても skip しか無ければ 1",
      patterns: [join(root, fixture("skip-only.ts"))],
      want: 1,
    },
    { name: "glob を渡さなければ 2", patterns: [], want: 2 },
  ];
  // テストのプロセスから引き継ぐと、子の node:test がテストランナーの子として動いてしまう
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  for (const { name, patterns, want } of cases) {
    it(name, () => {
      const got = spawnSync(process.execPath, ["scripts/run-tests.ts", ...patterns], {
        cwd: root,
        env,
        encoding: "utf8",
        // 子が止まったときに待ち続けず落とす
        timeout: 30_000,
      });
      assert.equal(got.status, want, `${got.stdout}\n${got.stderr}`);
    });
  }
});
