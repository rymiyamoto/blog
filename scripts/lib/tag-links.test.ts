import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { replaceTagLinks } from "./tag-links.ts";

describe("replaceTagLinks", () => {
  const cases: { name: string; content: string; tags: string[]; expected: string }[] = [
    { name: "タグなし", content: "\n本文\n", tags: [], expected: "本文" },
    { name: "1 つ足す", content: "本文\n", tags: ["雑記"], expected: "本文\n\n[雑記](/tags/%E9%9B%91%E8%A8%98)\n" },
    { name: "2 つ足す", content: "本文", tags: ["a", "b c"], expected: "本文\n\n[a](/tags/a)&ensp;[b c](/tags/b%20c)\n" },
    { name: "今のタグに置き換える", content: "本文\n\n[a](/tags/a)&ensp;[b](/tags/b)\n", tags: ["c"], expected: "本文\n\n[c](/tags/c)\n" },
    { name: "タグが無くなったら消す", content: "本文\n\n[a](/tags/a)\n", tags: [], expected: "本文" },
    { name: "リンクの行だけの記事", content: "[a](/tags/a)", tags: ["a"], expected: "\n\n[a](/tags/a)\n" },
    { name: "丸括弧", content: "本文", tags: ["Go(x)", ")("], expected: "本文\n\n[Go(x)](/tags/Go%28x%29)&ensp;[)(](/tags/%29%28)\n" },
    { name: "丸括弧をそのまま書いた前の形", content: "本文\n\n[a](/tags/a)&ensp;[Go(x)](/tags/Go(x))\n", tags: ["a"], expected: "本文\n\n[a](/tags/a)\n" },
    { name: "Markdown と HTML の記号", content: "本文", tags: ["[x]", "Q&A", "<T>"], expected: "本文\n\n[\\[x\\]](/tags/%5Bx%5D)&ensp;[Q\\&A](/tags/Q%26A)&ensp;[\\<T\\>](/tags/%3CT%3E)\n" },
    { name: "区切りと同じ文字のタグ", content: "本文", tags: ["a&ensp;b"], expected: "本文\n\n[a\\&ensp;b](/tags/a%26ensp%3Bb)\n" },

    { name: "文の途中から始まるリンクは本文", content: "詳しくは [a](/tags/a)", tags: ["a"], expected: "詳しくは [a](/tags/a)\n\n[a](/tags/a)\n" },
    { name: "後ろに文が続く行は本文", content: "[a](/tags/a) を見る", tags: ["a"], expected: "[a](/tags/a) を見る\n\n[a](/tags/a)\n" },
    { name: "タグ以外へのリンクは本文", content: "[a](/posts/a)", tags: ["a"], expected: "[a](/posts/a)\n\n[a](/tags/a)\n" },
    { name: "末尾でないリンクの行は本文", content: "[a](/tags/a)\n\n本文", tags: ["a"], expected: "[a](/tags/a)\n\n本文\n\n[a](/tags/a)\n" },
  ];
  for (const { name, content, tags, expected } of cases) {
    it(name, () => {
      const once = replaceTagLinks(content, tags);
      assert.equal(once, expected);
      assert.equal(replaceTagLinks(once, tags), once, "2 回目で変わる");
    });
  }
});
