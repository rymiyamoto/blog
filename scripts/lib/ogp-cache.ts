import { writeFileSync } from "node:fs";
import { bareUrls } from "./bare-urls.ts";
import { readCache, serializeCache } from "./json-cache.ts";
import { xPostId } from "./x-post.ts";

// 取得した HTML に書かれたままの値で、実体参照は使うときに戻す。戻した値を保存すると、前から残っているキャッシュと区別できない。
export type OgpData = { title: string; description: string; image: string };
export type OgpCache = Record<string, OgpData>;

/** リンクカードにする URL を、書かれた順に返す。X のポストは埋め込みにするので含めない。 */
export function linkCardUrls(markdown: string): string[] {
  return bareUrls(markdown).filter((url) => xPostId(url) === null);
}

/** リンクカードにする URL のうち、キャッシュに無いものを重複なしで返す。 */
export function missingUrls(markdown: string, cache: OgpCache): string[] {
  return [...new Set(linkCardUrls(markdown))].filter((url) => !cache[url]);
}

/** 使われない X のポストの項目を返す。埋め込みに変える前のブランチを取り込むと、また入ってくる。 */
export function unusedXPostUrls(cache: OgpCache): string[] {
  return Object.keys(cache).filter((url) => xPostId(url) !== null);
}

export function removeUnusedXPosts(file: string): void {
  const cache: OgpCache = readCache(file);
  const unused = unusedXPostUrls(cache);
  if (unused.length === 0) return;

  for (const url of unused) {
    delete cache[url];
  }
  writeFileSync(file, serializeCache(cache));
}
