import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { missingXPostUrls, parseXOembed, type XPost, type XPostCache, xPostId, xPostUrls } from "./x-post.ts";

describe("xPostId", () => {
  const cases: { name: string; url: string; id: string | null }[] = [
    ...["x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"].map((host) => ({
      name: host,
      url: `https://${host}/jack/status/20`,
      id: "20",
    })),
    { name: "http", url: "http://x.com/jack/status/20", id: "20" },
    { name: "大文字のホスト", url: "https://X.com/jack/status/20", id: "20" },
    { name: "クエリとハッシュ", url: "https://x.com/jack/status/20?s=20&t=a#b", id: "20" },
    { name: "末尾の /", url: "https://x.com/jack/status/20/", id: "20" },
    { name: "画像を開いた URL", url: "https://x.com/jack/status/20/photo/1", id: "20" },
    { name: "動画を開いた URL", url: "https://x.com/jack/status/20/video/1", id: "20" },
    { name: "1 桁の id", url: "https://x.com/jack/status/1", id: "1" },
    { name: "19 桁の id", url: "https://x.com/jack/status/9223372036854775807", id: "9223372036854775807" },
    { name: "20 桁の id", url: "https://x.com/jack/status/92233720368547758070", id: null },
    { name: "0 で始まる id", url: "https://x.com/jack/status/020", id: null },
    { name: "数でない id", url: "https://x.com/jack/status/20a", id: null },
    { name: "id が無い", url: "https://x.com/jack/status/", id: null },
    { name: "いいねの一覧", url: "https://x.com/jack/status/20/likes", id: null },
    { name: "プロフィール", url: "https://x.com/jack", id: null },
    { name: "検索", url: "https://x.com/search?q=/jack/status/20", id: null },
    { name: "利用者名が無い", url: "https://x.com/status/20", id: null },
    { name: "末尾が同じホスト", url: "https://notx.com/jack/status/20", id: null },
    { name: "先頭が同じホスト", url: "https://x.com.example.com/jack/status/20", id: null },
    { name: "ほかのサブドメイン", url: "https://api.x.com/jack/status/20", id: null },
    { name: "ポート付き", url: "https://x.com:8443/jack/status/20", id: null },
    { name: "利用者情報に x.com", url: "https://x.com@example.com/jack/status/20", id: null },
    { name: "URL として読めない", url: "https://", id: null },
  ];
  for (const { name, url, id } of cases) {
    it(name, () => {
      assert.equal(xPostId(url), id);
    });
  }
});

describe("xPostUrls と missingXPostUrls", () => {
  const A = "https://x.com/jack/status/20?s=20";
  const SAME_AS_A = "https://twitter.com/jack/status/20";
  const B = "https://x.com/jack/status/21";
  const post: XPost = { name: "jack", handle: "jack", date: "", lang: "en", body: [] };
  const cases: { name: string; markdown: string; cache: XPostCache; urls: [string, string][]; missing: string[] }[] = [
    { name: "ポストが無い", markdown: "https://x.com/jack\n", cache: {}, urls: [], missing: [] },
    { name: "すべてある", markdown: `${A}\n\n${B}\n`, cache: { 20: post, 21: post }, urls: [["20", A], ["21", B]], missing: [] },
    { name: "1 つ無い", markdown: `${A}\n\n${B}\n`, cache: { 20: post }, urls: [["20", A], ["21", B]], missing: [B] },
    { name: "同じポストは最初の URL だけ", markdown: `${A}\n\n${SAME_AS_A}\n`, cache: {}, urls: [["20", A]], missing: [A] },
    { name: "本文の途中とコードブロックは見ない", markdown: `本文 ${A}\n\n\`\`\`\n${B}\n\`\`\`\n`, cache: {}, urls: [], missing: [] },
  ];
  for (const { name, markdown, cache, urls, missing } of cases) {
    it(name, () => {
      assert.deepEqual([...xPostUrls(markdown)], urls);
      assert.deepEqual(missingXPostUrls(markdown, cache), missing);
    });
  }
});

describe("parseXOembed", () => {
  const html = (body: string, name = "jack", date = "2006年3月21日") =>
    `<blockquote class="twitter-tweet" data-lang="ja" data-dnt="true"><p lang="en" dir="ltr">${body}</p>&mdash; ${name} (@jack) <a href="https://x.com/jack/status/20?ref_src=twsrc%5Etfw">${date}</a></blockquote>\n\n`;
  const post = (body: XPost["body"], name = "jack"): XPost => ({ name, handle: "jack", date: "2006年3月21日", lang: "en", body });

  const cases: { name: string; response: unknown; expected: XPost | null }[] = [
    { name: "文章だけ", response: { html: html("just setting up my twttr") }, expected: post(["just setting up my twttr"]) },
    { name: "本文が空", response: { html: html("") }, expected: post([]) },
    { name: "改行", response: { html: html("a<br>b<br/>c") }, expected: post(["a\nb\nc"]) },
    {
      name: "前後と間に文章のあるリンク",
      response: { html: html('a <a href="https://x.com/hashtag/b?src=hash&amp;ref_src=c">#b</a> <a href="https://t.co/d">pic.twitter.com/d</a> e') },
      expected: post(["a ", { text: "#b", url: "https://x.com/hashtag/b?src=hash&ref_src=c" }, " ", { text: "pic.twitter.com/d", url: "https://t.co/d" }, " e"]),
    },
    { name: "リンクだけ", response: { html: html('<a href="https://t.co/d">d</a>') }, expected: post([{ text: "d", url: "https://t.co/d" }]) },
    { name: "http(s) でないリンクは文字だけにする", response: { html: html('<a href="javascript:alert(1)">a</a>') }, expected: post(["a"]) },
    { name: "知らないタグは中の文字だけにする", response: { html: html('<img src=x onerror="alert(1)"><b>a</b>') }, expected: post(["a"]) },
    { name: "実体参照は 1 度だけ戻す", response: { html: html("&lt;b&gt; &amp;lt; {{ 1 }}") }, expected: post(["<b> &lt; {{ 1 }}"]) },
    { name: "括弧や記号のある名前", response: { html: html("a", "A &amp; B (@b) <c>") }, expected: post(["a"], "A & B (@b) ") },
    { name: "lang が無い", response: { html: html("a").replace(' lang="en"', "") }, expected: { ...post(["a"]), lang: "" } },
    { name: "blockquote でない", response: { html: "<p>a</p>" }, expected: null },
    { name: "日付が空", response: { html: html("a", "jack", "") }, expected: null },
    { name: "html が無い", response: { error: "not found" }, expected: null },
    { name: "html が文字列でない", response: { html: 1 }, expected: null },
    { name: "null", response: null, expected: null },
  ];
  for (const { name, response, expected } of cases) {
    it(name, () => {
      assert.deepEqual(parseXOembed(response), expected);
    });
  }
});
