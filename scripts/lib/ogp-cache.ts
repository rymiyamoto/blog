import { readFileSync, writeFileSync } from "node:fs";
import { bareUrls } from "./bare-urls.ts";

// 取得した HTML に書かれたままの値で、実体参照は使うときに戻す。戻した値を保存すると、前から残っているキャッシュと区別できない。
export type OgpData = { title: string; description: string; image: string };
export type OgpCache = Record<string, OgpData>;

/** 取得した順で差分が動かないよう、URL の順に並べて書き出す。 */
export function serializeOgpCache(cache: OgpCache): string {
  const sorted = Object.fromEntries(Object.keys(cache).sort().map((url) => [url, cache[url]]));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

/** ファイルが無ければ空とみなす。崩れたファイルまで空とみなすと、次の保存で手で足した項目が消えるので例外にする。 */
export function readOgpCache(file: string): OgpCache {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${file} を読めません。衝突の印や余分なカンマなど JSON として崩れた所を直すか、git でコミット済みの内容に戻してください: ${reason}`,
      { cause: error },
    );
  }
}

/** 開発サーバーの起動後に手や git で変わった内容を消さないよう、今のファイルを読み直して、無い項目だけを足す。 */
export function addToOgpCache(file: string, added: OgpCache): void {
  // 読み書きの間に await を挟むと、並行する保存どうしで項目が欠ける
  writeFileSync(file, serializeOgpCache({ ...added, ...readOgpCache(file) }));
}

/** リンクカードにする URL のうち、キャッシュに無いものを重複なしで返す。 */
export function missingUrls(markdown: string, cache: OgpCache): string[] {
  return [...new Set(bareUrls(markdown))].filter((url) => !cache[url]);
}
