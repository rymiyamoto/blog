// node --test は、当たるテストのファイルが 0 でも、ファイルの中のテストが 0 件でも成功する。
// テストを消した・名前を変えたことに気づけないので、走らせた結果を数えて落とす。

// node:test の test:summary の counts のうち使うもの。tests は skip・todo のテストも含む (describe は数えない)。
export type TestCounts = { tests: number; skipped: number; todo: number };

// 走らせたファイルと、ファイルごとのテストの件数から問題を挙げる。無ければ空。
// 件数が無いファイルは、読み込めなかったかテストが 0 件だったもの。
// skip・todo だけのファイルも、テストを skip にしたまま忘れたことに気づけないので落とす。
export function testRunProblems(
  patterns: readonly string[],
  files: readonly string[],
  countsPerFile: ReadonlyMap<string, TestCounts>,
): string[] {
  if (files.length === 0) {
    return [`テストのファイルが 1 つも見つからない: ${patterns.join(" ")}`];
  }
  return files.flatMap((file) => {
    const counts = countsPerFile.get(file);
    if (counts === undefined || counts.tests === 0) {
      return [`テストが 1 件も走っていない: ${file}`];
    }
    if (counts.tests - counts.skipped - counts.todo <= 0) {
      return [`skip・todo のテストしか無く、1 件も走っていない: ${file}`];
    }
    return [];
  });
}
