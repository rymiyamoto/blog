// タグはそのまま docs/tags/ の下のファイル名になる。"/" は別のディレクトリを指し、
// "\" と "?" は VitePress のビルドがページのファイルを見つけられずに失敗する。
const UNUSABLE = /[/\\?]/;

export type TaggedPost = { file: string; tags: unknown };

/** ページを作れないタグを、直す記事の場所が分かる文にして返す。 */
export function unusableTagProblems(posts: TaggedPost[]): string[] {
  return posts.flatMap(({ file, tags }) =>
    (Array.isArray(tags) ? tags : [])
      .map(String)
      .filter((tag) => UNUSABLE.test(tag))
      .map((tag) => `${file} のタグ「${tag}」は使えません (/ \\ ? はタグに使えない文字です)`),
  );
}
