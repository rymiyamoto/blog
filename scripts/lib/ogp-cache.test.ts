import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { addToOgpCache, missingUrls, type OgpCache, readOgpCache, serializeOgpCache } from "./ogp-cache.ts";

const A = "https://example.com/a";
const B = "https://example.com/b";
const UPPER = "https://example.com/Z";
const ogp = (title: string) => ({ title, description: "", image: "" });

function tempCacheFile(t: TestContext, text: string | null): string {
  const dir = mkdtempSync(join(tmpdir(), "ogp-cache-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "ogp-cache.json");
  if (text !== null) {
    writeFileSync(file, text);
  }
  return file;
}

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

describe("readOgpCache と addToOgpCache", () => {
  const item = JSON.stringify(ogp("a"));
  const readable: { name: string; text: string | null; cache: OgpCache; added: OgpCache; saved: OgpCache }[] = [
    { name: "ファイルが無い", text: null, cache: {}, added: { [A]: ogp("a") }, saved: { [A]: ogp("a") } },
    { name: "空のオブジェクト", text: "{}", cache: {}, added: { [A]: ogp("a") }, saved: { [A]: ogp("a") } },
    { name: "ほかの項目がある", text: `{"${B}":${item}}`, cache: { [B]: ogp("a") }, added: { [A]: ogp("a") }, saved: { [A]: ogp("a"), [B]: ogp("a") } },
    { name: "同じ URL の項目はファイルのものを残す", text: `{"${A}":${item}}`, cache: { [A]: ogp("a") }, added: { [A]: ogp("new") }, saved: { [A]: ogp("a") } },
  ];
  for (const { name, text, cache, added, saved } of readable) {
    it(name, (t) => {
      const file = tempCacheFile(t, text);
      assert.deepEqual(readOgpCache(file), cache);
      addToOgpCache(file, added);
      assert.equal(readFileSync(file, "utf8"), serializeOgpCache(saved));
    });
  }

  const broken: { name: string; text: string }[] = [
    { name: "空のファイル", text: "" },
    { name: "衝突の印", text: `{\n<<<<<<< HEAD\n"${A}":${item}\n=======\n"${B}":${item}\n>>>>>>> b\n}\n` },
    { name: "末尾のカンマ", text: `{"${A}":${item},}` },
    { name: "途中で切れている", text: `{"${A}":${item}` },
  ];
  for (const { name, text } of broken) {
    it(`${name}は例外にし、上書きしない`, (t) => {
      const file = tempCacheFile(t, text);
      const isHelpful = (error: Error) => error.message.startsWith(`${file} を読めません。`);
      assert.throws(() => readOgpCache(file), isHelpful);
      assert.throws(() => addToOgpCache(file, { [B]: ogp("b") }), isHelpful);
      assert.equal(readFileSync(file, "utf8"), text);
    });
  }
});
