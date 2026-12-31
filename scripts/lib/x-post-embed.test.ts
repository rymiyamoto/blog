import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { ogpEmbedPlugin } from "../../docs/.vitepress/plugins/ogpEmbed.ts";
import { xPostEmbedPlugin } from "../../docs/.vitepress/plugins/xPostEmbed.ts";
import { decodeHtmlEntities } from "./html-entities.ts";
import { serializeCache } from "./json-cache.ts";
import type { XPost, XPostCache } from "./x-post.ts";

type Transform = (code: string, id: string) => Promise<string | null>;

const url = (id: number | string) => `https://x.com/jack/status/${id}`;
const post = (text: string): XPost => ({ name: "jack", handle: "jack", date: "2006年3月21日", lang: "en", body: [text] });
const oembed = (text: string) =>
  JSON.stringify({
    html: `<blockquote class="twitter-tweet"><p lang="en" dir="ltr">${text}</p>&mdash; jack (@jack) <a href="${url(20)}">2006年3月21日</a></blockquote>\n\n`,
  });
const tag = (id: number, text: string) =>
  `\n<XPost id="${id}" post="${JSON.stringify(post(text)).replaceAll('"', "&quot;")}" />\n`;

function setUp(t: TestContext, cache: XPostCache, respond: (id: string) => Response | Promise<Response>) {
  const dir = mkdtempSync(join(tmpdir(), "x-post-embed-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "x-posts.json");
  writeFileSync(file, serializeCache(cache));
  const fetchMock = t.mock.method(globalThis, "fetch", async (request: string) => {
    const { origin, pathname, searchParams } = new URL(request);
    assert.equal(`${origin}${pathname}`, "https://publish.x.com/oembed");
    assert.equal(searchParams.get("dnt"), "true");
    return respond(searchParams.get("url")!.replace("https://x.com/i/status/", ""));
  });
  const warn = t.mock.fn();
  const transform = (xPostEmbedPlugin(file).transform as unknown as Transform).bind({ warn });
  return { file, fetchMock, warn, transform };
}

describe("xPostEmbedPlugin", () => {
  // VitePress はブラウザ用とサーバー用で同じページを 2 回変換するので、2 回分の取得を数える
  const cases: { name: string; code: string; cache: XPostCache; pages: Record<string, [number, string]>; output: string | null; saved: XPostCache; fetches: number }[] = [
    { name: "ポストが無い", code: "https://x.com/jack", cache: {}, pages: {}, output: null, saved: {}, fetches: 0 },
    { name: "キャッシュにあれば取りに行かない", code: url(20), cache: { 20: post("a") }, pages: {}, output: tag(20, "a"), saved: { 20: post("a") }, fetches: 0 },
    { name: "取れたら保存する", code: url(20), cache: { 21: post("b") }, pages: { 20: [200, oembed("a")] }, output: tag(20, "a"), saved: { 20: post("a"), 21: post("b") }, fetches: 1 },
    { name: "同じポストは 1 回だけ取る", code: `${url(20)}?s=20\n\n${url(20)}`, cache: {}, pages: { 20: [200, oembed("a")] }, output: `${tag(20, "a")}\n${tag(20, "a")}`, saved: { 20: post("a") }, fetches: 1 },
    { name: "本文のすぐ後でも段落に入れない", code: `前\n${url(20)}\n後`, cache: { 20: post("a") }, pages: {}, output: `前\n${tag(20, "a")}\n後`, saved: { 20: post("a") }, fetches: 0 },
    { name: "消えたポストは行のまま残し、保存も取り直しもしない", code: url(20), cache: {}, pages: { 20: [404, "<html>"] }, output: null, saved: {}, fetches: 1 },
    { name: "200 でも JSON でない", code: url(20), cache: {}, pages: { 20: [200, "<html>"] }, output: null, saved: {}, fetches: 1 },
    { name: "200 でも知らない形", code: url(20), cache: {}, pages: { 20: [200, "{}"] }, output: null, saved: {}, fetches: 1 },
    {
      name: "1 つ目が失敗しても 2 つ目は埋め込む",
      code: `${url(20)}\n\n${url(21)}\n`,
      cache: {},
      pages: { 20: [500, ""], 21: [200, oembed("b")] },
      output: `${url(20)}\n\n${tag(21, "b")}`,
      saved: { 21: post("b") },
      fetches: 2,
    },
  ];
  for (const { name, code, cache, pages, output, saved, fetches } of cases) {
    it(name, async (t) => {
      const { file, fetchMock, transform } = setUp(t, cache, (id) => new Response(pages[id][1], { status: pages[id][0] }));
      assert.equal(await transform(code, "a.md"), output);
      assert.equal(await transform(code, "a.md"), output);

      assert.equal(readFileSync(file, "utf8"), serializeCache(saved));
      assert.equal(fetchMock.mock.callCount(), fetches);
    });
  }

  it("通信に失敗しても例外にせず、行のまま残して知らせる", async (t) => {
    const { warn, transform } = setUp(t, {}, () => Promise.reject(new TypeError("fetch failed")));
    assert.equal(await transform(url(20), "a.md"), null);
    assert.equal(warn.mock.callCount(), 1);
  });

  const separated = "a&#8232;https://example.com/a&#x2029;b";
  for (const { name, html } of [
    { name: "本文", html: oembed(separated) },
    { name: "名前", html: oembed("a").replace("&mdash; jack", `&mdash; ${separated}`) },
  ]) {
    it(`${name}に行の区切りの文字で挟んだ URL があっても、続くリンクカードの変換で変わらない`, async (t) => {
      const { file, fetchMock, transform } = setUp(t, {}, () => new Response(html));
      const embedded = await transform(url(20), "a.md");
      assert.match(embedded!, /https:\/\/example\.com\/a/);

      const toCards = ogpEmbedPlugin(`${file}.ogp`).transform as unknown as Transform;
      assert.equal(await toCards(embedded!, "a.md"), null);
      assert.equal(fetchMock.mock.callCount(), 1);
    });
  }

  it("Markdown のほかは変えない", async (t) => {
    const { transform } = setUp(t, { 20: post("a") }, () => new Response());
    assert.equal(await transform(url(20), "a.ts"), null);
  });

  for (const { posts, peak } of [{ posts: 7, peak: 7 }, { posts: 8, peak: 8 }, { posts: 9, peak: 8 }, { posts: 17, peak: 8 }]) {
    it(`${posts} 件を同時に最大 ${peak} 件ずつ、全部取る`, async (t) => {
      let active = 0;
      let highest = 0;
      const { file, transform } = setUp(t, {}, async () => {
        highest = Math.max(highest, ++active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        active--;
        return new Response(oembed("a"));
      });
      await transform(Array.from({ length: posts }, (_, i) => url(i + 1)).join("\n\n"), "a.md");
      assert.equal(highest, peak);
      assert.equal(Object.keys(JSON.parse(readFileSync(file, "utf8"))).length, posts);
    });
  }

  const hostile = ['"><script>alert(1)</script>', "{{ constructor }}", "a\n\nb", "' onclick='x", "&quot; &#34;", "<!--@include: ./a.md-->"];
  for (const text of hostile) {
    it(`属性の外に出ない: ${JSON.stringify(text)}`, async (t) => {
      const { transform } = setUp(t, { 20: post(text) }, () => new Response());
      const attribute = /^\n<XPost id="20" post="([^"<>\n]*)" \/>\n$/.exec((await transform(url(20), "a.md"))!)?.[1];
      assert.deepEqual(JSON.parse(decodeHtmlEntities(attribute!)), post(text));
    });
  }
});
