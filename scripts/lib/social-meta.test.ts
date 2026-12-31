import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publishedDate, rewriteMetaContents, type SocialPage, socialMeta } from "./social-meta.ts";

describe("publishedDate", () => {
  const cases: { name: string; date: unknown; expected: string | undefined }[] = [
    { name: "文字列", date: "2026-12-31", expected: "2026-12-31" },
    { name: "引用符の無い YAML の日付", date: new Date("2026-01-01T00:00:00Z"), expected: "2026-01-01" },
    { name: "うるう日", date: "2028-02-29", expected: "2028-02-29" },
    { name: "うるう年でない 2 月 29 日", date: "2026-02-29", expected: undefined },
    { name: "0 月", date: "2026-00-01", expected: undefined },
    { name: "13 月", date: "2026-13-01", expected: undefined },
    { name: "0 日", date: "2026-01-00", expected: undefined },
    { name: "32 日", date: "2026-01-32", expected: undefined },
    { name: "桁が足りない", date: "2026-1-1", expected: undefined },
    { name: "スラッシュ区切り", date: "2026/01/01", expected: undefined },
    { name: "年月だけ", date: "2026-01", expected: undefined },
    { name: "空文字", date: "", expected: undefined },
    { name: "項目が無い", date: undefined, expected: undefined },
    { name: "数", date: 2026, expected: undefined },
    { name: "不正な Date", date: new Date(NaN), expected: undefined },
  ];
  for (const { name, date, expected } of cases) {
    it(name, () => assert.equal(publishedDate(date), expected));
  }
});

describe("socialMeta", () => {
  const url = "https://blog.pandam.dev/a";
  const base: SocialPage = {
    title: "題名",
    description: "説明",
    url,
    siteName: "サイト",
    image: { url: `${url}.png`, isThumbnail: false },
  };
  const common = {
    "og:title": "題名",
    "og:description": "説明",
    "og:url": url,
    "og:site_name": "サイト",
    "og:locale": "ja_JP",
    "og:image": `${url}.png`,
  };
  const cases: { name: string; page: Partial<SocialPage>; expected: Record<string, string> }[] = [
    { name: "記事でないページ", page: {}, expected: { ...common, "og:type": "website", "twitter:card": "summary" } },
    {
      name: "サムネイルのある記事",
      page: {
        image: { url: `${url}.png`, size: { width: 1200, height: 630 }, isThumbnail: true },
        article: { date: "2026-12-31" },
      },
      expected: {
        ...common,
        "og:type": "article",
        "og:image:width": "1200",
        "og:image:height": "630",
        "article:published_time": "2026-12-31",
        "twitter:card": "summary_large_image",
      },
    },
    {
      name: "日付が不正な記事",
      page: { article: { date: "いつか" } },
      expected: { ...common, "og:type": "article", "twitter:card": "summary" },
    },
  ];
  for (const { name, page, expected } of cases) {
    it(name, () => {
      const tags = socialMeta({ ...base, ...page });
      assert.equal(tags.length, Object.keys(expected).length);
      assert.deepEqual(
        Object.fromEntries(tags.map(([, { property, name, content }]) => [property ?? name, content])),
        expected,
      );
      for (const [, { property, name }] of tags) {
        assert.equal(property === undefined, name?.startsWith("twitter:") ?? false);
      }
    });
  }
});

describe("rewriteMetaContents", () => {
  const page = (head: string, body = "") => `<html><head>${head}</head><body>${body}</body></html>`;
  const title = (content: string) => `<meta property="og:title" content="${content}">`;
  const cases: { name: string; html: string; content: string; expected: string }[] = [
    { name: "実体参照の形をした文字", html: page(title("&lt;")), content: "&lt;", expected: page(title("&amp;lt;")) },
    {
      name: "エスケープ済みの値を二重にしない",
      html: page(title("&quot;a&quot; &amp; &lt;b&gt;")),
      content: '"a" & <b>',
      expected: page(title("&quot;a&quot; &amp; &lt;b&gt;")),
    },
    { name: "置き換えの記号", html: page(title("")), content: "$& $1", expected: page(title("$&amp; $1")) },
    {
      name: "name のタグ",
      html: page('<meta name="description" content="x">'),
      content: "&lt;",
      expected: page('<meta name="description" content="&amp;lt;">'),
    },
    { name: "値を渡していないタグ", html: page('<meta name="a" content="x">'), content: "y", expected: page('<meta name="a" content="x">') },
    { name: "本文は変えない", html: page("", title("x")), content: "y", expected: page("", title("x")) },
  ];
  for (const { name, html, content, expected } of cases) {
    it(name, () => {
      const contents = new Map([
        ["og:title", content],
        ["description", content],
      ]);
      assert.equal(rewriteMetaContents(html, contents), expected);
    });
  }
});
