import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ogpEmbedPlugin } from "../../docs/.vitepress/plugins/ogpEmbed.ts";
import { type OgpCache, serializeOgpCache } from "./ogp-cache.ts";

type Transform = (code: string, id: string) => Promise<string | null>;

describe("ogpEmbedPlugin", () => {
  const A = "https://example.com/a";
  const B = "https://example.com/b";
  const ogp = (title: string) => ({ title, description: "", image: "" });
  const card = (url: string, title: string) => `<LinkCard url="${url}" title="${title}" description="" image="" />\n`;
  const page = (html: string, status = 200) => () => new Response(html, { status });

  // fetches は同じページを 2 回変換したときの取得の回数 (VitePress はブラウザ用とサーバー用で 2 回変換する)
  const cases: { name: string; cache: OgpCache; respond: () => Response; output: string | null; saved: OgpCache; fetches: number }[] = [
    { name: "キャッシュにあれば取りに行かない", cache: { [A]: ogp("a") }, respond: page("<title>new</title>"), output: card(A, "a"), saved: { [A]: ogp("a") }, fetches: 0 },
    { name: "題名が空でもキャッシュにあれば取りに行かない", cache: { [A]: ogp("") }, respond: page("<title>new</title>"), output: card(A, ""), saved: { [A]: ogp("") }, fetches: 0 },
    { name: "取れたら順に並べて保存する", cache: { [B]: ogp("") }, respond: page("<title>a</title>"), output: card(A, "a"), saved: { [A]: ogp("a"), [B]: ogp("") }, fetches: 1 },
    { name: "題名の無い 202 はカードにするが保存しない", cache: { [B]: ogp("b") }, respond: page("", 202), output: card(A, ""), saved: { [B]: ogp("b") }, fetches: 1 },
    { name: "失敗したら URL の行のまま残す", cache: {}, respond: page("<title>a</title>", 500), output: null, saved: {}, fetches: 2 },
  ];
  for (const { name, cache, respond, output, saved, fetches } of cases) {
    it(name, async (t) => {
      const dir = mkdtempSync(join(tmpdir(), "ogp-embed-"));
      t.after(() => rmSync(dir, { recursive: true }));
      const file = join(dir, "ogp-cache.json");
      writeFileSync(file, serializeOgpCache(cache));
      const fetchMock = t.mock.method(globalThis, "fetch", async () => respond());

      const transform = ogpEmbedPlugin(file).transform as unknown as Transform;
      assert.equal(await transform(A, "a.md"), output);
      assert.equal(await transform(A, "a.md"), output);

      assert.equal(readFileSync(file, "utf8"), serializeOgpCache(saved));
      assert.equal(fetchMock.mock.callCount(), fetches);
    });
  }
});
