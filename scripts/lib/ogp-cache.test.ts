import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { missingUrls, type OgpCache, removeUnusedXPosts, unusedXPostUrls } from "./ogp-cache.ts";

const A = "https://example.com/a";
const B = "https://example.com/b";
const POST = "https://x.com/jack/status/20?s=20";
const PROFILE = "https://x.com/jack";
const ogp = (title: string) => ({ title, description: "", image: "" });

describe("missingUrls", () => {
  const cases: { name: string; markdown: string; cache: OgpCache; missing: string[] }[] = [
    { name: "URL の行が無い", markdown: "本文\n", cache: {}, missing: [] },
    { name: "すべてある", markdown: `${A}\n\n${B}\n`, cache: { [A]: ogp("a"), [B]: ogp("b") }, missing: [] },
    { name: "1 つ無い", markdown: `${A}\n\n${B}\n`, cache: { [A]: ogp("a") }, missing: [B] },
    { name: "すべて無い", markdown: `${B}\n\n${A}\n`, cache: {}, missing: [B, A] },
    { name: "同じ URL は 1 回だけ", markdown: `${A}\n\n${A}\n`, cache: {}, missing: [A] },
    { name: "題名が空でも書いてあればよい", markdown: A, cache: { [A]: ogp("") }, missing: [] },
    { name: "X のポストは含めない", markdown: `${POST}\n\n${PROFILE}\n`, cache: {}, missing: [PROFILE] },
    { name: "コードブロックの中は見ない", markdown: `\`\`\`\n${A}\n\`\`\`\n`, cache: {}, missing: [] },
  ];
  for (const { name, markdown, cache, missing } of cases) {
    it(name, () => {
      assert.deepEqual(missingUrls(markdown, cache), missing);
    });
  }
});

describe("unusedXPostUrls と removeUnusedXPosts", () => {
  // 書き直したかどうかが分かるよう、保存するときとは違う形で置く
  const cases: { name: string; cache: OgpCache; unused: string[]; saved: string }[] = [
    { name: "空", cache: {}, unused: [], saved: "{}" },
    { name: "X のポストが無ければ書き直さない", cache: { [PROFILE]: ogp("") }, unused: [], saved: JSON.stringify({ [PROFILE]: ogp("") }) },
    { name: "X のポストだけを消す", cache: { [A]: ogp("a"), [POST]: ogp("X"), [PROFILE]: ogp("") }, unused: [POST], saved: `${JSON.stringify({ [A]: ogp("a"), [PROFILE]: ogp("") }, null, 2)}\n` },
    { name: "X のポストしか無い", cache: { [POST]: ogp("X") }, unused: [POST], saved: "{}\n" },
  ];
  for (const { name, cache, unused, saved } of cases) {
    it(name, (t) => {
      const dir = mkdtempSync(join(tmpdir(), "ogp-cache-"));
      t.after(() => rmSync(dir, { recursive: true }));
      const file = join(dir, "ogp-cache.json");
      writeFileSync(file, JSON.stringify(cache));

      assert.deepEqual(unusedXPostUrls(cache), unused);
      removeUnusedXPosts(file);
      assert.equal(readFileSync(file, "utf8"), saved);
    });
  }
});
