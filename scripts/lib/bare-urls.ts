const BARE_URL = /^(https?:\/\/[^\s<>"'[\]()]+)\s*$/gm;
const CODE_BLOCK = /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?\1\s*$/gm;

function splitSegments(markdown: string): { text: string; isCode: boolean }[] {
  const segments: { text: string; isCode: boolean }[] = [];
  let last = 0;
  for (const { 0: block, index } of markdown.matchAll(CODE_BLOCK)) {
    segments.push({ text: markdown.slice(last, index), isCode: false }, { text: block, isCode: true });
    last = index + block.length;
  }
  segments.push({ text: markdown.slice(last), isCode: false });
  return segments;
}

/** コードブロックの外にある URL だけの行の URL を、書かれた順に返す。 */
export function bareUrls(markdown: string): string[] {
  return splitSegments(markdown)
    .filter(({ isCode }) => !isCode)
    .flatMap(({ text }) => [...text.matchAll(BARE_URL)].map(([, url]) => url));
}

/** コードブロックの外にある URL だけの行を、その URL の置き換え先に変える。置き換え先が無い URL の行はそのまま残す。 */
export function replaceBareUrls(markdown: string, replacements: Map<string, string>): string {
  const replaceLines = (text: string) =>
    text.replace(BARE_URL, (line: string, url: string) => {
      const replacement = replacements.get(url);
      return replacement === undefined ? line : `${replacement}\n`;
    });
  return splitSegments(markdown)
    .map(({ text, isCode }) => (isCode ? text : replaceLines(text)))
    .join("");
}
