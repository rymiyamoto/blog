import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { missingUrls, type OgpCache, serializeOgpCache } from "./ogp-cache.ts";

const A = "https://example.com/a";
const B = "https://example.com/b";
const UPPER = "https://example.com/Z";
const ogp = (title: string) => ({ title, description: "", image: "" });

describe("serializeOgpCache", () => {
  const cases: { name: string; cache: OgpCache; urls: string[] }[] = [
    { name: "空", cache: {}, urls: [] },
    { name: "1 件", cache: { [A]: ogp("a") }, urls: [A] },
    { name: "並んでいる", cache: { [A]: ogp("a"), [B]: ogp("b") }, urls: [A, B] },
    { name: "並んでいない", cache: { [B]: ogp("b"), [A]: ogp("a"), [UPPER]: ogp("z") }, urls: [UPPER, A, B] },
    { name: "実体参照と改行はそのまま", cache: { [A]: ogp("&quot;a&#x27;\r\n") }, urls: [A] },
  ];
  for (const { name, cache, urls } of cases) {
    it(name, () => {
      const text = serializeOgpCache(cache);
      const parsed = JSON.parse(text);
      assert.deepEqual(Object.keys(parsed), urls);
      assert.deepEqual(parsed, cache);
      assert.equal(serializeOgpCache(parsed), text);
      assert.ok(text.endsWith("}\n"));
    });
  }
});

describe("missingUrls", () => {
  const cases: { name: string; markdown: string; cache: OgpCache; missing: string[] }[] = [
    { name: "URL の行が無い", markdown: "本文\n", cache: {}, missing: [] },
    { name: "すべてある", markdown: `${A}\n\n${B}\n`, cache: { [A]: ogp("a"), [B]: ogp("b") }, missing: [] },
    { name: "1 つ無い", markdown: `${A}\n\n${B}\n`, cache: { [A]: ogp("a") }, missing: [B] },
    { name: "すべて無い", markdown: `${B}\n\n${A}\n`, cache: {}, missing: [B, A] },
    { name: "同じ URL は 1 回だけ", markdown: `${A}\n\n${A}\n`, cache: {}, missing: [A] },
    { name: "題名が空でも書いてあればよい", markdown: A, cache: { [A]: ogp("") }, missing: [] },
    { name: "コードブロックの中は見ない", markdown: `\`\`\`\n${A}\n\`\`\`\n`, cache: {}, missing: [] },
  ];
  for (const { name, markdown, cache, missing } of cases) {
    it(name, () => {
      assert.deepEqual(missingUrls(markdown, cache), missing);
    });
  }
});
