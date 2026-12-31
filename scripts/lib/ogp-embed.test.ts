import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { ogpEmbedPlugin } from "../../docs/.vitepress/plugins/ogpEmbed.ts";
import { serializeCache } from "./json-cache.ts";
import type { OgpCache } from "./ogp-cache.ts";

type Transform = (code: string, id: string) => Promise<string | null>;

describe("ogpEmbedPlugin", () => {
  const A = "https://example.com/a";
  const B = "https://example.com/b";
  const C = "https://example.com/c";
  const D = "https://example.com/d";
  const ogp = (title: string) => ({ title, description: "", image: "" });
  const card = (url: string, title: string) => `<LinkCard url="${url}" title="${title}" description="" image="" />\n`;

  function setUp(t: TestContext, cache: OgpCache, pages: Record<string, [status: number, html: string]>) {
    const dir = mkdtempSync(join(tmpdir(), "ogp-embed-"));
    t.after(() => rmSync(dir, { recursive: true }));
    const file = join(dir, "ogp-cache.json");
    writeFileSync(file, serializeCache(cache));
    const fetchMock = t.mock.method(globalThis, "fetch", async (url: string) => {
      const [status, html] = pages[url];
      return new Response(html, { status });
    });
    const plugin = ogpEmbedPlugin(file);
    return { file, fetchMock, plugin, transform: plugin.transform as unknown as Transform };
  }

  // VitePress はブラウザ用とサーバー用で同じページを 2 回変換するので、2 回分の取得を数える
  const cases: { name: string; code: string; cache: OgpCache; pages: Record<string, [number, string]>; output: string | null; saved: OgpCache; fetches: number }[] = [
    { name: "キャッシュにあれば取りに行かない", code: A, cache: { [A]: ogp("a") }, pages: {}, output: card(A, "a"), saved: { [A]: ogp("a") }, fetches: 0 },
    { name: "題名が空でもキャッシュにあれば取りに行かない", code: A, cache: { [A]: ogp("") }, pages: {}, output: card(A, ""), saved: { [A]: ogp("") }, fetches: 0 },
    { name: "取れたら順に並べて保存する", code: A, cache: { [B]: ogp("") }, pages: { [A]: [200, "<title>a</title>"] }, output: card(A, "a"), saved: { [A]: ogp("a"), [B]: ogp("") }, fetches: 1 },
    {
      name: "題名に行の区切りの文字で挟んだ URL があっても、属性の中に収める",
      code: A,
      cache: {},
      pages: { [A]: [200, `<title>a&#8232;${B}&#x2029;b</title>`] },
      output: card(A, `a&#8232;${B}&#8233;b`),
      saved: { [A]: ogp(`a&#8232;${B}&#x2029;b`) },
      fetches: 1,
    },
    { name: "題名の無い 202 はカードにするが保存しない", code: A, cache: { [B]: ogp("b") }, pages: { [A]: [202, ""] }, output: card(A, ""), saved: { [B]: ogp("b") }, fetches: 1 },
    { name: "失敗したら URL の行のまま残す", code: A, cache: {}, pages: { [A]: [500, "<title>a</title>"] }, output: null, saved: {}, fetches: 2 },
    { name: "X のポストは取りに行かず、行のまま渡す", code: "https://x.com/jack/status/20", cache: {}, pages: {}, output: null, saved: {}, fetches: 0 },
    {
      name: "1 つ目が失敗しても 2 つ目はカードにする",
      code: `${A}\n\n${B}\n`,
      cache: {},
      pages: { [A]: [500, ""], [B]: [200, "<title>b</title>"] },
      output: `${A}\n\n${card(B, "b")}`,
      saved: { [B]: ogp("b") },
      fetches: 3,
    },
  ];
  for (const { name, code, cache, pages, output, saved, fetches } of cases) {
    it(name, async (t) => {
      const { file, fetchMock, transform } = setUp(t, cache, pages);
      assert.equal(await transform(code, "a.md"), output);
      assert.equal(await transform(code, "a.md"), output);

      assert.equal(readFileSync(file, "utf8"), serializeCache(saved));
      assert.equal(fetchMock.mock.callCount(), fetches);
    });
  }

  it("ビルドの開始時に、X のポストの項目だけを消す", (t) => {
    const POST = "https://x.com/jack/status/20";
    const PROFILE = "https://x.com/jack";
    const { file, plugin } = setUp(t, { [A]: ogp("a"), [POST]: ogp("X"), [PROFILE]: ogp("") }, {});
    (plugin.buildStart as () => void)();
    assert.equal(readFileSync(file, "utf8"), serializeCache({ [A]: ogp("a"), [PROFILE]: ogp("") }));
  });

  it("起動後に外で変えた内容を残し、並行に保存しても欠けない", async (t) => {
    const { file, transform } = setUp(t, { [C]: ogp("old"), [D]: ogp("removed") }, { [A]: [200, "<title>a</title>"], [B]: [200, "<title>b</title>"] });
    writeFileSync(file, serializeCache({ [C]: ogp("edited") }));
    await Promise.all([transform(A, "a.md"), transform(B, "b.md")]);
    assert.equal(readFileSync(file, "utf8"), serializeCache({ [A]: ogp("a"), [B]: ogp("b"), [C]: ogp("edited") }));
  });

  it("起動後にファイルが崩れたら上書きせずに止め、直したあとの変換で保存する", async (t) => {
    const { file, transform } = setUp(t, {}, { [A]: [200, "<title>a</title>"] });
    writeFileSync(file, "<<<<<<< HEAD\n");
    await assert.rejects(transform(A, "a.md"), /ogp-cache\.json を読めません。/);
    assert.equal(readFileSync(file, "utf8"), "<<<<<<< HEAD\n");

    writeFileSync(file, "{}");
    await transform(A, "a.md");
    assert.equal(readFileSync(file, "utf8"), serializeCache({ [A]: ogp("a") }));
  });
});
