// node --test は、当たるテストのファイルが 0 でも、ファイルの中のテストが 0 件でも成功する。
// テストを消した・名前を変えたことに気づけないので、走らせた結果を数えて落とす。

// 走らせたファイルと、ファイルごとのテストの件数 (describe は数えない) から問題を挙げる。無ければ空。
// 件数が無いファイルは、読み込めなかったかテストが 0 件だったもの。
export function testRunProblems(
  patterns: readonly string[],
  files: readonly string[],
  testsPerFile: ReadonlyMap<string, number>,
): string[] {
  if (files.length === 0) {
    return [`テストのファイルが 1 つも見つからない: ${patterns.join(" ")}`];
  }
  return files
    .filter((file) => (testsPerFile.get(file) ?? 0) === 0)
    .map((file) => `テストが 1 件も走っていない: ${file}`);
}
