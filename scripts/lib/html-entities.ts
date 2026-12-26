// OGP の題名や説明によく出るものだけ。ほかの名前はそのまま残る。
const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  middot: "·",
  bull: "•",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  times: "×",
  yen: "¥",
};

function fromCodePoint(codePoint: number): string {
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  // HTML の仕様では、文字にできない番号は U+FFFD になる
  return codePoint === 0 || codePoint > 0x10ffff || isSurrogate
    ? "\ufffd"
    : String.fromCodePoint(codePoint);
}

/** HTML の実体参照を 1 度だけ文字に戻す (`&amp;quot;` は `&quot;` になる)。 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi,
    (reference, hex?: string, decimal?: string, name?: string) => {
      if (name !== undefined) {
        return Object.hasOwn(NAMED, name) ? NAMED[name] : reference;
      }
      return fromCodePoint(hex === undefined ? Number(decimal) : Number.parseInt(hex, 16));
    },
  );
}
