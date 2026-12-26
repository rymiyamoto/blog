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

/** 記事の本文から、記号を除いた冒頭の maxLength 文字を取り出す。HTML のエスケープはしない。 */
export function excerpt(content: string, maxLength: number): string {
  return stripMarkdown(content).slice(0, maxLength);
}
