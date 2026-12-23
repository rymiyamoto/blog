import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { testRunProblems } from "./test-run.ts";

describe("testRunProblems", () => {
  const patterns = ["scripts/lib/*.test.ts"];
  const cases: { name: string; files: string[]; tests: [string, number][]; want: RegExp[] }[] = [
    {
      name: "ファイルが 0",
      files: [],
      tests: [],
      want: [/ファイルが 1 つも見つからない: scripts\/lib\/\*\.test\.ts$/],
    },
    { name: "1 ファイルに 1 件", files: ["a.test.ts"], tests: [["a.test.ts", 1]], want: [] },
    {
      name: "1 ファイルに 0 件",
      files: ["a.test.ts"],
      tests: [["a.test.ts", 0]],
      want: [/走っていない: a\.test\.ts$/],
    },
    {
      name: "件数が無い (読み込めなかった・テストが無い)",
      files: ["a.test.ts"],
      tests: [],
      want: [/走っていない: a\.test\.ts$/],
    },
    {
      name: "複数のうち 0 件のものだけ",
      files: ["a.test.ts", "b.test.ts", "c.test.ts"],
      tests: [
        ["a.test.ts", 30],
        ["b.test.ts", 0],
        ["c.test.ts", 1],
      ],
      want: [/走っていない: b\.test\.ts$/],
    },
    {
      name: "走らせていないファイルの件数は見ない",
      files: ["a.test.ts"],
      tests: [
        ["a.test.ts", 1],
        ["other.test.ts", 0],
      ],
      want: [],
    },
  ];
  for (const { name, files, tests, want } of cases) {
    it(name, () => {
      const got = testRunProblems(patterns, files, new Map(tests));
      assert.equal(got.length, want.length, JSON.stringify(got));
      for (const [i, re] of want.entries()) {
        assert.match(got[i] ?? "", re);
      }
    });
  }
});
