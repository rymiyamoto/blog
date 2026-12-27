import { bareUrls } from "./bare-urls.ts";

// 取得した HTML に書かれたままの値で、実体参照は使うときに戻す。戻した値を保存すると、前から残っているキャッシュと区別できない。
export type OgpData = { title: string; description: string; image: string };
export type OgpCache = Record<string, OgpData>;

/** 取得した順で差分が動かないよう、URL の順に並べて書き出す。 */
export function serializeOgpCache(cache: OgpCache): string {
  const sorted = Object.fromEntries(Object.keys(cache).sort().map((url) => [url, cache[url]]));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

/** リンクカードにする URL のうち、キャッシュに無いものを重複なしで返す。 */
export function missingUrls(markdown: string, cache: OgpCache): string[] {
  return [...new Set(bareUrls(markdown))].filter((url) => !cache[url]);
}
