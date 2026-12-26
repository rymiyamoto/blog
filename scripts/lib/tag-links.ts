import { escapeMarkdown } from "./escape.ts";

const SEPARATOR = "&ensp;";
const LINK = String.raw`\[(?:\\.|[^\\\]\n])+\]\(/tags/[^\s&]+\)`;
const LAST_LINE = new RegExp(`(?:^|\\n)${LINK}(?:${SEPARATOR}${LINK})*\\s*$`);

// encodeURIComponent は丸括弧を残すが、Markdown のリンク先では閉じ括弧と読まれることがある
function encodePath(text: string): string {
  return encodeURIComponent(text).replaceAll("(", "%28").replaceAll(")", "%29");
}

/** 記事の末尾にあるタグのリンクの行を、今のタグのものに置き換える。無ければ足す。 */
export function replaceTagLinks(content: string, tags: string[]): string {
  const body = content.replace(LAST_LINE, "").trim();
  if (tags.length === 0) {
    return body;
  }
  const links = tags.map((tag) => `[${escapeMarkdown(tag)}](/tags/${encodePath(tag)})`);
  return `${body}\n\n${links.join(SEPARATOR)}\n`;
}
