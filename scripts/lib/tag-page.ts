import { escapeHtml, escapeMarkdown } from "./escape.ts";

const LIST_HEAD = "<PostCardList :posts='";
const LIST_TAIL = "' />\n";

export function renderPostCardList(posts: unknown[]): string {
  return `${LIST_HEAD}${escapeHtml(JSON.stringify(posts, null, 2))}${LIST_TAIL}`;
}

function tagPageIntro(tag: string): string {
  return `---
title: ${JSON.stringify(`${tag} の記事一覧`)}
prev: false
next: false
---

# ${escapeMarkdown(tag)} の記事一覧

`;
}

export function renderTagPage(tag: string, posts: unknown[]): string {
  return `${tagPageIntro(tag)}${renderPostCardList(posts)}`;
}

export type TagPageFile = { name: string; content: string };

// 濁点などの Unicode 正規化は、ファイル名とタグで違うことがある (macOS と Linux の間など) ので、そろえて比べる。
const normalize = (text: string) => text.normalize("NFC");

// 大文字と小文字を区別しないファイルシステムの git は、つづりだけ変えたタグのページを古いファイル名のまま記録する。
// 中身とファイル名のつづりが違っても作ったページとみなせるよう、大文字と小文字もそろえる。
export const fold = (text: string) => normalize(text).toLowerCase();

function isGenerated(tag: string, content: string): boolean {
  const head = fold(`${tagPageIntro(tag)}${LIST_HEAD}`);
  const text = fold(content);
  if (!text.startsWith(head)) {
    return false;
  }
  // JSON の中の単引用符は置き換えてあるので、最初に出てくるものが LIST_TAIL の始まりになる
  const rest = text.slice(head.length);
  return rest.slice(rest.indexOf("'")) === LIST_TAIL;
}

/** 今のタグに無いタグのページのファイル名を返す。renderTagPage が作った形でないファイルは含めない。 */
export function findStaleTagPages(files: TagPageFile[], tags: string[]): string[] {
  const current = new Set(tags.map(normalize));
  return files
    .filter(({ name, content }) => {
      if (!name.endsWith(".md")) {
        return false;
      }
      const tag = name.slice(0, -".md".length);
      return !current.has(normalize(tag)) && isGenerated(tag, content);
    })
    .map(({ name }) => name);
}
