import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { postDescription } from "./description.ts";

const FAMILY = "👨‍👩‍👧";

describe("postDescription", () => {
  const cases: { name: string; content: string; title?: string; maxLength?: number; expected: string }[] = [
    { name: "空", content: "", expected: "" },
    { name: "題名と同じ見出しだけ", content: "## 題名\n", expected: "" },
    { name: "題名と同じ見出しを除く", content: "\n## 題名\n\n本文\n\n### 節\n続き", expected: "本文 節 続き" },
    { name: "題名を含むだけの見出しは残す", content: "## 題名の話\n本文", expected: "題名の話 本文" },
    { name: "題名と同じ段落は残す", content: "題名\n\n本文", expected: "題名 本文" },
    { name: "見出しでない # は残す", content: "#題名\n本文", expected: "題名 本文" },
    { name: "見出しは 6 段まで", content: "###### 題名\n本文", expected: "本文" },
    { name: "7 段は見出しではない", content: "####### 題名\n本文", expected: "題名 本文" },
    { name: "見出しのエスケープと装飾", content: "## **Q\\&A** `Array<T>` &amp; ＡＢ ##\n本文", title: "Q&A Array<T> & AB", expected: "本文" },
    { name: "見出しのリンク", content: "## [題名](/a)\n本文", expected: "本文" },
    { name: "CRLF", content: "## 題名\r\n\r\nhttps://example.com\r\n本文\r\n", expected: "本文" },
    { name: "URL だけの行", content: "前\n\nhttps://example.com/a_(b)?c=d\n  <http://example.com>  \n\n後", expected: "前 後" },
    { name: "文の中の URL は残す", content: "詳細は https://example.com まで", expected: "詳細は https://example.com まで" },
    { name: "末尾のタグのリンク", content: "本文\n\n[Q\\&A](/tags/Q%26A)&ensp;[雑記](/tags/%E9%9B%91)\n", expected: "本文" },
    { name: "空白と改行をまとめる", content: "a  b\n\n\nc\u3000d", expected: "a b c d" },
    { name: "実体参照は 1 度だけ文字に戻す", content: `"a" & <b &quot;&amp;lt;`, expected: `"a" & <b "&lt;` },
    { name: "記号のエスケープを戻す", content: "\\<b\\> \\#a \\*b\\* \\[c\\] C:\\d", expected: "<b> a b [c] C:\\d" },
    { name: "上限 0", content: "abc", maxLength: 0, expected: "" },
    { name: "上限より 1 つ短い", content: "あいうえ", maxLength: 5, expected: "あいうえ" },
    { name: "上限ちょうど", content: "あいうえお", maxLength: 5, expected: "あいうえお" },
    { name: "上限より 1 つ長い", content: "あいうえおか", maxLength: 5, expected: "あいうえお" },
    { name: "サロゲートペアの途中で切らない", content: "a𠮷𠮷", maxLength: 2, expected: "a𠮷" },
    { name: "つないだ絵文字の途中で切らない", content: `a${FAMILY}b`, maxLength: 2, expected: `a${FAMILY}` },
    { name: "結合文字の途中で切らない", content: "か\u3099き", maxLength: 1, expected: "か\u3099" },
    { name: "切った末尾に空白を残さない", content: "ab cd", maxLength: 3, expected: "ab" },
  ];
  for (const { name, content, title = "題名", maxLength = 120, expected } of cases) {
    it(name, () => {
      assert.equal(postDescription(content, title, maxLength), expected);
    });
  }
});
