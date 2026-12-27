import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bareUrls, replaceBareUrls } from "./bare-urls.ts";

describe("bareUrls と replaceBareUrls", () => {
  const A = "https://example.com/a";
  const ROOT = "https://example.com/";
  const cases: { name: string; text: string; replacements: [string, string][]; urls: string[]; expected: string }[] = [
    { name: "空", text: "", replacements: [[A, "<A>"]], urls: [], expected: "" },
    { name: "URL だけの行が無い", text: `本文 ${A}\n${A} 本文\n[a](${A})\n`, replacements: [[A, "<A>"]], urls: [], expected: `本文 ${A}\n${A} 本文\n[a](${A})\n` },
    { name: "直後の行に本文", text: `前\n${A}\n後`, replacements: [[A, "<A>"]], urls: [A], expected: "前\n<A>\n\n後" },
    { name: "空行を挟んで本文", text: `前\n\n${A}\n\n後`, replacements: [[A, "<A>"]], urls: [A], expected: "前\n\n<A>\n\n後" },
    { name: "改行なしで終わる", text: A, replacements: [[A, "<A>"]], urls: [A], expected: "<A>\n" },
    { name: "改行 1 つで終わる", text: `${A}\n`, replacements: [[A, "<A>"]], urls: [A], expected: "<A>\n" },
    { name: "空行と行末の空白で終わる", text: `${A} \n\n`, replacements: [[A, "<A>"]], urls: [A], expected: "<A>\n" },
    {
      name: "後の URL が前の URL の先頭部分",
      text: `${A}\n\n${ROOT}\ntext`,
      replacements: [[A, `<A url="${A}">`], [ROOT, `<R url="${ROOT}">`]],
      urls: [A, ROOT],
      expected: `<A url="${A}">\n\n<R url="${ROOT}">\n\ntext`,
    },
    {
      name: "前の置き換え先に後の URL が入っている",
      text: `${A}\n\n${ROOT}\ntext`,
      replacements: [[A, `<A description="see ${ROOT} ok">`], [ROOT, "<R>"]],
      urls: [A, ROOT],
      expected: `<A description="see ${ROOT} ok">\n\n<R>\n\ntext`,
    },
    {
      name: "同じ URL が 2 回",
      text: `${A}\n1\n${A}\n2`,
      replacements: [[A, `<A url="${A}">`]],
      urls: [A, A],
      expected: `<A url="${A}">\n\n1\n<A url="${A}">\n\n2`,
    },
    {
      name: "置き換え先の無い URL が混ざる",
      text: `${A}\n\n${ROOT}\n\n${A}\n`,
      replacements: [[A, "<A>"]],
      urls: [A, ROOT, A],
      expected: `<A>\n\n${ROOT}\n\n<A>\n`,
    },
    { name: "置き換え先が 1 つも無い", text: `${A} \n\n${ROOT}`, replacements: [], urls: [A, ROOT], expected: `${A} \n\n${ROOT}` },
    { name: "連続する行", text: `${A}\n${ROOT}\n${A}`, replacements: [[A, "<A>"], [ROOT, "<R>"]], urls: [A, ROOT, A], expected: "<A>\n\n<R>\n\n<A>\n" },
    { name: "置き換え先の $ はそのまま", text: A, replacements: [[A, "$& $1 $$"]], urls: [A], expected: "$& $1 $$\n" },
    { name: "コードブロックの中だけ", text: `\`\`\`sh\n${A}\n\`\`\`\n`, replacements: [[A, "<A>"]], urls: [], expected: `\`\`\`sh\n${A}\n\`\`\`\n` },
    {
      name: "コードブロックの前・中・後",
      text: `${A}\n\n~~~\n${ROOT}\n~~~\n\n${A}\n`,
      replacements: [[A, "<A>"], [ROOT, "<R>"]],
      urls: [A, A],
      expected: `<A>\n~~~\n${ROOT}\n~~~\n\n<A>\n`,
    },
    {
      name: "4 つの ` で囲んだ中の 3 つの ` では終わらない",
      text: `\`\`\`\`\n\`\`\`\n\`\`\`\n${ROOT}\n\`\`\`\`\n${A}`,
      replacements: [[A, "<A>"], [ROOT, "<R>"]],
      urls: [A],
      expected: `\`\`\`\`\n\`\`\`\n\`\`\`\n${ROOT}\n\`\`\`\`\n<A>\n`,
    },
    { name: "` 2 つはコードブロックでない", text: `\`\`\n${A}\n\`\``, replacements: [[A, "<A>"]], urls: [A], expected: "``\n<A>\n\n``" },
    { name: "閉じていないコードブロック", text: `\`\`\`\n${A}`, replacements: [[A, "<A>"]], urls: [A], expected: "```\n<A>\n" },
  ];
  for (const { name, text, replacements, urls, expected } of cases) {
    it(name, () => {
      assert.deepEqual(bareUrls(text), urls);
      assert.equal(replaceBareUrls(text, new Map(replacements)), expected);
    });
  }
});
