import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { escapeHtml, escapeMarkdown } from "./escape.ts";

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
