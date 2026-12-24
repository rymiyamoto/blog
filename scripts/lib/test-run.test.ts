import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type PatternMatch, type TestCounts, testRunProblems } from "./test-run.ts";

const counts = (tests: number, skipped = 0, todo = 0): TestCounts => ({ tests, skipped, todo });

describe("testRunProblems", () => {
  const pattern = "scripts/lib/*.test.ts";
  // glob ごとの当たり方を省いたケースは、1 つの glob が files のすべてに当たったとみなす。
  const cases: {
    name: string;
    matches?: PatternMatch[];
    files: string[];
    counts: [string, TestCounts][];
    want: RegExp[];
  }[] = [
    {
      name: "ファイルが 0",
      files: [],
      counts: [],
      want: [/ファイルが 1 つも見つからない: scripts\/lib\/\*\.test\.ts$/],
    },
    {
      name: "1 ファイルに 1 件",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(1)]],
      want: [],
    },
    {
      name: "1 ファイルに 0 件",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(0)]],
      want: [/^テストが 1 件も走っていない: a\.test\.ts$/],
    },
    {
      name: "件数が無い (読み込めなかった・テストが無い)",
      files: ["a.test.ts"],
      counts: [],
      want: [/^テストが 1 件も走っていない: a\.test\.ts$/],
    },
    {
      name: "skip だけ",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(2, 2, 0)]],
      want: [/skip・todo のテストしか無く、1 件も走っていない: a\.test\.ts$/],
    },
    {
      name: "todo だけ",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(1, 0, 1)]],
      want: [/skip・todo のテストしか無く、1 件も走っていない: a\.test\.ts$/],
    },
    {
      name: "skip と todo だけ",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(2, 1, 1)]],
      want: [/skip・todo のテストしか無く、1 件も走っていない: a\.test\.ts$/],
    },
    {
      name: "skip 1 件と走った 1 件",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(2, 1, 0)]],
      want: [],
    },
    {
      name: "todo 1 件と走った 1 件",
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(2, 0, 1)]],
      want: [],
    },
    {
      name: "複数のうち 0 件のもの・skip だけのものだけ",
      files: ["a.test.ts", "b.test.ts", "c.test.ts", "d.test.ts"],
      counts: [
        ["a.test.ts", counts(30, 3, 2)],
        ["b.test.ts", counts(0)],
        ["c.test.ts", counts(1)],
        ["d.test.ts", counts(3, 3)],
      ],
      want: [/走っていない: b\.test\.ts$/, /走っていない: d\.test\.ts$/],
    },
    {
      name: "走らせていないファイルの件数は見ない",
      files: ["a.test.ts"],
      counts: [
        ["a.test.ts", counts(1)],
        ["other.test.ts", counts(0)],
        ["skipped.test.ts", counts(1, 1)],
      ],
      want: [],
    },
    {
      name: "2 つの glob のうち 1 つが何にも当たらない",
      matches: [
        { pattern: "a.*.ts", files: ["a.test.ts"] },
        { pattern: "typo.*.ts", files: [] },
      ],
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(1)]],
      want: [/^テストのファイルが 1 つも見つからない: typo\.\*\.ts$/],
    },
    {
      name: "2 つの glob がどちらも何にも当たらない",
      matches: [
        { pattern: "x.*.ts", files: [] },
        { pattern: "y.*.ts", files: [] },
      ],
      files: [],
      counts: [],
      want: [/見つからない: x\.\*\.ts$/, /見つからない: y\.\*\.ts$/],
    },
    {
      name: "2 つの glob が同じファイルに当たる",
      matches: [
        { pattern: "a.*.ts", files: ["a.test.ts"] },
        { pattern: "*.test.ts", files: ["a.test.ts"] },
      ],
      files: ["a.test.ts"],
      counts: [["a.test.ts", counts(1)]],
      want: [],
    },
  ];
  for (const { name, matches, files, counts, want } of cases) {
    it(name, () => {
      const got = testRunProblems(matches ?? [{ pattern, files }], files, new Map(counts));
      assert.equal(got.length, want.length, JSON.stringify(got));
      for (const [i, re] of want.entries()) {
        assert.match(got[i] ?? "", re);
      }
    });
  }
});
