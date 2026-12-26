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
    { name: "値の中の改行と前後の空白", html: `<meta\n property="og:title"\n content=" a\nb ">`, content: "a\nb" },
    { name: "大文字", html: `<META PROPERTY="OG:Title" CONTENT="題名">`, content: "題名" },
    { name: "実体参照は戻さない", html: `<meta property="og:title" content="A &amp; B">`, content: "A &amp; B" },

    { name: "値が空", html: `<meta property="og:title" content=""><meta name="x" content="y">`, content: "" },
    { name: "meta タグなし", html: "<title>題名</title>", content: "" },
    { name: "名前の一部だけ同じ", html: `<meta property="og:title:alt" content="別">`, content: "" },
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
});
