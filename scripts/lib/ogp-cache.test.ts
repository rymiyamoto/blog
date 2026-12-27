import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type OgpCache, serializeOgpCache } from "./ogp-cache.ts";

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
