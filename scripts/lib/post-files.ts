/** docs/posts の中のファイル名から、記事として読むものだけを選ぶ。 */
export function selectPostFiles(names: string[]): string[] {
  return names.filter((name) => name.endsWith(".md"));
}
