import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unusableTagProblems, type TaggedPost } from "./unusable-tags.ts";

describe("unusableTagProblems", () => {
  const post = (tags: unknown, file = "a.md"): TaggedPost => ({ file, tags });
  const cases: { name: string; posts: TaggedPost[]; unusable: [file: string, tag: string][] }[] = [
    { name: "記事なし", posts: [], unusable: [] },
    { name: "タグなし", posts: [post(undefined), post([])], unusable: [] },
    {
      name: "使えるタグ",
      posts: [post(["web開発", "Go(言語)", "Node.js", "Q&A", "<T>", `"'`, "..", 2026])],
      unusable: [],
    },
    { name: "間の /", posts: [post(["CI/CD"])], unusable: [["a.md", "CI/CD"]] },
    { name: "端の /", posts: [post(["/a", "a/"])], unusable: [["a.md", "/a"], ["a.md", "a/"]] },
    { name: "docs/tags の外", posts: [post(["../index"])], unusable: [["a.md", "../index"]] },
    { name: "\\ と ?", posts: [post(["a\\b", "a?"])], unusable: [["a.md", "a\\b"], ["a.md", "a?"]] },
    {
      name: "使えないものをすべて挙げる",
      posts: [post(["x", "a/b"]), post(["x"], "b.md"), post(["c/d", "x"], "c.md")],
      unusable: [["a.md", "a/b"], ["c.md", "c/d"]],
    },
  ];
  for (const { name, posts, unusable } of cases) {
    it(name, () => {
      assert.deepEqual(
        unusableTagProblems(posts),
        unusable.map(([file, tag]) => `${file} のタグ「${tag}」は使えません (/ \\ ? はタグに使えない文字です)`),
      );
    });
  }
});
