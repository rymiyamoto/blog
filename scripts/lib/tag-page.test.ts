import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findStaleTagPages, renderTagPage, type TagPageFile } from "./tag-page.ts";

describe("renderTagPage", () => {
  const TITLE = "雑記 の記事一覧";
  const cases: {
    name: string;
    tag?: string;
    posts: unknown[];
    title?: string;
    heading?: string;
    json: string;
  }[] = [
    { name: "記事なし", posts: [], json: "[]" },
    {
      name: "単引用符は属性を閉じないように置き換える",
      posts: [{ title: "it's 'x'" }],
      json: '[\n  {\n    "title": "it&#39;s &#39;x&#39;"\n  }\n]',
    },
    {
      name: "HTML と JSON の特殊な文字",
      posts: [{ excerpt: '"a" & <b> \\ &quot;' }],
      json: '[\n  {\n    "excerpt": "\\"a\\" &amp; &lt;b&gt; \\\\ &amp;quot;"\n  }\n]',
    },
    {
      name: "特殊な文字を含むタグ",
      tag: `"Q&A" <'T'>`,
      posts: [],
      title: `\\"Q&A\\" <'T'> の記事一覧`,
      heading: `"Q\\&A" \\<'T'\\> の記事一覧`,
      json: "[]",
    },
  ];
  for (const { name, tag = "雑記", posts, title = TITLE, heading = TITLE, json } of cases) {
    it(name, () => {
      assert.equal(
        renderTagPage(tag, posts),
        `---\ntitle: "${title}"\nprev: false\nnext: false\n---\n\n# ${heading}\n\n<PostCardList :posts='${json}' />\n`,
      );
    });
  }
});

describe("findStaleTagPages", () => {
  const NFC = "ポエム".normalize("NFC");
  const NFD = "ポエム".normalize("NFD");
  const page = (tag: string, name = `${tag}.md`): TagPageFile => ({
    name,
    content: renderTagPage(tag, [{ title: "記事" }]),
  });
  const edited = (content: string): TagPageFile => ({ name: "old.md", content });
  const old = page("old").content;
  const cases: { name: string; files: TagPageFile[]; tags: string[]; stale: string[] }[] = [
    { name: "ファイルなし", files: [], tags: ["a"], stale: [] },
    { name: "すべて今のタグ", files: [page("a"), page("b")], tags: ["a", "b"], stale: [] },
    { name: "ページがまだ無いタグ", files: [page("a")], tags: ["a", "b"], stale: [] },
    {
      name: "使われないタグだけ選ぶ",
      files: [page("a"), page("old"), page("b"), page("古い")],
      tags: ["a", "b"],
      stale: ["old.md", "古い.md"],
    },
    { name: "タグが 0 件", files: [page("old")], tags: [], stale: ["old.md"] },
    { name: "今のタグと前方だけ一致", files: [page("web")], tags: ["web開発"], stale: ["web.md"] },
    { name: "大文字と小文字は区別", files: [page("Web")], tags: ["web"], stale: ["Web.md"] },
    {
      name: "ファイル名だけ大文字と小文字が違う",
      files: [page("web", "Web.md")],
      tags: ["web"],
      stale: ["Web.md"],
    },
    {
      name: "特殊な文字を含むタグ",
      files: [page(`"Q&A" <'T'>`)],
      tags: [],
      stale: [`"Q&A" <'T'>.md`],
    },
    {
      name: "記事に特殊な文字を含むページ",
      files: [{ name: "old.md", content: renderTagPage("old", [{ title: `' />\n"&<\\` }]) }],
      tags: [],
      stale: ["old.md"],
    },
    { name: "点を含むタグ", files: [page("Node.js")], tags: ["Node.js"], stale: [] },

    { name: "ファイル名だけ NFD", files: [page(NFC, `${NFD}.md`)], tags: [NFC], stale: [] },
    { name: "タグだけ NFD", files: [page(NFC)], tags: [NFD], stale: [] },
    {
      name: "使われないタグのファイル名だけ NFD",
      files: [page(NFC, `${NFD}.md`)],
      tags: ["a"],
      stale: [`${NFD}.md`],
    },
    {
      name: "使われないタグの中身だけ NFD",
      files: [page(NFD, `${NFC}.md`)],
      tags: ["a"],
      stale: [`${NFC}.md`],
    },

    {
      name: "拡張子が .md でない",
      files: [page("old", "old.MD"), page("old", "old.txt")],
      tags: [],
      stale: [],
    },
    { name: "空のファイル", files: [edited("")], tags: [], stale: [] },
    { name: "手書きのページ", files: [edited("# old の記事一覧\n")], tags: [], stale: [] },
    { name: "別のタグの中身", files: [page("other", "old.md")], tags: [], stale: [] },
    { name: "長さが同じ別のタグの中身", files: [page("new", "old.md")], tags: [], stale: [] },
    { name: "前に書き足し", files: [edited(`\n${old}`)], tags: [], stale: [] },
    { name: "後ろに書き足し", files: [edited(`${old}\n補足\n`)], tags: [], stale: [] },
    {
      name: "後ろに書き足した末尾が生成した形と同じ",
      files: [edited(`${old}\n## 手書きの追記\n\n<PostCardList :posts='[]' />\n`)],
      tags: [],
      stale: [],
    },
    { name: "一覧の閉じが無い", files: [edited(old.replace("' />", ""))], tags: [], stale: [] },
    {
      name: "見出しの下に書き足し",
      files: [edited(old.replace("<PostCardList", "補足\n\n<PostCardList"))],
      tags: [],
      stale: [],
    },
  ];
  for (const { name, files, tags, stale } of cases) {
    it(name, () => {
      assert.deepEqual(findStaleTagPages(files, tags), stale);
    });
  }
});
