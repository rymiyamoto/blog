// node --test は、当たるテストのファイルが 0 でも、ファイルの中のテストが 0 件でも成功する。
// テストを消した・名前を変えたことに気づけないので、走らせた結果を数えて落とす。

// node:test の test:summary の counts のうち使うもの。tests は skip・todo のテストも含む (describe は数えない)。
export type TestCounts = { tests: number; skipped: number; todo: number };

export type PatternMatch = { pattern: string; files: readonly string[] };

// glob ごとに当たったファイルと、走らせたファイル・ファイルごとのテストの件数から問題を挙げる。無ければ空。
// 何にも当たらない glob は、ほかの glob が当たっていても書き間違いに気づけないので落とす。
// 件数が無いファイルは、読み込めなかったかテストが 0 件だったもの。
// skip・todo だけのファイルも、テストを skip にしたまま忘れたことに気づけないので落とす。
export function testRunProblems(
  matches: readonly PatternMatch[],
  files: readonly string[],
  countsPerFile: ReadonlyMap<string, TestCounts>,
): string[] {
  const unmatched = matches
    .filter((match) => match.files.length === 0)
    .map((match) => `テストのファイルが 1 つも見つからない: ${match.pattern}`);
  const perFile = files.flatMap((file) => {
    const counts = countsPerFile.get(file);
    if (counts === undefined || counts.tests === 0) {
      return [`テストが 1 件も走っていない: ${file}`];
    }
    if (counts.tests - counts.skipped - counts.todo <= 0) {
      return [`skip・todo のテストしか無く、1 件も走っていない: ${file}`];
    }
    return [];
  });
  return [...unmatched, ...perFile];
}
