// 記事の一覧の JSON が始まる直前まで。作ったページかどうかの判定にも使う。
function tagPageHead(tag: string): string {
  return `---
title: "${tag} の記事一覧"
prev: false
next: false
---

# ${tag} の記事一覧

<PostCardList :posts='`;
}

const TAIL = "' />\n";

export function renderTagPage(tag: string, posts: unknown[]): string {
  return `${tagPageHead(tag)}${JSON.stringify(posts, null, 2).replace(/'/g, "&#39;")}${TAIL}`;
}

export type TagPageFile = { name: string; content: string };

// 濁点などの Unicode 正規化は、ファイル名とタグで違うことがある (macOS と Linux の間など) ので、そろえて比べる。
const normalize = (text: string) => text.normalize("NFC");

function isGenerated(tag: string, content: string): boolean {
  const head = normalize(tagPageHead(tag));
  const text = normalize(content);
  if (!text.startsWith(head)) {
    return false;
  }
  // JSON の中の単引用符は置き換えてあるので、最初に出てくるものが TAIL の始まりになる
  const rest = text.slice(head.length);
  return rest.slice(rest.indexOf("'")) === TAIL;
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
