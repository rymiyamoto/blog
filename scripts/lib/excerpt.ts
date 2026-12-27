import { replaceTagLinks } from "./tag-links.ts";

function stripMarkdown(text: string): string {
  return (
    text
      .replace(/<!--[\s\S]*?-->/g, "") // コメント
      .replace(/!\[.*?\]\(.*?\)/g, "") // 画像
      .replace(/\[([^\]]+)\]\((.*?)\)/g, "$1") // リンク
      // HTML のタグ。インラインコードの中の <T> などは本文の文字なので残す
      .replace(/(`+)[\s\S]*?\1|<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>/gi, (match, ticks) => (ticks ? match : ""))
      .replace(/^[ \t]*>[ \t>]*/gm, (quote) => quote.replaceAll(">", "")) // 引用
      .replace(/[*_`#-]/g, "") // Markdown記号
      .replace(/\n/g, " ")
      .trim()
  );
}

/**
 * 記号を除いた本文にタグの名前を続けたものから、冒頭の maxLength 文字を取り出す。HTML のエスケープはしない。
 * 末尾のタグのリンクの行は、エスケープの記号や &ensp; が残らないよう、タグの名前に置き換える。
 */
export function excerpt(content: string, tags: string[], maxLength: number): string {
  const body = stripMarkdown(replaceTagLinks(content, []));
  return `${body}  ${tags.join(" ")}`.trim().slice(0, maxLength);
}
