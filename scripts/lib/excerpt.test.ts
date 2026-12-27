import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { excerpt } from "./excerpt.ts";

describe("excerpt", () => {
  const cases: { name: string; content: string; tags?: string[]; maxLength?: number; expected: string }[] = [
    { name: "空", content: "", expected: "" },
    { name: "特殊な文字は書いたとおり", content: `"a" & 'b' C:\\d 1 < 2 > 0`, expected: `"a" & 'b' C:\\d 1 < 2 > 0` },
    { name: "実体参照は戻さない", content: "&quot;&amp;", expected: "&quot;&amp;" },
    { name: "閉じない < の後ろを残す", content: "a <b\n\n次", expected: "a <b  次" },
    { name: "HTML のタグ", content: 'a<br>b<br/>c<Foo-Bar x="1"\n y>d</Foo-Bar>', expected: "abcd" },
    { name: "URL を囲む山括弧はタグではない", content: "<https://example.com>", expected: "<https://example.com>" },
    { name: "インラインコードの中の山括弧", content: "`Array<T>` と ``Map<K>``<br>", expected: "Array<T> と Map<K>" },
    { name: "コードブロックの中の山括弧", content: "```\nfoo<T>()\n```", expected: "foo<T>()" },
    { name: "コメント", content: "a<!-- x\ny -->b", expected: "ab" },
    { name: "画像とリンク", content: "![alt](/a.png)[文字](/b)", expected: "文字" },
    { name: "引用の記号は行の先頭だけ除く", content: "x\n> a > b\n> > c", expected: "x  a > b   c" },
    { name: "Markdown の記号", content: "## 見出し\n- **太字** _x_", expected: "見出し  太字 x" },
    {
      name: "末尾のタグのリンクは名前にする",
      content: "本文\n\n[Q\\&A](/tags/Q%26A)&ensp;[\\<T\\>](/tags/%3CT%3E)\n",
      tags: ["Q&A", "<T>"],
      expected: "本文  Q&A <T>",
    },
    { name: "タグの名前も上限で切る", content: "abc", tags: ["de"], maxLength: 6, expected: "abc  d" },
    { name: "上限より 1 つ短い", content: "abcd", maxLength: 5, expected: "abcd" },
    { name: "上限ちょうど", content: "abcde", maxLength: 5, expected: "abcde" },
    { name: "上限より 1 つ長い", content: "abcdef", maxLength: 5, expected: "abcde" },
    { name: "記号は長さに数えない", content: "**&&&&&&**", maxLength: 5, expected: "&&&&&" },
  ];
  for (const { name, content, tags = [], maxLength = 200, expected } of cases) {
    it(name, () => {
      assert.equal(excerpt(content, tags, maxLength), expected);
    });
  }
});
