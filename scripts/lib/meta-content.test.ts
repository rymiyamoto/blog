import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { metaContent } from "./meta-content.ts";

describe("metaContent", () => {
  const cases: { name: string; html: string; content: string }[] = [
    { name: "二重引用符", html: `<meta property="og:title" content="題名">`, content: "題名" },
    { name: "単引用符", html: `<meta property='og:title' content='題名'>`, content: "題名" },
    { name: "name 属性", html: `<meta name="og:title" content="題名" />`, content: "題名" },
    { name: "属性の順が逆", html: `<meta content="題名" property="og:title">`, content: "題名" },
    { name: "二重引用符の中の単引用符", html: `<meta property="og:title" content="It's">`, content: "It's" },
    { name: "単引用符の中の二重引用符", html: `<meta property='og:title' content='"A" B'>`, content: '"A" B' },
    { name: "順が逆で反対側の引用符", html: `<meta content="It's" property="og:title">`, content: "It's" },
    { name: "値の中の属性に似た文字", html: `<meta property="og:title" content="a content='b'">`, content: "a content='b'" },
    { name: "値の中の >", html: `<meta content="a > b" property="og:title">`, content: "a > b" },
    { name: "値の中の meta タグ", html: `<meta name="x" content='<meta property="og:title" content="別">'>`, content: "" },
    { name: "値の中の改行と前後の空白", html: `<meta\n property="og:title"\n content=" a\nb ">`, content: "a\nb" },
    { name: "大文字", html: `<META PROPERTY="OG:Title" CONTENT="題名">`, content: "題名" },
    { name: "実体参照は戻さない", html: `<meta property="og:title" content="A &amp; B">`, content: "A &amp; B" },

    { name: "引用符なし", html: `<meta property=og:title content=題名>`, content: "題名" },
    { name: "= の前後の空白", html: `<meta property = "og:title" content = "題名">`, content: "題名" },
    { name: "値の後ろの余った引用符", html: `<meta property="og:title" content="15" MacBook">`, content: "15" },

    { name: "値が空", html: `<meta property="og:title" content=""><meta name="x" content="y">`, content: "" },
    { name: "meta タグなし", html: "<title>題名</title>", content: "" },
    { name: "名前の一部だけ同じ", html: `<meta property="og:title:alt" content="別">`, content: "" },
    { name: "閉じない引用符", html: `<meta property="og:title" content="題名>`, content: "" },
    { name: "閉じないタグ", html: `<meta property="og:title" content="題名"`, content: "" },
    { name: "content なし", html: `<meta property="og:title"><meta name="x" content="y">`, content: "" },
    {
      name: "隣のタグの値を読まない",
      html: `<meta content="It's" name="x"><meta content="題名" property="og:title"><meta content="後" name="y">`,
      content: "題名",
    },
    {
      name: "同じ名前なら最初のもの",
      html: `<meta property="og:title" content="1"><meta property="og:title" content="2">`,
      content: "1",
    },
  ];
  for (const { name, html, content } of cases) {
    it(name, () => {
      assert.equal(metaContent(html, "og:title"), content);
    });
  }

  const brokenQuote = `<meta name="description" content="15" MacBook">
<meta property="og:title" content="T">
<meta property="og:image" content="https://e.com/a.png">
<meta property="og:url" content="https://e.com/">
<body><div class="[&>svg]:w-4">`;
  const brokenQuoteCases: { key: string; content: string }[] = [
    { key: "description", content: "15" },
    { key: "og:title", content: "T" },
    { key: "og:image", content: "https://e.com/a.png" },
    { key: "og:url", content: "https://e.com/" },
  ];
  for (const { key, content } of brokenQuoteCases) {
    it(`引用符が崩れた meta のあるページの ${key}`, () => {
      assert.equal(metaContent(brokenQuote, key), content);
    });
  }

  for (const part of ["<meta ", '<meta content="', "<meta a='"]) {
    it(`閉じないまま 4 万回並ぶ ${part} を 1 秒かけずに読む`, () => {
      const html = part.repeat(40_000);
      const start = performance.now();
      assert.equal(metaContent(html, "og:title"), "");
      assert.ok(performance.now() - start < 1000);
    });
  }
});
