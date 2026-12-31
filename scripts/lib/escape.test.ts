import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { escapeAttribute, escapeHtml, escapeMarkdown } from "./escape.ts";

const functions = [
  {
    escape: escapeHtml,
    cases: [
      { text: "", escaped: "" },
      { text: "web開発", escaped: "web開発" },
      { text: `&<>'`, escaped: "&amp;&lt;&gt;&#39;" },
      { text: "<<", escaped: "&lt;&lt;" },
      { text: "&quot;&#39;", escaped: "&amp;quot;&amp;#39;" },
      { text: '"\\`*', escaped: '"\\`*' },
    ],
  },
  {
    escape: escapeAttribute,
    cases: [
      { text: "", escaped: "" },
      { text: "web開発", escaped: "web開発" },
      { text: `&<>"'`, escaped: "&amp;&lt;&gt;&quot;'" },
      { text: "&quot;", escaped: "&amp;quot;" },
      { text: "a\nb\r\nc\rd\n\n", escaped: "a&#10;b&#10;c&#10;d&#10;&#10;" },
      { text: "a\u2027b\u2028c\u2029d\u202ae", escaped: "a\u2027b&#8232;c&#8233;d\u202ae" },
    ],
  },
  {
    escape: escapeMarkdown,
    cases: [
      { text: "", escaped: "" },
      { text: "web開発", escaped: "web開発" },
      { text: "\\`*_[]<>&~", escaped: "\\\\\\`\\*\\_\\[\\]\\<\\>\\&\\~" },
      { text: "**", escaped: "\\*\\*" },
      { text: "&ensp;", escaped: "\\&ensp;" },
      { text: `Go(言語) C# "'`, escaped: `Go(言語) C# "'` },
    ],
  },
];
for (const { escape, cases } of functions) {
  describe(escape.name, () => {
    for (const { text, escaped } of cases) {
      it(JSON.stringify(text), () => {
        assert.equal(escape(text), escaped);
      });
    }
  });
}
