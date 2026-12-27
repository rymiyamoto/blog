import { fold } from "./tag-page.ts";

type Rule = { pattern: RegExp; reason: string };

// タグはそのまま docs/tags/ の下のファイル名と、サイドバーのリンク先になる。ここに並べるのは、
// VitePress 2.0.0-alpha.21 で、ビルドに失敗するか、ページやリンクが壊れるもの。
const RULES: Rule[] = [
  { pattern: /^$/, reason: "空のタグです" },
  { pattern: /[\0\t\n\r\u2028\u2029]/, reason: "タブや改行は使えません" },
  { pattern: / $/, reason: "末尾に空白は置けません" },
  { pattern: /\//, reason: "/ は使えません (例: CI/CD → CI-CD)" },
  { pattern: /\\/, reason: "\\ は使えません (例: A\\B → A-B)" },
  { pattern: /\?/, reason: "? は使えません (例: なぜ? → なぜ？)" },
  { pattern: /#/, reason: "# は使えません (例: C# → CSharp)" },
  { pattern: /%/, reason: "% は使えません (例: 100% → 100％)" },
  { pattern: /^\./, reason: "先頭に . は置けません (例: .NET → dotNET)" },
  // 本文の {{ }} は Vue の式として読まれる
  { pattern: /\{\{/, reason: "{{ は使えません (例: {{a}} → {a})" },
  // [a].md は VitePress の動的ルートのファイル名になる
  { pattern: /\[\w+\]/, reason: "英数字だけを [ ] で囲めません (例: [a] → (a))" },
  // VitePress がリンク先から拡張子を取り除く
  { pattern: /\.(?:md|html)$/, reason: "末尾に .md や .html は置けません (例: index.html → index-html)" },
  // VitePress がサイドバーのリンク先を String.replace の置き換え後の文字列に使うので、$1 などが化ける
  { pattern: /\$(?:[$&']|0?1)/, reason: "$ のすぐ後に $ & ' 1 は置けません (例: $100 → 100ドル)" },
];

export type TaggedPost = { file: string; tags: unknown };

function unusableReason(tag: unknown): string | undefined {
  // YAML では、引用符の無い 2026-01-01 は日付、値の無い項目は null、コロンと空白を含む項目はオブジェクトになる
  if (typeof tag === "object") {
    return "文字列として読めません。引用符で囲んでください (例: 2026-01-01 → '2026-01-01'、Vue: 入門 → 'Vue: 入門')";
  }
  const text = String(tag);
  // gen:page はタグごとの記事を普通のオブジェクトにまとめるので、もとからある名前とぶつかる
  if (text in {}) {
    return "JavaScript のオブジェクトにもとからある名前は使えません (例: constructor → コンストラクタ)";
  }
  return RULES.find(({ pattern }) => pattern.test(text))?.reason;
}

/** 配列でない tags と、ページを作れないか作っても開けないタグと、ページのファイル名がぶつかるタグを、直す記事の場所と直し方が分かる文にして返す。 */
export function unusableTagProblems(posts: TaggedPost[]): string[] {
  const firstByFileName = new Map<string, { file: string; text: string }>();
  return posts.flatMap(({ file, tags }) => {
    // YAML では、値を書かない「tags:」は null になる
    if (tags === undefined || tags === null) {
      return [];
    }
    if (!Array.isArray(tags)) {
      return [`${file} の tags が配列ではありません (例: tags: [web開発, 雑記])`];
    }
    return tags.flatMap((tag) => {
      const reason = unusableReason(tag);
      if (reason !== undefined) {
        const shown = typeof tag === "object" ? JSON.stringify(tag) : tag;
        return [`${file} のタグ「${shown}」は使えません: ${reason}`];
      }
      const text = String(tag);
      // macOS などのファイルシステムは、大文字と小文字や Unicode 正規化だけが違う名前を同じファイルとして扱う
      const first = firstByFileName.get(fold(text));
      if (first === undefined) {
        firstByFileName.set(fold(text), { file, text });
        return [];
      }
      return first.text === text
        ? []
        : [
            `${file} のタグ「${text}」は ${first.file} のタグ「${first.text}」とページのファイル名がぶつかります。` +
              "大文字と小文字、濁点などの文字コードを片方にそろえてください",
          ];
    });
  });
}
