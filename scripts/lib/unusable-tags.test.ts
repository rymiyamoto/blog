import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unusableTagProblems, type TaggedPost } from "./unusable-tags.ts";

describe("unusableTagProblems", () => {
  const tagCases: { name: string; tags: unknown[]; reason?: string }[] = [
    { name: "ふつうのタグ", tags: ["web開発", "Conference", "ポエム", "雑記", "a b", " a", "a\u3000"] },
    { name: "使える記号", tags: ["C++", "Go(言語)", "it's", "Q&A", "<T>", `"'`, "a:b", "*", "a|b", "-", "🐼"] },
    { name: "文字列でなくても書いたとおりに読める値", tags: [2026, 0, true, false] },

    { name: "空", tags: [""], reason: "空のタグです" },
    { name: "タブや改行", tags: ["a\0b", "a\tb", "a\nb", "a\rb", "a\u2028b", "a\u2029b"], reason: "タブや改行" },
    { name: "末尾の空白", tags: [" ", "a "], reason: "末尾に空白" },
    { name: "/", tags: ["CI/CD", "/a", "a/", "../index"], reason: "/ は" },
    { name: "\\", tags: ["a\\b"], reason: "\\ は" },
    { name: "?", tags: ["a?"], reason: "? は" },
    { name: "#", tags: ["C#", "#a", "a #b"], reason: "# は" },
    { name: "%", tags: ["100%", "%41", "a%b"], reason: "% は" },

    { name: "先頭の .", tags: [".", "..", ".NET", ".md"], reason: "先頭に ." },
    { name: "先頭でない .", tags: ["ASP.NET", "Node.js", "a.", "a..b"] },

    { name: "{{", tags: ["{{", "{{ a }}", "a{{b"], reason: "{{ は" },
    { name: "{{ でない波括弧", tags: ["{a}", "{ {", "}}"] },

    { name: "[ ] で囲んだ英数字", tags: ["[a]", "[1]", "[a_1]", "a[b]c", "[[a]]"], reason: "英数字だけを [ ]" },
    { name: "動的ルートにならない [ ]", tags: ["[", "a]b", "[]", "[あ]", "[a-b]", "[a b]"] },

    { name: "末尾の .md と .html", tags: ["a.md", "index.html"], reason: "末尾に .md" },
    { name: "取り除かれない拡張子", tags: ["a.md.b", "a.html b", "a.MD", "a.htm", "md", "html"] },

    { name: "$ の置き換えの指定", tags: ["$$", "$&", "$'", "$1", "$01", "$100"], reason: "$ のすぐ後" },
    { name: "置き換えの指定でない $", tags: ["$", "$a", "A$AP", "$0", "$2"] },

    { name: "オブジェクトにもとからある名前", tags: ["constructor", "__proto__"], reason: "JavaScript の" },
    { name: "似た別の名前", tags: ["Constructor", "prototype"] },

    { name: "文字列として読めない値", tags: [null], reason: "文字列として" },
  ];
  for (const { name, tags, reason } of tagCases) {
    it(name, () => {
      const problems = unusableTagProblems([{ file: "a.md", tags }]);
      if (reason === undefined) {
        assert.deepEqual(problems, []);
        return;
      }
      assert.equal(problems.length, tags.length);
      tags.forEach((tag, i) => {
        const expected = `a.md のタグ「${tag}」は使えません: ${reason}`;
        assert.equal(problems[i].slice(0, expected.length), expected);
      });
    });
  }

  const slash = "は使えません: / は使えません (例: CI/CD → CI-CD)";
  const notArray = "の tags が配列ではありません (例: tags: [web開発, 雑記])";
  const notText =
    "は使えません: 文字列として読めません。引用符で囲んでください (例: 2026-01-01 → '2026-01-01'、Vue: 入門 → 'Vue: 入門')";
  const collision = (file: string, tag: string, firstFile: string, firstTag: string) =>
    `${file} のタグ「${tag}」は ${firstFile} のタグ「${firstTag}」とページのファイル名がぶつかります。` +
    "大文字と小文字、濁点などの文字コードを片方にそろえてください";
  const postCases: { name: string; posts: TaggedPost[]; problems: string[] }[] = [
    { name: "記事なし", posts: [], problems: [] },
    {
      name: "タグなし",
      posts: [undefined, null, []].map((tags) => ({ file: "a.md", tags })),
      problems: [],
    },
    ...["web開発", "", "a/b", 2026, 0, true, false, new Date(0), { a: "b" }].map((tags) => ({
      name: `配列でない tags: ${JSON.stringify(tags)}`,
      posts: [{ file: "a.md", tags }],
      problems: [`a.md ${notArray}`],
    })),
    {
      name: "配列でない tags とほかの記事の使えないタグをどちらも挙げる",
      posts: [
        { file: "a.md", tags: "x" },
        { file: "b.md", tags: ["a/b"] },
        { file: "c.md", tags: "y" },
      ],
      problems: [`a.md ${notArray}`, `b.md のタグ「a/b」${slash}`, `c.md ${notArray}`],
    },
    ...[
      { tag: { Vue: "入門" }, shown: '{"Vue":"入門"}' },
      { tag: { Vue: null }, shown: '{"Vue":null}' },
      { tag: [{ a: "b" }], shown: '[{"a":"b"}]' },
      { tag: new Date(0), shown: '"1970-01-01T00:00:00.000Z"' },
    ].map(({ tag, shown }) => ({
      name: `文字列として読めない値の中身を出す: ${shown}`,
      posts: [{ file: "a.md", tags: [tag] }],
      problems: [`a.md のタグ「${shown}」${notText}`],
    })),
    {
      name: "同じタグや、似ているだけのタグはぶつからない",
      posts: [
        { file: "a.md", tags: ["web", "web", 2026] },
        { file: "b.md", tags: ["web", "webs", "ｗｅｂ", "2026", "か", "が"] },
      ],
      problems: [],
    },
    {
      name: "大文字と小文字だけ違うタグ",
      posts: [
        { file: "a.md", tags: ["Web"] },
        { file: "b.md", tags: ["Web", "x"] },
        { file: "c.md", tags: ["web"] },
        { file: "d.md", tags: ["WEB"] },
      ],
      problems: [collision("c.md", "web", "a.md", "Web"), collision("d.md", "WEB", "a.md", "Web")],
    },
    {
      name: "同じ記事の中でぶつかるタグ",
      posts: [{ file: "a.md", tags: ["Web", "web"] }],
      problems: [collision("a.md", "web", "a.md", "Web")],
    },
    {
      name: "Unicode 正規化だけ違うタグ",
      posts: [
        { file: "a.md", tags: ["\u304c"] },
        { file: "b.md", tags: ["\u304b\u3099"] },
      ],
      problems: [collision("b.md", "\u304b\u3099", "a.md", "\u304c")],
    },
    {
      name: "使えないものをすべて挙げる",
      posts: [
        { file: "a.md", tags: ["x", "a/b"] },
        { file: "b.md", tags: ["x"] },
        { file: "c.md", tags: ["c/d", "x", "e/f"] },
      ],
      problems: [`a.md のタグ「a/b」${slash}`, `c.md のタグ「c/d」${slash}`, `c.md のタグ「e/f」${slash}`],
    },
  ];
  for (const { name, posts, problems } of postCases) {
    it(name, () => {
      assert.deepEqual(unusableTagProblems(posts), problems);
    });
  }
});
