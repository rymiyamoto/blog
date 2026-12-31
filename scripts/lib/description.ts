import { excerpt } from "./excerpt.ts";
import { decodeHtmlEntities } from "./html-entities.ts";

const URL_LINE = /^[^\S\n]*<?https?:\/\/\S+[^\S\n]*$/gim;
const HEADING = /^ {0,3}#{1,6}[^\S\n]+(.*)$/gm;

// excerpt は * などの記号だけを除くので、その前の \ は先に除く。\< などは、タグと読まれないよう後で戻す
function plainText(markdown: string): string {
  const text = excerpt(markdown.replace(/\\([*_`#-])/g, "$1"), [], Infinity);
  return decodeHtmlEntities(text)
    .replace(/\\([!-/:-@[-`{-~])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// 見出しでは記号をエスケープしたり装飾を付けたりするので、文字と数字だけで比べる
const comparable = (text: string) => text.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/** 先頭の maxLength 文字を取り出す。結合文字や絵文字の途中では切らないよう、見た目の 1 文字を単位にする。 */
function truncate(text: string, maxLength: number): string {
  const segments = new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(text);
  return Array.from(segments, ({ segment }) => segment)
    .slice(0, maxLength)
    .join("")
    .trimEnd();
}

/** 記事の本文の冒頭から、検索結果や SNS のカードに出す説明を作る。題名と同じ見出しと URL だけの行は含めない。 */
export function postDescription(content: string, title: string, maxLength: number): string {
  const body = content
    .replace(URL_LINE, "")
    .replace(HEADING, (line, text: string) => (comparable(plainText(text)) === comparable(title) ? "" : line));
  return truncate(plainText(body), maxLength);
}
