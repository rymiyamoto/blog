import { readFileSync, writeFileSync } from "node:fs";

/** 取得した順で差分が動かないよう、キーの順に並べて書き出す。 */
export function serializeCache<T>(cache: Record<string, T>): string {
  const sorted = Object.fromEntries(Object.keys(cache).sort().map((key) => [key, cache[key]]));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

/** ファイルが無ければ空とみなす。崩れたファイルまで空とみなすと、次の保存で手で足した項目が消えるので例外にする。 */
export function readCache<T>(file: string): Record<string, T> {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${file} を読めません。コンフリクトマーカーや余分なカンマなど JSON として崩れた所を直すか、git でコミット済みの内容に戻してください: ${reason}`,
      { cause: error },
    );
  }
}

/** 開発サーバーの起動後に手や git で変わった内容を消さないよう、今のファイルを読み直して、無い項目だけを足す。 */
export function addToCache<T>(file: string, added: Record<string, T>): void {
  // 読み書きの間に await を挟むと、並行する保存どうしで項目が欠ける
  writeFileSync(file, serializeCache({ ...added, ...readCache<T>(file) }));
}
