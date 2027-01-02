// リポジトリの最上位で `node scripts/check-ogp-cache.ts` として動かす。
// リンクカードにする URL と X のポストがすべてキャッシュにあるかを確かめる。無いと、公開のビルド中の取得に失敗したときカードや埋め込みが出ない。
import { globSync, readFileSync } from "node:fs";
import { readCache } from "./lib/json-cache.ts";
import { missingUrls, type OgpCache, unusedXPostUrls } from "./lib/ogp-cache.ts";
import { missingXPostUrls, type XPostCache } from "./lib/x-post.ts";

const OGP_CACHE_FILE = "docs/.vitepress/ogp-cache.json";
const X_POST_CACHE_FILE = "docs/.vitepress/x-posts.json";

function readCacheOrExit<T>(file: string): Record<string, T> {
  try {
    return readCache(file);
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}

function reportMissing(cacheFile: string, missingIn: (markdown: string) => string[]): string[] {
  const missing = globSync("docs/**/*.md")
    .sort()
    .flatMap((file) => missingIn(readFileSync(file, "utf8")).map((url) => ({ file, url })));
  for (const { file, url } of missing) {
    console.error(`::error::${file} の ${url} が ${cacheFile} にありません。`);
  }
  return missing.map(({ url }) => url);
}

const ogpCache: OgpCache = readCacheOrExit(OGP_CACHE_FILE);
const xPostCache: XPostCache = readCacheOrExit(X_POST_CACHE_FILE);

const missingCards = reportMissing(OGP_CACHE_FILE, (markdown) => missingUrls(markdown, ogpCache));
if (missingCards.length > 0) {
  console.error(`
直し方: pnpm build を実行し、${OGP_CACHE_FILE} の差分の title などを確かめてからコミットしてください。
増えない URL は題名を取れていません。一時的な失敗のこともあるので、まず pnpm build を再実行してください。
それでも取れないときだけ、次の形で手で足してください (URL だけのカードになります):
  "${missingCards[0]}": { "title": "", "description": "", "image": "" }`);
}

const missingPosts = reportMissing(X_POST_CACHE_FILE, (markdown) => missingXPostUrls(markdown, xPostCache));
if (missingPosts.length > 0) {
  console.error(`
直し方: pnpm build を実行し、${X_POST_CACHE_FILE} の差分をコミットしてください。
再実行しても増えないポストは、消えたか非公開です。記事から URL を外すか、[文字](URL) の形のリンクにしてください。`);
}

const unused = unusedXPostUrls(ogpCache);
if (unused.length > 0) {
  for (const url of unused) {
    console.error(`::error::${OGP_CACHE_FILE} に、使われない X のポスト ${url} があります。`);
  }
  console.error("\n直し方: pnpm build を実行すると消えるので、その差分をコミットしてください。");
}

if (missingCards.length + missingPosts.length + unused.length > 0) {
  process.exitCode = 1;
} else {
  console.log("リンクカードの URL と X のポストは、すべてキャッシュにあります。");
}
