import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { selectPostFiles } from "./post-files.ts";

describe("selectPostFiles", () => {
  const cases: { name: string; names: string[]; posts: string[] }[] = [
    { name: "ファイルなし", names: [], posts: [] },
    { name: "記事だけ", names: ["2025-07-07.md", "2025-07-08.md"], posts: ["2025-07-07.md", "2025-07-08.md"] },
    { name: ".DS_Store だけ", names: [".DS_Store"], posts: [] },
    { name: "記事とほかのファイル", names: [".DS_Store", "2025-07-07.md", "a.png"], posts: ["2025-07-07.md"] },
    { name: "途中や似た拡張子は記事でない", names: ["a.md.bak", "a.mdx", "amd"], posts: [] },
  ];
  for (const { name, names, posts } of cases) {
    it(name, () => {
      assert.deepEqual(selectPostFiles(names), posts);
    });
  }
});
