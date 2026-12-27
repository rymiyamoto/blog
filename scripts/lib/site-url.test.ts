import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalUrl, publicUrl } from "./site-url.ts";

const ORIGIN = "https://blog.pandam.dev";

const cases: { name: string; file: string; path: string; url: string | undefined }[] = [
  { name: "トップ", file: "index.md", path: "", url: `${ORIGIN}/` },
  { name: "入れ子の index", file: "posts/index.md", path: "posts/", url: `${ORIGIN}/posts/` },
  { name: "2 段の入れ子の index", file: "a/b/index.md", path: "a/b/", url: `${ORIGIN}/a/b/` },
  { name: "index で終わる名前", file: "tags/reindex.md", path: "tags/reindex", url: `${ORIGIN}/tags/reindex` },
  { name: "index で始まる名前", file: "index-a.md", path: "index-a", url: `${ORIGIN}/index-a` },
  { name: "index という名前のフォルダ", file: "index/a.md", path: "index/a", url: `${ORIGIN}/index/a` },
  { name: "最上位のページ", file: "about.md", path: "about", url: `${ORIGIN}/about` },
  { name: "記事", file: "posts/2025-07-07.md", path: "posts/2025-07-07", url: `${ORIGIN}/posts/2025-07-07` },
  { name: "日本語", file: "tags/web開発.md", path: "tags/web開発", url: `${ORIGIN}/tags/web%E9%96%8B%E7%99%BA` },
  { name: "点を含むタグ", file: "tags/Node.js.md", path: "tags/Node.js", url: `${ORIGIN}/tags/Node.js` },
  { name: "途中に .md を含むタグ", file: "tags/a.md b.md", path: "tags/a.md b", url: `${ORIGIN}/tags/a.md%20b` },
  { name: "記号", file: "tags/Q&A <T> +;.md", path: "tags/Q&A <T> +;", url: `${ORIGIN}/tags/Q%26A%20%3CT%3E%20%2B%3B` },
  { name: "URL の区切りになる記号", file: "tags/C#?.md", path: "tags/C#?", url: `${ORIGIN}/tags/C%23%3F` },
  { name: "% は文字として 1 回だけ変換", file: "tags/%E9.md", path: "tags/%E9", url: `${ORIGIN}/tags/%25E9` },
  { name: "404", file: "404.md", path: "404", url: undefined },
  { name: "404 という名前のタグ", file: "tags/404.md", path: "tags/404", url: `${ORIGIN}/tags/404` },
  { name: "404 で始まる名前", file: "4040.md", path: "4040", url: `${ORIGIN}/4040` },
];

describe("canonicalUrl", () => {
  for (const { name, file, url } of cases) {
    it(name, () => assert.equal(canonicalUrl(file), url));
  }
});

describe("publicUrl", () => {
  for (const { name, path, url } of cases) {
    it(name, () => assert.equal(publicUrl(path), url));
  }
});
