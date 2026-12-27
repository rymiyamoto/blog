import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeHtmlEntities } from "./html-entities.ts";

describe("decodeHtmlEntities", () => {
  const cases: { text: string; decoded: string }[] = [
    { text: "", decoded: "" },
    { text: "実体参照なし & そのまま;", decoded: "実体参照なし & そのまま;" },
    { text: "&quot;詰む&quot;前に", decoded: '"詰む"前に' },
    { text: "&amp;&lt;&gt;&apos;&nbsp;&hellip;", decoded: "&<>'\u00a0…" },
    { text: "&#39;&#x27;&#X2f;&#039;", decoded: "''/'" },
    { text: "https://example.com/a.png?w=1&amp;h=2", decoded: "https://example.com/a.png?w=1&h=2" },

    { text: "&amp;quot;", decoded: "&quot;" },
    { text: "&amp;amp;lt;", decoded: "&amp;lt;" },
    { text: "&#38;lt;", decoded: "&lt;" },

    { text: "&unknown;&constructor;&#;&#x;&#xg;", decoded: "&unknown;&constructor;&#;&#x;&#xg;" },
    { text: "?a=1&lt=2&quot", decoded: "?a=1&lt=2&quot" },

    { text: "&#0;", decoded: "\ufffd" },
    { text: "&#1;", decoded: "\u0001" },
    { text: "&#xd7ff;", decoded: "\ud7ff" },
    { text: "&#xd800;", decoded: "\ufffd" },
    { text: "&#xdfff;", decoded: "\ufffd" },
    { text: "&#xe000;", decoded: "\ue000" },
    { text: "&#x1f43c;", decoded: "🐼" },
    { text: "&#x10ffff;", decoded: "\u{10ffff}" },
    { text: "&#x110000;", decoded: "\ufffd" },
  ];
  for (const { text, decoded } of cases) {
    it(JSON.stringify(text), () => {
      assert.equal(decodeHtmlEntities(text), decoded);
    });
  }
});
